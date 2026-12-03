# ADR-034: 고아 첨부 object 정리 (upload 태그 + S3 lifecycle)

Status: Accepted - V1 authoritative decision

Date: 2026-12-04

2026-12-04 사람 승인으로 이 결정을 제안대로 수락했다. 업로드 `pending` 태그, insert 전 `registered` 태그 변경과 그
실패 시 `503`, bucket lifecycle 규칙, 실패한 insert 뒤 태그를 되돌리지 않는 것을 포함한다.

## Context

[ADR-027](ADR-027-attachment-contract.md)은 고아 object 정책을 다음과 같이 정했다.

- 올렸지만 등록하지 않은 object는 생성 24시간 뒤 삭제 대상이 된다.
- 삭제는 application이 아니라 storage 쪽 lifecycle 작업이 한다.
- 그 작업은 "bucket의 key와 `attachment.object_key`를 대조해" 등록되지 않은 것을 지운다.
- Application은 V1에서 object를 지우지 않는다.

Frozen API specification, permission matrix, ERD V13 note에도 같은 문장이 들어 있다. Phase 8-2a(2026-12-04)에서 운영
bucket `dormfix-attachments-phil-2026`을 연결했고, 이제 이 작업을 실제로 만들 차례다.

대조 방식을 실제로 만들려면 아래가 필요하다.

1. **실행할 곳:** EC2 cron이나 별도 job이 bucket 목록과 DB를 둘 다 읽어야 한다. 서버에는 DB 접속 정보가 있지만 job용
   계정과 스크립트, 스케줄, 실패 감시가 새로 생긴다.
2. **삭제 권한:** 그 job은 `s3:DeleteObject`가 있어야 한다. 지금 EC2 역할에는 삭제 권한이 없고, 이것이 Phase 8-2a의
   의도적인 설계였다. 같은 역할에 삭제를 주면 app도 지울 수 있게 된다. 역할을 나누면 자격 증명 관리가 하나 더 생긴다.
3. **경쟁 조건:** 목록을 읽은 뒤 삭제하기 전에 등록이 끝나는 object를 지우지 않으려면 생성 시각과 등록 시각을 함께
   따져야 한다.
4. **Phase 11 이후:** serverless로 가면 cron 자리가 바뀐다.

S3 lifecycle 규칙은 bucket이 직접 object를 만료시킨다. 서버도 삭제 권한도 필요 없다. 다만 lifecycle은 DB를 볼 수 없고,
prefix·태그·크기로만 대상을 고른다. 그래서 "등록 여부"를 object 자신에 표시해야 한다.

AWS 문서로 확인한 사실은 다음과 같다(2026-12-04).

- `PutObject`에 `x-amz-tagging`을 붙이려면 `s3:PutObject`와 함께 `s3:PutObjectTagging` 권한이 필요하다.
- 이미 있는 object의 태그를 바꾸는 `PutObjectTagging`에는 `s3:PutObjectTagging`만 필요하다.
- Lifecycle 만료일은 생성 시각에 일수를 더한 뒤 다음 UTC 자정으로 올린다. 태그 filter는 하루 한 번 평가하고,
  **실제로 지우는 시점에 현재 태그를 다시 확인한다.** 그때 태그가 바뀌어 있으면 지우지 않는다.

## Decision

### 업로드는 `pending` 태그를 달고 들어온다

Upload presign에 태그 `upload-state=pending`을 넣어 서명한다. Presign 응답의 `headers`에 `x-amz-tagging:
upload-state=pending`이 추가된다. Client는 이미 `headers`를 그대로 붙여 올리게 되어 있다(ADR-027). 이 header는
서명에 들어가므로, 빼거나 바꾸면 S3가 upload를 거부한다. 따라서 이 경로로 올라온 object는 모두 처음에 `pending`이다.

태그 값은 서버의 고정 상수다. 사용자 입력은 들어가지 않는다.

### 등록하면 `registered`로 바꾼다

등록은 ADR-027의 순서를 지키고, storage 조회와 한도 재검사 뒤에 한 단계를 더한다.

1. Read-only transaction에서 인가한다.
2. Transaction 밖에서 key 접두를 확인하고 storage에 object를 조회한 뒤, 보고된 값으로 한도를 다시 검사한다.
3. **Transaction 밖에서 object 태그를 `upload-state=registered`로 바꾼다.** 실패하면 `503 STORAGE_UNAVAILABLE`로
   답하고 row를 만들지 않는다.
4. 짧은 write transaction에서 상태를 다시 확인하고 row를 insert한다.

태그 변경은 insert **전에** 한다. 반대 순서에서 태그 변경이 실패하면 DB에는 등록됐는데 object는 `pending`으로 남는다.
그러면 lifecycle이 등록된 파일을 지워 깨진 첨부가 생긴다. 이 결정은 그 경우를 원천적으로 막는다.

태그 변경 뒤 insert가 실패하면(그 사이 request가 terminal이 됨, 개수 한도 경쟁, 이미 등록된 key) object는
`registered` 태그를 단 채 row 없이 남는다. 이 object는 자동으로 지워지지 않는다. 이것은 받아들인다(Consequences).

Port `AttachmentStorage`에 `markRegistered(objectKey)`를 추가한다. 기본 adapter(`UnavailableAttachmentStorage`)는 다른
호출처럼 실패하고, 테스트용 메모리 fake와 S3 adapter가 구현한다.

### Bucket lifecycle 규칙이 지운다

사용자가 운영 bucket에 lifecycle 규칙 하나를 만든다.

| 항목 | 값 |
|---|---|
| 이름 | `expire-unregistered-uploads` |
| 범위 | prefix `requests/` 그리고 태그 `upload-state=pending` |
| 동작 | 현재 버전 만료, 생성 후 1일 |

S3가 1일 뒤 다음 UTC 자정으로 올리므로 실제 삭제는 생성 후 24~48시간 사이에 일어나고, 늦어질 수도 있다. Frozen의
"생성 24시간 뒤 삭제 **대상**"과 맞는다. 등록은 upload 직후(URL 수명 10분)에 이어지므로 정상 흐름의 object는 그
전에 `registered`가 된다. 지우는 시점에도 S3가 태그를 다시 보므로, 하루 평가 이후 등록된 object도 지워지지 않는다.

Versioning은 꺼져 있으므로(Phase 8-2 가이드) 만료는 곧 삭제다.

### 안전한 쪽으로 실패한다

- 규칙은 `pending` 태그가 붙은 object만 지운다. 태그가 없는 object(이 결정 전에 등록된 첨부)나 `registered` object는
  절대 지우지 않는다.
- App 역할에는 여전히 삭제 권한이 없다. 정책에는 `s3:PutObjectTagging`만 추가한다(같은 `requests/*` 범위).
- 등록 때 태그 변경이 실패하면 등록 자체를 거절한다. 나중에 지워질 파일을 성공으로 등록하지 않는다.

### 운영 변경 (사용자가 직접)

1. IAM 정책 `dormfix-attachments-access`의 `requests/*` 문장에 `s3:PutObjectTagging`을 추가한다.
2. Bucket CORS의 `AllowedHeaders`에 `x-amz-tagging`을 추가한다(브라우저 upload에 필요).
3. 위 lifecycle 규칙을 만든다.
4. 이 기능이 들어간 image를 배포한다. 정책을 먼저 바꾸고 배포해야 한다. 반대 순서면 배포와 정책 변경 사이에 upload가
   `AccessDenied`로 실패한다.

`scripts/attachment-e2e-check.sh`는 presign이 준 `headers`를 모두 그대로 보내도록 고치고, upload 직후 `pending`,
등록 뒤 `registered`인지는 통합 테스트(LocalStack)로 검증한다. Lifecycle이 실제로 지우는 것은 LocalStack이 실행하지
않으므로, 운영에서 규칙 설정을 `aws s3api get-bucket-lifecycle-configuration`(또는 콘솔)으로 확인하고 다음 날 테스트
object가 사라졌는지 본다.

## Contract synchronization

승인되면 Frozen API specification과 permission matrix, ERD V13 note의 고아 정책 문장을 "bucket key와 등록 key의
대조" 대신 다음으로 바꾼다.

- 이 경로로 올라온 object는 `pending` 태그를 단다.
- 등록이 insert 전에 `registered`로 바꾼다.
- Storage lifecycle이 `pending`인 object를 생성 1일 뒤(24~48시간) 지운다.
- Application은 여전히 object를 지우지 않는다.
- 등록의 태그 변경 실패는 `503 STORAGE_UNAVAILABLE`이다.

ADR-027의 고아 정책 절에는 이 ADR로 대체되었다는 표시를 붙이고, open questions에 해결 기록을 남기며, frozen baseline
hash를 갱신한다. DTO와 경로는 바뀌지 않는다. Presign 응답의 `headers` 내용이 하나 늘 뿐이다. DB schema와 migration도
바뀌지 않는다.

## Alternatives

### 1. ADR-027 그대로: cron이 bucket 목록과 DB를 대조해 지운다

DB가 기준이라 판단이 정확하다. 거부한 이유는 삭제 권한을 가진 자격 증명, 서버의 job·스케줄·감시, 목록과 삭제 사이의
경쟁 처리가 모두 새로 필요하고, Phase 11에서 자리를 다시 옮겨야 하기 때문이다. 태그 방식은 같은 정책을 bucket 설정
하나와 권한 하나로 해낸다.

### 2. `pending/` prefix에 올리고 등록 때 `requests/`로 복사한다

태그 없이 prefix만으로 lifecycle을 걸 수 있다. 거부한 이유는 Frozen object key 형식(`requests/...`)과 presign 때 준
key가 등록 뒤 달라지고, 등록마다 복사로 저장량이 하루 동안 두 배가 되며, 원본을 바로 지우려면 결국 삭제 권한이 필요하기
때문이다.

### 3. 태그를 insert 뒤에 바꾼다

insert가 실패해도 `registered` object가 남지 않는다. 거부한 이유는 태그 변경이 실패하거나 그 직전에 프로세스가 죽으면
등록된 첨부가 `pending`으로 남아 하루 뒤 지워지기 때문이다. 사용자에게 성공으로 답한 파일을 잃는 쪽이 더 나쁘다.

### 4. insert가 실패하면 태그를 `pending`으로 되돌린다

남는 object가 줄어든다. 거부한 이유는 "이미 등록된 key" 실패에서 되돌리면 **정상 등록된 첨부**를 `pending`으로
만들어 지우게 되기 때문이다. 실패 원인을 정확히 가려 되돌리는 로직은 작은 이득에 비해 위험하다.

### 5. 정리하지 않는다

가장 단순하다. 거부한 이유는 ADR-008과 저장소 규칙이 명시적 정리 정책을 요구하고, presign은 인가된 사용자라면 누구나
반복해서 받을 수 있어 등록하지 않은 upload로 저장량을 늘릴 수 있기 때문이다.

## Consequences

- 서버에 정리 job이 없고 app 역할에 삭제 권한도 없다. 정리는 bucket 설정으로 존재하므로 Phase 8-6 Terraform에서 코드로
  옮길 수 있고, serverless 전환에도 그대로 남는다.
- 등록에 S3 호출이 하나 늘어난다(`PutObjectTagging`). 등록은 드문 작업이라 지연은 무시할 수준이다.
- 태그 변경 뒤 insert가 실패한 드문 경우의 object는 `registered` 태그로 남아 지워지지 않는다. 그 수는 실패한 등록
  수로 제한된다. 필요해지면 나중에 읽기 전용 대조 보고서로 찾을 수 있다.
- 이 결정 전에 올라온 object에는 태그가 없어 규칙이 건드리지 않는다. 운영의 E2E 첨부 1건이 여기에 해당한다.
- Presign을 받은 client가 다른 경로로 태그 없는 object를 만들 방법은 없다. 서명된 header가 태그를 강제하고, app 역할
  말고는 쓰기 권한을 가진 주체가 없다.
