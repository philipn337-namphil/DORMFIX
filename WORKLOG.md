# DormFix 작업 로그

## 2026-12-05 - ADR-036 운영 적용 완료 (Phase 8-4)

- 사용자가 `docs/operations/phase8-cloudwatch-guide.md`대로 진행했다.
  - SNS topic `dormfix-alerts`와 이메일 구독, log group `/dormfix/prod/app`(14일), 역할 정책 `dormfix-cloudwatch-logs`
  - 서버 `/opt/dormfix`를 `a39ad81`로 맞추고 `release.env`의 `COMPOSE_FILE`에 overlay를 더했다.
  - metric filter 2개(`app-errors`, `app-5xx`), 알람 4개. EC2 알람 두 개는 콘솔에서, 앱 알람 두 개는 CloudShell `put-metric-alarm`으로 만들었다.
- 확인:
  - SSH로 `docker inspect`가 `awslogs`, container healthy, readiness `UP`
  - 콘솔 stream `app`에 healthcheck 요청 줄이 들어온다.
  - CloudShell `set-alarm-state`로 `dormfix-app-errors`를 ALARM으로 바꾸자 메일이 왔다.
- 겪은 것:
  - 4단계에서 `SHA` 자리 표시를 그대로 실행해 fetch가 실패했고, overlay 파일이 없었다. SSH로 진단하고 실제 SHA로 다시 실행했다.
  - EC2 action이 표 맨 오른쪽 열에만 있어 놓치기 쉬웠다. 표 아래에 따로 적었다(`fe148ee`).
  - DormFix custom metric은 일치하는 로그가 생기기 전에는 Select metric 목록에 없다. metric filter의 Create alarm이나
    CloudShell 명령으로 만드는 방법을 가이드에 추가했다(`c349d1d`).
- 남은 일:
  - 병합된 브랜치 `feature/cloudwatch-observability`(로컬·원격)와 로컬 `docs/graph-refresh-47` 삭제는 사용자 허락을 받은 뒤 한다.
  - 다음은 Phase 8-5 VPC/RDS다. 월 약 $20이고 크레딧은 약 $60이므로, ADR에서 비용과 사용 기간을 먼저 정한다.
- 주의: EC2 알람 두 개의 EC2 action 개수(복구·재부팅)는 사용자 화면에서만 확인했고, describe-alarms 표 결과는 받지 못했다.

## 2026-12-04 - Phase 8-4 CloudWatch 로그와 알람 (ADR-036, TDD)

- 병합된 브랜치 6개를 사용자 허락을 받고 지웠다. 원격 `chore/dockerhub-publish`는 이 세션이 만든 브랜치가 아니라서 그대로 두었다.
- ADR-036을 제안했고 사용자가 "제안대로 승인"했다.
  - 코드 확인: 요청 로그에는 메서드·상태·소요 시간만 있고 경로·쿼리·header는 없다. ERROR는 `ApiErrors.fallback`만 남기며, healthcheck가 20초마다 요청 줄을 만든다.
  - Docker·AWS 문서 확인:
    - `awslogs`는 daemon이 instance profile을 쓰고, `CreateLogStream`·`PutLogEvents`만 필요하다.
    - dual logging으로 `docker logs`가 계속 동작한다.
    - t3는 자동 복구를 지원하며, recover는 system check, reboot는 instance check에 쓴다.
- **Red → Green:** `scripts/test_check_repository.py`에 overlay 규칙 테스트 3개를 먼저 썼다(실패 3).
  - `mode: non-blocking` 필수, `app`만 설정, `awslogs-create-group` 금지
  - 이어서 `check_repository.py`에 규칙을 구현하고, overlay를 REQUIRED에 추가했다.
- `infra/production/compose.cloudwatch.yml`을 추가했다(`logging: !override`, region은 `${AWS_REGION:?}`).
  `release.env.example`의 `COMPOSE_FILE`에 overlay를 더했다.
- compose config 확인:
  - 세 파일을 합치면 `app`만 awslogs(non-blocking, 4m)이고 `db`는 json-file이다.
  - `AWS_REGION`이 없으면 config가 실패한다.
  - smoke stack의 `app`은 여전히 json-file이다.
  - 로컬에는 `/run/dormfix/*.env`가 없으므로 `--no-env-resolution`으로 확인했다.
- 문서: ADR-036(Accepted), ADR index, `docs/operations/phase8-cloudwatch-guide.md`(SNS → log group → 정책 → 서버 → 로그 확인 → metric filter 2 → 알람 4 →
  CloudShell `set-alarm-state` 메일 시험), roadmap, infra README, PROJECT_CONTEXT.
- 남은 일 (운영, 사용자): 가이드 1~8단계. 앱 image는 그대로이고 `/opt/dormfix`와 `release.env`의 `COMPOSE_FILE`만 바꾼다.
- 주의:
  - 실제 awslogs 전송은 로컬에서 검증할 수 없다(daemon에 AWS 자격 증명이 없다). 운영 4·5단계에서 확인한다.
  - EC2 알람은 `set-alarm-state`로 시험하지 않는다. 복구·재부팅이 실제로 실행될 수 있다.

## 2026-12-04 - ADR-035 운영 전환 완료 (Phase 8-3)

- 사용자가 `docs/operations/phase8-ssm-guide.md`대로 진행했다.
  - 역할에 `dormfix-ssm-read`(GetParametersByPath)와 임시 `dormfix-ssm-import-temp`를 붙였다.
  - `/opt/dormfix`를 `774b264`로 맞추고 `release.env`에 `AWS_REGION`·`DORMFIX_SSM_GROUPS`를 넣었다.
  - import → fetch → 비교를 마치고 임시 권한을 지웠다.
  - systemd unit을 교체하고 재기동한 뒤 재부팅했다.
- 확인:
  - 재부팅 뒤 `ExecStartPre fetch-env.sh status=0/SUCCESS`, `/run/dormfix/{app,migrate,db}.env`가 `-rw-------`, readiness `UP`
  - WSL에서 `attachment-e2e-check.sh`가 `ATTACHMENT E2E CHECK PASSED`(로그인·DB·S3 모두 SSM 값으로 동작, 신고 #6·첨부 #4)
- E2E 통과 뒤 `/etc/dormfix/{app,migrate,db}.env`와 `jwt.pem`을 `shred -u`로 지웠다. `/etc/dormfix`에는 `release.env`만 남았다.
- 겪은 것:
  - IAM 정책 JSON에 `ACCOUNT_ID`를 그대로 넣어 `Invalid ARN Account`가 났다. 12자리 계정 ID로 바꿔 해결했다.
  - 가이드의 `SHA` 자리 표시를 그대로 실행해 `couldn't find remote ref SHA`가 났다. `release.env` 추가 줄은 이때 이미 실행되었다.
  - 7단계를 `ubuntu` 사용자로 먼저 실행해 Permission denied가 났다. 아무것도 지워지지 않았고, E2E 뒤 root로 다시 실행했다.
- 다음: Phase 8-4 CloudWatch(ADR-036 제안부터). 병합된 브랜치 정리는 허락을 받은 뒤 한다.

## 2026-12-04 - Dependabot PR 정리 (#44 병합, #45 닫음)

- PR #46(ADR-035) 병합 후 브랜치 그림을 갱신했다(`c3ce3d8`).
- #44 Gradle wrapper 9.9.2 → 9.9.3:
  - CI 실패 원인은 `check_repository.py`가 배포판 checksum과 버전을 9.9.2로 고정해 둔 것이었다(의도된 검토 장치).
  - 새 checksum을 Gradle publisher endpoint 값과 대조했다(`4f2135b7…`, wrapper JAR은 9.9.2와 같음). 기준값, README, 로컬 개발 문서,
    ADR-001 갱신 기록을 PR 브랜치에 추가했다(`ddf79fb`). 사용자가 병합했다.
- #45 `flyway/flyway` 11.7.2 → 13.13.0은 닫았다. ADR-032는 migration CLI를 앱의 flyway-core(Spring Boot 관리, 11.7.2)와 맞추게 한다.
  CI는 빈 DB만 검증한다. `.github/dependabot.yml`의 docker ecosystem에서 `flyway/flyway`를 무시하게 했다. flyway-core와 함께 의도적으로 올린다.
- 남은 일: ADR-035 운영 전환(`docs/operations/phase8-ssm-guide.md`, SHA는 이 기록 이후의 main을 써도 되고 `c3ce3d8`도 된다), 그 뒤 8-4 CloudWatch.

## 2026-12-04 - Phase 8-3 SSM Parameter Store 비밀값 (ADR-035, TDD)

- ADR-035를 제안했고 사용자가 "제안대로 승인"했다. 결정 내용:
  - Parameter Store `/dormfix/prod/<group>/<ENV_KEY>`에 둔다.
  - 기동 직전에 host가 고정 digest AWS CLI container로 받아 `/run/dormfix`(tmpfs)에 쓴다.
  - 받지 못하면 기동하지 않는다(fail-closed). 역할은 읽기만 한다.
  - Secrets Manager(유료)와 Spring 직접 읽기(Flyway·Postgres를 못 다룸)는 거부했다.
- AWS 문서로 확인한 사실:
  - Standard 파라미터는 무료이고, SecureString 값은 4096 bytes까지다.
  - `aws/ssm` 키는 계정 주체에게 Decrypt를 허용하므로 `kms:Decrypt`는 필요 없다.
  - `GetParametersByPath`는 요청 path로 권한을 검사한다.
- **Red → Green(1):** `scripts/test_ssm_render_env.py`의 9개 테스트를 먼저 썼고, 빈 stub에서 실패 17·오류 3을 확인했다.
  `infra/production/ssm/render_env.py`를 구현했다.
  - 키는 `^[A-Z][A-Z0-9_]*$`, prefix 밖이나 중첩 이름은 거부한다.
  - 값은 공백·따옴표·`$`·`\`·backtick·빈 값을 거부한다(compose가 바꿀 수 있는 값).
  - group별 필수 키가 있고, 0600으로 원자적으로 쓰며, 실패하면 기존 파일을 유지한다. 오류에는 키 이름만 나온다.
- **Red → Green(2):** 값을 손으로 옮기면 화면과 clipboard를 거친다. 그래서 import 모드 테스트 4개를 추가했고(오류 7건 확인), 구현했다.
  - `parameters_from_env`와 `--from-env/--json-dir`: 비밀 키는 SecureString, 0600 JSON
  - `import-env.sh`: 모든 group을 검증한 뒤 보낸다. 덮어쓰지 않는다. 값은 마운트한 파일로 보내 명령줄에 나오지 않는다.
- 배선:
  - compose `env_file` → `/run/dormfix/*.env`, systemd `ExecStartPre=/bin/bash .../fetch-env.sh`
  - `release.env.example`에 `AWS_REGION`·`DORMFIX_SSM_GROUPS`(따옴표 필수: `set -a; .`로 읽을 때 공백 때문에)
  - env example 세 개에 키 목록 용도 표시, guard REQUIRED에 ssm 스크립트 3개 추가
- **운영 profile smoke 확장:** seed 파일 → `import-env.sh` → LocalStack SSM → 재import 거부 → 빈 path fetch 실패 → `fetch-env.sh` → mode 600 →
  seed와 같은 파일 → 그 파일로 migration·앱 기동. 처음 시도에서 `--cli-input-json file:///dev/stdin`이 container 안에서 읽히지 않아
  마운트한 파일 방식으로 바꿨다.
- 문서:
  - ADR-035(Accepted, import 구현 기록 포함), ADR index
  - `docs/operations/phase8-ssm-guide.md`(7단계: 권한 → infra 갱신 → import·fetch·비교 → 임시 권한 삭제 → systemd·재부팅 → E2E → 평문 파일 shred)
  - Phase 7 가이드 14단계 주석, S3 가이드 6단계 주석, infra AGENTS/README, roadmap, PROJECT_CONTEXT
- 검증:
  - `check_repository.py`와 script 테스트 31개
  - production compose `config`
  - `./gradlew check bootJar`, `./gradlew integrationTest`(368 tests, 실패 0)
  - `scripts/prod-profile-smoke.sh`(SSM 단계 포함) 통과
- 남은 일 (운영, 사용자): `phase8-ssm-guide.md`대로 전환한다. 앱 image는 그대로(`f4850e6`)이고 `/opt/dormfix`만 병합 commit으로 맞춘다.
  7단계 shred는 E2E가 통과한 뒤에만 한다.
- 주의:
  - container 환경 변수는 여전히 Docker 메타데이터에 남는다(ADR Consequences).
  - SSH 22번은 접속하는 곳의 IP가 바뀌면 보안 그룹을 다시 고쳐야 한다.

## 2026-12-04 - ADR-034 운영 적용 완료

- 콘솔 설정(IAM `s3:PutObjectTagging`, CORS `x-amz-tagging`, lifecycle `expire-unregistered-uploads`)은 사용자가 이전에 끝내 두었다.
  사용자가 EC2를 Start했다.
- 첫 image 전송은 SSH 22번 timeout으로 실패했다. HTTPS는 응답했다. 원인은 접속 네트워크가 바뀌어 보안 그룹 SSH 규칙의 IP가
  맞지 않은 것이다. 사용자가 Source를 My IP로 다시 저장한 뒤 성공했다. **다른 곳에서 접속하면 매번 이 단계가 필요하다.**
- `f4850e6` image 2개를 전송하고 `release.env` tag를 `558b1f1`에서 바꿨다. `migrate validate`/`migrate`(새 migration 없음, v14 유지)
  → 앱 재기동 → readiness `UP`. 이 단계는 사용자가 서버 root shell에서 실행했다.
- `scripts/attachment-e2e-check.sh`(worktree에서 실행): `ATTACHMENT E2E CHECK PASSED`. presign header에 `x-amz-tagging`이 포함된다.
- 원본 checkout `~/projects/DORMFIX`는 PR #23 시점의 `main` 브랜치에 머물러 있다. 최신 작업은 worktree에서 한다. 정리는 나중에 한다.
- 남은 확인: 다음 날 등록하지 않은 업로드가 lifecycle로 사라졌는지 확인한다. 이번 E2E의 다른 content type 업로드는 S3가 거부해 object가 없으므로,
  필요하면 presign만 받고 등록하지 않은 테스트 업로드를 하나 만든다.

## 2026-12-04 - 인수인계: ADR-034 운영 적용 대기

- PR #43(ADR-034 고아 첨부 정리)이 병합되었다. 브랜치 그림을 갱신해 main(`f4850e6`)에 반영했다. 병합된 브랜치는 사용자 허락을 받고 지웠다.
- 배포용 image `dormfix-app:f4850e6`·`dormfix-migrations:f4850e6`을 WSL 로컬 Docker에 빌드해 두었다. `558b1f1` 이후 `infra/`,
  설정, migration 변경은 없으므로 앱 image만 바꾸면 된다.
- 첫 `docker save | ssh` 전송이 `Connection timed out`으로 실패했다. HTTPS도 응답하지 않았다. 원인은 EC2가 Stop 상태였기 때문이다.
  사용자가 오늘은 다시 Start하지 않기로 했다.
- **다음에 이어서 할 순서:**
  1. AWS 콘솔에서 IAM 정책에 `s3:PutObjectTagging`, CORS에 `x-amz-tagging`, lifecycle 규칙 `expire-unregistered-uploads`를 넣는다.
     자세한 내용은 `docs/operations/phase8-s3-guide.md` 3·2·6b단계다. **배포보다 먼저 해야 한다.**
  2. EC2를 Start하고 `curl https://dormfix.duckdns.org/actuator/health/readiness`가 403인지 확인한다.
  3. image를 전송하고(가이드 Phase 7 8단계), `release.env`의 `558b1f1`을 `f4850e6`으로 바꾼다. 그다음 `migrate validate`, 앱 재기동,
     readiness 순서로 확인한다.
  4. `scripts/attachment-e2e-check.sh`를 다시 실행한다. presign header 목록에 `x-amz-tagging`이 있는지 보고, PASSED인지 확인한다.
  5. 다음 날 lifecycle 규칙이 Enabled인지, 등록하지 않은 업로드가 사라졌는지 확인한다.
- 이후 Phase 8 순서는 8-3 SSM Parameter Store → 8-4 CloudWatch → 8-5 VPC·RDS(크레딧 약 $60, 짧게 사용) → 8-6 Terraform이다.

## 2026-12-04 - Phase 8-2b 고아 첨부 object 정리 (ADR-034, TDD)

- ADR-034를 제안했고 사용자가 "제안대로 승인"했다. ADR-027의 "bucket key와 DB 대조 cron" 방식을 대체한다. 그 방식에는 삭제 권한,
  서버 job, 경쟁 조건 처리가 필요했다. AWS 문서로 확인한 사실: 태그를 붙인 PutObject에는 `s3:PutObjectTagging`도 필요하다.
  Lifecycle은 실행 시점에 태그를 다시 확인한다. 만료일은 생성 + 일수를 다음 UTC 자정으로 올린 값이다.
- 결정: presign이 `upload-state=pending` 태그를 서명한다(`headers`에 `x-amz-tagging`). 등록은 S3 조회와 한도 재검사 뒤, insert 전에
  `registered`로 재태그한다. 실패하면 503이고 row를 만들지 않는다. insert가 실패해도 태그를 되돌리지 않는다(이미 등록된 key를 되돌리면
  정상 첨부가 지워진다). Bucket lifecycle 규칙이 pending을 생성 1일 뒤 지운다.
- 문서: ADR-034(Accepted), ADR-027 대체 표시, ADR index, open questions, Frozen API·permission matrix·ERD V13 note의 고아 정책 문장,
  baseline hash. DTO·경로·schema는 바뀌지 않았다.
- **Red:** 아래 테스트를 먼저 썼다. port 메서드를 빈 stub으로 둔 상태에서 5건이 실패했다.
  - S3 LocalStack 3건: 업로드가 pending으로 들어오고 등록 후 registered가 되는지, 태그 header를 빼면 403인지, 없는 bucket의 재태그가 503인지
  - 통합 테스트: 등록 후 registered, presign 응답 header, 재태그 실패 시 503·row 없음·pending 유지, 한도 위반 등록은 pending 유지
- **Green:** port `AttachmentStorage.markRegistered`를 추가했다. `S3AttachmentStorage`는 PutObject에 tagging을 넣고 `putObjectTagging`을
  쓰며, SDK 오류는 503이다. `UnavailableAttachmentStorage`는 실패하고, `AttachmentService.register`는 insert 전에 호출한다.
  테스트 fake는 upload state를 추적한다. S3 테스트 helper는 presign이 준 header를 모두 보낸다.
- 운영 도구: `scripts/attachment-e2e-check.sh`가 presign `headers`를 모두 그대로 보낸다(이전에는 Content-Type만 보냈다).
  `docs/operations/phase8-s3-guide.md`를 갱신했다: 정책에 `s3:PutObjectTagging`, CORS에 `x-amz-tagging`, 6b단계 lifecycle 규칙과 적용 순서.
- 검증: `check_repository.py`와 guard 테스트 18개, `./gradlew check bootJar`, `./gradlew integrationTest`
  (unit + integration 368 tests, 실패 0), `scripts/prod-profile-smoke.sh` 통과.
- 남은 일 (운영, 사용자): ① IAM 정책에 `s3:PutObjectTagging` ② CORS에 `x-amz-tagging` ③ lifecycle 규칙 `expire-unregistered-uploads`
  ④ 이 commit image 배포 ⑤ E2E 재실행 ⑥ 다음 날 미등록 업로드 삭제 확인. **①②보다 먼저 배포하면 업로드가 AccessDenied로 실패한다.**
- 주의: 운영 서버는 아직 이 코드를 쓰지 않는다. 태그가 없는 기존 첨부(#1)는 규칙의 대상이 아니다.

## 2026-12-04 - Phase 8-2a 운영 서버 S3 연결

- 사용자가 직접 S3 버킷(`dormfix-attachments-phil-2026`, 서울, 퍼블릭 차단, SSE-S3, CORS는 `https://dormfix.duckdns.org`의 PUT·GET),
  IAM 정책 `dormfix-attachments-access`(bucket `s3:ListBucket`, `requests/*`의 `s3:PutObject`·`s3:GetObject`, 삭제 없음),
  EC2 역할 `dormfix-ec2-role`을 만들고 인스턴스에 붙였으며, 메타데이터 hop limit을 2로 바꿨다.
- 서버를 commit `558b1f1`(S3 adapter 포함)로 갱신하고 `app.env`에 storage 설정(type·bucket·region, AWS 키 없음)을 추가해
  migrate 순서대로 재배포했다.
- 끝까지 확인용 `scripts/attachment-e2e-check.sh`를 추가했다. 공개 API만으로 관리자가 테스트 구조·입주를 만들고, 입주자가 신고 →
  다른 content type 업로드 403 확인 → presigned 업로드 → 등록(S3가 본 크기) → 다운로드 바이트 비교까지 한다. 토큰·URL은 출력하지 않고,
  실패 시 S3 에러 코드와 서명된 헤더 이름만 보여준다. 같은 입주자로 다시 실행할 수 있게 현재 방을 재사용한다.
- 겪은 문제: 첫 실행에서 정상 업로드도 403. 진단을 추가해 S3 에러가 `AccessDenied`(서명 문제 아님, 역할 임시 자격 증명 사용 중)임을 확인했고,
  원인은 IAM 정책 `Resource`에 버킷 이름이 빠진 것이었다. 관리자 로그인 401은 처음 가입한 예시 비밀번호와 다른 값을 입력한 것.
- 결과: `ATTACHMENT E2E CHECK PASSED`(운영). 첫 SUPER_ADMIN(`ops-admin@example.com`)은 DB에서 운영자가 지정했다.
- 문서: `docs/operations/phase8-s3-guide.md`(단계, 정책 JSON, hop limit, 확인 명령, 겪은 문제 표), roadmap·README·PROJECT_CONTEXT 갱신.
- 남은 일: ADR-034 고아 object 정리(태그 + S3 lifecycle 방식 제안 예정). 예시 비밀번호 실습 계정은 정리 대상. 운영 DB에 E2E 테스트 데이터
  (기숙사 `E2E ...`, 신고 #1~#3, 첨부 #1)가 남아 있다.

## 2026-12-03 - Phase 8-1 S3 첨부 저장소 adapter (TDD)

- Phase 8 비용 검토: 남은 크레딧 약 $60. RDS(db.t4g.micro 약 $18~22/월)를 EC2와 함께 상시 켜면 한 달 남짓이라, 무료·저비용
  작업(8-1 S3 adapter 코드 → 8-2 bucket·IAM role → 8-3 SSM → 8-4 CloudWatch)을 먼저 하고 RDS(8-5)는 마지막에 짧게 쓰기로 했다.
- ADR-027·ADR-008 범위 안의 구현이라 새 ADR 없이 진행했고, ADR-027에 구현 기록을 덧붙였다. 고아 object 정리 작업은 실제 bucket이
  생기는 8-2에서 운영 작업으로 한다.
- 테스트용 S3: MinIO 공식 이미지는 더 이상 pull되지 않아 LocalStack 4(인증 토큰 없이 S3 동작)를 쓰고, 서명 검증을 켰다
  (`S3_SKIP_SIGNATURE_VALIDATION=0`).
- **Red:** `S3AttachmentStorageIntegrationTest`(6)와 `AttachmentStorageConfigurationTest`(4)를 먼저 써서 컴파일 실패를 확인.
- **Green:** `S3AttachmentStorage`(PUT presign에 Content-Type·Content-Length 서명, HEAD로 실제 크기·형식, 404는 bucket 존재를
  확인해 없는 object와 store 장애를 구분, 모든 SDK 오류는 503, download는 RFC 6266 `Content-Disposition`으로 한글 파일명 유지),
  `AttachmentStorageProperties`(`type` unavailable|s3, bucket, region, endpoint, pathStyle), `AttachmentConfiguration`이 type으로
  adapter 선택(s3인데 bucket·region이 없거나 type을 모르면 기동 실패). AWS SDK v2 BOM 2.59.16(`s3`), `testcontainers:localstack`.
  테스트 중 `withServices("s3")`를 이 Testcontainers 버전의 `Service.S3`로 고쳤다(테스트 코드 문제).
- 확인한 계약: presign과 다른 Content-Type이나 크기로 올리면 S3가 403으로 거부, 올리지 않은 key는 빈 결과, 없는 bucket은 503.
- 문서: Frozen API·permission matrix의 storage 문장(이제 S3 adapter 존재, 설정 전에는 fail-closed)과 baseline hash, ADR-027 구현 기록,
  roadmap, README 첨부 행, `infra/production/app.env.example`에 storage 설정 예시(주석, AWS 키 금지).
- 검증: `check_repository.py`·guard 테스트 18개, `./gradlew check bootJar`(unit 33 suites / 161 tests), `./gradlew integrationTest`
  (30 suites / 203 tests), `scripts/prod-profile-smoke.sh` 통과, `git diff --check` 통과.
- 남은 일: 8-2(사용자가 S3 bucket·EC2 instance role 생성, 고아 정리 작업, 서버 설정 전환).

## 2026-12-02 - Phase 7 EC2 배포 완료

- 사용자가 `docs/operations/phase7-ec2-guide.md`대로 AWS 리소스를 직접 만들고 배포했다. Claude는 단계별 안내, 문제 해결,
  로컬 image 빌드만 했다.
- 배포 결과:
  - 계정: 루트·작업용 IAM 사용자 모두 MFA 2개(휴대폰 인증 앱 + 노트북 패스키), 월 $10 예산 알람, 서울 리전.
  - 서버: EC2 `t3.small`, Ubuntu 26.04 LTS, 기본 VPC(없어서 Create default VPC), 보안 그룹 22(내 IP)·80·443,
    Elastic IP, swap 2GB, Docker 29.10 / Compose v5.8, Nginx 1.28, certbot.
  - 도메인: `dormfix.duckdns.org` → Elastic IP. Let's Encrypt webroot 발급, `certbot renew --dry-run` 성공, 갱신 시 Nginx reload hook.
  - 앱: commit `10cd00e`의 `dormfix-app`·`dormfix-migrations` image를 로컬에서 빌드해 `docker save | ssh | docker load`로 전달.
    role bootstrap → `migrate info/validate/migrate`(v14) → 앱 healthy, readiness UP.
  - 확인: 외부에서 `/api/v1/me` 401·health 403, `/`는 401 표준 body(화면 없음), 회원가입 → 로그인 → `/me` 성공(첫 사용자 id 1),
    systemd 등록 후 재부팅해도 db·app 자동 healthy, `pg_dump` 백업 생성과 매일 03:15 UTC cron.
- 배포 중 찾은 저장소 문제: `core.fileMode=false` 때문에 `backup.sh`와 `prod-profile-smoke.sh`의 실행 권한이 git에 기록되지 않아
  서버에서 `backup.sh`가 Permission denied. `git update-index --chmod=+x`로 수정했고, 가이드의 cron은 `/bin/bash`로 실행하게 바꿨다.
- 가이드 보완: Ubuntu 26.04 검증, 두 터미널 구분, 키 파일 위치·권한, 기본 VPC 생성, User data 비우는 이유, DuckDNS 반영 시간과 사설 IP,
  swap 재실행 메시지, `sudo git`·`sudo grep`, image tag 지정 명령, certbot 이메일, `/`의 401, 재부팅 직후 상태, nano 크론 입력,
  "실제 배포에서 겪은 것" 표.
- 저장소 공개 여부: 잠시 private로 바꿨다가, 서버에서 바로 clone하는 편의를 고려해 사용자 결정으로 public을 유지했다(2026-12-02).
  private로 바꿀 때를 대비해 가이드 6·14단계에 노트북에서 `git archive ... infra | ssh ... tar -x`로 보내는 방법을 남겼다
  (서버에 GitHub 자격 증명을 두지 않는 방법).
- 남은 일: Phase 8(RDS·S3·IAM·CloudWatch, VPC 직접 설계). 쉬는 동안은 인스턴스 Stop(EBS·Elastic IP 요금은 계속). 프론트를 같은
  서버에 올릴지 결정. 서버의 `/opt/dormfix`는 다음 배포 때 새 commit으로 갱신하면 실행 권한도 맞춰진다.
- 주의: 이 세션에서 이미 `main`에 들어간 로컬 임시 브랜치 `docs/graph-refresh-39`를 허락 없이 지웠다(내용은 `10cd00e`에 있음).
  브랜치 삭제는 반드시 사용자 허락을 받는다.

## 2026-12-01 - 병합된 브랜치 정리, 그림 갱신 루프 수정

- PR #38 병합 뒤 브랜치 그림을 갱신해 `main`에 직접 push했다(`2d8d21d`).
- 사용자 허락("병합된 것만 삭제")으로 `origin/main`에 들어간 것을 하나씩 확인한 뒤 원격 브랜치 19개와 로컬 브랜치 19개를 지웠다.
  남긴 것: `main`, `chore/foundation`(초기 기준선), `chore/dockerhub-publish`(미병합), 다른 세션 worktree가 쓰는
  `feature/frontend`·`claude/*`, 현재 작업 브랜치. 원격 `feature/frontend`는 병합된 상태라 지웠고 프론트 세션의 로컬 브랜치는 그대로다.
- 그림 갱신 커밋이 `main`에 들어가면 그 커밋이 새 행이 되어 갱신이 끝나지 않는 문제를 찾았다. TDD로 테스트를 먼저 쓰고(Red) script가
  `docs: refresh the branch history graph`로 시작하는 직접 커밋을 건너뛰게 했다. 갱신 후 그림이 이미 push된 것과 같음을 확인.
- 검증: guard·그림 회귀 테스트 18개, `check_repository.py`, `git diff --check` 통과.

## 2026-12-01 - README에 브랜치·PR 히스토리 그림 추가

- 사용자 요청: vertical slice 브랜치와 PR로 개발했다는 증거로 브랜치 히스토리 그림을 README에 넣고, 병합할 때마다 갱신한다.
  병합된 브랜치 삭제는 그 뒤 사용자 허락을 받고 한다.
- GitHub README는 JavaScript를 실행하지 않으므로, git 히스토리에서 정적 SVG를 만드는 `scripts/branch_history.py`(표준 라이브러리만)를
  추가했다. `origin/main`의 first-parent 히스토리에서 PR 병합은 브랜치 행(번호, 제목), 직접 커밋은 main 위 점, 같은 날 연속된
  Dependabot 병합은 한 행으로 묶고, 아직 병합되지 않은 원격 브랜치는 점선으로 표시한다. phase 머리글은 `PHASES`로 지정한다.
  다크 모드는 SVG 안의 `prefers-color-scheme`로 처리한다. PR 제목은 병합 커밋 본문에서 읽어 네트워크가 필요 없다.
- TDD: `scripts/test_branch_history.py` 5개를 먼저 썼다(Red: 모듈 없음) → 구현 후 통과. 첫 실행에서 `git branch --format`이 `%x1f`를
  지원하지 않아 실패해 `for-each-ref`로 바꿨다.
- `docs/assets/branch-history.svg` 생성(25행 + 미병합 1개), README에 "개발 히스토리" 절 추가, `git-workflow.md`에 병합 후 갱신 규칙,
  저장소 검사 필수 파일에 script와 SVG 추가(guard 테스트 복사본에 이미지가 있어야 README 링크 검사가 통과한다).
- 검증: SVG XML 파싱, `check_repository.py`, guard·그림 회귀 테스트 17개, `git diff --check` 통과.
- 남은 일: 이 PR이 병합되면 그 병합까지 포함해 그림을 다시 만든다. 그 뒤 병합된 원격 브랜치 정리는 사용자 허락 후.

## 2026-12-01 - 정리 작업: 저장소 검사 제외 규칙, 명세 문구

- **저장소 검사(`scripts/check_repository.py`)**, TDD:
  - Red: 회귀 테스트 3개를 먼저 썼다. `frontend/node_modules`·`frontend/dist`의 Markdown이 깨진 링크로 잡히는 문제와,
    checkout이 `context` 폴더 아래에 있으면 Markdown 검사 전체가 생략되는 문제(Phase 0 리뷰 8번, 절대 경로의
    `path.parts`를 봤기 때문)를 재현했다(2 fail). `docs/context/` 제외 유지 테스트는 처음부터 통과.
  - Green: `IGNORED`에 `node_modules`, `dist`를 추가하고, 과거 자료 제외를 저장소 기준 상대 경로의
    `docs/context`로만 판단하게 했다. 테스트 준비 코드의 같은 패턴도 맞췄다. 회귀 테스트 12개 통과.
  - 실제 `node_modules`가 있는 프론트 worktree에서 이전 검사 102건 → 새 검사 4건(그 worktree가 PR #37 이전이라 새 infra
    파일이 없는 것뿐)으로 줄었다.
- **명세 문구:** `api-spec-v1.md` 구조 관리 절의 "not implemented yet"을 "ADR-015~018로 구현됨"으로 고쳤다(프론트 세션이 찾은 공백).
  계약 내용은 바뀌지 않았고 baseline hash만 갱신했다.
- 검증: `check_repository.py`, guard 회귀 테스트 12개, `git diff --check` 통과. Java·infra 변경 없음.
- 남은 정리(사용자 결정 필요): 병합된 원격 기능 브랜치 정리, `chore/dockerhub-publish` 처리.

## 2026-11-30 - README를 현재 완료 상태로 갱신

- PR #24·#33~#37 병합 뒤의 상태를 메인 README에 반영했다. 한 줄 소개에 웹 클라이언트 추가, 진행 현황에서 Phase 6
  설명 구체화와 Phase 7 "템플릿·가이드 완료, 실제 배포 대기", 웹 클라이언트 병행 행 추가. 구현 기능에 에러 응답,
  웹 클라이언트 화면 표, 운영·배포 준비 표(ADR-032·033) 추가. 기술 스택에 Gradle 9.9.2, 프론트 스택, 운영 profile smoke,
  Dependabot, 배포 단계 반영. 검증 명령에 guard 회귀 테스트와 운영 profile smoke, 새 "배포" 절(Phase 7 가이드 링크),
  저장소 구조의 frontend·infra·scripts 설명, 보안 원칙(서버 생성 비밀값, 앱 DB 계정 DML만) 갱신.
- `frontend/README.md`로 링크를 걸었다가 guard 회귀 테스트(`test_baseline_passes`)가 깨진 링크로 실패해 경로 표기로 바꿨다.
  guard 테스트의 임시 복사본에는 필수 파일과 `docs/`만 들어간다.
- 검증: `check_repository.py`, guard 회귀 테스트 9개, `git diff --check` 통과. 코드 변경 없음.

## 2026-11-29 - Phase 7 준비: 단일 EC2 배포 template과 가이드 (ADR-033)

- 사용자 결정: 첫 배포 DB는 EC2 안 PostgreSQL 컨테이너, 도메인은 DuckDNS로 시작하고 나중에 구매, AWS 리소스는 사용자가
  직접 만들고 Claude는 가이드만. ADR-033(Accepted, Phase 7 한정)으로 기록했다. ADR-010의 RDS 계획은 Phase 8에서 이어간다.
- 브랜치 `chore/ubuntu-deployment`는 병합 전인 PR #36(`chore/production-migration`) 위에 쌓았다. #36 병합 뒤 PR을 올린다.
- **Red:** smoke를 먼저 바꿨다. `compose.single-host.yml` overlay를 쓰고, role bootstrap을 가이드와 같은
  `docker compose exec db psql`(비밀번호는 stdin의 `\set`)로 실행하게 했다 → overlay 파일이 없어 실패.
- **Green:** `infra/production/compose.single-host.yml`(postgres:17.6-alpine digest 고정, host port 없음, named volume,
  app·migrate가 db healthy를 기다림, RDS CA mount 제거), `db.env.example`, `release.env.example`(`COMPOSE_FILE`로 두 파일 결합),
  systemd가 `COMPOSE_FILE`을 쓰도록 변경, `infra/smoke/init-roles.sh` 제거(가이드 절차로 대체).
- smoke에 백업 확인을 추가하다 `head -c 5`가 파이프를 닫아 `pg_dump`가 SIGPIPE로 끝나고 `pipefail`로 스크립트가 멈추는
  문제를 만났다. 덤프를 파일로 받은 뒤 확인하도록 고쳤다(`backup.sh`와 같은 방식).
- Nginx: 첫 인증서 발급용 `dormfix-bootstrap.conf.template` 추가, 본 template에 ACME webroot 경로(갱신용)·IPv6 listen·
  `server_tokens off` 추가. `nginx:stable-alpine`에서 두 template 모두 `nginx -t` 통과(자체 서명 인증서로 TLS 설정 검증).
- `infra/production/db/backup.sh`(일일 `pg_dump` custom format, 7개 보관) 추가.
- 가이드 `docs/operations/phase7-ec2-guide.md`: 비용, 계정 안전장치(MFA·예산 알람), DuckDNS, EC2·보안 그룹·Elastic IP,
  서버 설정(swap, Docker, Nginx, certbot), 서버에서만 만드는 비밀값, image 전달, role·migration·앱 기동, TLS, systemd 재부팅
  복구, 백업, 동작 확인, 새 버전 배포·되돌리기, 중지·삭제까지 단계별 확인 기준 포함.
- 저장소 검사 필수 파일에 새 template 4개를 넣고 제거한 `init-roles.sh`를 뺐다.
- 검증: `scripts/prod-profile-smoke.sh` 통과(role bootstrap, 미migration 기동 거부, v14, readiness 200, runtime DDL 거부, 백업
  dump 확인, 잔여 컨테이너·볼륨 0), `COMPOSE_FILE` 결합 config 확인, 단일 호스트 compose config 통과, nginx -t 2건 통과,
  `check_repository.py`·guard 회귀 테스트 9개 통과, `git diff --check` 통과. Java 변경 없음.
- 남은 작업: 커밋·PR(#36 병합 후). 사용자가 가이드 1단계부터 실행하고 각 단계 확인 결과를 알려주면 함께 진행한다.

## 2026-11-29 - 프론트 README 정리와 PR #35 충돌 해결 (feature/frontend)

- `main`에 PR #36(ADR-032 운영 migration)이 병합되며 PR #35에 `WORKLOG.md` 충돌이 생겼다. `origin/main` 위로 rebase하고
  양쪽 항목을 모두 남겨 해결한 뒤 `--force-with-lease`로 push했다.
- `frontend/README.md`를 다시 썼다. 기술 스택, 저장소 루트 기준 빠른 시작, seed 계정·구조·카테고리 표, 환경 변수 3개,
  폴더 트리, 백엔드 통신 방식(proxy, 토큰 보관·갱신, 에러, 버전 충돌, 서울 시간), 검사, 문제 해결, 알려진 공백,
  아직 안 한 것을 담았다. 적은 동작(로그인 계정 버튼, 역할별 이동, 세션 만료, 알림 경로)은 코드와 대조했다.
- 변경 파일: `frontend/README.md`, `WORKLOG.md`.
- 검증: 깨끗한 사본(`git archive HEAD` + 변경 README)에서 `python3 scripts/check_repository.py` 통과(링크 포함),
  `python3 -m unittest discover -s scripts -p 'test_*.py'` 통과, `git diff --check` 통과. rebase 전 CI 4개는 통과했고,
  rebase 이후 커밋의 CI 결과는 이 기록 시점에 확인하지 않았다.
- 주의: 이 WSL에서 Windows Git Credential Manager 호출이 끊겨 push에 `gh auth git-credential`을 일회성으로 썼다(전역 설정
  변경 없음). Auto-fix는 이 세션 구성에서 켤 수 없어 사용자가 PR 화면에서 직접 켜야 한다.
- 남은 일: PR #35 CI 확인·병합, 검사 스크립트의 `node_modules`·`dist` 제외 여부, 로드맵·루트 README 진행 현황에
  프론트 단계를 넣을지 결정, 신고 수정 화면·관리자 방문 일정 등록·실기기 확인.

## 2026-11-29 - 프론트 미확인 흐름 브라우저 점검 (feature/frontend)

- 앞 항목에서 화면만 만든 흐름을 로컬 백엔드와 브라우저로 실행했다. 모두 기대대로 동작했다.
  - 관리자: 중복 처리(DF-3 → 원본 DF-1), 최초 배정과 재배정(최기사 → 박기사), 재요청(해결 → 수리 중,
    담당자 유지), 종료 처리(해결 → 종료, 배정 종료).
  - 작업자: 시작, 보류(사유 필수, 거주자에게 사유 표시), 재개, 방문 일정 등록 → 출입 불가(메모 필수),
    다시 등록 → 방문 취소, 수리 완료.
  - 내부 메모: 작업자가 쓴 `STAFF_ONLY` 댓글이 관리자에게는 보이고, 거주자 API 응답에는 0건임을 확인했다.
  - 동시성: 관리자 패널이 예전 상태를 보는 동안 작업자가 상태를 바꾸고 관리자가 명령을 보내면
    `409 VERSION_CONFLICT` 안내가 뜨고 패널이 최신 상태로 다시 읽힌다.
- 점검 중 찾아 고친 문제:
  - 배정 뒤에도 고른 작업자 값이 남아 "재배정하기"가 켜져 있었다(누르면 `REQUEST_ALREADY_ASSIGNED`).
    성공하면 선택값을 비운다.
  - 이력의 담당자 변경이 새 작업자만 보여 줬다. 관리자 화면에서는 "이전 → 새 작업자"로 표시한다.
  - 종료된 신고의 담당자가 "아직 배정되지 않았습니다"로 보였다. 배정 이력이 있으면 "배정 종료", 없으면
    "배정 없음"으로 표시하고, 중복 신고는 원본 번호를 보여 준다.
- 검증: `npm run build` 통과, `npm run lint` 오류 0(경고 10, 이전과 같음).
- 아직 확인하지 않은 것: 휴대폰 실제 기기 화면, 거주자 신고 수정(PATCH) 화면(미구현), 관리자의 방문 일정
  직접 등록(관리자 패널에 버튼 없음).

## 2026-11-29 - Manus 시안 기준으로 역할별 화면 구현 (feature/frontend)

- 사용자가 Manus로 만든 관리자(A안, 미니멀 SaaS)·사용자(B안, 모바일 앱) 시안을 확인하고, 링크를 보고 다시
  만들기로 결정했다. Manus 코드는 가져오지 않았다.
- 테마: Pretendard(npm 패키지, CDN 없음), 포인트 색 `#3182f6`, 모바일 바탕 `#f2f4f6`.
- 화면: 거주자 홈·고장 신고·신고 내역·상세(수리 확인/다시 요청), 작업자 홈·작업 상세(시작·보류·재개·해결,
  방문 일정·완료·출입 불가·취소, 작업 기록, 내부 메모)·지난 작업, 관리자 대시보드·신고 큐·상세 패널(배정,
  재배정, 반려, 중복, 종료·재요청), 공통 알림. 상세는 `frontend/README.md`의 화면 표.
- 시안과 API의 차이는 화면을 API에 맞췄다: 상태 8종, 일별 추이 대신 7일 합계, 이름 대신 관계 표시, 신고
  위치는 내 방 고정, 방문 희망 시간은 날짜+시간대를 시각으로 변환, 검색·내보내기·일괄 처리 제외.
- 검증: `npm run build` 통과, `npm run lint` 오류 0(경고 10: fast-refresh 파일 구성, effect 안 setState).
  로컬 백엔드에서 브라우저로 거주자 신고 접수(DF-4) → 관리자 배정·반려(DF-2) → 작업자 시작·방문 일정·방문
  완료·작업 기록·공개 댓글·수리 완료 → 거주자 수리 확인(종료)과 알림 6건을 확인했다. 확인 중 종료된 신고에서
  작업자 댓글이 "관리실"로 보이는 버그를 찾아 이력의 배정 기록으로 작업자를 판별하도록 고쳤다.
  `python3 -m unittest discover -s scripts -p 'test_*.py'` 통과. `check_repository.py`는 여전히
  `frontend/node_modules` 링크 때문에 로컬에서만 실패한다.
- 환경 메모: 이번 세션 중 WSL의 localhost 전달이 끊겨 Windows 브라우저에서 `localhost:5180`이 열리지 않았다.
  dev server를 `--host 0.0.0.0`으로 띄우고 WSL IP로 접속했다(README에 기록).
- 확인하지 않은 것: 보류·재개, 중복 처리, 재배정, 출입 불가·방문 취소, 관리자 종료·재요청은 화면만 만들고
  브라우저로 실행해 보지 않았다(다음 항목에서 점검 완료). 모바일 실제 기기 화면도 확인하지 않았다.
- 남은 일: 위 미확인 흐름 점검, 거주자 신고 수정(PATCH) 화면, 검사 스크립트 `node_modules` 제외 결정,
  로드맵·README 진행 현황 반영 여부 결정.

## 2026-11-29 - 프론트엔드 골격과 로그인 연결 (feature/frontend, 바이브코딩)

- 사용자 결정: 프론트는 ADR·TDD 없이 화면부터 만들고 대화로 고친다. 백엔드·infra·`docs/product/`는 건드리지
  않고 `frontend/`와 프론트 문서만 수정한다. 화면 톤은 역할별 혼합(거주자·작업자 모바일 우선, 관리자
  대시보드형)이고, 첫 화면은 거주자 신고·내 신고, 작업자 배정 작업, 관리자 대시보드·신고 큐, 공통 알림이다.
- 최신 `origin/main`(6c40f0f)에서 `feature/frontend`를 만들었다.
- `frontend/`에 React 19 + Vite 8 + TypeScript + Tailwind CSS 4 골격, React Router, TanStack Query를 두었다.
  - API 클라이언트: access token은 메모리, refresh token은 `sessionStorage`에 둔다. 401이면 refresh를 한 번만
    실행(single-flight)한 뒤 재시도하고, 실패하면 세션을 정리한다. 표준 에러 본문을 `ApiError`로 바꾼다.
  - 로그인 화면, 새로고침 시 세션 복원, 역할별 첫 화면 이동, 모바일 셸(하단 탭)과 관리자 셸(사이드바),
    읽지 않은 알림 배지. 나머지 화면은 placeholder다.
  - Vite dev server(5180)가 `/api`를 `127.0.0.1:18080`으로 proxy한다. 백엔드 CORS는 추가하지 않았다.
- 로컬 전용 `frontend/dev/compose.dev.yml`(app 18080, db 15432 `!override`), `frontend/dev/seed.sh`,
  `frontend/dev/seed.sql`을 추가했다. seed는 signup API로 계정을 만들고 SQL로 역할·구조·거주·scope를 붙여
  비밀번호 해시를 커밋하지 않는다. Flyway migration에는 넣지 않았다.
- 변경 파일: `frontend/` 전체(README 재작성), `WORKLOG.md`.
- 검증: `npm run build`, `npm run lint` 통과. 로컬 스택에서 seed 적용 후 admin 계정으로 브라우저 로그인 →
  `/admin` 이동, 새로고침 후 refresh 교체로 세션 복원, unread-count 응답을 확인했다.
  `python3 -m unittest discover -s scripts -p 'test_*.py'` 통과. `python3 scripts/check_repository.py`는
  `frontend/node_modules` 안 Markdown의 상대 링크 때문에 로컬에서 실패한다(검사 대상에서 `node_modules`를
  제외하지 않음). CI checkout에는 `node_modules`가 없어 영향이 없을 것으로 보이나 확인하지 않았다.
- 남은 일: 거주자·작업자·관리자·알림 실제 화면, 검사 스크립트 `node_modules` 제외 여부 결정, 로드맵과
  README 진행 현황에 프론트 단계를 넣을지 결정. 문서 공백: `api-spec-v1.md`의 구조 관리 절은 "not
  implemented yet"이라 적혀 있지만 `AdminStructureController`가 구현되어 있다.

## 2026-11-29 - Phase 6 운영 migration 실행 방식 구현 (ADR-032)

- 사용자 승인으로 ADR-032를 Accepted로 확정했다(Phase 0 리뷰 4번 해결). open-questions, ADR 색인 갱신.
- **Red:** 구현 전에 `scripts/prod-profile-smoke.sh`를 먼저 썼다. 실제 `infra/production/compose.yml`에 smoke overlay
  (`infra/smoke/`)를 덧씌워 throwaway PostgreSQL로 ① migration 전 운영 앱 기동 거부 ② migrator로 info·validate·migrate
  ③ 운영 앱 readiness ④ runtime identity의 DDL 거부를 확인한다. 첫 실행은 `target stage "migrations" could not be found`로 실패.
- **Green:** `backend/Dockerfile`에 `migrations` stage(Flyway CLI 11.7.2-alpine, digest 고정, migration SQL만 복사, clean 금지·
  pending 무시 validate 설정), `infra/production/db/bootstrap-roles.sql`(migrator/app role, public schema 소유권, default privileges),
  운영 compose `migrate` service(`profiles: [migrate]`, read-only), `migrate.env.example`, app.env 예시의 runtime user 이름.
- smoke가 찾은 문제 두 가지:
  - override compose의 상대 경로는 첫 compose 파일 폴더(`infra/production`) 기준이라 mount가 빈 폴더로 생겼다. 경로를 고치고
    Docker가 만든 빈 폴더(`infra/production/init-roles.sh/`)를 지웠다.
  - V5의 `CREATE EXTENSION IF NOT EXISTS btree_gist`는 최소 권한 migrator로 실패한다. 적용된 migration은 고칠 수 없으므로
    role bootstrap에서 관리자가 extension을 먼저 만들게 했다(V5는 "already exists, skipping"으로 통과).
- CI Docker job에 운영 profile smoke 단계를 추가했다. 저장소 검사에 새 파일 5개를 필수로, CI의 smoke 단계를 필수 gate로 넣었고
  guard 회귀 테스트 2개를 먼저 써서 Red(1 fail, 1 error) → Green(9/9)을 확인했다.
- 문서: deployment.md(운영 migration 절), ubuntu-deployment.md(release 절차), ci-cd.md, infra/README, scripts/README, roadmap·README의 Phase 6 완료.
- 검증: `scripts/prod-profile-smoke.sh` 통과(14개 migration 적용, readiness 200, runtime DDL 거부, 정리 후 컨테이너·볼륨 0),
  기본 build target이 앱 runtime임을 확인, 로컬·운영 compose config 통과, `check_repository.py`와 guard 회귀 테스트 9개 통과,
  `git diff --check` 통과. Java 변경이 없어 `./gradlew check bootJar`·`integrationTest`는 up-to-date로 재사용됐다(unit 157, integration 197 통과 결과).
- 환경 메모: 이 WSL에서 Docker 자격 증명 도우미(Docker Desktop 연동)가 `error getting credentials`로 실패할 때가 있다. 공개 이미지
  pull은 빈 `DOCKER_CONFIG`로 우회했다. 저장소 문제는 아니다.
- 남은 작업: 커밋·PR. 다음은 Phase 7(EC2 수동 배포). 그 전에 DB 위치(EC2 컨테이너 vs RDS), 도메인, AWS 계정·예산 알람을 정해야 한다.

## 2026-11-29 - Error dispatch·fallback 버그 수정 (ADR-031, Phase 0 리뷰 1·6번)

- 배포 전에 고칠 버그로 Phase 0 리뷰 1·6번을 `fix/error-dispatch`에서 TDD로 처리했다.
- **Red(재현):** `ErrorDispatchIntegrationTest` 8개 중 7개가 실패해 버그를 확인했다. 인증 경로 예외 500 →
  403, 익명 경로 예외 500 → 401, 405 → 403, login의 415 → 401, `path`가 `/error`로 나옴. 새로 찾은 버그:
  fallback이 있는 maintenance advice가 415를 **500**으로 바꿨다. `RequestTraceFilterTest`는 체인 밖으로 나간
  예외를 `httpStatus=200`으로 기록하는 것을 재현했다. 직접 `/error` 호출이 막히는지는 처음부터 통과했다.
- 405·415 등에 새 code가 필요해 ADR-031을 쓰고 사용자 승인을 받았다. Frozen error contract에 대응표를
  추가하고 baseline hash를 갱신했다. `security.md`, ADR 색인, open-questions도 갱신했다.
- **Green:** `ApiErrors`(status→code·message 표와 공통 fallback, 예상 외 예외는 서버 로그 ERROR),
  `ApiErrorController`(`/error`를 표준 body로, 원래 status·URI·traceId), `ApiErrorWriter`에 path overload,
  `SecurityConfiguration`에 `dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()`,
  `RequestTraceFilter`의 예외 시 500 기록. Feature advice 9개가 같은 fallback을 쓰도록 했고, fallback이 없던
  identity 4개와 `StructureExceptionHandler`에는 `DataIntegrityViolationException`과 `Exception` 처리기를 추가했다.
- 기존 `MaintenanceRequestExceptionHandlerTest`는 fallback 시그니처 변경에 맞춰 호출만 바꿨고 단언은 유지하며,
  예외 메시지가 본문에 없음과 protocol 오류가 status를 유지함을 추가로 검사한다. `ApiErrorsTest`로 대응표를 고정했다.
- 검증(Ubuntu, Docker Desktop): `check_repository.py`와 guard 회귀 테스트 통과, `git diff --check` 통과,
  `./gradlew check bootJar` 통과(unit 32 suites / 157 tests), `./gradlew integrationTest` 통과(29 suites / 197 tests).
- 남은 작업: 커밋·PR은 아직. 다음은 Phase 6 운영 migration 실행 방식(ADR 필요).
- 주의: 새 `@RestControllerAdvice`에는 반드시 `ApiErrors.fallback`을 쓰는 `Exception` 처리기를 둔다. `/error`를
  공개 경로로 열지 않는다(ERROR dispatch만).

## 2026-11-28 - Gradle wrapper 9.9.2 검증·적용, Spring Boot 4 Dependabot PR 정리

- Dependabot PR #31(Spring Boot 3.5.16 → 4.2.0)은 Jackson 3 패키지 변경으로 컴파일이 깨지고 Spring
  Framework 7·Hibernate 7까지 바뀌는 기준선 변경(ADR-001)이라 닫고 `@dependabot ignore this major version`을
  남겼다. Boot 4 이전이 필요하면 ADR을 거쳐 별도 단계로 한다.
- Dependabot PR #30(Gradle wrapper 8.14.3 → 9.9.2)은 저장소 검사가 고정 체크섬으로 막은 것이었다.
  `chore/gradle-9-wrapper`에서 검증했다.
  - wrapper JAR SHA-256 `621008af…`과 배포본 SHA-256 `971fcd71…`을 services.gradle.org의 공식 `.sha256`
    값과 대조해 일치를 확인했다.
  - Dependabot이 `gradlew.bat`을 CRLF로 커밋해 전체 줄이 바뀐 것처럼 보였다. `.gitattributes`대로 LF로
    정규화해 실제 내용 변경만 남겼다.
  - `scripts/check_repository.py`의 고정값과 메시지, `scripts/README.md`, `local-development.md`를 9.9.2로
    갱신하고 ADR-001에 갱신 기록을 덧붙였다.
- 검증(Ubuntu, Docker Desktop, Gradle 9.9.2 / JDK 21): `check_repository.py`와 guard 회귀 테스트 통과,
  `./gradlew check bootJar --rerun-tasks` 통과(unit 30 suites / 152 tests),
  `./gradlew integrationTest --rerun-tasks` 통과(28 suites / 190 tests), `docker build backend` 통과.
- 주의: `--warning-mode all`에서 `Configuration.setVisible(boolean)` deprecation 1건이 나온다. 출처는 Spring
  Boot Gradle plugin 3.5.x(`JavaPluginAction`)이고 Gradle 11에서 제거 예정이다. 우리 build script 문제가 아니며
  Gradle 11 전에 Boot 쪽 갱신을 확인한다.
- 사용자 요청으로 `.github/dependabot.yml`을 정리했다. Gradle 생태계는 `org.springframework.boot*` 메이저를
  무시하고 minor·patch를 한 PR로 묶는다. GitHub Actions는 전부 한 그룹으로 묶는다. Docker는
  `eclipse-temurin` 메이저(Java 21 고정, ADR-001)를 무시한다. 생태계별 열린 PR 수를 3/3/2로 제한했다.
  Gradle wrapper 메이저는 막지 않는다(검사 스크립트가 고정 체크섬으로 사람 검토를 강제하므로 알림 역할).
- 검증: YAML 파싱 확인, `check_repository.py`와 guard 회귀 테스트 통과. Dependabot 설정 자체는 GitHub에
  병합된 뒤에만 실제로 적용된다.

## 2026-11-28 - 관리자 사용자 조회·대시보드 슬라이스 구현 (ADR-030, 첫 TDD 슬라이스)

- 사용자 승인으로 ADR-030을 Accepted로 확정했다. Frozen API(두 경로 절, error contract에
  `DORMITORY_NOT_FOUND` 명시), permission matrix를 동기화하고 baseline hash를 갱신했다. ERD·schema 변경 없음.
- 사용자 결정으로 이번 슬라이스부터 TDD를 적용하고 `testing-strategy.md`에 test-first 순서를 규칙으로 적었다.
- **Red:** 구현 전에 테스트를 먼저 썼다.
  - 단위: `AdminUserAccessPolicyTest`, `DashboardScopeTest`, `DashboardCountsTest` → 대상 클래스가 없어
    `compileTestJava` 실패(12개 compile error).
  - 통합: `AdminUserIntegrationTest`(5), `AdminDashboardIntegrationTest`(4) → 9개 중 8개 실패(엔드포인트가
    없어 deny-all 403). 거부 경우만 검사하는 1개는 처음부터 통과.
- **Green:** `AdminUserAccessPolicy`, `DashboardScope`, `DashboardCounts`(순수 규칙) → 단위 테스트 통과.
  이어서 `UserDirectory` port와 JPA adapter, `AdminUserQueryService`, `AdminUserController`/handler,
  `DashboardQueryRepository`(native 집계)와 adapter, `DashboardService`, `AdminDashboardController`/handler,
  `DormitoryRepository.findAllIds` → 통합 9개 통과. 그 과정에서 테스트 쪽 URL 이중 인코딩(`%20`) 버그를
  고쳤다(검증 내용은 그대로).
- **Refactor/게이트:** `SecurityBoundaryTest`에 새 서비스 mock 두 개를 추가했다.
- 검증(Ubuntu, Docker Desktop): `check_repository.py` 통과, guard 회귀 테스트(`unittest discover`) 통과,
  `git diff --check` 통과, `./gradlew check bootJar` 통과(unit 30 suites / 152 tests),
  `./gradlew integrationTest` 통과(28 suites / 190 tests).
- 문서: README와 roadmap의 Phase 5를 완료로, PROJECT_CONTEXT를 갱신했다.
- 남은 작업: Phase 5 frozen 표면 완료. 다음은 Phase 6(Docker 통합 정리, 운영 migration 실행 방식) 또는
  Phase 8의 실제 S3 adapter. 커밋은 아직 안 했다.
- 주의: ADMIN의 resident 조회는 `UserDirectory.findResidentByEmail`로만 가야 한다. 목록 query에
  `role=RESIDENT`를 ADMIN 경로로 넘기는 변경은 ADR-030 위반이다.

## 2026-11-27 - 메인 README 전면 개편

- 사용자 요청으로 `README.md`를 다시 썼다. "foundation만 담는다", "`/me`는 401" 같은 오래된 설명을 걷어내고,
  개발 → 컨테이너화 → EC2 전통 배포 → AWS 연동·운영 → 서버리스 마이그레이션을 한 프로젝트에서 익히는
  목표, Phase 진행 현황, 상태 기계(mermaid), 역할별 권한 요약, 구현 기능, 기술 스택, 아키텍처 원칙,
  작업 방식(Frozen 계약, ADR, vertical slice, 품질 게이트), 로컬 실행·검증, 저장소 구조, 보안 원칙을 담았다.
- 브랜치: `docs/readme-overview`는 아직 병합되지 않은 `feature/notifications`(PR #28) 위에 쌓았다. README가
  알림 기능을 완료로 적기 때문이다. PR #28 병합 뒤에 이 브랜치의 PR을 올린다.
- 검증: `python3 scripts/check_repository.py`(링크 포함) 통과, `git diff --check` 통과. 코드 변경이 없어 Gradle
  게이트는 돌리지 않았다.
- 주의: Phase 진행 현황 표는 `docs/development/roadmap.md`와 함께 갱신한다.

## 2026-11-27 - Notification과 V1 domain event 슬라이스 구현 (ADR-029)

- 사용자 승인으로 ADR-029를 Accepted로 확정했다. Frozen API(notification 절, error contract에
  `NOTIFICATION_NOT_FOUND`), permission matrix, ERD(type enum, V14 규칙)를 동기화하고 baseline hash를
  갱신했다. `domain-events.md`는 바꾸지 않았다. ADR 색인과 `open-questions.md`에 resolved 항목을 추가했다.
- Domain event: `maintenance.application.event.MaintenanceEvent`(sealed, frozen 이름의 record 17개).
  생성·배정·lifecycle 8개·visit 5개·comment command가 RequestHistory 저장 직후 publish한다.
  `AttachmentAdded`는 consumer가 없어 발행하지 않는다.
- Notification feature: V14 `notification` table, `Notification`/`NotificationType`(한국어 고정 문구),
  `NotificationRecipients`(수신자 표를 순수 함수로), `NotificationRecorder`(REQUIRES_NEW),
  `NotificationEventListener`(AFTER_COMMIT, 실패는 event 이름·requestId만 WARN 후 삼킴),
  `NotificationService`·`NotificationController`·`NotificationExceptionHandler`(fallback 포함).
- 기타: `AdminDormitoryScopeRepository.findUserIdsByDormitoryId` 추가, `SecurityConfiguration`에 네 경로
  인증 허용, `MaintenanceRequestCreationService.validateActiveRoom`이 dormitory id도 돌려주도록 변경,
  lifecycle `endActiveAssignment`가 종료된 worker id를 돌려주도록 변경.
- 발견·수정: 읽음 처리 응답의 `readAt`이 나노초라 DB(마이크로초) 재조회 값과 달랐다. 마이크로초로
  잘라 저장해 멱등 읽음 계약을 지킨다.
- 테스트: `NotificationRecipientsTest`, `NotificationEventListenerTest`, `NotificationTest`,
  `NotificationIntegrationTest`(8개: 수신자, actor 제외, STAFF_ONLY 은닉, rollback 시 미생성, 저장 실패가
  command를 깨지 않음, 본인 외 404, 멱등 읽음, read-all, 페이징). `SecurityBoundaryTest`는 새 서비스 mock과
  notification 경로 검사를 추가했고, "계약 밖 경로는 deny-all" 검사 대상을 notification에서 status setter
  경로(`/maintenance-requests/1/status`)와 `POST /notifications`로 옮겼다(의도 유지).
  `FoundationIntegrationTest`의 현재 migration 버전을 13→14로 올렸다(슬라이스마다 해 온 갱신).
- 검증(Ubuntu, Docker Desktop): `check_repository.py` 통과, `git diff --check` 통과,
  `./gradlew check bootJar` 통과(unit 27 suites / 141 tests), `./gradlew integrationTest` 통과
  (26 suites / 181 tests, Foundation 버전 갱신 후 해당 suite 재실행 포함).
- 남은 작업: admin users·dashboard 조회(ADR 필요). 커밋은 아직 안 했다.
- 주의: 새 command가 notification을 만들어야 하면 `MaintenanceEvent`에 record를 추가하고
  `NotificationRecipients`의 switch(sealed라 컴파일러가 누락을 잡는다), `NotificationType`, V-migration의
  `ck_notification_type`을 함께 바꾼다. 알림 문구에 사용자 입력 텍스트를 넣지 않는다.

## 2026-11-27 - RequestHistory 조회 슬라이스 구현 (ADR-028)

- 사용자 승인으로 ADR-028을 Accepted로 확정했다. Frozen API, permission matrix, ERD를 동기화하고
  `frozen-baseline.sha256.json`을 갱신했다. ADR 색인과 `open-questions.md`에 resolved 항목을 추가했다.
- 구현: `GET /api/v1/maintenance-requests/{id}/history`.
  - `RequestHistoryQueryService`(새 서비스): read 가시성은 `RequestRelationshipResolver` 재사용, 밖은
    `404 REQUEST_NOT_FOUND`. staff view는 전체, resident view는 `COMMENT_DELETED` 제외(개수도 동일).
  - `RequestHistoryRepository`에 staff/resident 조회 method를 따로 두고 제외 event type은 adapter에
    고정했다. 계약 테스트가 port method에 event type·boolean 인자가 없음을 고정한다.
  - `HistoryMetadata`: metadata 쓰기/읽기. Raw JSON은 응답하지 않고 typed field로 투영한다.
  - `SecurityConfiguration`의 인증 GET 목록에 history 경로를 추가했다(추가하지 않으면 deny-all로 403).
- 버그 수정: lifecycle 여덟 command가 `statusReason`을 history `metadata.reason`에 기록하지 않던 공백을
  고쳤다(ADR-022/ERD V8 규칙). 문자열 연결이 아니라 Jackson으로 serialize한다. 과거 행은 backfill 안 함.
- 변경 파일: `docs/adr/ADR-028-*`, `docs/adr/README.md`, `docs/architecture/open-questions.md`,
  `docs/product/{api-spec-v1,permission-state-matrix-v1,erd-v1}.md`, `frozen-baseline.sha256.json`,
  `maintenance/{api,application,domain,infrastructure}`의 history 관련 파일,
  `MaintenanceRequestLifecycleService`, `SecurityConfiguration`, 테스트(`HistoryMetadataTest`,
  `RequestHistoryRepositoryContractTest`, `RequestHistoryIntegrationTest`, `SecurityBoundaryTest`).
- 검증(Ubuntu, Docker Desktop): `check_repository.py` 통과, `git diff --check` 통과,
  `./gradlew check bootJar` 통과(unit 24 suites / 131 tests), `./gradlew integrationTest` 통과
  (25 suites / 173 tests). 이 슬라이스 전 Ubuntu 첫 전체 게이트도 통과했다.
- 남은 작업: Notification + domain event(ADR 필요), admin users/dashboard(ADR 필요). 커밋은 아직 안 했다.
  같은 작업 트리에 로드맵 문서 변경(`roadmap.md`, `PROJECT_CONTEXT.md`, 직전 WORKLOG 항목)도 함께 있다.
- 주의: 새 metadata key를 쓰는 command를 추가하면 `HistoryMetadata.Projection`과 응답 DTO에 field를 더하는
  계약 변경으로 다룬다.

## 2026-11-27 - 로드맵에 AWS 전통 배포와 서버리스 마이그레이션 계획 추가

- 사용자 결정: 전체 코드리뷰는 뒤로 미루고, 남은 V1 기능 개발 → AWS 전통 배포(EC2) → 서버리스
  마이그레이션 순서로 진행한다.
- 변경 파일: `docs/development/roadmap.md`(진행 현황 표, Phase 5 남은 범위, Phase 7~10 구체화,
  Phase 11 서버리스 마이그레이션 신설), `PROJECT_CONTEXT.md`(PR #23 병합 반영, 방향 전환 기록).
- 남은 V1 범위(Frozen API와 구현 대조): `GET /maintenance-requests/{id}/history`, notification 경로 넷과
  AFTER_COMMIT side effect, admin `GET users`·`GET dashboard summary`(DTO 미정, ADR 필요), 실제 S3 adapter.
- 검증: `python3 scripts/check_repository.py` 통과, `git diff --check` 통과. 코드 변경이 없어 Gradle
  게이트는 돌리지 않았다. Ubuntu에서 `integrationTest`는 아직 한 번도 실행하지 않았다.
- 주의: Phase 11은 ADR-010(첫 배포 EC2)·ADR-009(V1 SQS 없음) 이후 단계이므로 착수 전 Proposed ADR과
  승인이 필요하다. 실제 AWS provisioning은 각 phase에서 사용자의 명시적 승인 후에만 한다.

## 2026-11-10 - Attachment 슬라이스 구현, Phase 3 계약 표면 완성

- 브랜치: `feature/maintenance-attachment`를 `feature/maintenance-comment` 위에 스택했다. V13이 V12
  뒤여야 하고 controller와 security 설정을 PR #22와 같은 자리에서 건드리기 때문이다.
- 조사에서 범위 근거를 찾았다. `docs/development/roadmap.md`가 이 슬라이스에 대해 "attachment
  metadata, S3 abstraction, presigned URL contract를 구현한다. 실제 S3 연결은 뒤로 미룬다"고 이미
  적어 두었다. ADR-008의 "foundation 단계에서 AWS 구현을 추가하지 않는다", AGENTS.md의 실제 cloud
  provisioning 금지와 일치한다.
- 사용자 승인으로 `ADR-027`을 Accepted로 전환했다. 승인 시 두 가지를 직접 선택받았다. Storage는
  port 뒤에 두고 실제 S3 adapter 없이 닫힌 채로 실패하게 하며, request를 읽을 수 있는 resident는
  모든 attachment를 본다. Frozen API specification, permission matrix, ERD에 동기화하고 baseline
  hash 3건을 재계산했다. Q11은 resolved다.
- `V13__attachment.sql`: ERD대로 `attachment`를 만들고 `type` CHECK, `object_key` unique,
  `file_size > 0` CHECK, 두 FK ON DELETE RESTRICT, `(request_id, created_at)` index를 두었다.
  RequestHistory를 남기지 않으므로 `ck_request_history_event_type`은 건드리지 않았다.
- Domain: `Attachment`는 모든 column이 `updatable = false`이고 mutator가 없다. `AttachmentType`
  enum을 추가했다.
- Application: `AttachmentStorage` port(upload presign, 저장된 object 조회, download presign),
  `AttachmentPolicy`(설정 기반 한도), `AttachmentObjectKeys`(key 생성과 접두 검증),
  `AttachmentAccess`(database 단계, 각각 짧은 transaction), `AttachmentService`(비-transactional
  orchestration)를 추가했다. `AttachmentService`가 transaction과 storage 호출을 번갈아 수행하므로
  **어떤 storage 호출도 transaction 안에서 일어나지 않는다.**
- Infrastructure: `UnavailableAttachmentStorage`가 기본 adapter이며 모든 호출에 실패한다.
  `AttachmentProperties`가 `dormfix.attachments.*` 설정을 기본값과 함께 바인딩한다. 기본값은 10 MiB,
  jpeg/png/webp/pdf, request당 20개, upload URL 10분, download URL 5분이다. `application.yml`은
  수정하지 않았다.
- API: 경로 넷을 추가하고 `SecurityConfiguration`에 등록했다. 예외 핸들러에
  `ATTACHMENT_NOT_FOUND`, `INVALID_FILE_TYPE`, `FILE_TOO_LARGE`, 그리고 새 status와 code인
  `503 STORAGE_UNAVAILABLE` 매핑을 추가했다. 응답 DTO에는 `objectKey` field가 없다.
- `SecurityBoundaryTest`: maintenance request 경로가 전부 구현되었으므로 "미구현 경로" 단언을 아직
  미구현인 frozen notification 경로로 옮겼다. 단언을 약화시킨 것이 아니라 전제가 바뀐 것을 따라간
  것이다.

### 이 슬라이스의 핵심 설계 판단

- **닫힌 채로 실패한다.** 연결 전에 "성공한 척하는" stub을 기본으로 두지 않았다. Object 존재 확인이
  항상 통과하면 존재하지 않는 파일의 metadata를 누구나 등록할 수 있고, 그 adapter가 배포에 남으면
  검증이 통째로 사라진다. Fake는 `integrationTest` source set에만 있다.
- **Key 접두가 pending upload table을 대신한다.** `requests/{requestId}/attachments/{uploaderId}/{uuid}`
  형식이므로 등록 시 접두만으로 "이 key가 이 caller가 이 request를 위해 받은 것인가"를 상태 없이
  확인한다. `AttachmentObjectKeysTest`가 다른 request, 다른 uploader, id가 접두만 겹치는 경우
  (1 대 12), traversal, 추가 segment, 대문자 UUID, 개행을 모두 거부함을 확인한다.
- **등록은 storage가 본 값을 기록한다.** 등록 DTO는 content type과 크기를 받지 않는다. 통합 테스트가
  "1000 byte PNG로 presign하고 2048 byte JPEG를 올린" 경우 기록이 JPEG/2048이 됨을, 그리고 허용 밖
  type이나 한도 초과를 올리면 presign을 통과했어도 등록에서 `INVALID_FILE_TYPE`/`FILE_TOO_LARGE`로
  걸림을 확인한다.
- **인가와 검증이 storage보다 먼저다.** `AttachmentStorageUnavailableIntegrationTest`가 fake 없이
  실제 출하 상태를 검증한다. 인가된 presign은 표준 error 본문의 `503`을, 가시성 밖 caller는
  `404`를, 허용 밖 type은 `400`을, 위조 key는 `403`을 storage에 닿기 전에 받는다. 목록은 storage를
  쓰지 않으므로 `200`이다.

### 검증 결과

- 요청 순서대로 전부 통과했다: `gradlew --stop`(No Gradle daemons are running) →
  `python scripts/check_repository.py` → `git diff --check`(기존 LF/CRLF 경고만) →
  `check bootJar --no-daemon --console=plain` → `integrationTest --no-daemon --console=plain`.
- 최종 integrationTest 집계: **24 suites, 166 tests, 0 failures, 0 errors, 0 skipped.** Attachment
  신규 기여는 19(본체 15, storage 미연결 4)다. 통합 테스트 첫 실행에서 실패가 없었다.
- 캐시나 빌드 산출물을 삭제하지 않았다. 위 게이트는 `caabf24`(comment 브랜치 tip) 위의 작업 트리에서
  실행했다. 이후 PR #22가 merge commit `afaaedb`로 병합되어 브랜치를 그 위로 fast-forward했는데,
  `git diff caabf24 afaaedb`가 비어 있으므로 검증한 tree와 같다.

### 남은 작업과 주의사항

- PR #22(comment)가 병합된 뒤 사용자 요청으로 이 슬라이스를 커밋하고 push해 `main` 대상 PR을
  올렸다. PR 번호와 병합 여부는 GitHub에서 확인한다.
- **실행 중인 application에서 attachment의 presign, 등록, download-url은 `503`이다.** 실제 S3
  adapter(`S3Presigner`, `HeadObject`)와 고아 object 정리 lifecycle 작업은 별도 슬라이스다. Port가
  그 경계이므로 adapter는 계약 변경 없이 들어온다.
- Storage가 보고한 content type은 upload 시 client가 붙인 header에서 온다. Magic byte 검사와
  악성코드 검사는 V1 범위 밖이며 ADR-027 Consequences에 기록했다.
- Request당 개수 한도는 등록 transaction에서 다시 확인하지만 동시 등록 둘이 한도를 한 개 넘길 수
  있다. 한도는 보호 장치이지 불변식이 아니므로 잠금을 두지 않았다.
- 등록된 attachment를 삭제하는 경로가 없다. 잘못 올린 파일을 내릴 방법이 V1에 없다.
- `PROJECT_CONTEXT.md`의 "현재 상태"를 실제에 맞게 다시 썼고 Phase 3 결정 요약 절을 추가했다.
  이전 내용은 브랜치와 구현 상태가 실제와 달랐다.
- Phase 3 이후 남은 frozen 범위: notification 경로와 domain event side effect, 실제 S3 adapter,
  배포. 다음 제품 기능은 사용자 요청 없이는 구현하지 않는다.
- 다음 예정 작업은 사용자 결정대로 **전체 코드리뷰**다. 인증 슬라이스부터 하나씩 진행한다. 리뷰 때
  함께 다룰 항목: 신고 생성 슬라이스 deferred 지적 1·2·3·5·6·8번, 생성 DTO와 PATCH의
  `description` 상한 불일치, `RequestRelationshipResolver`로 관계 판단 모으기, Visit 목록의 페이징
  부재.
- 이 슬라이스 외에 열린 PR: #9(setup-java, dependabot 리베이스 대기), #16(Gradle 9.8.2 전용 작업).

## 2026-11-10 - Comment 슬라이스 구현

- 브랜치: `feature/maintenance-comment`를 `feature/maintenance-request-patch` 위에 스택했다. V12가
  V11 뒤여야 하고 `MaintenanceRequestController`/`SecurityConfiguration`을 PR #21과 같은 자리에서
  건드리기 때문이다. PR #21이 머지되면 `main`으로 리베이스된다.
- 사용자 승인으로 `ADR-026`을 Accepted로 전환했다. 승인 시 두 가지를 직접 선택받았다. Comment를
  받는 상태는 terminal이 아닌 모든 상태(`RESOLVED` 포함)이고, 삭제된 comment는 목록과 개수에서
  완전히 제외한다. Frozen API specification, permission matrix, ERD에 동기화하고 baseline hash
  3건을 재계산했다. Frozen error 표의 404 code에 `COMMENT_NOT_FOUND`를 추가했다. Q10은 resolved다.
- `V12__comment.sql`: ERD대로 `comment`를 만들고 `visibility` CHECK, `content` NOT NULL TEXT,
  두 FK ON DELETE RESTRICT, `deleted_at >= created_at` CHECK, `(request_id, created_at)` index를
  두었다. `ck_request_history_event_type`을 교체해 `COMMENT_DELETED`를 더했다. V6~V11은 수정하지
  않았다.
- Domain: `Comment`는 `deletedAt`을 제외한 모든 column을 `updatable = false`로 매핑하고 mutator는
  `softDelete` 하나뿐이다. 수정 경로가 없다. `CommentVisibility` enum을 추가했다.
- Application: `CommentService`가 add, list, delete를 제공한다.
  `RequestRelationshipResolver`를 새로 두어 caller가 그 request에 대해 무엇인지(reporter,
  administrator, current assignee, ever assigned)를 한 곳에서 해석한다. 판단 기준은 role 보유가
  아니라 관계다. 무관한 `WORKER`나, reporter이면서 `WORKER` role을 가졌지만 배정되지 않은 사람은
  staff view를 얻지 못한다.
- API: 경로 셋(POST/GET comments, DELETE /comments/{id})을 추가하고 `SecurityConfiguration`에
  등록했다. 예외 핸들러에 `COMMENT_NOT_FOUND` 매핑을 추가했다. `visibility`에는 기본값이 없다.

### hard invariant가 샐 수 있는 세 지점을 각각 막았다

"resident는 `STAFF_ONLY`를 받지 않는다"가 실제로 걸리는 첫 슬라이스다. Visit의 `note`는 field
하나를 가리는 문제였고 여기는 세 군데다.

- **row**: resident 경로와 staff 경로가 `CommentRepository`의 별도 method를 쓴다
  (`findPublicPage`/`findStaffPage`). 어느 method도 visibility나 boolean flag를 인자로 받지 않으며
  adapter가 `PUBLIC`을 고정한다. `CommentRepositoryContractTest`가 port에 visibility/boolean 인자를
  받는 method가 하나도 없음을 reflection으로 단언한다.
- **개수**: `countPublic`/`countStaff`도 분리했다. resident가 받는 `totalElements`와 `totalPages`는
  `PUBLIC`만 센다. 통합 테스트가 `PUBLIC` 1개 + `STAFF_ONLY` 3개 상황에서 resident total이 1,
  staff total이 4임을 확인한다.
- **삭제 응답**: caller가 읽을 수 없는 comment의 삭제는 없는 comment와 똑같이
  `404 COMMENT_NOT_FOUND`다. 통합 테스트가 resident의 `STAFF_ONLY` 삭제 시도와 존재하지 않는 id의
  삭제 시도가 같은 status를 받고, 본문에 `ACCESS_DENIED`나 내용이 없음을 확인한다.

### 그 밖에 테스트로 고정한 것

- 삭제는 `COMMENT_DELETED` history에 actor와 `commentId`만 남기고 content는 담지 않는다. 테스트가
  metadata에 본문 조각이 없음을 확인한다.
- former assignee는 계속 읽지만 쓰지 못하고(`403 WORKER_NOT_ASSIGNED`) 자기 comment도 지우지
  못한다(`403`). hard invariant "former worker has no write authority"의 적용이다.
- comment 추가는 request의 version과 RequestHistory 개수를 바꾸지 않는다.
- `RESOLVED`에서는 comment가 되고 `CLOSED`에서는 `409`다. 삭제는 닫힌 request에서도 된다.

### 검증 결과

- 요청 순서대로 전부 통과했다: `gradlew --stop`(No Gradle daemons are running) →
  `python scripts/check_repository.py` → `git diff --check`(기존 LF/CRLF 경고만) →
  `check bootJar --no-daemon --console=plain` → `integrationTest --no-daemon --console=plain`.
- 최종 integrationTest 집계: **22 suites, 147 tests, 0 failures, 0 errors, 0 skipped.** Comment
  신규 기여는 16이다. 통합 테스트 첫 실행에서 실패가 없었다. 실행 로그의 Hikari
  "Failed to validate connection" WARN은 종료된 테스트 컨테이너에 대한 pool housekeeper 로그이며
  테스트 실패가 아니다.
- 캐시나 빌드 산출물을 삭제하지 않았고 commit, push, reset, checkout을 수행하지 않았다.

### 남은 작업과 주의사항

- 커밋되지 않은 변경이 `feature/maintenance-comment`에 남아 있다. PR #21(metadata PATCH)이 머지된
  뒤 `main`으로 리베이스해 PR을 올리는 것이 깔끔하다.
- Phase 3 남은 범위는 attachment 하나다. S3 presigned(ADR-008/010), 업로드 후 metadata 등록,
  용량·타입 검증(`INVALID_FILE_TYPE`, `FILE_TOO_LARGE`), 고아 객체 정리 정책까지 얽혀 가장 크다.
  `SecurityBoundaryTest`의 "미구현 경로" 목록에는 이제 attachments만 남아 있다.
- `RequestRelationshipResolver`는 이번에 새로 만들어 `CommentService`만 쓴다.
  `MaintenanceVisitService`, `WorkLogService`, `MaintenanceRequestQueryService`,
  `MaintenanceRequestLifecycleService`는 여전히 같은 종류의 관계 판단을 각자 inline으로 한다.
  AGENTS.md의 "공통 규칙을 feature마다 복제하지 않는다"에 비추면 정리 대상이며, 전체 코드리뷰 때
  이 resolver로 모으는 것을 검토한다.
- 삭제된 comment의 `content`는 database에 남는다. 개인정보를 이유로 지운 경우에도 row는 남으므로
  실제 파기가 필요하면 별도 운영 절차가 필요하다. V1은 이를 다루지 않으며 ADR-026 Consequences에
  기록했다.
- 열린 PR: #21(metadata PATCH), #9(setup-java, dependabot 리베이스 대기), #16(Gradle 9.8.2 전용
  작업).
- 전체 코드리뷰는 Phase 3 완료 후 인증 슬라이스부터 하나씩 수행한다.

## 2026-11-10 - MaintenanceRequest metadata PATCH 슬라이스 구현

- 브랜치: `feature/maintenance-request-patch`를 `feature/maintenance-work-log` 위에 스택했다. PATCH가
  `MaintenanceRequestController`와 `SecurityConfiguration`을 PR #20과 같은 자리에서 건드리므로
  충돌을 피하기 위해서다. PR #20이 머지되면 `main`으로 리베이스된다.
- 사용자 승인으로 `ADR-025`를 Accepted로 전환했다. `spaceId`를 PATCH로 바꾸지 않는 것, 두 role을
  겸한 caller를 administrator로 해석하는 것, 값이 바뀌지 않은 PATCH가 `version`을 올리지 않는 것이
  제안대로 확정되었다. Frozen API specification, permission matrix(field matrix 표), ERD에
  동기화하고 baseline hash 3건을 재계산했다. Q09는 resolved다. Frozen API specification이
  "Exact patch field matrices are a review item"으로 지목했던 공백이 이 ADR로 닫혔다.
- `V11__maintenance_request_metadata_patch.sql`: `ck_request_history_event_type`을 교체해
  `CATEGORY_CHANGED`, `PRIORITY_CHANGED`, `REQUEST_METADATA_UPDATED`를 더했다. V6~V10은 수정하지
  않았다. 테이블 변경은 없다.
- Domain: `MaintenanceRequest.reviseReport`(resident field, `REPORTED`에서만)와
  `reclassify`(administrator field, active 상태에서만)를 추가했다. 둘 다 모든 field의 최종값을
  받아 실제로 바뀐 field 이름 목록을 안정된 순서로 반환하고, 바뀐 것이 없으면 `updatedAt`도
  건드리지 않는다. 어느 command도 `spaceId`를 파라미터로 받지 않는다. `isActive()`를 추가했다.
- Application: `MaintenanceRequestPatchService`가 `patchAsResident`와 `patchAsAdministrator`를
  제공한다. 인가 → version → state → reference 검증 순서를 지킨다. category와 facility는 값이 실제로
  바뀔 때만 검증해서, 같은 값을 다시 보낸 no-op이 비활성 category 때문에 409가 되지 않는다.
  history `metadata`에는 `{"fields":[...]}`로 이름만 담는다. `PatchField`가 생략과 명시적 null을
  구분한다.
- API: `MetadataPatchParser`가 원시 JSON tree를 role별 닫힌 allow-list로 해석한다. Record에
  binding하지 않는 이유는 PATCH가 생략과 명시적 null을 구분해야 하기 때문이다. 상대 집합의 field나
  metadata가 아닌 field는 unknown으로 `400`이다. `SecurityConfiguration`에 PATCH 경로를 등록했다.
- 상세 결과 매핑을 `MaintenanceRequestDetailResult.of(...)`로 옮겨 `MaintenanceRequestQueryService`와
  PATCH 응답이 공유하게 했다. 매핑 복제를 피하기 위한 것이다.
- `SecurityBoundaryTest`: PATCH가 구현되었으므로 "미구현 경로" 목록에서 빼고(이제 comments와
  attachments만 남는다) "구현된 경로는 deny-all에 막히지 않는다" 테스트로 옮겼다. 단언을 약화시킨
  것이 아니라 전제가 바뀐 것을 따라간 것이다.

### 테스트로 고정한 것

- `MetadataPatchParserTest`: 두 field 집합의 교집합이 `version`뿐임을, `status`/`spaceId`/
  `reporterId` 등 금지 field가 어느 집합에도 없음을 직접 단언한다. 나중에 누군가 한쪽 집합에 상대
  field를 추가하면 빌드가 깨진다. ADR-025 Consequences가 지목한 위험에 대한 방어다.
- `MaintenanceRequestPatchTest`: 바뀐 field 이름만 반환, 동일 값이면 아무것도 건드리지 않음,
  category 변경이 priority를 재설정하지 않음, 희망 시간의 pair 규칙, 상태 제한, setter 부재.
- `MaintenanceRequestPatchIntegrationTest` 13개: resident가 priority/category/facility/status/space에
  닿지 못함, administrator가 entry consent와 신고 본문에 닿지 못함, history metadata에 값이 없고
  이름만 있음, category와 priority가 별개 행으로 audit됨, facility 설정·해제·space 검증·RETIRED 거부·
  OUT_OF_SERVICE 허용, scope와 active 상태 제한, 희망 시간 설정·해제·pair, stale version, 값이 바뀌지
  않은 PATCH의 version과 history 불변, WORKER 403, dual-role caller의 administrator 해석.

### 검증 결과

- 요청 순서대로 전부 통과했다: `gradlew --stop`(No Gradle daemons are running) →
  `python scripts/check_repository.py` → `git diff --check`(기존 LF/CRLF 경고만) →
  `check bootJar --no-daemon --console=plain` → `integrationTest --no-daemon --console=plain`.
- 최종 integrationTest 집계: **21 suites, 131 tests, 0 failures, 0 errors, 0 skipped.** PATCH 신규
  기여는 13이다. 첫 `integrationTest` 시도는 Docker Desktop이 꺼져 있어 `initializationError`였고,
  Docker를 기동한 뒤 재실행했다. 코드 문제로 인한 실패는 없었다.
- 캐시나 빌드 산출물을 삭제하지 않았고 commit, push, reset, checkout을 수행하지 않았다.

### 남은 작업과 주의사항

- 커밋되지 않은 변경이 `feature/maintenance-request-patch`에 남아 있다. PR #20(WorkLog)이 CI 4/4
  녹색으로 머지 대기 중이며, 머지 후 이 브랜치를 `main`으로 리베이스해 PR을 올리는 것이 깔끔하다.
- 이 슬라이스로 신고 aggregate 자체가 완성되었다. Phase 3 남은 범위는 comment와 attachment 두 하위
  aggregate다. Comment는 `CommentVisibility`와 soft-delete 정책을, attachment는 S3 presigned
  (ADR-008/010)를 함께 결정해야 한다.
- Frozen에서 온 제약: resident는 `REPORTED` 이후 출입 동의를 바꿀 수 없다. ADR-025가 완화하지
  않았으며 실무에서 문제가 되면 별도 계약 변경 사안이다.
- 생성 DTO의 `description`에는 여전히 상한이 없다(deferred 지적 3번). PATCH 경로는 2000자 상한을
  두었으므로 두 경로가 불일치한다. 전체 코드리뷰 때 생성 쪽을 맞춘다.
- RequestHistory event type을 늘리는 슬라이스는 `ck_request_history_event_type`을 또 교체해야 한다.
  V7, V8, V9, V11이 선례다.
- 열린 PR: #20(WorkLog), #9(setup-java, dependabot 리베이스 대기), #16(Gradle 9.8.2 전용 작업).
- 전체 코드리뷰는 Phase 3 완료 후 인증 슬라이스부터 하나씩 수행한다.

## 2026-11-08 - WorkLog 슬라이스 구현

- 브랜치: `feature/maintenance-work-log`를 `feature/maintenance-visit` 위에 스택했다. V10의
  `visit_id` FK가 V9의 `maintenance_visit`을 필요로 하므로 `main`에서는 뜰 수 없다. PR #19가
  머지되면 `main`으로 리베이스된다.
- 조사 중 정정: `WorkActionType`이 정의되지 않았을 것으로 의심했으나 **Frozen ERD의 enum 표에 이미
  있었다** (`INSPECTION`, `REPAIR`, `REPLACEMENT`, `TEST`, `NOTE`). 결정 범위가 그만큼 좁았다.
- 사용자 승인으로 `ADR-024`를 Accepted로 전환했다. 읽기를 staff 전용으로 두는 것과 `ADMIN`이
  작성하지 않는 것이 제안대로 확정되었다. Frozen API specification, permission matrix, ERD(V10 물리
  규칙)에 동기화하고 baseline hash 3건을 재계산했다. Q08은 resolved다.
- `V10__work_log.sql`: ERD대로 `work_log`를 만들고 request/visit/worker FK 모두 ON DELETE RESTRICT,
  `action_type` CHECK, `description` NOT NULL TEXT를 두었다. 목록용 `(request_id, created_at)`과
  `(visit_id)` index를 추가했다. **`ck_request_history_event_type`은 교체하지 않았다** — WorkLog
  추가가 RequestHistory를 남기지 않기 때문이다. V7/V8/V9가 연속으로 교체해 온 제약이 이번에는
  그대로다.
- Domain: `WorkLog`는 모든 column을 `updatable = false`로 매핑하고 mutator를 두지 않아 append-only를
  코드에서도 고정한다. `WorkActionType` enum을 추가했다.
- Application: `WorkLogService`가 append와 목록을 제공한다. 인가를 state·reference 검증보다 먼저
  수행한다. 작성은 current active assignee만 하고 `ADMIN`은 `403 ACCESS_DENIED`다. 읽기는 staff
  전용이며 `RESIDENT`는 `403`이다. `visitId`가 같은 request의 visit인지 application에서 검증한다 —
  제약이 두 행에 걸쳐 있어 FK로는 표현할 수 없다.
- API: 경로 둘을 추가하고 `SecurityConfiguration`에 POST/GET을 각각 등록했다.
  `AppendWorkLogRequest.description`에 `@Size(max = 2000)`을 두었다. ERD가 `TEXT`만 말하지만 DTO
  상한이 없으면 무제한 저장되므로 AGENTS.md의 신규 코드 규칙을 따랐다. 새 error code는 없다.

### ADR-024에서 기록한 설계 판단

- WorkLog 추가는 request를 전혀 수정하지 않는다. status, `updated_at`, `version`을 바꾸지 않고
  version을 검사하지도 않는다. 새 행만 추가하므로 분실 갱신이 있을 수 없다. 테스트가 request status,
  version, RequestHistory 개수가 모두 불변임을 확인한다.
- 목록은 `createdAt ASC, id ASC`다. WorkLog는 작업의 서술이라 오래된 것부터 읽어야 이야기가 된다.
  Visit 목록이 `scheduledStart DESC`인 것과 의도적으로 다르다.
- WorkLog 목록은 페이징하고 Visit 목록은 하지 않는다. Visit은 열린 visit 하나 규칙이 개수를 제한하는데
  WorkLog에는 그런 제한이 없다. 다만 취소·완료된 visit도 누적될 수 있으므로 Visit 쪽 논리가 완전하지
  않다는 점을 ADR-024 대안 6번에 약점으로 적었다.
- terminal request 거부 규칙은 실무상 도달 불가다. terminal 전이가 assignment를 종료하므로 작성
  권한이 먼저 `403`으로 끊긴다. ADR-022가 같은 종류의 공문구 규칙을 세 전이 모두에 유지한 것과 같은
  이유로 명시하고 강제했다. 테스트는 닫힌 request에서 `403`이 나오고 행이 생기지 않음을 확인한다.

### 검증 결과

- 요청 순서대로 전부 통과했다: `gradlew --stop`(No Gradle daemons are running) →
  `python scripts/check_repository.py` → `git diff --check`(기존 LF/CRLF 경고만) →
  `check bootJar --no-daemon --console=plain` → `integrationTest --no-daemon --console=plain`.
- 최종 integrationTest 집계: **20 suites, 118 tests, 0 failures, 0 errors, 0 skipped.** WorkLog
  신규 기여는 15다. 이번 슬라이스는 통합 테스트 첫 실행에서 실패가 없었다.
- 캐시나 빌드 산출물을 삭제하지 않았고 commit, push, reset, checkout을 수행하지 않았다.

### 남은 작업과 주의사항

- 커밋되지 않은 변경이 `feature/maintenance-work-log`에 남아 있다. 커밋·push·PR은 요청 시에만 한다.
  PR은 #19가 머지된 뒤 `main`을 대상으로 올리는 것이 깔끔하다.
- Phase 3 남은 범위: comment, attachment, 신고 metadata PATCH. Comment는 `CommentVisibility`와
  soft-delete 정책을 함께 결정해야 하고, attachment는 S3 presigned(ADR-008/010)가 얽혀 가장 크다.
- 열린 PR: #19(Visit + ADR 번역), #9(setup-java, dependabot 리베이스 대기),
  #16(Gradle 9.8.2, `check_repository.py:31-32` 해시 2건 갱신이 필요한 전용 작업).
- 전체 코드리뷰는 Phase 3 완료 후 인증 슬라이스부터 하나씩 수행한다. 생성 슬라이스 deferred 지적
  1·2·3·5·6·8번이 그대로 남아 있다.
- 사용자 지시: 앞으로 ADR과 PR 본문은 한국어로 쓴다. Frozen 계약 문서(`api-spec-v1.md`,
  `erd-v1.md`)와 커밋 메시지는 영어를 유지한다.

## 2026-11-07 - Visit 슬라이스 구현

- 사용자 승인으로 ADR-023을 Accepted로 전환했다. `complete`의 actual timestamp를 client가 제공하는
  것과 `RESIDENT`가 목록에서 `note`를 받지 않는 것이 제안대로 확정되었다. Frozen API specification,
  permission matrix, ERD(V9 물리 규칙)에 동기화하고 baseline hash 3건을 재계산했다. Q07은 resolved다.
- `V9__maintenance_visit.sql`: ERD대로 `maintenance_visit`을 만들고 세 user FK와 request FK 모두
  ON DELETE RESTRICT, status/entry_policy_snapshot CHECK, `scheduled_start < scheduled_end` CHECK,
  actual 쌍의 순서 CHECK, 그리고 actual timestamp가 `COMPLETED`일 때만 존재하도록 하는 CHECK를
  두었다. 마지막 제약이 `NO_ACCESS`/`CANCELED`가 소요 시간을 주장하지 못하게 막는다. 열린 visit
  하나를 보장하는 partial unique index `ux_visit_open_request`와 목록용
  `(request_id, scheduled_start DESC)`, worker용 index를 추가했다. V6/V7/V8은 수정하지 않고
  `ck_request_history_event_type`만 교체해 16개 event type을 허용한다.
- Domain: `MaintenanceVisit`은 생성 시 consent snapshot을 받고 그 두 필드를 `updatable = false`로
  두어 코드에서도 immutable하게 고정한다. `reschedule`은 구간이 실제로 움직였는지를 반환해 호출자가
  audit 행을 남길지 결정하게 한다. `complete`/`recordNoAccess`/`cancel`은 모두 `SCHEDULED`에서만
  동작하고 결과는 terminal이다. `VisitStatus` enum을 추가했다.
- Application: `MaintenanceVisitService`가 scheduling, patch, 세 outcome command, 목록을 제공한다.
  `requireManageAuthority`는 인가만 하고, 새 visit의 worker 해석은 `resolveVisitWorker`로 분리해
  scheduling만 active assignment를 요구한다. 목록 가시성은 request read 가시성을 재사용한다.
- API: 경로 6개를 추가하고 `SecurityConfiguration`에 등록했다. `anyRequest().denyAll()`이므로
  GET/PATCH/POST를 각각 명시해야 한다. 예외 핸들러에 `VISIT_NOT_FOUND`와
  `400 INVALID_VISIT_TIME` 매핑을 추가했다.
- **역할별 projection을 구조적으로 안전하게 만들었다.** ADR-023이 "나중에 누군가 staff DTO를
  재사용해 resident 경로가 `note`를 얻으면 안 된다"고 적은 지점이다. `VisitResponse`에 범용
  `from()`을 두지 않고 `forStaff`와 `forResident`만 두어 호출자가 반드시 선택하게 했고,
  `@JsonInclude(NON_NULL)`로 resident 응답에서는 `note` 키 자체가 사라진다. `VisitProjectionTest`가
  직렬화 결과에 `note` 키가 없음을 확인하고, 범용 `from()`이 존재하지 않는다는 것까지 reflection으로
  검증한다.
- PATCH의 note 의미는 단순화했다. 제공된 note가 교체하고 생략하면 유지한다. 처음에는 "생략 vs 명시적
  null"을 구분하려고 servlet filter를 참조했는데, ADR에 없는 의미를 발명한 것이고 존재하지 않는
  클래스였으므로 되돌렸다. V1에는 note를 지우는 경로가 없고 계약도 요구하지 않는다.

### 통합 테스트가 잡은 2건

- 첫 실행은 20 tests / 3 failures였다.
- (1) 2건은 `HttpComponentsClientHttpRequestFactory`가 test classpath에 없어
  `NoClassDefFoundError`였다. 새 의존성을 추가하지 않고 Spring 내장 `JdkClientHttpRequestFactory`로
  교체했다. 기본 simple factory는 PATCH를 보내지 못한다.
- (2) 1건은 **실제 구현 버그**였다. 닫힌 request의 `cancel`이 200이 아니라 409를 반환했다.
  `requireManageAuthority`가 인가와 "새 visit의 worker 해석"을 한 메서드에서 처리하면서 active
  assignment를 항상 요구했는데, ADR-022에 따라 close가 assignment를 종료하므로 닫힌 request에는
  active assignment가 없다. 그래서 ADR-023이 "`cancel`은 항상 가능해 닫힌 request에 남은 열린
  visit을 정리한다"고 정한 경로가 막혔다. 두 책임을 분리해 scheduling만 assignment를 요구하도록
  고쳤다. 계약, 마이그레이션, 에러 매핑은 바꾸지 않았다.

### 검증 결과

- 요청 순서대로 전부 통과했다: `gradlew --stop`(No Gradle daemons are running) →
  `python scripts/check_repository.py` → `git diff --check`(기존 LF/CRLF 경고만) →
  `check bootJar --no-daemon --console=plain` → `integrationTest --no-daemon --console=plain`.
- 최종 integrationTest 집계: **19 suites, 103 tests, 0 failures, 0 errors, 0 skipped.** Visit 신규
  기여는 20이다. 단위 `check`는 Checkstyle 3종과 ArchUnit 포함 통과했다.
- 캐시나 빌드 산출물을 삭제하지 않았고 commit, push, reset, checkout을 수행하지 않았다.

### 남은 작업과 주의사항

- 커밋되지 않은 변경이 `feature/maintenance-visit`에 남아 있다. 커밋·push·PR은 요청 시에만 한다.
- Phase 3 남은 범위: work log, attachment, comment, 신고 metadata PATCH. `WorkLog.visit_id`는 이제
  가리킬 테이블이 있다. Attachment는 S3 presigned(ADR-008/010)가 얽혀 가장 무겁다.
- Visit의 `worker_id`는 scheduling 시점의 active assignee다. 이후 재배정되면 `worker_id`가 former
  assignee인 visit이 남고 command 권한은 새 assignee로 간다. 의도된 이력이며 ADR-023에 기록했다.
- RequestHistory event type을 늘리는 슬라이스는 `ck_request_history_event_type`을 또 교체해야 한다.
  V7, V8, V9가 선례다.
- 열린 PR: #9(setup-java, dependabot 리베이스 대기), #16(Gradle 9.8.2, `check_repository.py`의
  wrapper 해시 2건 갱신이 필요한 전용 작업). #11과 #17은 근거를 코멘트로 남기고 닫았다.
- 전체 코드리뷰는 Phase 3 완료 후 인증 슬라이스부터 하나씩 수행한다. 생성 슬라이스 deferred 지적
  1·2·3·5·6·8번이 그대로 남아 있다.

## 2026-11-06 - ADR 전수 한국어화, Visit 계약 제안

- 베이스 정리: PR #18 병합 후 로컬 `main`을 `origin/main`으로 fast-forward하고
  `feature/maintenance-visit`를 생성했다. PR #2/#3/#4/#8/#13도 병합되어 Actions 버전과
  ArchUnit 1.5.1이 반영된 상태다.
- Proposed `ADR-023`(MaintenanceVisit 계약)을 작성하고 `open-questions.md`에 Q07로 등록했다.
  Frozen이 테이블 컬럼, `VisitStatus` 4개, 생성 가능한 request 상태, consent snapshot immutability,
  visit 완료가 request resolve가 아니라는 점, 여섯 경로, `INVALID_VISIT_TIME`/`VISIT_NOT_FOUND`를
  이미 정해두었고, ERD는 history event 예시가 완전한 enum이 아니라고 명시해 두었다. ADR-023은
  `worker_id`의 서버 유도, request당 열린 visit 하나와 partial unique index, PATCH 허용 필드,
  actual timestamp를 client가 제공하는 이유, terminal request에서 `cancel`만 허용, 과거 시각 허용,
  RESIDENT의 `note` 제외, version 미검사, 5개 event type과 V9를 제안한다.
- **사용자 결정: ADR 문서를 전수 한국어화한다.** Frozen 계약 문서 `api-spec-v1.md`와 `erd-v1.md`는
  영어를 유지한다. 두 파일은 DTO 시그니처·endpoint·error code 나열이 대부분이고 baseline hash
  churn을 피하기 위해서다.
- ADR-001~023 23개를 한국어로 다시 썼다. 한글 비율 22~41%로, 한국어 중심 문서인
  `open-questions.md`(24%)와 비슷하거나 높다. 보존한 것: 파일명, `Status:` 줄의 통제 어휘
  (Selected/Accepted/Proposed와 그 수식어), `Date:`, 구조 H2(`## Context`, `## Decision`,
  `## Alternatives`, `## Consequences`, `## Contract synchronization`), ADR-001~013의 이중 언어
  헤딩(`## Context / 배경`), 모든 코드 식별자·경로·상태값·컬럼명·SQL·URL. 번역한 것: 산문, H3
  하위 헤딩, H1 제목.
- 번역 검증: git HEAD와 비교해 23개 파일의 헤딩 구조, 표 행 수, backtick 코드 식별자 집합을
  대조했다. 공백 정규화 후 **식별자 유실 0건**이다. 처음 플래그된 4건은 원문에서 backtick span이
  줄바꿈으로 쪼개져 있던 artifact였다. 헤딩 차이는 의도한 H3·제목 번역뿐이다.
  `python scripts/check_repository.py`가 통과해 문서 간 링크도 전부 유효하다.
- 변경 파일: `docs/adr/ADR-001`~`ADR-023` 23개, `docs/adr/README.md`,
  `docs/architecture/open-questions.md`, `WORKLOG.md`
- 검증: `python scripts/check_repository.py` 통과. 문서 전용 변경이라 Gradle 검증은 실행하지 않았다.
  commit, push는 수행하지 않았다.
- 다음: ADR-023 승인 또는 수정. 특히 종료 전이와 배정 처리, RESIDENT의 `note` 가시성을 확정해야
  한다. 승인 후 Frozen 동기화와 V9 + visit 슬라이스 구현을 진행한다. 이후 작성하는 모든 ADR은
  한국어로 쓴다.

## 2026-11-04 - 신고생성 슬라이스 리뷰 결과 기록, Phase 3 조회 작업 착수

- 브랜치 정리: 로컬 `main`을 `origin/main`(`cd2f4b4`, PR #14 병합)으로 fast-forward하고
  `feature/query-maintenance-request`를 생성했다. `feature/create-maintenance-request`는 전량
  `origin/main`에 포함되어 diff가 비어 있다(병합 완료, 삭제 대기).
- 누락 기록 보완: 이전 10-07 항목들이 "no commit or push was performed"로 끝나 있으나, 실제로는 그 이후
  커밋 `40ff786`/`66f628c` 생성, push, PR #14 생성·병합(`cd2f4b4`)이 수행되었다.
- `7e1d717..66f628c`(신고생성 세로 슬라이스) 코드리뷰를 high 수준으로 실행했다. Frozen baseline 해시 8개
  재계산 일치, ArchUnit 규칙 6개 위반 없음, `P-`→`DF-<id>` 교체의 트랜잭션 내 격리와 응답 최종값,
  권한→404→409→400 순서, V6 CHECK 제약과 앱 검증 일치를 확인했다.
- **사용자 결정: 전체 코드리뷰는 Phase 3 완료 후 인증 슬라이스부터 처음부터 다시 수행한다.** 아래 지적
  8건은 지금 수정하지 않고 deferred 목록으로 보존하며, 일반화한 규칙만 `AGENTS.md`
  "코드 리뷰에서 확정된 구현 규칙"에 반영했다. 신규 코드는 그 규칙을 지킨다.

### Deferred 리뷰 지적 (Phase 3 완료 후 일괄 처리)

1. `maintenance/api/CreateMaintenanceRequest.java:8` — `contactBeforeEntry`가 primitive `boolean`이라
   필드 누락 시 400이 아니라 `false`로 저장된다. `@NotNull Boolean` 필요.
2. `maintenance/application/MaintenanceRequestCreationService.java:134` — `ZoneId.of(dormitory.getTimezone())`
   무방비. timezone은 `@NotBlank @Size(max=50)`만 검증되어 `"KST"` 같은 값이 저장되면 해당 기숙사의 모든
   신고 생성이 계약 외 500으로 실패한다. 동일 패턴 `ResidenceCommandService:158,167`. 근본 수정은 기숙사 생성 검증.
3. `maintenance/api/CreateMaintenanceRequest.java:8` — `description`에 `@Size` 상한 없음. JSON 본문 크기
   제한도 없어 TEXT에 대용량 저장이 가능하다.
4. `maintenance/api/MaintenanceRequestExceptionHandler.java:151` — `DataIntegrityViolationException` 및
   예상 외 예외 fallback 핸들러 없음. rollback 경로가 Spring 기본 에러 본문으로 나가 Frozen 표준 에러
   계약(`code`/`traceId`/`fieldErrors`)을 위반한다. `INTERNAL_ERROR` 핸들러가 레포 전체에 없다.
5. `maintenance/application/MaintenanceRequestCreationService.java:69` — `validateActiveRoom`이 소유권
   `requireCurrentResidence`보다 먼저 실행되고 conflict 메시지가 응답에 노출되어, 입주자가 `spaceId`를 훑어
   전체 space/building/dormitory의 존재·활성 상태를 열거할 수 있다.
6. `maintenance/application/MaintenanceRequestCreationService.java:149` — `entryPolicy()`가
   `IllegalArgumentException`만 잡지만 `Enum.valueOf(null)`은 NPE를 던진다. command record가 null을
   허용하므로 컨트롤러 외 호출자에서는 400 대신 500이 된다.
7. `maintenance/api/MaintenanceRequestExceptionHandler.java:95` — `code()` 기본 반환값이
   `"SPACE_NOT_FOUND"`. 예외 타입 추가 시 분기를 잊으면 컴파일 오류 없이 잘못된 Frozen 코드가 나간다.
8. `maintenance/application/MaintenanceRequestCreationService.java:119` — `validateActiveRoom`이
   `ResidenceCommandService`의 계층 탐색/활성 검사를 중복한다. location 규칙 변경 시 조용히 갈라진다.

- 변경 파일: `AGENTS.md`, `WORKLOG.md`
- 검증: 이번 변경은 문서 전용이다. Gradle 검증은 코드 변경이 없어 실행하지 않았다.
- Phase 3 조회 계약 공백을 조사하고 Proposed `ADR-020`을 작성했다. Frozen API 인벤토리에 세 read
  path가 이미 있으나 가시성 기준, 가시성 밖 단건 조회의 403/404, filter set, 페이징 경계·정렬,
  summary/detail DTO 분리, 상세의 sub-resource 포함 여부, `assigned-to-me`의 종료된 assignment
  처리, scope-less ADMIN 동작이 모두 미정임을 확인했다. `REQUEST_NOT_FOUND`는 이미 Frozen 404
  코드로 존재해 신규 에러 코드는 필요하지 않다.
- ADR-020을 ADR 인덱스에 Proposed로 등록하고 `open-questions.md`에 Q04로 기록했다. Frozen product
  문서와 baseline hash, Java, Flyway, 테스트는 변경하지 않았다.
- 변경 파일: `AGENTS.md`, `WORKLOG.md`, `docs/adr/ADR-020-maintenance-request-query-contract.md`,
  `docs/adr/README.md`, `docs/architecture/open-questions.md`
- 검증: `python scripts/check_repository.py` 통과, `git diff --check` 통과(기존 LF/CRLF 경고만).
  문서 전용 변경이라 Gradle 검증은 실행하지 않았다.
- 사용자 승인(2026-11-04)으로 ADR-020을 Accepted로 전환했다. 가시성 밖 단건 조회는 `404
  REQUEST_NOT_FOUND`, RESIDENT 가시성 anchor는 `reporterId`로 제안대로 확정되었다. Frozen API
  specification과 permission matrix에 read 가시성, 404/403 경계, filter set, 페이징 경계, 고정
  정렬, summary/detail DTO를 동기화하고 baseline hash 2건을 재계산했다. Q04는 resolved다.
- 구현 착수 직전에 ADR-020과 스키마의 불일치를 발견했다. V6에는 assignment 테이블도 `assignee_id`
  컬럼도 없어서 ADR-020의 WORKER 가시성, `GET /maintenance-requests/assigned-to-me`,
  `assigneeId` filter/field를 구현할 수 없다. ADR-020에 이 의존성을 명시했다.
- 사용자 결정: 배정 슬라이스를 먼저 구현하고 조회를 한 번에 완성한다. 조회 코드를 두 번 열지 않기
  위한 선택이다.
- Proposed `ADR-021`(배정 계약)을 작성했다. Frozen은 경로, transition, actor role·scope, ERD의
  `MaintenanceAssignment` 컬럼과 partial unique index까지 이미 정해두었고 error mapping만 명시적으로
  미뤄둔 상태였다. ADR-021은 command DTO, `404 WORKER_NOT_FOUND` / `409 INVALID_WORKER`,
  active assignee 재배정과 unique index 경합의 `409 REQUEST_ALREADY_ASSIGNED`,
  `VERSION_CONFLICT`의 경계, `REQUEST_ASSIGNED`/`REQUEST_REASSIGNED` 분리, V7 마이그레이션
  (V6 미수정, check constraint 교체), worker dormitory 무제약을 제안한다. ADR 인덱스에 Proposed로
  등록하고 `open-questions.md`에 Q05로 기록했다.
- 사용자 승인(2026-11-04)으로 ADR-021을 Accepted로 전환했다. `409 INVALID_WORKER`, duplicate
  assignee와 unique index 경합의 `409 REQUEST_ALREADY_ASSIGNED`, denormalized `assignee_id` 없는
  단일 진실 원천이 제안대로 확정되었다. Frozen API specification, permission matrix, ERD(V7 물리
  규칙)에 동기화하고 baseline hash 3건을 재계산했다. Q05는 resolved다.

### 구현: 배정 슬라이스 + 조회 슬라이스 (한 슬라이스)

- `V7__maintenance_assignment.sql`: ERD대로 `maintenance_assignment`를 만들고 네 FK 모두 ON DELETE
  RESTRICT, partial unique index `ux_assignment_active_request`,
  `(worker_id, assigned_at DESC)` index를 추가했다. `unassigned_at`/`unassigned_by_id` 동반
  NULL 여부와 시간 순서를 CHECK로 보강했다. V6는 수정하지 않고
  `ck_request_history_event_type`만 drop 후 재생성해 `REQUEST_ASSIGNED`/`REQUEST_REASSIGNED`를
  허용했다.
- Domain: `MaintenanceAssignment`(생성·`end`·`isActive`, 종료된 행 보존), `MaintenanceRequest`에
  named lifecycle command `markAssigned`(이전 status 반환)와 `isAssignable`/`matchesVersion`,
  누락된 `status_reason`/`resolved_at`/`closed_at` 매핑과 `getUpdatedAt`을 추가했다. public status
  setter는 없다. `RequestHistory`는 JSONB `metadata`를 받는 생성자를 추가했고 모든 컬럼을
  `updatable = false`로 두어 append-only를 코드에서도 고정했다.
- Application: `MaintenanceRequestAssignmentService`는 한 transaction에서 인가 → version → state →
  worker 검증 → 기존 assignment 종료 → 신규 생성 → `markAssigned` → history 한 행을 수행한다.
  인가를 state·reference 검증보다 먼저 두어 conflict 메시지로 타인 리소스 상태가 새지 않게 했다.
  `MaintenanceRequestQueryService`는 상세/목록/`assigned-to-me`를 제공하고 가시성 밖 상세를 404로
  돌린다. 페이징 경계는 0-based `page`, `1..100` `size`다.
- Infrastructure: 네이티브 가시성 쿼리에 ORDER BY를 포함하고 정렬 없는 `PageRequest`를 넘겨
  Spring Data가 property 이름을 덧붙이지 못하게 했다(Residence 슬라이스가 겪은 결함). 빈
  컬렉션이 네이티브 IN에 들어가지 못하므로 status·dormitory 필터는 sentinel 값을 넘기고 동반
  카운트 파라미터로 필터를 끈다. 목록의 `assigneeId`는 한 번의 배치 조회로 채워 N+1을 피한다.
- API: `GET /{id}`, `GET /maintenance-requests`, `GET /assigned-to-me`,
  `POST /{id}/assignments` 네 경로를 추가했다. `anyRequest().denyAll()`이므로
  `SecurityConfiguration`에 네 경로를 명시 등록했다. 목록 summary는 `description`과 출입 필드를
  제외하고 상세만 노출한다.
- 예외 핸들러: `REQUEST_NOT_FOUND`, `WORKER_NOT_FOUND`, `REQUEST_ALREADY_ASSIGNED`,
  `INVALID_WORKER`, `VERSION_CONFLICT`, 쿼리 400 매핑을 추가했다. 이번 기회에 AGENTS.md에 새로 박은
  규칙도 적용했다. `code()`의 추측성 기본값 `SPACE_NOT_FOUND`를 제거해 미지의 타입은 명시적으로
  실패하게 했고, `DataIntegrityViolationException`·`MethodArgumentTypeMismatchException`·
  `Exception` fallback을 추가해 표준 에러 계약을 우회하는 응답이 나가지 않게 했다.
- 테스트: `MaintenanceAssignmentTest`(도메인 lifecycle), `MaintenanceRequestTest` 확장(전이·version·
  status setter 부재), 핸들러 테스트 확장(신규 코드·fallback·추측성 기본값 거부),
  `MaintenanceRequestAssignmentIntegrationTest`(초기 배정·재배정·IN_PROGRESS 복귀·scope 403·
  404/409 매핑·duplicate assignee·stale version·terminal state·DB partial unique index·rollback),
  `MaintenanceRequestQueryIntegrationTest`(본인/타인 404 동일성·scope 가시성·former worker 읽기·
  역할별 목록·summary projection·assigneeId·정렬·필터·scope 밖 필터 403·scope 없는 ADMIN 403·
  페이징 경계·assigned-to-me active 전환)를 추가했다. `FoundationIntegrationTest`의 마이그레이션
  기대값을 `7`로 갱신하고 `SecurityBoundaryTest`에 신규 서비스 mock 2개를 추가했다.

### 통합 테스트가 잡은 버그: Hibernate flush 순서 vs partial unique index

- 첫 전체 실행은 69 tests / 2 failures였다. 두 실패 모두 재배정이었고, 재배정 요청이 200이 아니라
  409 `REQUEST_ALREADY_ASSIGNED`를 반환했다.
- 원인: Hibernate는 한 flush 안에서 insertion을 update보다 먼저 보낸다. 기존 assignment의
  `end()` UPDATE와 신규 assignment INSERT를 같은 flush에 두면, 기존 행의 `unassigned_at`이 아직
  NULL인 상태로 두 번째 활성 행이 INSERT되어 `ux_assignment_active_request`가 정당한 재배정을
  거부한다. 그 `DataIntegrityViolationException`을 경합으로 간주하는 catch가 409로 바꿨다.
- 수정: 종료된 assignment를 먼저 `saveAndFlush`해 UPDATE를 단독 flush로 내보낸 뒤 신규 행을
  INSERT한다. 마이그레이션, 계약, 에러 매핑은 바꾸지 않았다. 경합을
  `REQUEST_ALREADY_ASSIGNED`로 매핑하는 동작은 그대로 유지된다.

### 검증 결과

- 요청 순서대로 전부 통과했다: `gradlew --stop`(No Gradle daemons are running) →
  `python scripts/check_repository.py` → `git diff --check`(기존 LF/CRLF 경고만) →
  `check bootJar --no-daemon --console=plain` → `integrationTest --no-daemon --console=plain`.
- 최종 integrationTest 집계: **17 suites, 69 tests, 0 failures, 0 errors, 0 skipped.** 신규 기여는
  배정 10, 조회 12다. Docker Desktop을 기동한 뒤 PostgreSQL Testcontainers로 실행했다.
- 단위 `check`는 Checkstyle(main/test/integrationTest)과 ArchUnit을 포함해 통과했다.
- 캐시나 빌드 산출물을 삭제하지 않았고 commit, push, reset, checkout을 수행하지 않았다.

### 구현: lifecycle command 슬라이스 (ADR-022)

- 사용자 승인(2026-11-04)으로 ADR-022를 Accepted로 전환했다. 종료 전이가 active assignment를
  종료하고 `resolve`는 유지하는 결정이 제안대로 확정되었다. Frozen API specification, permission
  matrix, ERD(V8 물리 규칙과 duplicate chain 금지)에 동기화하고 baseline hash 3건을 재계산했다.
  Q06은 resolved다.
- `V8__maintenance_request_lifecycle.sql`: `ck_request_history_event_type`을 11개 event type으로
  교체하고(V6/V7 미수정), `duplicate_of_id` 자기참조 금지, status와 `duplicate_of_id`의 동반 조건,
  `closed_at`은 `resolved_at` 이후라는 CHECK 3개와 `(status, resolved_at)` index를 추가했다.
- Domain: `MaintenanceRequest`에 8개 named command(`start`/`hold`/`resume`/`resolve`/`close`/
  `reopen`/`reject`/`markDuplicate`)와 `isIn`, 단일 `transition` 헬퍼를 추가했다. `transition`이
  status 변경의 유일한 지점이며 `statusReason`을 매번 덮어쓰거나 지운다. public status setter는
  없다. `resolve`가 `resolvedAt`, `close`가 `closedAt`을 쓰고 `reopen`은 `resolvedAt`만 지운다.
- Application: `MaintenanceRequestLifecycleService`가 8개 전이를 제공한다. 네 worker 전이는 source
  state, event type, 호출할 named command만 다르므로 `Transition` 함수형 인터페이스로 한 본문을
  공유한다. 인가 → version → state 순서를 지키고 `Authority` enum으로 세 권한 유형을 나눈다.
  `WorkerNotAssignedException`을 추가해 `403 WORKER_NOT_ASSIGNED`와 `ACCESS_DENIED`를 분리했다.
- API: 8개 POST 엔드포인트, `LifecycleCommandRequest`/`MarkDuplicateRequest`,
  `SecurityConfiguration`에 8개 경로 명시 등록(`anyRequest().denyAll()` 때문), 핸들러에
  `WORKER_NOT_ASSIGNED` 매핑을 추가했다.
- `SecurityBoundaryTest`의 `skeletonNeverPretendsBusinessAuthorizationIsImplemented`는 `/resolve`가
  미구현이라는 전제로 403을 단언했다. ADR-022로 구현되었으므로 단언을 약화시키지 않고 아직
  미구현인 frozen 경로(visits/work-logs/comments/attachments, PATCH `/{id}`)로 의도를 옮겼고,
  구현된 lifecycle 경로가 deny-all에 더는 막히지 않는다는 테스트를 별도로 추가했다.

### 통합 테스트가 잡은 3건

- 첫 전체 실행은 83 tests / 3 failures였고 원인이 각각 달랐다. 2건은 테스트가 틀렸고 1건은 계약의
  허점을 드러냈다.
- (1) `resolvedAndTerminalStatesCannotBeAssigned`가 `duplicate_of_id` 없이 status를 DUPLICATE로
  강제해 V8의 `ck_maintenance_request_duplicate_status`에 걸렸다. 제약이 의도대로 동작한 것이므로
  테스트가 original을 함께 설정하도록 고쳤다.
- (2) `terminalStatesRefuseEveryFurtherCommandIncludingForASuperAdmin`이 모든 명령에 409를
  기대했으나 worker 전용 4개는 403이었다. 인가가 state보다 먼저 평가되고 SUPER_ADMIN은 WORKER
  role이 없으므로 올바른 동작이다. 테스트를 worker 명령 403 / admin·reporter 명령 409로 분리해
  이 순서를 명시적으로 검증하게 했다.
- (3) `reject`를 ASSIGNED 건에 호출해 409가 났다. frozen matrix가 `reject`를 REPORTED로 한정하기
  때문이다. 여기서 드러난 사실: **REPORTED 건은 active assignment를 가질 수 없으므로**(배정이 같은
  transaction에서 ASSIGNED로 옮긴다) "close/reject/mark-duplicate가 배정을 종료한다"는 규칙은 실제로
  `close`에만 적용된다. 규칙 자체는 세 전이 모두에 그대로 유지했다. 불변식이 그 우연에 의존하지
  않게 하고, 나중에 source state를 넓히는 슬라이스가 공백 대신 올바른 동작을 물려받게 하기
  위해서다. 이 관찰을 ADR-022 Consequences에 기록했다. 계약과 Frozen 문서는 바꾸지 않았다.

### lifecycle 슬라이스 검증 결과

- 요청 순서대로 전부 통과했다: `gradlew --stop`(No Gradle daemons are running) →
  `python scripts/check_repository.py` → `git diff --check`(기존 LF/CRLF 경고만) →
  `check bootJar --no-daemon --console=plain` → `integrationTest --no-daemon --console=plain`.
- 최종 integrationTest 집계: **18 suites, 83 tests, 0 failures, 0 errors, 0 skipped.** lifecycle
  신규 기여는 14다. 단위 `check`는 Checkstyle 3종과 ArchUnit 포함 통과했다.
- 캐시나 빌드 산출물을 삭제하지 않았고 commit, push, reset, checkout을 수행하지 않았다.

### 남은 작업과 주의사항

- 커밋되지 않은 변경이 `feature/query-maintenance-request`에 남아 있다. 커밋·push·PR은 요청 시에만 한다.
- Phase 3 남은 범위: 신고 metadata PATCH, visit, work log, attachment, comment. 전부 계약 확인 →
  필요하면 ADR → 승인 → 구현 순서를 지킨다. 상태 전이 8개는 ADR-022로 완료했다.
- RequestHistory event type을 늘리는 슬라이스는 `ck_request_history_event_type`을 또 교체해야 한다.
  V7과 V8이 그 선례다.
- 전체 코드리뷰는 사용자 결정대로 Phase 3 완료 후 인증 슬라이스부터 처음부터 수행한다. 위
  deferred 목록 8건이 그 대상이며, 이번 슬라이스에서 4번(fallback 핸들러)과 7번(추측성 기본값)은
  신규 코드 기준으로 이미 해소했다. 1·2·3·5·6·8번은 생성 슬라이스에 그대로 남아 있다.

## 2026-10-06 - MaintenanceRequest creation vertical slice completion follow-up

- Completed the ADR-019 create slice currently present on `feature/create-maintenance-request`:
  V6 adds `maintenance_request` and append-only `request_history`, including enum checks,
  referential constraints, request/history lookup indexes, and the `REQUEST_CREATED` event check.
- The maintenance API/application/domain/infrastructure packages provide only
  `POST /api/v1/maintenance-requests`.  The service owns one transaction: it verifies the JWT
  RESIDENT role, current active Residence ROOM and active location hierarchy, category state and
  facility-space/state rules; allocates the identity, assigns `DF-<id>`, and stores exactly one
  `REQUEST_CREATED` history row. `OUT_OF_SERVICE` is accepted and `RETIRED` is rejected.
- Added typed 400 mapping for invalid entry policy and invalid preferred time, standard trace IDs
  in feature errors, Clock-based current-residence/time handling, and a SecurityBoundary MVC mock
  for the newly registered controller dependency. Existing domain and Testcontainers API tests
  cover the supplied success, authorization/conflict, facility-state, missing-resource and
  malformed-entry-policy paths.
- Verification: `compileJava compileTestJava` completed successfully before the final MVC-test
  mock adjustment; `checkstyleMain checkstyleTest` produced no Checkstyle errors. The initial
  `check bootJar` executed 44 tests and found only the missing MVC mock (now fixed). The targeted
  rerun could not compile because Windows denied access to the pre-existing Gradle cache JAR
  `spring-security-oauth2-resource-server-6.5.11.jar`; it is an environment/cache access failure,
  not a passing gate. `check bootJar`, `integrationTest`, and repository guard remain required.
- No commit or push was performed. Remaining product scope is intentionally unchanged: request
  reads/listing/PATCH, assignment, lifecycle transitions, visits, attachments and comments are
  not implemented.

## 2026-10-02 - MaintenanceRequest creation vertical slice

- Implemented the approved ADR-019 create slice only: V6 creates `maintenance_request` and
  append-only `request_history`; the new maintenance feature owns the request/history aggregates,
  boundary ports/adapters, and `POST /api/v1/maintenance-requests`.
- Creation is one transaction: validate RESIDENT/current Residence ROOM and active references,
  allocate the request ID, set `DF-<id>`, and append exactly one `REQUEST_CREATED` history row.
  Category default priority and initial `REPORTED` status are server-owned. Facility space mismatch
  and RETIRED state return `409 INVALID_REQUEST_STATE`; OUT_OF_SERVICE remains allowed.
- Added a domain unit test and PostgreSQL Testcontainers API regression coverage for successful
  creation/history, role/current-residence/facility conflicts, OUT_OF_SERVICE acceptance, missing
  references, and malformed EntryPolicy. Listing/detail/PATCH, assignment, lifecycle commands,
  visits, attachments, and comments remain unimplemented.
- Verification so far: `compileJava` passed and `git diff --check` passed. Gradle test tasks were
  attempted but did not return a completion status in the execution window after compiling test
  classes; `gradlew --stop` reported no running daemon. Full `check bootJar` and `integrationTest`
  remain to be run to completion.
- No commit or push was performed.

## 2026-10-02 - ADR-019 V1 approval and Frozen contract synchronization

- Human approval accepted ADR-019. V1 reporting is limited to an authenticated RESIDENT's current
  Residence ROOM; common-area and another resident's room reporting are not supported. A supplied
  `OUT_OF_SERVICE` Facility remains reportable, a `RETIRED` Facility is denied, and the public
  request number is the server-generated `DF-<id>` value.
- Synchronized the exact create DTO, server-owned initial values, reference checks, preferred-time
  rule, response, 400/404/409 semantics, and atomic `REQUEST_CREATED` RequestHistory row into the
  Frozen API, permission matrix, and ERD. Q03 is resolved and ADR-019 is Accepted.
- No Java source, test, Flyway migration, build file, commit, or push was changed.
- Changed files: `docs/adr/ADR-019-maintenance-request-creation-contract.md`,
  `docs/adr/README.md`, `docs/architecture/open-questions.md`,
  `docs/product/api-spec-v1.md`, `docs/product/permission-state-matrix-v1.md`,
  `docs/product/erd-v1.md`, `PROJECT_CONTEXT.md`, `WORKLOG.md`, and the Frozen hash manifest.
- Verification: `python scripts/check_repository.py`, `python scripts/test_check_repository.py`,
  and `git diff --check` passed. `backend` `gradlew check bootJar` could not start because the
  pre-existing modified `backend/build.gradle` begins with non-Gradle text and fails parsing at
  line 1; Gradle also reported denied access to its existing problems report. `integrationTest`
  was not run because it uses the same broken build script.
- Next: implement the request-create vertical slice only in a separately requested change; it must
  follow ADR-019 and preserve the create transaction's RequestHistory row.

## 2026-10-02 - Phase 3 create-request contract proposal

- Phase 2 merge commit `7e1d717`을 기준으로 `feature/create-maintenance-request`를 생성했다.
- Frozen V1가 `POST /maintenance-requests`의 DTO, reportable Space authorization,
  reference state, request-number, preferred-time, and initial-history semantics를 정하지
  않은 것을 확인했다. 추측 구현을 피하기 위해 Proposed ADR-019와 open question Q03을
  추가했다.
- ADR-019는 RESIDENT current-residence room reporting, server-owned `REPORTED` status와
  category default priority, `DF-<id>` request number, retired facility denial / out-of-service
  facility reporting, preferred-time range, 그리고 atomic `REQUEST_CREATED` history를
  제안한다.
- No Java, Flyway, Frozen product document, frozen hash, test, commit, or push was changed.
- Next: human approval or revision of ADR-019; only then synchronize Frozen documents and
  implement the request-create vertical slice.

## 2026-10-01 - Phase 2 final quality gate passed

- Final Residence pageable-query review fixed PostgreSQL native SQL date casting and prevented
  Spring Data from appending Java property sort names to the native `start_date`/`id` ordering.
  SecurityBoundaryTest now supplies the new query-service dependency in its MVC slice.
- Verification passed: `compileJava`, `test`, targeted Residence Testcontainers integration,
  `check bootJar`, full `integrationTest` (14 suites, 40 tests, 0 failures, 0 errors, 0 skipped),
  `python scripts/check_repository.py`, and `git diff --check`.
- No commits, pushes, resets, stashes, checkouts, or build-result deletion were performed.
- Phase 3 handoff: preserve the approved Phase 2 structure/Residence contracts, scope boundary,
  explicit command endpoints, and Residence exclusion constraint; do not expand them while adding
  MaintenanceRequest workflow behavior.

## 2026-10-01 - Phase 2 Residence contract alignment and audit

- Aligned Accepted ADR-018 and frozen Residence contract with current-only creation:
  `CreateResidenceRequest` now has only `residentId`, `roomSpaceId`, and `startDate`; closed
  historical creation and create-time `endDate` are not a V1 path. The ADR now records allowed
  two-command same-day end-then-create movement.
- Added the admin filtered page endpoint and RESIDENT self page endpoint. Both use stable
  `startDate DESC, id DESC` ordering, page/size bounds, per-room Dormitory scope filtering, and
  the required admin filter rule. Scope-less ADMIN and explicit out-of-scope room filters are 403.
- Preserved V5 PostgreSQL `btree_gist` exclusion protection and added named-constraint mapping to
  `409 RESIDENCE_PERIOD_OVERLAP`. The Residence Testcontainers test now also directly exercises
  the database exclusion constraint.
- Synchronized `erd-v1`, `api-spec-v1`, permission matrix, database/security architecture notes,
  open-question register, and frozen baseline hashes. `python scripts/check_repository.py` and
  `git diff --check` passed.
- Verification: `gradlew test --no-daemon --console=plain` and `gradlew check bootJar --no-daemon
  --console=plain` passed using local Temurin 21. Targeted `ResidenceIntegrationTest` passed
  against PostgreSQL Testcontainers (1 test, 0 failures/errors). Full `integrationTest` was
  attempted; its first attempt failed because an already-running DormFix Gradle worker held
  `build/test-results/integrationTest/binary/output.bin`. No files were removed; `gradlew --stop`
  stopped the proven DormFix daemon. The subsequent full run exceeded the tool execution window,
  so full-suite completion remains unverified.
- Remaining: split and expand Residence integration coverage for all role, pagination, invalid
  input, inactive hierarchy, same-day move, and multi-resident scenarios before declaring Phase 2
  complete. Re-run the full `integrationTest` to completion after ensuring no prior Gradle worker
  is active. Do not update PROJECT_CONTEXT to Phase 2 complete until that gate and coverage pass.

## 2026-09-30 - Phase 2 contract proposals; implementation held

- Added proposed ADR-017 for MaintenanceCategory reactivation and proposed ADR-018 for Residence
  management. They contain the exact proposed API, role/scope authorization, state/period rules,
  error meanings, alternatives, and persistence direction.
- Updated `docs/architecture/open-questions.md` to distinguish these approval-gated proposals from
  the existing Frozen contract. Updated the ADR index to label ADR-017/018 as Proposed.
- No Java code, Flyway migration, test, Frozen product document, frozen hash, commit, push, or
  branch state was changed in this design pass.
- Human approval is required before contract synchronization or implementation. In particular,
  approve the Residence half-open date model, current-ending behavior, no-future-reservation
  policy, move flow, role matrix, and PostgreSQL exclusion-constraint direction; also approve the
  explicit Category reactivate command.
- Verification: document-only `python scripts/check_repository.py` and `git diff --check` passed.
  Do not treat the existing implementation as contract authority.

## 2026-09-30 - Phase 2 structure-management completion pass

- Completed Facility administration vertical slice: scoped ADMIN/SUPER_ADMIN create and metadata PATCH,
  plus explicit out-of-service, reactivate, and retire commands. Facility PATCH cannot bind status and
  RETIRED remains terminal.
- Completed MaintenanceCategory administration vertical slice: SUPER_ADMIN create, allow-listed metadata
  PATCH, explicit deactivate/reactivate, immutable create-only parentId, and inactive-parent protection
  for child creation/reactivation.
- Preserved V3/V4 migrations, existing structure read APIs, and Dormitory/Building/Space admin APIs.
  Security now authenticates `/api/v1/admin/**` and leaves the Facility scope decision in the application
  command service; the existing SUPER_ADMIN-only commands retain their application checks.
- Added PostgreSQL/Testcontainers API coverage for Facility scope/lifecycle, Category authorization,
  parentId patch rejection, and inactive parent conflicts. The suite also exercises the existing V3/V4
  migration path.
- Changed areas: `backend/src/main/java/com/dormfix/catalog/**`, Facility/Category ports and domain models,
  `SecurityConfiguration`, structure error advice, security boundary test, and catalog integration test.
- Verification: `backend` `gradlew test`, `gradlew check bootJar`, and `gradlew integrationTest` passed
  with the repository JDK 21 and PostgreSQL Testcontainers; see current handoff for final guard results.
- Remaining decision: Residence cannot be implemented safely. Frozen ERD leaves date boundary/overlap open,
  while frozen API lacks Residence paths, DTOs, authorization, close/replace history semantics, and error
  mapping. Recorded in `docs/architecture/open-questions.md`. Category reactivate is required by this
  Phase request and parent-reactivation policy but absent from the frozen API table; recorded for approved
  contract synchronization.
- Phase 3 handoff: do not assume Residence semantics or silently promote category reactivate into the
  frozen API contract. Maintenance Request work must consume Structure IDs and preserve the aggregate,
  authorization, and lifecycle invariants in `AGENTS.md`.

## 2026-09-20 - Admin structure API contract frozen

- 사용자가 승인한 Admin API 계약을 ADR-016으로 확정했다.
- API inventory에 Dormitory/Building/Space/Facility/MaintenanceCategory 관리 path와 allow-listed DTO를 기록했다.
- Dormitory name은 V1 unique가 아니며 duplicate-name 409를 제거했다.
- Facility command path를 `/out-of-service`, `/reactivate`, `/retire`로 확정하고 `RETIRED` terminal 전이를 문서화했다.
- MaintenanceCategory `parentId`는 create-only로 확정했으며 category move API는 V1에서 제공하지 않는다.
- API, permission matrix, security guidance, open-question register, ADR index 및 PROJECT_CONTEXT를 동기화했다.
- 변경 파일: `docs/product/api-spec-v1.md`, `docs/product/permission-state-matrix-v1.md`, `docs/adr/ADR-015-structure-management-authorization.md`, `docs/adr/ADR-016-admin-structure-api-contract.md`, `docs/adr/README.md`, `docs/architecture/security.md`, `docs/architecture/open-questions.md`, `PROJECT_CONTEXT.md`, `WORKLOG.md`, `docs/product/frozen-baseline.sha256.json`
- Java Controller/Application Service는 구현하지 않았다.
- 검증: `python scripts/check_repository.py` 통과; `git diff --check` 통과. Java/Gradle/Docker 검증은 요청 범위 밖이라 실행하지 않았다.

이 파일은 작업 간 인수인계를 위한 누적 로그다. 최신 기록을 위에 추가하고, 이미 기록된 내용을 임의로 지우지 않는다.

## 현재 handoff — 2026-09-14

- 현재 브랜치: `main`
- Authentication Phase 1 commit `2984092b48ff4d7cb1cffa4507492b2777a5c79c`를 생성하고 `origin/feature/authentication`에 push한 뒤 `main`에 fast-forward merge했다.
- `main`도 같은 commit으로 `origin/main`에 push했다.
- repository guard, Gradle `test`, Checkstyle, ArchUnit, PostgreSQL Testcontainers `integrationTest`, `check bootJar` 검증을 통과했다.
- 현재 남은 working-tree 변경은 이 handoff 파일을 commit하기 전의 `AGENTS.md`, `PROJECT_CONTEXT.md`, `WORKLOG.md`뿐이다.
- 다음 작업은 이 파일과 `AGENTS.md`, `docs/README.md`를 먼저 읽고, 사용자가 요청한 범위에서만 진행한다.

이 아래의 과거 기록은 각 기록 당시의 상태를 보존한 historical log다. 현재 남은 작업과 브랜치 상태는 이 handoff와 최신 날짜 항목을 기준으로 확인한다.

## 2026-09-13 — Login vertical slice와 JWT access-token issuance 구현

### 수행한 작업

- `POST /api/v1/auth/login`을 공개 endpoint로 추가하고 email trim/lowercase normalize, 사용자 조회, password 검증, ACTIVE 상태 검증을 구현했다.
- 성공한 login transaction에서 `last_login_at`과 `updated_at`을 같은 초 단위 시각으로 갱신한다.
- application의 `AccessTokenIssuer` port와 infrastructure의 Spring Security JOSE/Nimbus RS256 adapter를 추가했다.
- JWT에 key ID, issuer, audience, subject user ID, roles, `iat`, `nbf`, 30분 `exp`, `jti`를 기록한다.
- RSA X.509 DER public key와 PKCS#8 DER private key의 Base64 값, issuer, audience, key ID를 환경설정으로만 받도록 구성했다.
- 존재하지 않는 email, 잘못된 password, SUSPENDED/WITHDRAWN 상태를 동일한 `401 INVALID_CREDENTIALS`로 처리하여 계정 상태를 노출하지 않는다.
- login request/response DTO, API/application/infrastructure 테스트와 실제 RSA signature 검증을 포함한 PostgreSQL Testcontainers 테스트를 추가했다.

### 변경한 파일

- `backend/build.gradle`
- `backend/src/main/java/com/dormfix/identity/api/LoginController.java`
- `backend/src/main/java/com/dormfix/identity/api/LoginExceptionHandler.java`
- `backend/src/main/java/com/dormfix/identity/api/LoginRequest.java`
- `backend/src/main/java/com/dormfix/identity/api/LoginResponse.java`
- `backend/src/main/java/com/dormfix/identity/application/AccessTokenIssuer.java`
- `backend/src/main/java/com/dormfix/identity/application/IssuedAccessToken.java`
- `backend/src/main/java/com/dormfix/identity/application/LoginCommand.java`
- `backend/src/main/java/com/dormfix/identity/application/LoginRejectedException.java`
- `backend/src/main/java/com/dormfix/identity/application/LoginResult.java`
- `backend/src/main/java/com/dormfix/identity/application/LoginService.java`
- `backend/src/main/java/com/dormfix/identity/domain/User.java`
- `backend/src/main/java/com/dormfix/identity/infrastructure/JwtAccessTokenIssuer.java`
- `backend/src/main/java/com/dormfix/identity/infrastructure/JwtConfiguration.java`
- `backend/src/main/java/com/dormfix/identity/infrastructure/JwtProperties.java`
- `backend/src/main/java/com/dormfix/identity/infrastructure/SpringDataUserRepository.java`
- `backend/src/main/java/com/dormfix/platform/config/SecurityConfiguration.java`
- `backend/src/test/java/com/dormfix/identity/api/LoginControllerTest.java`
- `backend/src/test/java/com/dormfix/identity/application/LoginServiceTest.java`
- `backend/src/integrationTest/java/com/dormfix/identity/api/LoginIntegrationTest.java`
- `backend/src/integrationTest/java/com/dormfix/test/TestJwtKeys.java`
- 기존 full-context/security 테스트와 identity package 문서를 JWT 설정에 맞춰 갱신했다.
- `.env.example`, `compose.yml`, `infra/production/app.env.example`
- `docs/architecture/security.md`, `docs/development/local-development.md`

### 검증한 내용

- `python scripts/check_repository.py`: 통과
- `backend/gradlew check bootJar`: 통과
- `backend/gradlew integrationTest --rerun-tasks`: PostgreSQL 17.6 Testcontainers에서 13개 통과, 실패/skip 0
- RS256 signature, `kid`, issuer, audience, subject, roles, `iat`/`nbf`, 30분 expiry와 DB `last_login_at` 갱신을 검증했다.
- 첫 integration 실행에서 JWT NumericDate의 초 단위와 response Instant의 nanosecond 차이로 1개 assertion이 실패했다. Login command 시각을 초 단위로 정규화한 뒤 전체 재실행이 통과했다.
- `docker compose config --quiet`: 최종 통과. 첫 검증 helper는 host PowerShell의 RSA DER export API 부재로 실패했으며 비밀이 아닌 Base64 placeholder로 Compose interpolation만 재검증했다.
- `docker build -t dormfix:login-validation backend`: 통과하며 이미지 내부 `check bootJar`도 통과했다.
- private key나 실제 credential이 저장소에 기록되지 않았음을 확인했다.

### 남은 작업

- JWT bearer authentication filter/resource-server verification
- `/api/v1/me`
- refresh-token 발급·rotation endpoint와 login response의 refresh token
- logout/revocation endpoint

### 다음 작업자가 알아야 할 주의사항

- 현재 login response는 이번 요청 범위에 따라 access token만 반환한다. 확정 정책의 refresh token 반환은 refresh slice에서 원자적으로 완성해야 한다.
- app 실행에는 `DORMFIX_SECURITY_JWT_ISSUER`, `DORMFIX_SECURITY_JWT_AUDIENCE`, `DORMFIX_SECURITY_JWT_KEY_ID`, public/private Base64 DER key 설정이 필요하다.
- bearer verification은 아직 연결하지 않았으므로 signup/login 외 business traffic은 계속 deny한다.
- signing key와 token/password는 로그, error, fixture 파일에 남기지 않는다.

## 2026-09-13 — 작업 기억 자동 이어받기 체계 추가

### 수행한 작업

- 이전 작업을 별도 명령 없이 이어받을 수 있도록 프로젝트 기억 문서 체계를 추가했다.
- `AGENTS.md`에 작업 시작 시 자동 확인하고 종료 시 로그를 갱신하는 규칙을 추가했다.

### 변경한 파일

- `AGENTS.md`
- `PROJECT_CONTEXT.md`
- `WORKLOG.md`

### 검증한 내용

- 현재 브랜치: `feature/authentication`
- 기존 사용자 변경사항 3개가 있었으며 보존했다.
- 최근 커밋과 `docs/README.md`의 문서 권위 체계를 확인했다.

### 남은 작업

- 없음. 이후 모든 작업에서 이 파일의 최신 기록을 먼저 확인한다.

### 다음 작업자가 알아야 할 주의사항

- 기존 변경사항을 덮어쓰지 않는다.
- Product V1 frozen 문서와 `docs/architecture/open-questions.md`를 우선한다.
- 작업 종료 시 이 로그에 새 날짜별 항목을 추가한다.
-
## 2026-09-14 - Login slice final verification follow-up

- Added fail-fast validation that JWT public/private RSA keys use the same modulus.
- Re-ran repository checks, Gradle check/bootJar, and PostgreSQL Testcontainers integration tests; all passed.
- Rebuilt the Docker image and revalidated Compose configuration successfully.
- Remaining scope is unchanged: bearer verification/filter, /me, refresh/rotation, and logout are not implemented.
- 2026-09-14 follow-up: implemented RS256 Bearer validation and `GET /api/v1/me`; full Docker `check bootJar` passed, and all 15 PostgreSQL Testcontainers integration tests passed.
- Bearer integration coverage includes missing token, expired token, future `nbf`, invalid signature, issuer and audience failures returning 401. Refresh/logout remain deferred.
- 2026-09-14 refresh follow-up: login now issues a 32-byte URL-safe opaque refresh token and stores only its SHA-256 hash with a 14-day expiry.
- Added `/api/v1/auth/refresh` rotation: the existing session is revoked before a replacement session is saved; revoked, expired, reused, and non-ACTIVE-user tokens are rejected with 401. Raw refresh tokens are not logged or persisted.
- Docker `check bootJar` passed and all 17 PostgreSQL Testcontainers integration tests passed. Logout remains deferred.
- 2026-09-14 logout follow-up: added `POST /api/v1/auth/logout`; it hashes the supplied refresh token, revokes the matching session, and returns 204. Access tokens remain stateless with no blacklist.
- Added regression coverage proving logout makes the same refresh token fail at `/api/v1/auth/refresh`; raw refresh tokens are not logged or persisted. Full PostgreSQL Testcontainers integration suite passed: 18 tests.
- 2026-09-14 path-only cleanup: moved `TokenPairResult.java` from `identityapplication` to `identity/application`; file bytes and package declaration were preserved.
- 2026-09-16: reviewed authoritative Dormitory/Building/Space/Facility/MaintenanceCategory ERD, API, database, permission, and scope documents for `feature/manage-dormitory-structure`; no code or migration was added. Management write DTO/path details, nullability/defaults, FK delete actions, and dormitory scope remain unresolved where documented.
- 2026-09-16: confirmed V1 physical rules for the dormitory structure and added `V3__dormitory_structure.sql` for Dormitory → Building → Space → Facility plus MaintenanceCategory self-reference. PostgreSQL 17.6 SQL application, repository guard, and diff check passed; Java code was not added.
- 2026-09-16 Phase 2 handoff: implemented only JPA domain models and string enums for Dormitory, Building, Space, Facility, and MaintenanceCategory under `location.domain`/`catalog.domain`; all aggregate FKs remain scalar `Long` IDs with no bidirectional associations, CascadeType.ALL, or eager loading. `test checkstyleMain checkstyleTest` passed in Docker JDK. `integrationTest` reached the existing `FoundationIntegrationTest` and failed because its migration version assertion still expects `2` after V3; no application failure was established before the run was interrupted. Next step is to update only V3-related test assertions and rerun PostgreSQL Testcontainers validation. No Repository/API/Application Service was added.
- 2026-09-16 Phase 2 continuation: updated V3-related FoundationIntegrationTest assertions and added PostgreSQL JPA mapping coverage. Full `integrationTest` and Gradle `check` passed in Docker JDK; repository guard and diff check passed. No Repository/API/Application Service was added.
- 2026-09-16: implemented the six frozen Dormitory Structure GET endpoints with read-only application services and explicit response DTOs; entities are not returned at the HTTP boundary. Added authenticated access, stable 404 error responses, and PostgreSQL Testcontainers API coverage. Gradle `check`, full `integrationTest`, repository guard, and diff check passed. Admin create/update/deactivate APIs remain unimplemented.
- 2026-09-18: accepted ADR-014 and resolved Q02 for V1 administrator scope storage using `admin_dormitory_scopes`; added immutable `V4__admin_dormitory_scopes.sql` with composite PK, explicit RESTRICT FKs, and reverse lookup index. Added PostgreSQL Testcontainers coverage for schema objects, duplicate PK rejection, and orphan FK rejection. No Java Entity/Repository/API was added.
- 2026-09-18 verification: Docker-backed PostgreSQL `integrationTest` passed. Initial attempts without a compatible JAVA_HOME were environment failures only; rerun with temporary JDK 21 completed successfully.
- 2026-09-18: implemented scalar-ID JPA model and minimal Repository adapter for `admin_dormitory_scopes` using `AdminDormitoryScopeId`/`@EmbeddedId`; added PostgreSQL Testcontainers coverage for save/query/delete and composite-PK duplicate rejection. `checkstyleMain`, `checkstyleTest`, targeted scope integrationTest, and full integrationTest passed. No scope authorization service or Admin API was added.
- 2026-09-18: added `DormitoryScopeAuthorizationService` for SUPER_ADMIN global access and ADMIN explicit-scope access; scope-less ADMIN, RESIDENT, and WORKER are denied via an `AccessDeniedException` with the existing "Access is denied." contract. Added role/scope unit and PostgreSQL integration coverage. Admin CRUD/API remains unimplemented.
- 2026-09-18: accepted ADR-015 and synchronized the Frozen permission matrix, API inventory, security guidance, and open-question register. Confirmed SUPER_ADMIN-only Dormitory/Building/Space management, scoped ADMIN/SUPER_ADMIN Facility management, SUPER_ADMIN-only global MaintenanceCategory, no parent deactivation propagation, inactive-parent creation/reactivation blocking, and no hard delete. Updated the canonical frozen baseline hashes; no Java or migration changes.
- 2026-09-18: implemented `DormitoryScopeResolutionService` for Space → Building → Dormitory and Facility → Space → Building → Dormitory resolution, delegating resolved IDs to existing scope authorization. Added Facility ID lookup port/adapter, `FACILITY_NOT_FOUND` mapping, unit coverage for path/delegation/404, and PostgreSQL integration coverage for 403/404. Admin Controller/CRUD remains unimplemented.
- 2026-09-18 verification: resolved the initial ArchUnit catalog/location cycle by introducing the narrow `FacilityScopeLookup` application port and catalog infrastructure adapter. Full unit tests, ArchitectureTest, Checkstyle, targeted and full PostgreSQL integrationTest passed.
- 2026-09-23: implemented ADR-016 Admin write APIs for Dormitory, Building, and Space only. Added create, metadata PATCH, explicit deactivate, and explicit reactivate commands; all require SUPER_ADMIN at the Security and application boundaries. PATCH DTOs are allow-listed and reject direct `active` changes. Creation/reactivation below inactive parents returns 409 `INACTIVE_PARENT`; parent deactivation does not cascade. Added unit tests and PostgreSQL Testcontainers API coverage for authorization, lifecycle commands, active-field protection, and inactive-parent conflicts. Unit/API compilation, ArchitectureTest, and Checkstyle passed. PostgreSQL integrationTest compiled but could not run because Docker daemon was unavailable in the environment.

## 2026-10-07 - MaintenanceRequest creation quality-gate handoff

- Ran the requested gate sequence on `feature/create-maintenance-request` without deleting Gradle caches or build outputs. With the repository-local JDK 21 and Gradle home, `gradlew --stop` completed (`No Gradle daemons are running`), `python scripts/check_repository.py` passed, and `git diff --check` passed (only existing LF/CRLF warnings). `check bootJar --no-daemon --console=plain` passed before the follow-up fix.
- The first `integrationTest` attempt failed before test execution because Docker Desktop was stopped; all 15 suites reported Testcontainers `initializationError`. Docker Desktop was started, `docker version` then confirmed the `desktop-linux` engine, and the full integration suite was rerun.
- The Docker-backed rerun executed 15 suites / 43 tests. Only `MaintenanceRequestCreationIntegrationTest` had failures: 2 failures, 0 errors, 0 skipped. Both successful-create assertions received the downstream 403/500 response caused by `maintenance_request.request_number` being NULL on the first IDENTITY insert; the log records PostgreSQL SQLState 23502 and the failing `saveAndFlush` at `MaintenanceRequestCreationService.java:84`.
- Minimal code fix applied, without changing V6 or any migration: `MaintenanceRequest` now uses the existing PostgreSQL identity backing sequence via JPA `SEQUENCE` allocation; `MaintenanceRequestRepository` exposes concrete `save`; creation saves to allocate the ID, assigns `DF-<id>`, then flushes. Changed files: `backend/src/main/java/com/dormfix/maintenance/domain/MaintenanceRequest.java`, `backend/src/main/java/com/dormfix/maintenance/application/MaintenanceRequestRepository.java`, and `backend/src/main/java/com/dormfix/maintenance/application/MaintenanceRequestCreationService.java`.
- Post-fix targeted integration-test compilation was blocked by a recurring Windows access denial for the pre-existing Gradle cache file `C:\Users\phili\Desktop\DORMFIX\.tools\gradle-home\caches\modules-2\files-2.1\org.springframework.security\spring-security-oauth2-resource-server\6.5.11\7f28ddc2ffb134af69da3f9efb3e27ac1e50db4f\spring-security-oauth2-resource-server-6.5.11.jar`. Per request, do not delete/repair the cache or kill unknown processes; next continuation should diagnose the locking process/file only, then resume the gate if the environment is clear.
- No commit, push, reset, checkout, cache deletion, or build-result deletion was performed. Remaining work: diagnose the JAR lock, update this log with the result, then rerun the complete requested sequence from `gradlew --stop` through the full `integrationTest` and record final suite/test/failure/error/skip totals.

## 2026-10-07 - MaintenanceRequest creation quality gate completed

- Resumed from the handoff above. The reported resource-server JAR access denial was diagnosed read-only: no Java/Gradle process was running, `exclusive-read-open` on the exact JAR succeeded, ACLs grant the user and `CodexSandboxUsers` Modify access, and `openfiles /query` could not enumerate handles because system open-file tracking requires elevation. No cache file was deleted or repaired; Gradle was run in an authorized context thereafter.
- The first post-fix attempt using JPA `SEQUENCE` was rejected by Hibernate schema validation because V6 creates an identity column but no separately visible `maintenance_request_id_seq`. That mapping was reverted. Final minimal fix keeps `GenerationType.IDENTITY`, initializes a private 30-character pending request number for the first NOT NULL insert, and replaces it with `DF-<id>` in the same transaction before the final flush. No migration was changed.
- Targeted `MaintenanceRequestCreationIntegrationTest` passed all 3 tests after the final fix.
- Final requested sequence passed in order: `gradlew --stop` (no daemons), `python scripts/check_repository.py`, `git diff --check`, `check bootJar --no-daemon --console=plain`, and full `integrationTest --no-daemon --console=plain`.
- Final integrationTest XML aggregation: 15 suites, 43 tests, 0 failures, 0 errors, 0 skipped. The maintenance creation suite contributed 3/3 passing tests. Docker-backed PostgreSQL ran successfully.
- No commit, push, reset, checkout, cache deletion, or build-result deletion was performed. Remaining product scope is unchanged and no next feature was implemented.

## 2026-10-07 - MaintenanceRequest creation contract review

- Reviewed the create slice against ADR-019, Frozen API/permission/ERD, AGENTS.md, and the current tests without changing Java or Flyway code.
- Finding: `MaintenanceRequestExceptionHandler.code()` maps `BuildingNotFoundException` and `DormitoryNotFoundException` to the fallback `SPACE_NOT_FOUND`; the existing structure contract uses `BUILDING_NOT_FOUND` and `DORMITORY_NOT_FOUND`. This is a Frozen API error-code mismatch and should be fixed before commit.
- Finding: the current tests do not cover the missing-building/missing-dormitory error codes, invalid preferred-time pairs, inactive hierarchy/category, malformed/unknown fields, missing category/facility references, or rollback when the RequestHistory insert fails. The successful test verifies one history row but does not prove rollback atomicity.
- Review notes: the application command is one `@Transactional` service operation; the request and one `REQUEST_CREATED` history save share that transaction; no history delete/update API or entity mutator exists; the controller does not access repositories or own transactions; V6 is Flyway-managed with the expected FK/check/index constraints. The pending private request number is replaced with `DF-<id>` before transaction commit, but it causes two flushes and temporarily stores a non-public placeholder, so this remains a design risk to document or cover.

## 2026-10-07 - MaintenanceRequest creation review fixes and quality gate

- Mapped `BuildingNotFoundException` and `DormitoryNotFoundException` to the frozen `BUILDING_NOT_FOUND` and `DORMITORY_NOT_FOUND` error codes.
- Added regression coverage for missing category/facility (404), inactive hierarchy/category (409), invalid preferred visit times and unknown JSON fields (400), and the representative building/dormitory handler mappings.
- Added a PostgreSQL integration regression proving a `RequestHistory` save failure rolls back the newly created `MaintenanceRequest` in the same transaction. The endpoint returns an error and neither operational row nor history row remains.
- Documented why the temporary `P-...` request number is transaction-private while the IDENTITY key is allocated, and expanded the successful-create assertion to prove the API exposes only the final `DF-<id>` value.
- Full quality gate passed in order: `gradlew --stop`, repository guard, `git diff --check`, `check bootJar --no-daemon --console=plain`, and `integrationTest --no-daemon --console=plain`.
- Final integrationTest aggregation: 15 suites, 47 tests, 0 failures, 0 errors, 0 skipped. No cache/build output was deleted; no commit or push was performed.
