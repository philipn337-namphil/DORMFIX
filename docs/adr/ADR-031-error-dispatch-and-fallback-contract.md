# ADR-031: Error dispatch와 fallback 응답 계약

Status: Accepted - V1 authoritative decision

Date: 2026-11-28

2026-11-28 사람 승인으로 이 계약을 제안대로 수락했다. ERROR dispatch만 허용, 표준 body의 `/error`,
status별 protocol code, 모든 feature advice의 공통 fallback, 요청 로그의 500 기록을 포함한다.

## Context

Phase 0 리뷰 1·6번을 재현 테스트로 확인했다(`ErrorDispatchIntegrationTest`, `RequestTraceFilterTest`).

| 상황 | 나와야 할 것 | 실제 |
|---|---|---|
| 인증된 경로에서 예상 못 한 예외 | 500 | 403 `ACCESS_DENIED` |
| 익명 경로(signup)에서 예상 못 한 예외 | 500 | 401 `AUTHENTICATION_REQUIRED` |
| 인증된 경로에 지원하지 않는 method | 405 | 403 |
| 익명 경로(login)에 잘못된 Content-Type | 415 | 401 |
| fallback이 있는 feature(maintenance)에 잘못된 Content-Type | 415 | **500** |
| 위 모든 경우의 `path` | 원래 경로 | `/error` |
| filter chain 밖으로 예외가 나간 요청의 로그 | `httpStatus=500` | `httpStatus=200` |

원인은 셋이다.

1. Controller advice가 처리하지 못한 예외와 `response.sendError`는 container가 `/error`로 ERROR
   dispatch한다. `SecurityConfiguration`의 `anyRequest().denyAll()`이 그 dispatch까지 막아 원래
   status가 401/403으로 바뀐다.
2. identity advice 4개(`Login`, `Me`, `Refresh`, `Signup`)와 `StructureExceptionHandler`에 예상 외 예외
   fallback이 없어 1번 경로로 빠진다(AGENTS.md 리뷰 규칙 위반).
3. fallback이 있는 advice(`MaintenanceRequest`, `Notification`, `AdminDashboard`, `AdminUser`)는
   `Exception` 처리기가 Spring의 protocol 오류(`HttpMediaTypeNotSupportedException` 등 `ErrorResponse`
   구현)까지 잡아 500으로 만든다.

Frozen error contract는 400/401/403/404/409의 의미와 표준 body를 정하고, 예상 외 오류는 engineering
fallback `500 INTERNAL_ERROR`라고 적는다. 405·406·415처럼 protocol 단계의 status에 대한 code는 없다.

## Decision

### 1. ERROR dispatch만 허용하고 표준 body로 답한다

- `SecurityConfiguration`에서 `DispatcherType.ERROR`만 `permitAll`한다. 클라이언트가 `/error`를 직접
  호출하는 것은 REQUEST dispatch이므로 계속 deny-all이다.
- Platform에 `/error`를 처리하는 controller를 두어 Spring Boot 기본 body 대신 표준 `ApiError`를 쓴다.
  - status는 container가 넘긴 원래 status를 그대로 쓴다.
  - `path`는 `/error`가 아니라 원래 요청 URI다.
  - `traceId`는 원래 요청의 값을 그대로 쓴다.
  - `message`는 status별 고정 문구다. 예외 메시지, class 이름, stack trace는 절대 담지 않는다.

### 2. Status → code 대응 (protocol·fallback 전용)

Feature가 이미 더 구체적인 code(`REQUEST_NOT_FOUND` 등)를 주는 경로는 그대로다. 아래는 feature
advice가 처리하지 못한 경우에만 쓰는 대응이다.

| Status | code | 비고 |
|---|---|---|
| 400 | `VALIDATION_FAILED` | 기존 frozen code |
| 401 | `AUTHENTICATION_REQUIRED` | 기존 |
| 403 | `ACCESS_DENIED` | 기존 |
| 404 | `RESOURCE_NOT_FOUND` | 신규, 특정 자원 code가 없는 경우 |
| 405 | `METHOD_NOT_ALLOWED` | 신규 |
| 406 | `NOT_ACCEPTABLE` | 신규 |
| 409 | `INVALID_REQUEST_STATE` | 기존 |
| 413 | `PAYLOAD_TOO_LARGE` | 신규 |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | 신규 |
| 그 밖의 4xx | `REQUEST_REJECTED` | 신규, status는 원래 값 유지 |
| 5xx | `INTERNAL_ERROR` | 기존 engineering fallback, status는 원래 값 유지 |

신규 code는 lifecycle이나 권한 의미가 아니라 HTTP protocol 단계의 거부를 표시하는 engineering
fallback이다. 400/401/403/404/409의 frozen 의미는 바뀌지 않는다.

### 3. 모든 feature advice에 같은 fallback을 둔다

- Platform에 대응표를 한 곳에 두는 작은 helper를 만들고, 모든 feature advice의 `Exception` fallback이
  이를 호출한다. `ErrorResponse`(Spring protocol 오류)는 그 status로, 나머지는 `500 INTERNAL_ERROR`로 답한다.
- identity advice 4개와 `StructureExceptionHandler`에 `DataIntegrityViolationException`과 `Exception`
  fallback을 추가한다(AGENTS.md 리뷰 규칙).
- 예상 외 예외는 서버 로그에 traceId와 함께 ERROR로 남긴다. 응답에는 내부 정보를 담지 않는다.

### 4. 요청 로그의 status

`RequestTraceFilter`는 filter chain 밖으로 예외가 나가면 `httpStatus=500`으로 기록하고 예외를 다시
던진다. 정상 응답은 기존처럼 response status를 기록한다.

## Alternatives

1. **`/error`에 Spring Boot 기본 body를 허용한다.** 가장 간단하지만 `code`, `traceId`, `fieldErrors`가
   없는 body가 나가 표준 계약 위반이고, 설정에 따라 내부 정보가 노출될 수 있다.
2. **405·415도 400 `VALIDATION_FAILED`로 접는다.** 신규 code가 없지만 status가 바뀌어 HTTP 의미가
   틀리고, client가 원인을 구분할 수 없다.
3. **feature advice만 고치고 ERROR dispatch는 계속 막는다.** advice 밖에서 나는 오류(filter, container
   단계)는 여전히 401/403으로 바뀐다.
4. **전역 advice 하나로 모은다.** `assignableTypes` advice가 먼저 매칭되어 전역 advice의 구체 처리기가
  가려지므로, 결국 각 feature fallback이 같은 helper를 호출해야 한다.

## Consequences

- 승인되면 Frozen API spec의 error contract에 위 대응표와 신규 engineering code를 추가하고 baseline
  hash를 갱신한다. `docs/architecture/security.md`에 ERROR dispatch 허용 범위를 적는다.
- 재현 테스트 8개가 회귀 테스트가 된다. 직접 `/error` 호출이 계속 막히는 것도 테스트로 고정한다.
- 운영에서 에러가 원래 status와 원래 path, traceId로 기록되어 장애 추적이 가능해진다.
