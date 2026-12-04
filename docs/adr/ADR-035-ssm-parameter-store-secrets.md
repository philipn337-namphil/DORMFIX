# ADR-035: 운영 비밀값을 SSM Parameter Store로 옮기기 (Phase 8-3)

Status: Accepted - Phase 8 운영 결정

Date: 2026-12-04

2026-12-04 사람 승인으로 이 결정을 제안대로 수락했다. Parameter Store path 구조, 기동 직전 host fetch와 `/run` tmpfs,
fail-closed 기동, 읽기 전용 역할 권한, 값을 바꾸지 않는 전환 절차를 포함한다.

## Context

지금 운영 서버의 비밀값은 `/etc/dormfix/`의 평문 파일 세 개에 있다(mode 0600, root 소유).

| 파일 | 읽는 쪽 | 내용 |
|---|---|---|
| `app.env` | `app` container | DB 접속(`dormfix_app`), JWT 서명 키 쌍, 첨부 storage 설정 |
| `migrate.env` | `migrate` container | DB 접속(`dormfix_migrator`, DDL) |
| `db.env` | `db` container(ADR-033) | PostgreSQL 관리자 비밀번호 |

[security.md](../architecture/security.md)는 운영이 "EC2 IAM role, Secret Manager/SSM"을 쓴다고 정했다. 로드맵 Phase 8도 "Secret은
SSM Parameter Store 또는 Secrets Manager"라고 적었다. 파일 방식의 문제는 다음과 같다.

- 비밀값이 서버 디스크에 영구히 남는다. EBS snapshot이나 AMI에도 그대로 들어간다.
- 서버를 다시 만들면 사람이 값을 손으로 다시 입력해야 한다. 원본이 어디에 있는지가 정해져 있지 않다.
- 값을 바꾼 기록이 남지 않는다.
- Phase 8-5(RDS)와 Phase 11(serverless)에서 같은 값을 다른 실행 환경이 읽어야 한다.

이 결정은 값을 **어디에 보관하고**, **누가 어떻게 읽어서** 세 container에 넘기는지를 정한다. 앱 코드와 Frozen 계약은 바꾸지 않는다.

AWS 문서로 확인한 사실은 다음과 같다(2026-12-04).

- Standard 파라미터와 standard throughput은 추가 요금이 없다. SecureString 값은 4096 bytes까지다.
- AWS 관리형 키 `aws/ssm`은 계정 안의 모든 IAM 주체에게 `Decrypt`를 허용한다. 따라서 역할에 `kms:Decrypt`를 따로 줄 필요가 없다.
- `GetParametersByPath`는 반환되는 각 파라미터가 아니라 **요청한 path**로 권한을 검사한다.

## Decision

### 보관: Parameter Store, 파일 하나당 path 하나

값은 서울 리전 Parameter Store의 Standard 파라미터로 둔다. 파라미터 이름의 마지막 부분이 환경 변수 이름이다.

```
/dormfix/prod/app/DB_URL                                  String
/dormfix/prod/app/DB_PASSWORD                             SecureString
/dormfix/prod/app/DORMFIX_SECURITY_JWT_PRIVATE_KEY_BASE64 SecureString
...
/dormfix/prod/migrate/FLYWAY_PASSWORD                     SecureString
/dormfix/prod/db/POSTGRES_PASSWORD                        SecureString
```

- 비밀번호와 private key는 SecureString(`aws/ssm` 키)으로, 그 밖의 값(URL, 사용자 이름, JWT issuer, bucket 이름)은 String으로 둔다.
  모든 값을 한곳에 두어야 서버를 다시 만들 때 빠진 값이 생기지 않는다.
- path가 container 하나에 대응한다. 그래서 `app`은 migration 비밀번호를, `migrate`는 JWT 키를 받지 않는다. 지금 파일을 나눠 둔
  이유(ADR-032의 identity 분리)가 그대로 유지된다.
- 환경 이름 `prod`를 path에 넣는다. 나중에 staging이 생기면 `/dormfix/staging/...`로 나란히 둔다.

### 읽기: 기동 직전에 host가 받아 메모리에만 쓴다

`dormfix.service`(systemd)의 `ExecStartPre`가 `infra/production/ssm/fetch-env.sh`를 실행한다. 이 스크립트는 다음을 한다.

1. digest로 고정한 AWS CLI container image로 `ssm get-parameters-by-path --path /dormfix/prod/<group> --recursive
   --with-decryption`을 실행한다. 자격 증명은 EC2 역할에서 온다. Container에서 IMDS에 닿도록 Phase 8-2에서 hop limit을 2로 바꿔 두었다.
2. 결과 JSON을 `infra/production/ssm/render_env.py`가 env 파일로 바꾼다.
   - 이름은 `^[A-Z][A-Z0-9_]*$`만 받는다.
   - 줄바꿈이나 NUL이 든 값은 거부한다.
   - group마다 필수 키 목록이 있어서, 하나라도 없으면 실패한다.
   - 값을 출력하거나 로그에 남기지 않는다. 실패 메시지에는 키 이름만 들어간다.
3. `/run/dormfix/<group>.env`에 mode 0600으로 원자적으로 쓴다(임시 파일 → rename). `/run`은 tmpfs라서 디스크에 남지 않고 재부팅하면 사라진다.

어느 단계든 실패하면 스크립트가 0이 아닌 값으로 끝난다. 그러면 systemd가 `docker compose up`을 실행하지 않는다. 빈 값이나 일부 값만으로
앱을 띄우는 일이 없다.

Compose의 `env_file`은 `/etc/dormfix/*.env`에서 `/run/dormfix/*.env`로 바뀐다. 운영자가 손으로 `docker compose`를 실행할 때(migration,
배포)는 먼저 같은 스크립트를 실행한다. 가이드에 한 줄로 넣는다. Region은 `release.env`의 `AWS_REGION`으로 정한다. `release.env`에는
비밀값이 없으므로 그대로 `/etc/dormfix`에 둔다.

### 권한

EC2 역할 `dormfix-ec2-role`에 정책 하나를 더한다.

```json
{
  "Effect": "Allow",
  "Action": "ssm:GetParametersByPath",
  "Resource": "arn:aws:ssm:ap-northeast-2:ACCOUNT_ID:parameter/dormfix/prod/*"
}
```

읽기만 준다. 쓰기(`PutParameter`)와 삭제는 사용자 콘솔 계정만 한다. 개별 조회(`GetParameter`)도 주지 않는다. 스크립트는 path 조회만 쓴다.

### 값 바꾸기와 전환

- 값을 바꿀 때는 콘솔에서 파라미터를 고친 뒤 `systemctl restart dormfix`를 실행한다. 스크립트가 새 값을 받고, compose가 env가 바뀐
  container를 다시 만든다. Parameter Store가 버전 기록을 남긴다.
- 처음 전환할 때는 지금 `/etc/dormfix/*.env`의 값을 그대로 파라미터로 옮긴다. 값은 바꾸지 않는다.
  1. `/run/dormfix`에 만든 파일과 기존 파일의 키 목록이 같은지 확인한다. 값은 출력하지 않고 비교한다.
  2. 재기동과 E2E를 확인한다.
  3. 그다음 기존 파일을 `shred`로 지운다.
- 파라미터를 입력하는 일은 사용자가 콘솔이나 CloudShell에서 직접 한다(사용자 결정: AWS 리소스는 직접 만든다). 저장소는 이름 목록,
  필수 키, 확인 명령을 가이드로 준다.

**2026-12-04 구현 기록:** 값을 손으로 옮겨 적으면 비밀값이 화면과 clipboard를 거친다. 그래서 일회성 `infra/production/ssm/import-env.sh`를
더했다. 서버의 기존 파일을 같은 검증 규칙으로 읽어, 0600 임시 파일과 고정 AWS CLI image로 바로 보낸다. 이미 있는 파라미터는 덮어쓰지 않는다.
이 스크립트가 도는 동안만 역할에 `ssm:PutParameter`를 임시로 붙이고 바로 뗀다. 권한을 붙이고 떼는 일은 사용자가 한다.
운영 profile smoke가 import → LocalStack SSM → fetch → 같은 파일 → 앱 기동까지 CI에서 검증한다.

### 검증

- `render_env.py`는 TDD로 만든다. 단위 테스트(`scripts/test_ssm_render_env.py`)가 확인하는 것:
  - path를 키로 바꾸는 규칙
  - 이름과 값 검증, 필수 키 누락 시 실패
  - 실패 메시지에 값이 나오지 않는 것
  - 0600 원자적 쓰기
- 전체 흐름(`fetch-env.sh` → LocalStack SSM → env 파일)은 로컬에서 한 번 실행해 확인하고, 결과를 WORKLOG에 남긴다.
- 운영에서는 전환한 뒤 readiness, 로그인, 첨부 E2E, 재부팅 뒤 자동 기동을 확인한다.

## Alternatives

### 1. 앱이 Spring Cloud AWS로 직접 읽는다 (`spring.config.import=aws-parameterstore:`)

비밀값이 JVM 안에만 있고 container 환경 변수에 남지 않는다. 거부한 이유는 세 가지다.
- Flyway CLI migration image와 PostgreSQL container는 이 방식으로 읽을 수 없다. 결국 host에서 받는 방식이 하나 더 필요하다.
- 앱에 의존성과 기동 시 네트워크 호출이 늘어난다.
- 로컬과 CI에서 끄는 설정이 추가로 생긴다.

세 소비자를 한 방식으로 다루는 쪽이 단순하다.

### 2. Secrets Manager

자동 rotation과 교차 계정 공유가 있다. 거부한 이유는 비밀값마다 월 요금(공개 가격 약 $0.40)이 붙고, 지금은 rotation을 쓰지 않으며,
남은 크레딧(약 $60)을 아껴야 하기 때문이다. Parameter Store Standard는 무료이고 이 규모에서 기능이 충분하다. RDS 관리형 비밀번호
rotation이 필요해지면 그때 다시 검토한다.

### 3. host에 AWS CLI를 설치한다

container 없이 바로 실행된다. 거부한 이유는 host 패키지의 버전이 고정되지 않고 Ubuntu 버전마다 설치 방법이 다르기 때문이다.
저장소가 고정한 image digest로 실행하면 어느 서버에서나 같은 도구가 돈다(ADR-032의 migration image와 같은 원칙).

### 4. 받은 값을 `/etc/dormfix`에 파일로 쓴다

재부팅 직후 네트워크가 없어도 기동된다. 거부한 이유는 비밀값이 다시 디스크에 영구히 남아 이 결정의 목적이 사라지기 때문이다.
Parameter Store를 읽지 못하면 기동하지 않는 것(fail-closed)을 택한다.

### 5. 지금 파일 방식을 유지한다

바꿀 것이 없다. 거부한 이유는 security.md와 로드맵의 결정을 지키지 못하고, Phase 8-5와 11에서 같은 값을 다시 옮겨야 하기 때문이다.

## Consequences

- 서버 디스크에 비밀값 파일이 없어진다. 서버를 다시 만들면 역할을 붙이고 저장소를 받은 뒤 서비스를 시작하는 것만으로 값이 채워진다.
- 기동이 Parameter Store에 의존한다. SSM 장애나 권한 실수가 있으면 앱이 뜨지 않는다. 이미 떠 있는 container는 영향을 받지 않는다.
- Container 환경 변수는 여전히 Docker 메타데이터(`docker inspect`, `/var/lib/docker`)에 남는다. 이 결정으로 없어지는 것은 운영자가
  관리하는 평문 파일이다. container 메타데이터의 노출은 host root 권한이 있어야 볼 수 있고, Phase 11에서 다시 다룬다.
- 손으로 `docker compose`를 실행하기 전에 fetch 스크립트를 실행하는 한 단계가 늘어난다.
- Phase 8-5(RDS) 전환은 `/dormfix/prod/app/DB_URL` 같은 값을 바꾸는 것으로 끝난다. Phase 11에서는 Lambda가 같은 path를 읽는다.
- JWT private key(base64)가 4096 bytes를 넘으면 Advanced 파라미터(월 $0.05)가 필요하다. 지금 RSA 2048 키는 그보다 작다.
