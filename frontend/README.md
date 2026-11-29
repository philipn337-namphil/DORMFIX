# DormFix frontend

기숙사 시설 고장 신고(접수 → 배정 → 방문 → 수리 → 확인)를 처리하는 DormFix의 웹 클라이언트다.
거주자, 작업자, 관리자가 같은 앱에 로그인하면 역할에 맞는 화면으로 들어간다.

백엔드 `/api/v1`의 Frozen 계약([API 명세](../docs/product/api-spec-v1.md))을 그대로 사용한다. 이 폴더의 작업은
백엔드 API나 `docs/product/` 명세를 바꾸지 않는다. 화면에 필요한 API가 없으면 프론트에서 우회하지 않고
아래 [알려진 공백](#알려진-공백)에 적는다.

## 기술 스택

| 영역 | 사용 |
|---|---|
| 빌드 | Vite 8, TypeScript 7 |
| UI | React 19, Tailwind CSS v4(`@theme` 토큰), lucide-react 아이콘, Pretendard 글꼴(npm 패키지) |
| 라우팅 | react-router-dom |
| 서버 상태 | @tanstack/react-query |
| 린트 | oxlint |

## 빠른 시작

이 머신은 8080·5173 포트를 다른 프로젝트가 쓰므로 백엔드 18080, DB 15432, Vite 5180을 쓴다.
아래 명령은 모두 **저장소 루트**에서 실행한다.

1. 저장소 루트에 `.env`를 만든다. 만드는 방법은 [로컬 개발 문서](../docs/development/local-development.md)를 따른다.
   `DORMFIX_SECURITY_JWT_ISSUER`는 값이 일관되기만 하면 된다(예: `http://localhost:18080`).

2. 백엔드와 DB를 띄운다. [`dev/compose.dev.yml`](dev/compose.dev.yml)은 포트만 바꾸는 로컬 전용 override다.

   ```bash
   docker compose -p dormfix-dev -f compose.yml -f frontend/dev/compose.dev.yml up --build -d --wait
   ```

3. seed 데이터를 넣는다. 비밀번호는 로컬 전용 값을 직접 정한다. 다시 실행해도 안전하다.

   ```bash
   DORMFIX_SEED_PASSWORD='<로컬 비밀번호>' frontend/dev/seed.sh
   ```

4. 프론트를 띄우고 `http://localhost:5180`에 접속한다.

   ```bash
   cd frontend && npm ci && npm run dev
   ```

로그인 화면의 계정 버튼을 누르면 seed 계정 이메일이 채워진다. 비밀번호는 3단계에서 정한 값이다.

### seed 데이터

[`dev/seed.sh`](dev/seed.sh)가 회원가입 API로 계정을 만들고, [`dev/seed.sql`](dev/seed.sql)이 역할, 기숙사 구조,
카테고리, 거주 정보를 붙인다. 운영 Flyway migration에는 seed를 넣지 않는다.

| 계정(`@dormfix.local`) | 이름 | 역할 | 비고 |
|---|---|---|---|
| `resident@` | 김거주 | 거주자 | 세종관 A동 301호 |
| `resident2@` | 이거주 | 거주자 | 세종관 A동 302호 |
| `worker@` | 박기사 | 작업자 | |
| `worker2@` | 최기사 | 작업자 | |
| `admin@` | 정관리 | 관리자 | 세종관 관리 범위 |
| `super@` | 한총괄 | 총괄 관리자 | 전체 |

- 구조: 세종관 › A동 › 301호, 302호, 3층 라운지. 301·302호에는 에어컨, 책상 조명, 세면대가 있다.
- 카테고리: 전기·조명, 배관·누수, 냉난방, 가구·문, 안전·화재(기본 우선순위가 각각 다르다).
- 역할을 바꾼 뒤에는 다시 로그인해야 새 역할이 토큰에 반영된다.

### 환경 변수

| 이름 | 기본값 | 용도 |
|---|---|---|
| `DORMFIX_API_TARGET` | `http://127.0.0.1:18080` | dev server가 `/api`를 넘길 백엔드 주소. `frontend/.env`에 둔다([`.env.example`](.env.example)). `seed.sh`도 같은 값을 쓴다. |
| `DORMFIX_COMPOSE_PROJECT` | `dormfix-dev` | `seed.sh`가 psql을 실행할 Compose 프로젝트 이름 |
| `DORMFIX_SEED_PASSWORD` | 없음(필수) | seed 계정 공통 비밀번호. 파일에 저장하지 않는다. |

## 화면

디자인은 Manus로 만든 시안 두 개를 기준으로 다시 만들었다(코드는 가져오지 않음). 관리자 화면은 미니멀 SaaS형
(흰 바탕, 얇은 선, 사이드바)이고, 거주자·작업자 화면은 모바일 앱형(연회색 바탕, 둥근 카드, 하단 탭)이다.
포인트 색 `#3182f6`과 Pretendard 글꼴은 공통으로 쓴다.

| 역할 | 경로 | 내용 |
|---|---|---|
| 공통 | `/login` | 로그인, 로그인 후 역할별 첫 화면으로 이동 |
| 거주자 | `/resident` | 진행 중 신고 카드와 단계 막대, 수리 확인 요청 배너, 빠른 메뉴, 최근 알림 |
| | `/resident/new` | 신고 작성: 카테고리·시설, 제목·설명, 입실 허용·사전 연락, 방문 희망 시간(내 방으로 고정) |
| | `/resident/requests` | 신고 내역(진행 중 / 완료) |
| | `/resident/requests/:id` | 상세: 방문 일정, 타임라인, 댓글, 해결 시 수리 확인·다시 요청 |
| 작업자 | `/worker` | 배정된 작업 카드(다음 방문 시간, 작업 시작) |
| | `/worker/tasks/:id` | 입실 조건, 시작·보류(사유)·재개·수리 완료, 방문 일정·완료·출입 불가·취소, 작업 기록, 내부 메모 |
| | `/worker/history` | 지난 작업(읽기 전용) |
| 관리자 | `/admin` | 상태 8종 카드, 긴급 신고 안내, 최근 7일 합계, 우선순위 분포 |
| | `/admin/requests` | 신고 큐: 전체 / 미배정 탭, 상태·우선순위·카테고리 필터, 오른쪽 상세 패널(배정·재배정, 반려, 중복 처리, 종료·재요청, 방문·작업 기록, 댓글, 이력) |
| 공통 | `/resident/notifications` 등 | 알림: 전체 / 읽지 않음, 모두 읽음, 누르면 해당 신고로 이동 |

역할이 맞지 않는 경로에 들어가면 그 역할의 첫 화면으로 돌려보낸다. 실제 권한 판단은 항상 백엔드가 한다.

## 폴더 구조

```text
frontend/
├── dev/                 로컬 전용 Compose override와 seed (운영에 쓰지 않음)
├── src/
│   ├── api/             API 클라이언트와 도메인별 조회·명령 훅
│   │   ├── client.ts    fetch 래퍼, 401 처리, ApiError, 에러 문구
│   │   ├── tokens.ts    access token(메모리) / refresh token(sessionStorage)
│   │   ├── types.ts     백엔드 DTO 타입
│   │   ├── requests.ts  신고·방문·댓글·작업 기록·이력
│   │   ├── catalog.ts   기숙사 구조, 시설, 카테고리, 내 거주 정보
│   │   ├── admin.ts     대시보드, 작업자 목록
│   │   └── notifications.ts
│   ├── auth/            로그인 상태, 새로고침 시 세션 복원, 역할별 첫 화면
│   ├── layouts/         MobileShell(거주자·작업자), AdminShell(관리자)
│   ├── pages/           화면 (resident/, worker/, admin/, 로그인, 알림)
│   ├── components/
│   │   ├── ui/          버튼, 입력, 카드, 바텀시트 등 기본 컴포넌트
│   │   └── request/     타임라인, 댓글, 방문, 작업 기록 등 신고 상세 조각
│   └── lib/             라벨 맵, 서울 시간 기준 날짜 포맷, cn()
└── vite.config.ts       5180 포트, `@` 경로 별칭, `/api` proxy
```

## 백엔드와 통신하는 방식

- **같은 출처 proxy**: dev server가 `/api`를 백엔드로 넘기므로 브라우저는 같은 출처로만 요청한다.
  그래서 백엔드에 CORS 설정을 추가하지 않는다.
- **토큰 보관**: 로그인 응답의 access token은 메모리에만, refresh token은 `sessionStorage`에 둔다.
  탭을 닫으면 사라진다. 토큰은 콘솔이나 로그에 남기지 않는다.
- **토큰 갱신**: 401을 받으면 `POST /api/v1/auth/refresh`로 한 번 교체하고 원래 요청을 다시 보낸다. 여러 요청이
  동시에 401을 받아도 교체는 하나만 실행한다(이미 쓴 refresh token을 다시 쓰면 401이기 때문이다). 교체가
  실패하면 로그인 화면으로 보낸다.
- **에러**: 백엔드 표준 에러 본문(`code`, `message`, `traceId`, `fieldErrors`)을 `ApiError`로 바꾸고,
  `code`별 한국어 문구로 보여 준다. 4xx는 자동 재시도하지 않는다.
- **상태 변경과 버전**: 시작, 보류, 배정 같은 상태 변경은 `POST /maintenance-requests/{id}/{명령}`으로
  보내며, 화면이 마지막으로 읽은 `version`을 함께 보낸다. 다른 사람이 먼저 바꿔 `409 VERSION_CONFLICT`가 오면
  안내를 띄우고 최신 상태를 다시 읽는다. 상태를 직접 바꾸는 요청은 없다.
- **시간**: 서버는 UTC 시각(Instant)을 주고받는다. 화면 표시와 방문 일정 입력은 Asia/Seoul 기준으로 바꾼다.

## 검사

```bash
cd frontend
npm run build   # 타입 검사(tsc) + 프로덕션 빌드
npm run lint    # oxlint
```

저장소 공통 검사도 통과해야 한다(저장소 루트에서 실행).

```bash
python3 scripts/check_repository.py
python3 -m unittest discover -s scripts -p 'test_*.py'
```

## 문제 해결

- **Windows 브라우저에서 `localhost:5180`이 안 열린다**: WSL의 localhost 전달이 끊긴 경우다.
  `npm run dev -- --host 0.0.0.0`으로 띄우고 `hostname -I`로 확인한 WSL IP의 5180 포트로 접속한다.
  Windows에서 `wsl --shutdown`으로 재시작해도 대개 돌아온다.
- **포트가 이미 사용 중이다**: Vite는 `strictPort`라 5180이 막혀 있으면 다른 포트로 넘어가지 않고 실패한다.
  기존 dev server를 끄거나 `vite.config.ts`의 포트를 바꾼다.
- **로그인 후 역할이 다르게 보인다**: seed를 다시 넣었거나 역할을 바꿨다면 로그아웃 후 다시 로그인한다.
- **`check_repository.py`가 로컬에서 `node_modules` 링크 때문에 실패한다**: 검사 스크립트가 `frontend/node_modules`
  안의 Markdown까지 읽기 때문이다. CI checkout에는 `node_modules`가 없어 영향이 없다. 로컬에서 확인하려면
  `git archive HEAD`로 깨끗한 사본을 만들어 그 안에서 실행한다.

## 알려진 공백

백엔드 API에 없어서 화면에서 뺐거나 다르게 표시한 것이다.

- **첨부파일**: object storage가 연결되지 않아 `503 STORAGE_UNAVAILABLE`이 나므로 사진 첨부 UI가 없다.
- **이름 조회**: 거주자·작업자는 다른 사용자 이름을 조회할 API가 없어 "담당 작업자", "관리실"처럼 관계로
  표시한다. 관리자도 거주자를 ID로 조회할 수 없어 신고자를 `거주자 #ID`로 표시한다.
- **대시보드 일별 추이**: API가 최근 7일 합계만 주므로 일별 그래프 대신 합계 숫자를 보여 준다.
- **검색·내보내기·일괄 처리·정렬 변경**: API가 없어 신고 큐에서 뺐다. 미배정 탭은 `status=REPORTED` 필터다.

## 아직 안 한 것

- 거주자 신고 수정(`PATCH /maintenance-requests/{id}`) 화면
- 관리자 상세 패널에서 방문 일정 등록(현재는 작업자 화면에서만)
- 실제 휴대폰 기기에서 확인, 자동화된 화면 테스트
- 운영 배포용 정적 파일 서빙 방식(현재는 로컬 dev server만)
