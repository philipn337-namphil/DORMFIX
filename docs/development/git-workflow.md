# Git과 solo PR workflow

현재 baseline branch는 `chore/foundation`이며 feature는 main에서 직접 개발하지 않는다. 최신 main에서 `git switch -c feature/<use-case>`로 시작하고 `feature/`, `fix/`, `docs/`, `chore/` branch를 사용한다. `backend/database`, `backend/controller`, `backend/service` 같은 layer branch는 금지한다.

각 branch는 API → application → domain → persistence → 필요한 migration → test → docs를 포함하는 complete vertical slice다. unrelated 변경을 섞지 않고 작은 commit은 의도를 설명한다. 작업 전후 status/diff를 확인하고 사용자의 uncommitted 변경을 보존한다. force push, destructive reset, history rewrite를 하지 않는다.

PR에는 문제와 결과 동작, scope, API/schema/permission 변경, validation, risk, ADR link를 기록한다. CI와 human checklist를 필수로 하고 authorization과 frozen rule을 검토한다. Architecture baseline 변경은 approved ADR 없이 구현하지 않는다.

PR이 `main`에 병합될 때마다 `python3 scripts/branch_history.py`로 README의 브랜치 히스토리 그림(`docs/assets/branch-history.svg`)을 갱신한다. 그림은 `origin/main`의 first-parent 히스토리와 아직 병합되지 않은 원격 브랜치에서 만든다. 새 phase가 시작되면 script의 `PHASES`에 시작 commit이나 PR 번호를 추가한다.
