#!/usr/bin/env bash
# DormFix local frontend seed. LOCAL DEVELOPMENT ONLY.
# Usage (repository root, after the dev stack is up):
#   DORMFIX_SEED_PASSWORD='<local password>' frontend/dev/seed.sh
set -euo pipefail

API="${DORMFIX_API_TARGET:-http://127.0.0.1:18080}"
PROJECT="${DORMFIX_COMPOSE_PROJECT:-dormfix-dev}"
: "${DORMFIX_SEED_PASSWORD:?Set DORMFIX_SEED_PASSWORD to the local password for all seed accounts}"
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

signup() {
  local email="$1" name="$2" body status
  body=$(printf '{"name":"%s","email":"%s","password":"%s"}' "$name" "$email" "$DORMFIX_SEED_PASSWORD")
  status=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/api/v1/auth/signup" \
    -H 'content-type: application/json' --data-binary @- <<<"$body")
  case "$status" in
    201) echo "created  $email" ;;
    409) echo "exists   $email" ;;
    *) echo "signup failed for $email (HTTP $status)" >&2; exit 1 ;;
  esac
}

signup resident@dormfix.local  '김거주'
signup resident2@dormfix.local '이거주'
signup worker@dormfix.local    '박기사'
signup worker2@dormfix.local   '최기사'
signup admin@dormfix.local     '정관리'
signup super@dormfix.local     '한총괄'

docker compose -p "$PROJECT" exec -T db sh -c 'psql -v ON_ERROR_STOP=1 -q -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < "$DIR/seed.sql"
echo "seed applied (re-login to pick up new roles)"
