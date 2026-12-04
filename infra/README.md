# Infra README

Root `compose.yml`은 `.env`를 채운 뒤 local PostgreSQL + app을 실행한다. `backend/Dockerfile`은 Java application과 unit/architecture check를 build한다. PostgreSQL integration test는 Docker가 있는 CI에서 image build와 분리해 실행한다. Production template은 operator가 host secret을 만든 뒤에만 사용할 수 있다.

운영 migration은 `backend/Dockerfile`의 `migrations` target으로 만든 image를 `infra/production/compose.yml`의 `migrate` service(`profiles: [migrate]`)로 실행한다. DB role bootstrap은 `infra/production/db/bootstrap-roles.sql`, env template은 `infra/production/migrate.env.example`이다. 운영 비밀값은 SSM Parameter Store에 두고, systemd가 기동 직전에 `infra/production/ssm/fetch-env.sh`로 `/run/dormfix/*.env`를 만든다. 처음 옮길 때는 `import-env.sh`를 한 번 쓴다(ADR-035, `docs/operations/phase8-ssm-guide.md`). 운영 서버는 `compose.cloudwatch.yml` overlay로 `app` 로그만 CloudWatch Logs에 보낸다(ADR-036, non-blocking). `infra/smoke/`는 `scripts/prod-profile-smoke.sh`가 운영 template을 throwaway DB로 검증할 때만 쓰는 overlay이며 실제 host에서 쓰지 않는다(ADR-032).
