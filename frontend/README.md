# DormFix frontend

React + Vite + TypeScript + Tailwind CSS 클라이언트다. 백엔드 `/api/v1` Frozen 계약을 그대로 소비하며
백엔드 API나 `docs/product/` 명세를 바꾸지 않는다. 화면에 필요한 API가 없으면 프론트에서 우회하지 않고
공백으로 기록한다.

## 구조

| 경로 | 내용 |
|---|---|
| `src/api/` | fetch 기반 API 클라이언트, 토큰 보관, 에러 변환, 도메인별 호출 |
| `src/auth/` | 로그인 상태, 새로고침 시 세션 복원, 역할별 첫 화면 |
| `src/layouts/` | 거주자·작업자용 모바일 셸(하단 탭), 관리자용 대시보드 셸(사이드바) |
| `src/pages/` | 화면 |
| `src/components/` | 공통 UI |
| `dev/` | 로컬 전용 Compose override와 seed (운영에 쓰지 않음) |

## 화면

디자인은 Manus로 만든 시안 두 개를 기준으로 다시 만들었다. 관리자는 미니멀 SaaS형(흰 바탕, 얇은 선),
거주자·작업자는 모바일 앱형(연회색 바탕, 둥근 카드)이고 포인트 색 `#3182f6`과 Pretendard 글꼴을 함께 쓴다.

| 역할 | 경로 | 내용 |
|---|---|---|
| 거주자 | `/resident` | 진행 중 신고 카드와 단계 막대, 수리 확인 요청 배너, 빠른 메뉴, 최근 알림 |
| | `/resident/new` | 카테고리·시설 선택, 제목·설명, 입실 허용·사전 연락, 방문 희망 시간(내 방 고정) |
| | `/resident/requests`, `/resident/requests/:id` | 신고 내역(진행 중/완료), 상세(방문 일정, 타임라인, 댓글, 해결 시 수리 확인·다시 요청) |
| 작업자 | `/worker`, `/worker/history` | 배정 작업 카드(다음 방문 시간, 작업 시작), 지난 작업(읽기 전용) |
| | `/worker/tasks/:id` | 입실 조건, 시작·보류(사유)·재개·수리 완료, 방문 일정·완료·출입 불가·취소, 작업 기록, 내부 메모 댓글 |
| 관리자 | `/admin` | 상태 8종 카드, 긴급 안내, 최근 7일 합계, 우선순위 막대 |
| | `/admin/requests` | 전체/미배정 탭, 상태·우선순위·카테고리 필터, 표, 오른쪽 상세 패널(배정·재배정, 반려, 중복, 종료·재요청, 방문·작업 기록, 댓글, 이력) |
| 공통 | `*/notifications` | 전체/읽지 않음, 모두 읽음, 누르면 해당 신고로 이동 |

## 인증과 토큰

- `POST /api/v1/auth/login`이 준 access token은 메모리에만 두고, refresh token은 `sessionStorage`에 둔다.
  탭을 닫으면 사라진다. 토큰은 콘솔이나 로그에 남기지 않는다.
- 401을 받으면 `POST /api/v1/auth/refresh`로 한 번만 교체하고 다시 요청한다. 동시에 여러 요청이
  401을 받아도 교체는 하나만 실행한다(이전 refresh token 재사용은 401이기 때문이다).
- 에러는 백엔드 표준 본문(`code`, `message`, `traceId`, `fieldErrors`)을 `ApiError`로 바꿔 다룬다.

## 로컬 실행

이 머신에서는 8080·5173 포트를 다른 프로젝트가 쓰므로 백엔드는 18080, DB는 15432, Vite는 5180을 쓴다.

1. 저장소 루트에 `.env`를 만든다. 방법은 [로컬 개발 문서](../docs/development/local-development.md)를 따른다.
   `DORMFIX_SECURITY_JWT_ISSUER`는 아무 값이나 일관되면 된다.
2. 백엔드와 DB를 띄운다(저장소 루트에서 실행).

   ```bash
   docker compose -p dormfix-dev -f compose.yml -f frontend/dev/compose.dev.yml up --build -d --wait
   ```

3. seed 데이터를 넣는다. 회원가입 API로 계정을 만든 뒤 SQL로 역할·기숙사·방·카테고리·거주·관리자
   scope를 붙인다. 다시 실행해도 된다. 비밀번호는 로컬 전용 값을 직접 정한다.

   ```bash
   DORMFIX_SEED_PASSWORD='<로컬 비밀번호>' frontend/dev/seed.sh
   ```

   계정: `resident@`, `resident2@`(거주자), `worker@`, `worker2@`(작업자), `admin@`(관리자, 세종관 scope),
   `super@`(총괄) — 모두 `@dormfix.local`.

4. 프론트를 띄운다.

   ```bash
   cd frontend && npm ci && npm run dev
   ```

   `http://localhost:5180`에 접속한다. WSL에서 Windows 브라우저로 localhost가 안 열리면
   `npm run dev -- --host 0.0.0.0`으로 띄우고 `hostname -I`로 확인한 WSL IP의 5180 포트로 접속한다. dev server가 `/api`를 `http://127.0.0.1:18080`으로 proxy하므로
   백엔드에 CORS 설정이 필요 없다. 다른 주소를 쓰려면 `frontend/.env`에 `DORMFIX_API_TARGET`을 둔다.

## 검사

```bash
npm run build   # tsc + vite build
npm run lint    # oxlint
```

## 알려진 공백 (백엔드 API에 없어서 화면에서 뺀 것)

- 첨부파일: 실제 object storage가 연결되지 않아 `503 STORAGE_UNAVAILABLE`이므로 사진 첨부 UI가 없다.
- 이름 조회: 거주자·작업자는 다른 사용자 이름을 조회할 API가 없어 "담당 작업자", "관리실"처럼 관계로
  표시한다. 관리자도 거주자를 ID로 조회할 수 없어 신고자는 `거주자 #ID`로 표시한다.
- 대시보드 일별 추이: API가 7일 합계만 주므로 일별 막대그래프 대신 합계 숫자를 보여 준다.
- 키워드 검색, 내보내기, 일괄 처리, 정렬 변경: API가 없어 신고 큐에서 뺐다. 미배정 탭은 `status=REPORTED`다.
