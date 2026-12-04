# Phase 8-2 S3 첨부 저장소 연결 가이드 (직접 실행용)

Phase 7 서버(`docs/operations/phase7-ec2-guide.md`)에 실제 S3 첨부 저장소를 붙이는 순서다. AWS 리소스는 사용자가
직접 만든다. 앱 코드는 Phase 8-1의 S3 adapter(ADR-027 구현 기록)를 쓰며, 설정하기 전에는 첨부 경로가
`503 STORAGE_UNAVAILABLE`로 닫혀 있다. 2026-12-04 이 순서대로 실제 연결과 끝까지 확인을 마쳤다.

- 비용: S3 버킷·IAM 역할·정책은 사실상 0원이다(작은 파일 몇 개의 저장·요청 요금은 1센트 수준).
- 원칙: AWS access key를 만들거나 서버에 두지 않는다. 서버는 EC2 IAM 역할의 임시 자격 증명을 쓴다. 역할에는 삭제
  권한을 주지 않는다(앱은 object를 지우지 않는다, ADR-027).
- 표기: `BUCKET`은 실제 버킷 이름(예: `dormfix-attachments-phil-2026`), `SHA`는 배포할 commit.

## 1. S3 버킷 만들기 (콘솔, 서울 리전)

S3 → Create bucket: General purpose, 이름은 전 세계에서 유일한 소문자·숫자·하이픈, Object Ownership은 ACLs disabled,
**Block all public access는 체크 유지**, Versioning은 Disable, 기본 암호화는 SSE-S3.

## 2. CORS (브라우저에서 바로 올리기 위해)

버킷 → Permissions → Cross-origin resource sharing (CORS) → Edit:

```json
[
  {
    "AllowedOrigins": ["https://dormfix.duckdns.org"],
    "AllowedMethods": ["PUT", "GET"],
    "AllowedHeaders": ["Content-Type", "x-amz-tagging"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3000
  }
]
```

## 3. IAM 정책 `dormfix-attachments-access`

IAM → Policies → Create policy → JSON. **`BUCKET` 두 곳을 실제 버킷 이름으로 바꾼다.** `Resource`에 버킷 이름이
빠지면 presign은 되지만 업로드가 `AccessDenied`로 거부된다(실제로 겪음).

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "SeeWhetherObjectsExist",
      "Effect": "Allow",
      "Action": "s3:ListBucket",
      "Resource": "arn:aws:s3:::BUCKET"
    },
    {
      "Sid": "AttachmentObjects",
      "Effect": "Allow",
      "Action": ["s3:PutObject", "s3:PutObjectTagging", "s3:GetObject"],
      "Resource": "arn:aws:s3:::BUCKET/requests/*"
    }
  ]
}
```

`s3:ListBucket`이 없으면 S3는 없는 object를 404 대신 403으로 답하고, 앱은 그것을 저장소 장애(503)로 처리한다.
업로드 key는 `requests/{requestId}/attachments/{uploaderId}/{uuid}`이므로 `/requests/*`가 필요하다.
`s3:PutObjectTagging`은 업로드에 `pending` 태그를 붙이고 등록 때 `registered`로 바꾸는 데 필요하다(ADR-034). 없으면
태그가 붙은 업로드가 `AccessDenied`로 거부된다. 삭제 권한은 여전히 주지 않는다.

## 4. EC2 역할 `dormfix-ec2-role`과 서버 연결

IAM → Roles → Create role → AWS service / EC2 → 정책 `dormfix-attachments-access` → 이름 `dormfix-ec2-role`.
EC2 → Instances → 인스턴스 선택 → Actions → Security → Modify IAM role → `dormfix-ec2-role`.

## 5. 메타데이터 hop limit 2

인스턴스 → Actions → Instance settings → Modify instance metadata options: IMDSv2 Required 유지,
**HTTP PUT response hop limit을 2**로. 앱이 Docker 컨테이너 안에 있어 자격 증명 요청이 한 단계 더 거친다. 1이면 첨부
기능이 503으로 실패한다.

**확인 (서버):** 아래 명령이 역할 이름 `dormfix-ec2-role`만 출력한다(자격 증명 값은 출력하지 않는다).

```bash
TOKEN=$(curl -s -X PUT http://169.254.169.254/latest/api/token -H 'X-aws-ec2-metadata-token-ttl-seconds: 60') && curl -s -H "X-aws-ec2-metadata-token: $TOKEN" http://169.254.169.254/latest/meta-data/iam/security-credentials/; echo
```

## 6. 서버 전환 (Phase 7 가이드 14단계와 같은 배포 순서)

1. WSL에서 S3 adapter가 들어간 commit으로 두 image를 만들어 보낸다(Phase 7 가이드 8단계).
2. 서버에서 `/opt/dormfix`를 같은 commit으로 맞춘다(Phase 7 가이드 6단계).
3. 서버 root shell에서 tag를 바꾸고 storage 설정을 추가한다. AWS 키는 넣지 않는다. (Phase 8-3 이후에는 `app.env`에 추가하는 대신
   `/dormfix/prod/app/DORMFIX_ATTACHMENTS_STORAGE_TYPE` 같은 파라미터를 만든다. `phase8-ssm-guide.md` 참고.)

```bash
sed -i 's/OLD_SHA/SHA/g' /etc/dormfix/release.env
cat >> /etc/dormfix/app.env <<'EOF'
DORMFIX_ATTACHMENTS_STORAGE_TYPE=s3
DORMFIX_ATTACHMENTS_STORAGE_BUCKET=BUCKET
DORMFIX_ATTACHMENTS_STORAGE_REGION=ap-northeast-2
EOF
set -a; . /etc/dormfix/release.env; set +a
docker compose --profile migrate run --rm migrate info
docker compose --profile migrate run --rm migrate validate
docker compose --profile migrate run --rm migrate migrate
docker compose up -d --wait app
curl -fsS http://127.0.0.1:8080/actuator/health/readiness; echo
```

## 6b. 고아 object 정리 규칙 (ADR-034)

업로드만 하고 등록하지 않은 파일은 `upload-state=pending` 태그를 단 채 남는다. Bucket이 직접 지우게 한다.

버킷 → Management → Lifecycle rules → Create lifecycle rule:

- 이름 `expire-unregistered-uploads`
- Choose a rule scope: **Limit the scope of this rule using one or more filters**
  - Prefix `requests/`
  - Object tags: Key `upload-state`, Value `pending`
- Lifecycle rule actions: **Expire current versions of objects**만 체크, Days after object creation `1`

S3는 1일 뒤 다음 UTC 자정에 지우므로 실제 삭제는 업로드 후 24~48시간 사이다. 태그가 없거나 `registered`인
object(등록된 첨부, 이 규칙 전에 올린 파일)는 건드리지 않는다.

**순서:** 3단계 정책에 `s3:PutObjectTagging`을 넣고 2단계 CORS에 `x-amz-tagging`을 넣은 **뒤에** 이 기능이 들어간
image를 배포한다. 반대로 하면 그 사이의 업로드가 `AccessDenied`로 실패한다.

**확인:** 콘솔에서 규칙이 `Enabled`로 보인다(CloudShell이면 아래 명령). 다음 날 등록하지 않은 테스트 업로드가
사라졌는지 본다.

```bash
aws s3api get-bucket-lifecycle-configuration --bucket BUCKET
```

## 7. 끝까지 확인

확인에는 SUPER_ADMIN 계정이 필요하다. 역할을 주는 API는 없으므로 첫 관리자는 운영자가 DB에서 지정한다. WSL에서
가입한 뒤(비밀번호는 기억해 두고, 이미 있는 이메일이면 `409 DUPLICATE_EMAIL`로 거절되어 비밀번호가 바뀌지 않는다):

```bash
curl -s https://dormfix.duckdns.org/api/v1/auth/signup -H 'Content-Type: application/json' -d '{"name":"Ops Admin","email":"ops-admin@example.com","password":"CHOOSE_A_PASSWORD"}'; echo
```

서버 root shell에서(`release.env`를 불러온 상태):

```bash
docker compose exec -T db psql -U dormfix_admin -d dormfix -c "insert into user_roles(user_id, role) select id, 'SUPER_ADMIN' from app_user where email='ops-admin@example.com'; delete from user_roles where role='RESIDENT' and user_id=(select id from app_user where email='ops-admin@example.com');"
```

WSL 저장소 폴더에서(비밀번호는 실행 중에 입력, 화면에 보이지 않음):

```bash
BASE_URL=https://dormfix.duckdns.org ADMIN_EMAIL=ops-admin@example.com RESIDENT_EMAIL=tester@example.com bash scripts/attachment-e2e-check.sh
```

스크립트는 관리자로 테스트용 기숙사·방·카테고리를 만들고 입주자를 등록한다(이미 입주 중이면 그 방을 다시 쓴다).
입주자가 신고를 올리고, 다른 content type의 업로드가 S3에서 403으로 거부되는지 본 뒤, 정상 업로드 → 등록 → 다운로드
바이트 비교까지 확인한다. 토큰과 presigned URL은 출력하지 않는다. 실패하면 S3 에러 코드와 서명된 헤더 이름만 보여준다.

**확인:** `ATTACHMENT E2E CHECK PASSED`.

## 실제 연결에서 겪은 것 (2026-12-04)

| 겪은 일 | 원인 | 처리 |
|---|---|---|
| 정상 업로드도 403, S3 에러 `AccessDenied` | IAM 정책 `Resource`에 버킷 이름이 빠짐 | 정책을 실제 버킷 ARN으로 수정 |
| 관리자 로그인 `401 INVALID_CREDENTIALS` | 예시 비밀번호로 가입한 뒤 다른 비밀번호로 다시 가입을 시도(409로 거절되어 바뀌지 않음) | 처음 가입한 비밀번호로 로그인 |
| 다시 실행 시 입주 등록이 겹칠 수 있음 | 같은 입주자는 기간이 겹치는 거주를 가질 수 없음 | 스크립트가 현재 입주 중인 방을 다시 쓰게 수정 |

## 남은 일

- 고아 object 정리는 ADR-034(태그 + lifecycle, 6b단계)로 구현했다. 운영에는 정책·CORS·규칙을 바꾼 뒤 배포한다.
- 예시 비밀번호로 만든 실습 계정은 RDS 이전 때 정리하거나 새 계정으로 바꾼다.
