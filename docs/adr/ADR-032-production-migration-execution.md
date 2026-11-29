# ADR-032: 운영 DB migration 실행 방식

Status: Accepted - V1 authoritative decision

Date: 2026-11-29

2026-11-29 사람 승인으로 이 결정을 제안대로 수락했다. 같은 commit의 migration 전용 image, DDL/DML
identity 분리, info → validate → migrate 순서, expand/contract 규칙, CI 운영 profile smoke를 포함한다.

## Context

- `application-prod.yml`은 `spring.flyway.enabled: false`이고, "운영 migration은 앱 배포 전에 별도
  migration identity로 한 번 실행한다"는 주석만 있다. 실제로 실행할 수단이 없다. 지금 상태로 운영
  profile 앱을 빈 DB에 띄우면 Hibernate `ddl-auto: validate`가 실패한다.
- 이미 정해진 원칙([deployment.md](../architecture/deployment.md), [rollback.md](../operations/rollback.md),
  AGENTS.md):
  - DDL identity와 runtime DML identity를 분리한다.
  - Release gate가 "matching migration"으로 validate/migrate한 뒤 image를 전환한다.
  - Migration을 자동으로 되돌리지 않는다. Rollback은 schema 호환 image digest를 고르는 것이고, 호환성은
    expand/contract로 지킨다.
  - Flyway가 schema의 유일한 주인이다. `clean`은 운영에서 금지, validation 우회 금지.
- 앱은 Flyway 11.7.2(`flyway-core`, Spring Boot 3.5 BOM)를 쓴다. Migration은 V1~V14다.
- 이 결정은 Phase 7(EC2 수동 배포)과 Phase 9(CD)의 release 절차가 그대로 따른다.

## Decision

### Migration 전용 image를 앱 image와 같은 commit에서 만든다

`backend/Dockerfile`에 `migrations` stage를 추가한다. 공식 Flyway CLI image(앱과 같은
`flyway/flyway:11.7.2`, digest 고정)에 `src/main/resources/db/migration`만 복사한다. 기본 build target은
지금처럼 앱 runtime이고, migration image는 `docker build --target migrations`로 만든다.

- 같은 commit에서 두 image를 만들고 같은 tag(commit SHA)를 붙인다. "이 앱 image에 맞는 migration"이
  구조적으로 짝지어진다.
- Migration image에는 앱 코드, JWT 키, runtime 설정이 없다. DB 연결 정보만 받는다.

### 두 DB identity

| Identity | 권한 | 쓰는 곳 |
|---|---|---|
| migration (`dormfix_migrator`) | schema owner. DDL과 `flyway_schema_history` 쓰기 | migration image만 |
| runtime (`dormfix_app`) | 테이블 `SELECT/INSERT/UPDATE/DELETE`, sequence `USAGE/SELECT`. DDL 없음 | 앱 |

- 최초 한 번 DB 관리자 계정으로 role bootstrap SQL(`infra/production/db/bootstrap-roles.sql`)을 실행한다.
  `ALTER DEFAULT PRIVILEGES`로 migrator가 앞으로 만드는 테이블도 runtime에 DML이 자동 부여된다.
- 비밀값은 `/etc/dormfix/migrate.env`(mode 0600)와 `/etc/dormfix/app.env`에 따로 둔다. 템플릿만 커밋한다.

### Release 순서

1. `flyway info`로 현재 schema version 기록
2. `flyway validate`(적용된 migration의 checksum 확인)
3. `flyway migrate`
4. 새 version 기록
5. 앱 image 교체 → readiness → HTTPS smoke

운영 `infra/production/compose.yml`에 `migrate` service를 `profiles: [migrate]`로 추가해, 평소
`docker compose up`에서는 뜨지 않고 `docker compose --profile migrate run --rm migrate <명령>`으로만
실행되게 한다. `clean`과 `baseline`, `repair`는 release 절차에 넣지 않는다(사람 판단이 필요한 incident 작업).

### Migration 작성 규칙 (expand/contract)

Rollback이 "이전 앱 image로 되돌리기"이므로, 한 release의 migration은 **직전 앱 버전도 계속 동작하는
변경**이어야 한다. 컬럼 추가·테이블 추가·제약 완화는 한 번에, 컬럼 삭제·이름 변경·제약 강화는 "새 구조
추가 → 앱 전환 → 다음 release에서 옛 구조 제거"로 나눈다. V1~V14는 모두 추가형이라 이미 만족한다.

### 검증

- CI의 Docker job에 운영 profile smoke를 추가한다: 빈 PostgreSQL → migration image로 `validate`·`migrate`
  → `SPRING_PROFILES_ACTIVE=prod` 앱(Flyway 꺼짐, runtime identity) 기동 → readiness 200.
  Migration 없이 운영 profile 앱을 띄우면 실패하는 것도 확인한다.
- 로컬 개발 `compose.yml`은 지금처럼 앱이 시작할 때 Flyway를 실행한다(편의 유지).

## Alternatives

1. **앱 image를 migration 모드로 실행** (`spring.flyway.enabled=true`, web 없이 실행 후 종료). 추가 image가
   없고 Flyway 버전이 자동으로 같다. 하지만 전체 Spring context가 떠서 JWT 키 같은 runtime 설정이 migration에도
   필요하고, migration이 앱 bean 초기화 실패에 묶인다. 짧게 끝나는 전용 명령(`info`/`validate`)도 쓰기 어렵다.
2. **Flyway CLI image에 host의 migration 폴더를 mount.** 가장 단순하지만 host에 "어느 commit의 파일인가"가
   따로 관리되어야 해서 image와 migration이 어긋날 수 있다.
3. **앱 시작 시 Flyway 실행 + DDL 권한을 runtime 계정에.** 가장 쉽지만 runtime 계정이 DDL을 갖게 되어
   deployment.md의 identity 분리를 어기고, 여러 instance가 동시에 시작할 때 migration이 rollout과 얽힌다.
   서버리스(Phase 11)에서 요청 처리 함수가 migration을 돌리면 안 된다는 로드맵 원칙과도 맞지 않는다.

## Consequences

- 승인되면 Dockerfile `migrations` stage, 운영 compose `migrate` service, `migrate.env.example`,
  `bootstrap-roles.sql`, CI 운영 profile smoke를 추가하고 `deployment.md`, `ubuntu-deployment.md`, `ci-cd.md`를
  이 절차로 갱신한다. `application-prod.yml`은 바꾸지 않는다(Flyway 꺼짐 유지).
- Flyway CLI image tag는 앱의 `flyway-core` 버전과 함께 올린다. Dependabot docker 업데이트가 이 image도 본다.
- Phase 7 EC2 배포와 Phase 9 CD는 위 release 순서를 그대로 자동화한다. Phase 11 서버리스에서도 migration은
  같은 image를 일회성 작업(예: ECS task, CodeBuild)으로 실행하는 방식으로 옮길 수 있다.
