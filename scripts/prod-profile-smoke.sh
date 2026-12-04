#!/usr/bin/env bash
# ADR-032/ADR-033 production-profile smoke. Builds the app and migration images from this commit,
# runs the real infra/production/compose.yml with the single-host PostgreSQL overlay, bootstraps the
# roles exactly as the Phase 7 guide does, renders the env files from SSM Parameter Store
# (LocalStack) with infra/production/ssm/fetch-env.sh as the server does (ADR-035), and checks that:
#   1. the prod-profile app refuses to start on an unmigrated database,
#   2. the migration image validates and migrates with the migration identity,
#   3. the prod-profile app then becomes ready with the runtime identity,
#   4. the runtime identity has no DDL privilege.
# Everything is torn down at the end. Credentials are generated per run and never written into
# the repository.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TAG="${SMOKE_TAG:-smoke}"
PROJECT="dormfix-prod-smoke"
export SMOKE_PORT="${SMOKE_PORT:-18081}"
export SMOKE_DIR
SMOKE_DIR="$(mktemp -d)"
chmod 700 "$SMOKE_DIR"

cleanup() {
  compose down -v --remove-orphans >/dev/null 2>&1 || true
  docker rm -f "$PROJECT-localstack" >/dev/null 2>&1 || true
  docker network rm "$PROJECT-ssm" >/dev/null 2>&1 || true
  rm -rf "$SMOKE_DIR"
}
trap cleanup EXIT

compose() {
  docker compose -p "$PROJECT" -f "$ROOT/infra/production/compose.yml" \
    -f "$ROOT/infra/production/compose.single-host.yml" \
    -f "$ROOT/infra/smoke/compose.prod-smoke.yml" "$@"
}

secret() { openssl rand -hex 16; }
export SMOKE_ADMIN_PASSWORD SMOKE_MIGRATOR_PASSWORD SMOKE_APP_PASSWORD
SMOKE_ADMIN_PASSWORD="$(secret)"
SMOKE_MIGRATOR_PASSWORD="$(secret)"
SMOKE_APP_PASSWORD="$(secret)"

openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "$SMOKE_DIR/key.pem" 2>/dev/null
openssl pkcs8 -topk8 -nocrypt -in "$SMOKE_DIR/key.pem" -outform DER -out "$SMOKE_DIR/key.der"
openssl rsa -in "$SMOKE_DIR/key.pem" -pubout -outform DER -out "$SMOKE_DIR/pub.der" 2>/dev/null

# ADR-035: the env files come from SSM Parameter Store exactly as on the server. The seed files
# below play the old /etc/dormfix files, import-env.sh puts them into LocalStack as the one-time
# import does, and fetch-env.sh renders the files the containers read.
SEED="$SMOKE_DIR/seed"
install -d -m 700 "$SEED"
cat > "$SEED/db.env" <<ENV
POSTGRES_DB=dormfix
POSTGRES_USER=dormfix_admin
POSTGRES_PASSWORD=$SMOKE_ADMIN_PASSWORD
ENV
cat > "$SEED/app.env" <<ENV
DB_URL=jdbc:postgresql://db:5432/dormfix
DB_USERNAME=dormfix_app
DB_PASSWORD=$SMOKE_APP_PASSWORD
DORMFIX_SECURITY_JWT_ISSUER=http://localhost:$SMOKE_PORT
DORMFIX_SECURITY_JWT_AUDIENCE=dormfix-api
DORMFIX_SECURITY_JWT_KEY_ID=smoke-key
DORMFIX_SECURITY_JWT_PUBLIC_KEY_BASE64=$(base64 -w0 "$SMOKE_DIR/pub.der")
DORMFIX_SECURITY_JWT_PRIVATE_KEY_BASE64=$(base64 -w0 "$SMOKE_DIR/key.der")
ENV
cat > "$SEED/migrate.env" <<ENV
FLYWAY_URL=jdbc:postgresql://db:5432/dormfix
FLYWAY_USER=dormfix_migrator
FLYWAY_PASSWORD=$SMOKE_MIGRATOR_PASSWORD
ENV
chmod 600 "$SEED"/*

echo "== import the env files into Parameter Store (LocalStack) and render them back"
AWS_CLI_IMAGE="$(sed -n 's/^AWS_CLI_IMAGE="\(.*\)"$/\1/p' "$ROOT/infra/production/ssm/fetch-env.sh")"
export DORMFIX_SSM_NETWORK="$PROJECT-ssm" AWS_REGION=ap-northeast-2 DORMFIX_ENV_DIR="$SMOKE_DIR"
export AWS_ENDPOINT_URL="http://$PROJECT-localstack:4566" AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test
docker network create "$DORMFIX_SSM_NETWORK" >/dev/null
docker run -d --rm --name "$PROJECT-localstack" --network "$DORMFIX_SSM_NETWORK" \
  -e SERVICES=ssm localstack/localstack:4 >/dev/null
for _ in $(seq 60); do
  docker run --rm --network "$DORMFIX_SSM_NETWORK" -e AWS_ENDPOINT_URL -e AWS_ACCESS_KEY_ID \
    -e AWS_SECRET_ACCESS_KEY -e AWS_REGION "$AWS_CLI_IMAGE" ssm describe-parameters \
    >/dev/null 2>&1 && break
  sleep 1
done
DORMFIX_IMPORT_DIR="$SEED" bash "$ROOT/infra/production/ssm/import-env.sh"
if DORMFIX_IMPORT_DIR="$SEED" bash "$ROOT/infra/production/ssm/import-env.sh" >/dev/null 2>&1; then
  echo "FAIL: a second import overwrote existing parameters" >&2
  exit 1
fi
echo "ok: a rerun of the import refuses to overwrite"

if DORMFIX_SSM_PREFIX=/dormfix/missing bash "$ROOT/infra/production/ssm/fetch-env.sh" \
    >/dev/null 2>&1; then
  echo "FAIL: fetch-env.sh succeeded without parameters" >&2
  exit 1
fi
echo "ok: fetch-env.sh refuses an empty parameter path"
bash "$ROOT/infra/production/ssm/fetch-env.sh"
for group in app migrate db; do
  [ "$(stat -c %a "$SMOKE_DIR/$group.env")" = 600 ] || { echo "FAIL: $group.env mode" >&2; exit 1; }
done
echo "ok: env files rendered from Parameter Store, mode 600"
for group in app migrate db; do
  LC_ALL=C sort "$SEED/$group.env" | cmp -s - "$SMOKE_DIR/$group.env" \
    || { echo "FAIL: $group.env did not survive import and render unchanged" >&2; exit 1; }
done
rm -rf "$SEED"
echo "ok: import then render gives back the same files"

echo "== build images from this commit"
docker build -q -t "dormfix-app:$TAG" "$ROOT/backend" >/dev/null
docker build -q --target migrations -t "dormfix-migrations:$TAG" "$ROOT/backend" >/dev/null
export DORMFIX_IMAGE="dormfix-app:$TAG" DORMFIX_MIGRATIONS_IMAGE="dormfix-migrations:$TAG"

echo "== start database and bootstrap roles as the guide does"
compose up -d --wait db
# Passwords go in through stdin as psql variables, never on a command line.
{
  printf "\\set migrator_password '%s'\n" "$SMOKE_MIGRATOR_PASSWORD"
  printf "\\set app_password '%s'\n" "$SMOKE_APP_PASSWORD"
  cat "$ROOT/infra/production/db/bootstrap-roles.sql"
} | compose exec -T db psql -v ON_ERROR_STOP=1 -U dormfix_admin -d dormfix -q -f - >/dev/null
echo "ok: roles bootstrapped"

echo "== prod-profile app must refuse an unmigrated database"
if timeout 180 compose run --rm -T --no-deps app >"$SMOKE_DIR/unmigrated.log" 2>&1; then
  echo "FAIL: prod-profile app started without migrations" >&2
  exit 1
fi
echo "ok: app refused to start"

echo "== migrate with the migration identity"
compose --profile migrate run --rm -T migrate info >/dev/null
compose --profile migrate run --rm -T migrate validate
compose --profile migrate run --rm -T migrate migrate
VERSION="$(compose exec -T db psql -U dormfix_admin -d dormfix -tAc \
  "select max(version::int) from flyway_schema_history where success")"
echo "ok: schema version $VERSION"

echo "== prod-profile app must become ready with the runtime identity"
compose up -d --wait --wait-timeout 180 app
curl --fail --silent "http://127.0.0.1:$SMOKE_PORT/actuator/health/readiness" >/dev/null
echo "ok: readiness 200"

echo "== runtime identity must not have DDL"
if compose exec -T -e PGPASSWORD="$SMOKE_APP_PASSWORD" db psql -h 127.0.0.1 -U dormfix_app \
    -d dormfix -v ON_ERROR_STOP=1 -c "create table smoke_ddl_probe(id int)" >/dev/null 2>&1; then
  echo "FAIL: runtime identity could create a table" >&2
  exit 1
fi
echo "ok: runtime identity has no DDL"

echo "== backup command from infra/production/db/backup.sh produces a custom-format dump"
compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom' \
  > "$SMOKE_DIR/backup.dump"
MAGIC="$(head -c 5 "$SMOKE_DIR/backup.dump")"
if [ "$MAGIC" != "PGDMP" ]; then
  echo "FAIL: backup did not produce a pg_dump custom archive" >&2
  exit 1
fi
echo "ok: backup dump readable"

echo "PROD PROFILE SMOKE PASSED"
