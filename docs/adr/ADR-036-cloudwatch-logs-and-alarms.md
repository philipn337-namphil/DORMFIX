# ADR-036: CloudWatch 로그 수집과 알람 (Phase 8-4)

Status: Accepted - Phase 8 운영 결정

Date: 2026-12-04

2026-12-04 사람 승인으로 이 결정을 제안대로 수락했다. `app` 로그만 non-blocking `awslogs`로 보내는 것, 14일 보관,
쓰기 전용 권한, SNS 이메일과 알람 네 개(복구·재부팅·ERROR·5xx), 침묵 알람을 두지 않는 것을 포함한다.

## Context

운영 서버(Phase 7, EC2 한 대)에는 지금 관측 수단이 없다.

- 앱 로그는 container의 `json-file` driver로 서버 디스크에만 있다(10MB × 5). 보려면 SSH로 들어가야 하고, 서버가 사라지면 로그도 사라진다.
- 서버가 멈추거나 앱이 500을 내도 사람이 직접 들어가 보기 전에는 모른다.
- 로드맵 Phase 8은 CloudWatch 연동을, Phase 10은 운영 고도화를 둔다.

이 결정은 **무엇을** CloudWatch로 보내고, **어떤 상황에** 누구에게 알릴지를 정한다. 앱 코드와 Frozen 계약은 바꾸지 않는다.

현재 확인한 사실은 다음과 같다(2026-12-04).

- 앱은 Spring Boot 구조화 로그(`logstash` JSON)를 stdout에 쓴다. 필드는 `level`, `traceId`, `message` 등이다.
- 요청마다 `RequestTraceFilter`가 남기는 줄에는 `httpMethod`, `httpStatus`, `durationMs`만 있다. **경로, 쿼리, header, 본문은 없다.**
- 예상하지 못한 오류는 `ApiErrors.fallback`이 `ERROR`로 stack trace와 함께 남긴다.
- image의 `HEALTHCHECK`가 20초마다 readiness를 호출하므로, 앱이 살아 있으면 요청 줄이 계속 생긴다.
- Docker 문서:
  - `awslogs` driver는 Docker daemon이 EC2 instance profile 자격 증명으로 보낸다.
  - 필요한 권한은 `logs:CreateLogStream`, `logs:PutLogEvents`다. `CreateLogGroup`은 `awslogs-create-group`을 켤 때만 필요하다.
  - 원격 driver를 쓰면 Docker가 dual logging으로 local cache(기본 20MB × 5)를 유지하므로 `docker logs`가 계속 동작한다.
  - 다만 network 문제가 있는 동안에는 cache 기록을 건너뛸 수 있다.
- AWS 문서:
  - CloudWatch 무료 범위는 Logs 5GB, 표준 알람 10개다.
  - EC2 자동 복구(`StatusCheckFailed_System` + recover action)는 t3를 지원한다. 인스턴스 ID, IP, EBS가 유지된다.
  - `StatusCheckFailed_Instance`에는 reboot action을 권한다.

## Decision

### 보낼 로그: `app` container만

| container | CloudWatch로 보냄 | 이유 |
|---|---|---|
| `app` | **예** | 요청·오류 로그. 비밀값과 경로를 남기지 않도록 이미 만들어져 있다 |
| `db` (PostgreSQL) | 아니오 | 오류 로그에 SQL 문장과 값(이메일 등)이 들어갈 수 있다 |
| `migrate` | 아니오 | 운영자가 실행하면서 화면으로 본다 |
| host Nginx access log | 아니오 | 사용자 IP와 경로가 들어간다(개인정보) |

### 보내는 방법: compose overlay + Docker `awslogs` driver

`infra/production/compose.cloudwatch.yml` overlay가 `app`의 logging만 바꾼다. 서버의 `release.env`가 `COMPOSE_FILE`에 이 파일을 더한다.
base compose와 CI smoke는 그대로 `json-file`을 쓴다.

```yaml
services:
  app:
    logging:
      driver: awslogs
      options:
        awslogs-region: ${AWS_REGION:?}
        awslogs-group: /dormfix/prod/app
        awslogs-stream: app
        mode: non-blocking
        max-buffer-size: 4m
```

- **`mode: non-blocking`이 핵심이다.** Docker 기본값인 blocking에서는 CloudWatch에 닿지 못하면 앱의 stdout 쓰기가 멈추고, 결국 요청 처리도
  멈춘다. non-blocking은 메모리 buffer(4MB)가 차면 **로그를 버리고 앱은 계속 돈다**. 로그보다 서비스가 우선이다.
- log group은 사용자가 미리 만들고 **보관 기간을 14일**로 정한다. driver에는 group 생성 권한을 주지 않는다. 그래서 보관 기간 없는 group이
  실수로 생기는 일이 없다.
- 서버에서 `docker compose logs app`은 dual logging cache로 계속 동작한다.

### 권한

EC2 역할에 정책 하나를 더한다.

```json
{
  "Effect": "Allow",
  "Action": ["logs:CreateLogStream", "logs:PutLogEvents"],
  "Resource": "arn:aws:logs:ap-northeast-2:ACCOUNT_ID:log-group:/dormfix/prod/app:*"
}
```

읽기, 삭제, group 생성, 보관 기간 변경 권한은 주지 않는다.

### 알람: 이메일 하나, 알람 네 개

알림은 SNS topic `dormfix-alerts`에 사용자 이메일 하나를 구독해서 받는다. 알람은 모두 사용자가 콘솔에서 만든다.

| 알람 | 조건 | 동작 |
|---|---|---|
| `dormfix-ec2-system-check` | `StatusCheckFailed_System` ≥ 1, 1분 × 2회 | **자동 복구**(recover) + 이메일 |
| `dormfix-ec2-instance-check` | `StatusCheckFailed_Instance` ≥ 1, 1분 × 3회 | **재부팅**(reboot) + 이메일 |
| `dormfix-app-errors` | metric filter `{ $.level = "ERROR" }` 합계 ≥ 1, 5분 | 이메일 |
| `dormfix-app-5xx` | metric filter `{ $.httpStatus >= 500 }` 합계 ≥ 3, 5분 | 이메일 |

- 복구와 재부팅의 평가 횟수를 다르게 둔 것은 AWS 문서의 권고다. 두 동작이 서로 경쟁하지 않게 한다.
- `dormfix-app-5xx`는 healthcheck의 readiness 503(DB 연결 끊김 등)도 잡는다. 앱은 떠 있지만 DB가 죽은 경우다. 기준을 3으로 둔 것은
  한 번 지나가는 오류마다 메일이 오지 않게 하기 위해서다.
- 두 로그 알람은 데이터가 없으면 정상(`notBreaching`)으로 본다. 사용자가 EC2를 자주 Stop하므로, 로그가 끊긴 것을 장애로 보면 Stop할
  때마다 메일이 온다.
- metric은 custom namespace `DormFix`에 둔다(`AppErrorCount`, `App5xxCount`).

### 저장소가 하는 일과 사용자가 하는 일

- 저장소: overlay, `release.env.example`의 `COMPOSE_FILE` 예시, 운영 가이드(`docs/operations/phase8-cloudwatch-guide.md`), 확인 명령.
- 검증:
  - 저장소 검사가 overlay를 필수 파일로 둔다.
  - compose `config`로 overlay가 `app`의 logging만 바꾸고 base와 smoke는 그대로인지 확인한다.
  - 운영에서는 배포 뒤 CloudWatch에 요청 줄이 들어오는지 본다.
  - 일부러 오류를 만들어 이메일이 오는지 확인하는 방법도 가이드에 둔다.
- 사용자(콘솔): SNS topic과 이메일 구독 확인, log group과 보관 기간, 역할 정책, metric filter 2개, 알람 4개.

## Alternatives

### 1. CloudWatch agent를 host에 설치한다

메모리·디스크 사용률 같은 host metric도 함께 모은다. 거부한 이유는 host에 agent와 설정 파일이 하나 더 생기고, 로그만 보내는 데에는
Docker driver로 충분하기 때문이다. 메모리·디스크 알람이 필요해지면 Phase 10에서 따로 다룬다.

### 2. 모든 container와 Nginx 로그를 보낸다

한곳에서 전부 볼 수 있다. 거부한 이유는 DB 오류 로그와 access log에 개인정보(이메일, IP, 경로)가 들어가기 때문이다. 이것들은 서버에만
두고, 짧은 보관 기간과 접근 통제를 따로 정하기 전에는 내보내지 않는다.

### 3. blocking mode(Docker 기본값)

로그를 잃지 않는다. 거부한 이유는 CloudWatch나 network 문제가 서비스 중단으로 번지기 때문이다.

### 4. 로그가 끊기면 알리는 "침묵" 알람

container가 죽은 경우를 잡는다. 거부한 이유는 사용자가 비용 때문에 EC2를 자주 Stop하므로 그때마다 거짓 알림이 오기 때문이다.
container만 죽은 경우는 systemd와 `restart: unless-stopped`가 먼저 되살리고, 되살아나지 못하면 healthcheck 503이 `dormfix-app-5xx`로
잡힌다. 외부 uptime 확인은 도메인을 정한 뒤 Phase 10에서 검토한다.

### 5. 앱이 AWS SDK로 직접 CloudWatch에 보낸다

앱이 전송을 통제한다. 거부한 이유는 앱 코드와 의존성이 늘고, stdout 로그라는 지금의 단순한 경계(12-factor)를 깨기 때문이다.

## Consequences

- 서버가 사라져도 최근 14일의 앱 로그가 남는다. 콘솔이나 Logs Insights에서 `traceId`로 요청 하나를 찾을 수 있다.
- 서버 하드웨어 장애는 자동 복구되고, 멈춘 OS는 자동 재부팅된다. 그리고 메일이 온다.
- CloudWatch 장애 중에는 앱 로그 일부를 잃을 수 있다(non-blocking). 서비스는 계속 돈다.
- 비용:
  - healthcheck 때문에 로그가 20초마다 한 줄씩 생긴다. 한 달에 수십 MB로 무료 5GB 안이다.
  - 알람 4개는 무료 10개 안이다.
- `ERROR` stack trace에는 예외 메시지가 담긴다. 앱 규칙상 비밀값은 로그에 쓰지 않지만, 예상하지 못한 예외 메시지에 입력값 일부가 섞일 수
  있다. 14일 보관과 IAM 접근 제한으로 범위를 줄인다. 로그 내용 점검은 Phase 10 보안 항목으로 남긴다.
- 서버에 남는 로그는 이제 dual logging cache다(기본 20MB × 5, 압축).
