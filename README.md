# DormFix

> 기숙사 시설 고장을 **신고 → 배정 → 방문 → 수리 → 확인**까지 한 흐름으로 관리하는 서비스 (Spring Boot 백엔드 + React 웹 클라이언트)

DormFix는 대학 기숙사의 객실·공용시설 고장을 다루는 유지보수 workflow 플랫폼입니다. 입주자는 고장을
신고하고 진행 상황을 확인하며, 관리자는 신고를 분류·배정하고, 작업자는 방문 일정을 잡고 수리합니다.
지금은 전화, 게시판, 메신저로 흩어진 신고를 상태와 권한이 분명한 하나의 기록으로 모으는 것이 목적입니다.

## 이 프로젝트의 목표: 개발부터 운영, 마이그레이션까지

DormFix는 기능 하나를 만드는 데서 끝나지 않습니다. **한 서비스를 직접 설계·구현하고, 실제 서버에 띄워
운영하고, 서버리스로 옮기기까지** 백엔드 엔지니어의 전체 수명주기를 한 프로젝트에서 익히는 그랜드
프로젝트입니다.

```mermaid
flowchart LR
    A["1. 개발<br/>Spring Boot 모듈러 모놀리스<br/>계약·테스트 중심"] --> B["2. 컨테이너화<br/>Docker · Compose<br/>smoke gate"]
    B --> C["3. 전통 배포<br/>AWS EC2 Ubuntu<br/>Nginx · systemd · TLS"]
    C --> D["4. AWS 연동·운영<br/>RDS · S3 · IAM<br/>CloudWatch · CI/CD"]
    D --> E["5. 서버리스 마이그레이션<br/>Lambda/Fargate<br/>EC2와 비교·전환"]
```

| 단계 | 익히는 것 |
|---|---|
| 개발 | 도메인 모델링, 상태 기계, 인가, 트랜잭션 경계, 낙관적 잠금, Flyway, Testcontainers, ArchUnit |
| 컨테이너화 | 이미지 빌드, Compose 기반 로컬 운영 환경, 통합 smoke 검증 |
| 전통 배포 | SSH, apt, systemctl, journalctl, Nginx reverse proxy, TLS, 재부팅 복구를 손으로 직접 |
| AWS 연동·운영 | VPC·Security Group, RDS 백업·PITR, S3 presigned URL, IAM 최소 권한, 로그·알람, OIDC 기반 CD, 롤백 |
| 서버리스 마이그레이션 | 진입점만 바꾸고 도메인은 유지하는 이전, cold start·연결 수·비용 비교, 병행 운영 후 전환 |

처음부터 서버리스로 시작하지 않는 데는 이유가 있습니다. 서버를 직접 운영해 봐야 managed 서비스가 무엇을
대신해 주는지, 그 대가가 무엇인지 비교할 수 있습니다. 그래서 EC2 운영의 응답 시간·비용·운영 부담을
기록해 두고, 서버리스 전환 뒤 같은 기준으로 비교합니다.

## 진행 현황

| Phase | 내용 | 상태 |
|---|---|---|
| 0 | Foundation: 구조 규칙, Frozen 명세, CI, Docker, ADR | ✅ 완료 |
| 1 | 인증: 회원가입, 로그인, RS256 JWT, refresh 토큰 교체, 로그아웃 | ✅ 완료 |
| 2 | 구조 데이터: 기숙사·건물·공간·시설·카테고리, 거주 | ✅ 완료 |
| 3–4 | 신고 핵심: 생성·조회, 배정, 상태 전이, 낙관적 잠금 | ✅ 완료 |
| 5 | Workflow 완성: 방문, 작업 기록, 댓글, 첨부, 이력, 알림, 관리자 조회·대시보드 | ✅ 완료 |
| 6 | 운영 준비: error 응답 표준화, 운영 migration 실행 방식, 운영 profile smoke를 CI gate로 | ✅ 완료 |
| 7 | AWS EC2 전통 배포: 단일 EC2 + PostgreSQL 컨테이너 + DuckDNS·Let's Encrypt | ✅ 완료 (2026-12-02, `https://dormfix.duckdns.org`) |
| 8 | RDS·S3·IAM·CloudWatch 연동, 실제 S3 adapter | ⏳ 예정 |
| 9 | CI/CD (main 병합 → 이미지 → 배포 → health check → 롤백) | ⏳ CI만 있음 |
| 10 | 운영 안정화: 백업 복구 연습, 부하·보안 테스트, 지표 기록 | ⏳ 예정 |
| 11 | 서버리스 마이그레이션 (착수 전 ADR 승인 필요) | ⏳ 예정 |

| 병행 | 웹 클라이언트: 거주자·작업자·관리자 역할별 화면 (바이브코딩) | 🔶 핵심 흐름 동작, 다듬는 중 |

단계별 범위와 완료 기준은 [roadmap](docs/development/roadmap.md)에 있습니다.

## 개발 히스토리: 브랜치와 PR

기능은 하나씩 vertical slice 브랜치(`feature/<use-case>`)에서 API부터 migration, 테스트, 문서까지 끝낸 뒤
PR로 `main`에 병합했습니다. 인프라와 수정은 `chore/`, `fix/` 브랜치를 씁니다. 아래 그림은 `main`의 실제 git
히스토리에서 만들며, 병합할 때마다 `python3 scripts/branch_history.py`로 갱신합니다.

![DormFix 브랜치와 PR 병합 히스토리](docs/assets/branch-history.svg)

## 핵심 workflow

신고 상태는 이름 있는 명령(command)으로만 바뀝니다. 상태를 직접 지정하는 API는 없고, `SUPER_ADMIN`도
종료 상태를 되돌릴 수 없습니다.

```mermaid
stateDiagram-v2
    [*] --> REPORTED: 신고
    REPORTED --> ASSIGNED: assign
    REPORTED --> REJECTED: reject
    REPORTED --> DUPLICATE: mark-duplicate
    ASSIGNED --> IN_PROGRESS: start
    IN_PROGRESS --> ON_HOLD: hold
    ON_HOLD --> IN_PROGRESS: resume
    IN_PROGRESS --> RESOLVED: resolve
    RESOLVED --> IN_PROGRESS: reopen
    RESOLVED --> CLOSED: close
    ASSIGNED --> ASSIGNED: 재배정
    IN_PROGRESS --> ASSIGNED: 재배정
    ON_HOLD --> ASSIGNED: 재배정
    CLOSED --> [*]
    REJECTED --> [*]
    DUPLICATE --> [*]
```

| 역할 | 할 수 있는 일 |
|---|---|
| RESIDENT | 자기 방 고장 신고, 자기 신고 조회·수정(접수 상태일 때), 공개 댓글, 해결된 신고 확인(close)·재오픈 |
| WORKER | 배정된 신고의 작업 시작·보류·재개·해결, 방문 관리, 작업 기록, 직원 전용 댓글 |
| ADMIN | 담당 기숙사의 신고 분류·배정·반려·중복 처리, 시설 관리, 거주 등록 |
| SUPER_ADMIN | 전체 기숙사 구조·카테고리 관리, 전역 조회 |

정확한 권한과 상태 규칙은 [permission/state matrix](docs/product/permission-state-matrix-v1.md)가 기준입니다.

## 구현된 기능

모든 API는 `/api/v1` 아래에 있고 Bearer JWT로 인증합니다.

| 영역 | 내용 |
|---|---|
| 인증 | `signup`, `login`, `refresh`(토큰 교체), `logout`, `GET /me` |
| 구조 조회·관리 | 기숙사·건물·공간·시설·카테고리 조회, 관리자 생성·수정·비활성화·재활성화 |
| 거주 | 입주 등록·퇴거, 관리자 목록, 내 거주 이력 |
| 신고 | 생성, 범위 기반 목록·상세(볼 수 없으면 404), 정보 수정(PATCH, version 필수) |
| 배정·상태 전이 | 배정·재배정, `start`/`hold`/`resume`/`resolve`/`close`/`reopen`/`reject`/`mark-duplicate` |
| 방문 | 일정 잡기·변경·취소, 완료, 부재(no-access) |
| 작업 기록 | append-only WorkLog (현재 담당자만 작성, 직원만 조회) |
| 댓글 | `PUBLIC`/`STAFF_ONLY`, soft delete (입주자는 직원 전용 댓글의 존재도 알 수 없음) |
| 첨부 | presigned URL 계약과 메타데이터, S3 adapter(형식·크기를 서명에 고정, LocalStack 검증). 운영 bucket 연결은 Phase 8-2, 설정 전에는 503으로 명시적 실패 |
| 이력 | 신고별 RequestHistory 조회, 상태 전이 사유 보관 |
| 알림 | 명령 커밋 뒤 이벤트로 생성되는 알림, 목록·읽음·전체 읽음·안 읽은 개수 |
| 관리자 | 사용자 조회(작업자 목록, 입주자 정확 email 조회), 상태·우선순위별 대시보드 요약 |
| 에러 응답 | 모든 오류가 원래 status와 표준 본문(`code`, `traceId`, `fieldErrors`)으로 응답, 405·415 등 protocol 오류도 구분 |

### 웹 클라이언트 (`frontend/`)

한 앱에 로그인하면 역할에 맞는 화면으로 들어갑니다. 백엔드 API를 그대로 쓰고, API에 없는 기능은 화면에서
우회하지 않습니다.

| 역할 | 화면 |
|---|---|
| 거주자 | 홈, 고장 신고, 신고 내역·상세(수리 확인·다시 요청) |
| 작업자 | 오늘의 작업, 작업 상세(시작·보류·재개·해결, 방문 일정·완료·출입 불가·취소, 작업 기록, 내부 메모), 지난 작업 |
| 관리자 | 대시보드, 신고 큐, 상세 패널(배정·재배정·반려·중복·종료·재요청) |
| 공통 | 알림 |

### 운영·배포 준비

| 영역 | 내용 |
|---|---|
| 운영 migration | 앱과 같은 commit의 Flyway CLI 전용 image로 `info → validate → migrate` 후 앱 교체 ([ADR-032](docs/adr/ADR-032-production-migration-execution.md)) |
| DB 계정 분리 | migration 계정(DDL)과 앱 계정(데이터 읽기·쓰기만)을 나누고, 앱 계정에 DDL이 없음을 CI가 매번 확인 |
| 운영 profile smoke | 실제 운영 Compose 템플릿으로 미migration 기동 거부 → migration → readiness → 백업까지 CI에서 검증 |
| 단일 EC2 템플릿 | PostgreSQL 컨테이너 overlay, Nginx(첫 인증서 발급·갱신), systemd 재부팅 복구, 일일 `pg_dump` 백업 ([ADR-033](docs/adr/ADR-033-phase7-single-host-deployment.md)) |

## 기술 스택

| 영역 | 사용 기술 |
|---|---|
| 언어·프레임워크 | Java 21, Spring Boot 3.5, Spring Security(OAuth2 Resource Server, RS256 JWT), Spring Data JPA |
| 데이터 | PostgreSQL 17, Flyway (V1~V14, 운영은 Flyway CLI 11.7.2 migration image) |
| 테스트·품질 | JUnit 5, Testcontainers, ArchUnit, Checkstyle, 저장소 계약 검사 스크립트 |
| 빌드 | Gradle 9.9.2 wrapper(체크섬 고정) |
| 웹 클라이언트 | React 19, Vite, TypeScript, Tailwind CSS v4, TanStack Query |
| 런타임 | Docker, Docker Compose |
| CI | GitHub Actions (Java 검사 + PostgreSQL 통합 테스트, Docker 빌드 + local-stack smoke + 운영 profile smoke), Dependabot(메이저 기준선 업데이트 제외) |
| 배포 | Phase 7: AWS EC2 Ubuntu + Nginx + PostgreSQL 컨테이너 + DuckDNS·Let's Encrypt → Phase 8: RDS·S3·IAM·CloudWatch → Phase 11: 서버리스 |

## 아키텍처 원칙

- **모듈러 모놀리스, package-by-feature.** `identity`, `location`, `catalog`, `maintenance`,
  `notification`이 각각 `api → application → domain` 계층을 갖고, `infrastructure`가 port를 구현합니다.
  Controller는 repository나 트랜잭션을 직접 다루지 않습니다. ArchUnit이 이 의존 규칙을 검사합니다.
- **명령 기반 상태 전이.** `MaintenanceRequest`만 자기 상태를 바꾸고, public status setter가 없습니다.
- **한 명령, 한 트랜잭션.** 상태 변경, 배정 변경, RequestHistory가 함께 커밋됩니다. 트랜잭션 안에서
  네트워크 호출을 하지 않습니다.
- **낙관적 잠금.** JPA `@Version`과 요청의 `version`을 비교하고, 경합은 `409 VERSION_CONFLICT`입니다.
  부분 unique index가 "활성 배정은 하나"를 DB에서도 보장합니다.
- **관계 기반 인가.** 역할만이 아니라 그 신고에 대한 관계(신고자, 현재·과거 담당자, 담당 기숙사)를
  봅니다. 보이지 않는 자원은 404로 답해 존재 여부를 숨깁니다.
- **커밋 뒤 부수 효과.** 알림은 `AFTER_COMMIT` 이벤트로 별도 트랜잭션에서 기록합니다. V1은 best-effort이고,
  V2에서 Outbox → SQS로 확장할 지점을 문서로 남겼습니다.
- **Flyway가 스키마의 유일한 주인.** 적용된 migration은 고치지 않습니다.

자세한 내용은 [architecture overview](docs/architecture/overview.md)와
[backend architecture](docs/architecture/backend-architecture.md)를 보세요.

## 일하는 방식

혼자 하는 프로젝트지만 팀 프로젝트처럼 결정과 검증을 남깁니다.

- **Frozen 계약.** `docs/product/`의 API·ERD·권한 명세는 고정되어 있고 해시로 보호됩니다. 명세가 비어
  있으면 추측해서 구현하지 않습니다.
- **ADR 우선.** 공백은 근거 → Proposed ADR → 대안과 장단점 → 사람 승인 → 명세·해시 동기화 → 구현 순서로만
  닫습니다. 지금까지 [ADR 33개](docs/adr/README.md)가 있습니다.
- **Vertical slice.** 기능 하나를 API부터 migration, 테스트, 문서까지 한 브랜치(`feature/<use-case>`)에서
  끝내고 PR로 병합합니다. 계층별 브랜치는 쓰지 않습니다.
- **TDD.** ADR-030부터 ADR의 권한 표와 규칙을 실패하는 테스트로 먼저 옮기고(Red), 통과할 만큼만
  구현한 뒤(Green) 정리합니다(Refactor).
- **품질 게이트.** 저장소 검사, 단위 테스트·ArchUnit·Checkstyle, Testcontainers 통합 테스트가 모두
  통과해야 완료입니다. 돌리지 못한 검사는 통과로 치지 않습니다.
- **작업 기억.** 루트의 `PROJECT_CONTEXT.md`는 현재 상태와 확정 결정, `WORKLOG.md`는 작업마다의
  기록과 검증 결과입니다.

## 로컬에서 실행하기

필요한 것: Java 21, Docker(Compose 포함), Python 3. Gradle은 wrapper를 쓰므로 따로 설치하지 않습니다.

1. `.env.example`을 `.env`로 복사하고 로컬 전용 `POSTGRES_PASSWORD`와 JWT 키 값을 채웁니다. 키 형식과
   만드는 방법은 [로컬 개발 가이드](docs/development/local-development.md)에 있습니다. 실제 비밀값은
   커밋하지 않습니다.
2. 실행하고 상태를 확인합니다.

```sh
docker compose config --quiet
docker compose up --build -d --wait --wait-timeout 180
curl --fail http://127.0.0.1:8080/actuator/health/liveness
curl --fail http://127.0.0.1:8080/actuator/health/readiness
```

PostgreSQL은 persistent volume과 loopback 5432, 애플리케이션은 loopback 8080을 씁니다. 로컬에서는 시작할
때 Flyway가 migration을 실행합니다. 종료는 `docker compose down`이며 데이터는 남습니다. 평소에는
`down -v`를 쓰지 않습니다.

웹 클라이언트까지 띄우려면 `frontend/README.md`의 빠른 시작(로컬 seed 데이터 포함)을 따릅니다.

## 검증

```sh
python3 scripts/check_repository.py
python3 -m unittest discover -s scripts -p 'test_*.py'
cd backend
./gradlew check bootJar
./gradlew integrationTest
cd ..
bash scripts/prod-profile-smoke.sh
```

`integrationTest`와 운영 profile smoke는 Docker가 필요하며, Docker가 없으면 건너뛰지 않고 실패합니다. CI도
같은 검사를 필수 병합 조건으로 돌립니다.

## 배포

Phase 7 배포는 2026-12-02에 끝났습니다. 백엔드 API가 `https://dormfix.duckdns.org/api/v1`에서 HTTPS로 동작하고, 재부팅 자동 복구와 일일 DB 백업까지 확인했습니다. AWS 리소스는 사용자가 직접 만들었습니다. 단계별 실행 순서와 확인 기준, 새 버전 배포와 되돌리기,
비용 관리와 정리 방법은 [Phase 7 EC2 가이드](docs/operations/phase7-ec2-guide.md)에 있습니다. 배포 구조는
[deployment architecture](docs/architecture/deployment.md), 되돌리기 원칙은 [rollback](docs/operations/rollback.md)을 봅니다.

## 저장소 구조

| 경로 | 내용 |
|---|---|
| `backend/` | Spring Boot 애플리케이션, 단위·아키텍처·통합 테스트, Flyway migration |
| `docs/product/` | Frozen API·ERD·권한·상태 명세 |
| `docs/architecture/`, `docs/adr/` | 아키텍처 결정과 ADR, 미해결 질문 기록 |
| `docs/development/`, `docs/operations/` | 로드맵, 작업 규칙, 테스트 전략, 배포·롤백 runbook |
| `frontend/` | React 웹 클라이언트, 로컬 개발용 override와 seed |
| `infra/` | 운영 Compose(+ 단일 EC2 overlay, migrate service), Nginx, systemd, DB role·백업 스크립트, smoke overlay |
| `scripts/` | 저장소 계약 검사와 회귀 테스트, 운영 profile smoke |
| `.github/` | CI, Dependabot, PR 템플릿 |
| `AGENTS.md` | 엔지니어링 규칙과 필수 게이트 |

코드를 바꾸기 전에 [AGENTS.md](AGENTS.md)와 [문서 색인](docs/README.md)을 먼저 읽습니다.

## 보안 원칙

- 비밀값은 환경 변수나 secret store에만 둡니다. 비밀번호, 토큰, 출입 동의, 직원 전용 댓글, presigned URL은
  로그에 남기지 않습니다.
- 운영 템플릿에는 실제 도메인, 리전, ARN, 자격 증명이 없습니다. AWS 리소스는 사용자가 가이드를 따라 직접 만들고,
  운영 비밀값은 서버의 `/etc/dormfix`(mode 0600)에서만 생성합니다.
- 앱 DB 계정은 데이터 읽기·쓰기만 할 수 있고, 운영 DB는 host port를 열지 않습니다.
- 에러 응답은 고정된 400/401/403/404/409 의미와 표준 본문(`code`, `traceId`, `fieldErrors`)을 따르고 내부
  예외를 노출하지 않습니다.
