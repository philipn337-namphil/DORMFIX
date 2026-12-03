#!/usr/bin/env bash
# Phase 8-2 end-to-end check of attachments against a running DormFix with S3 storage.
# Uses only public API paths over HTTPS: an administrator builds a throwaway dormitory, room and
# category and registers the resident there; the resident files a request, uploads a file through
# the presigned URL, registers it and downloads it back. It also proves S3 rejects an upload whose
# content type differs from the signed one. Tokens and presigned URLs are never printed.
#
#   BASE_URL=https://dormfix.duckdns.org ADMIN_EMAIL=... RESIDENT_EMAIL=... \
#     bash scripts/attachment-e2e-check.sh
# Passwords are read from the terminal (or ADMIN_PASSWORD / RESIDENT_PASSWORD).
set -euo pipefail

BASE_URL="${BASE_URL:?set BASE_URL, e.g. https://dormfix.duckdns.org}"
: "${ADMIN_EMAIL:?set ADMIN_EMAIL (a SUPER_ADMIN account)}"
: "${RESIDENT_EMAIL:?set RESIDENT_EMAIL (a RESIDENT account without a current residence)}"
[ -n "${ADMIN_PASSWORD:-}" ] || read -rsp "admin password: " ADMIN_PASSWORD && echo
[ -n "${RESIDENT_PASSWORD:-}" ] || read -rsp "resident password: " RESIDENT_PASSWORD && echo
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
STAMP="$(date +%s)"

json() { python3 -c "import sys,json; d=json.load(sys.stdin); print(d$1)"; }
api() {
  local method="$1" path="$2" token="$3" body="${4:-}"
  local code
  local args=(-sS -o "$WORK/body" -w '%{http_code}' -X "$method" "$BASE_URL$path"
    -H "Authorization: Bearer $token" -H 'Content-Type: application/json')
  [ -n "$body" ] && args+=(--data "$body")
  code=$(curl "${args[@]}")
  if [ "${code:0:1}" != "2" ]; then
    echo "FAIL: $method $path -> $code $(python3 -c "import json;print(json.load(open('$WORK/body')).get('code'))" 2>/dev/null)" >&2
    exit 1
  fi
  cat "$WORK/body"
}
login() {
  local code
  code=$(curl -sS -o "$WORK/login" -w '%{http_code}' "$BASE_URL/api/v1/auth/login" \
    -H 'Content-Type: application/json' \
    --data "$(python3 -c 'import json,sys;print(json.dumps({"email":sys.argv[1],"password":sys.argv[2]}))' "$1" "$2")")
  if [ "$code" != "200" ]; then
    echo "FAIL: login as $1 -> $code $(python3 -c "import json;print(json.load(open('$WORK/login')).get('code'))" 2>/dev/null)" >&2
    exit 1
  fi
  json '["accessToken"]' < "$WORK/login"
}

ADMIN=$(login "$ADMIN_EMAIL" "$ADMIN_PASSWORD")
RESIDENT=$(login "$RESIDENT_EMAIL" "$RESIDENT_PASSWORD")
RESIDENT_ID=$(api GET /api/v1/me "$RESIDENT" | json '["id"]')
echo "ok: both accounts logged in"

CURRENT=$(api GET "/api/v1/me/residences?current=true" "$RESIDENT")
ROOM=$(printf '%s' "$CURRENT" | python3 -c "import sys,json; c=json.load(sys.stdin)['content']; print(c[0]['roomSpaceId'] if c else '')")
if [ -z "$ROOM" ]; then
DORM=$(api POST /api/v1/admin/dormitories "$ADMIN" \
  "{\"name\":\"E2E $STAMP\",\"address\":\"e2e check\",\"timezone\":\"Asia/Seoul\"}" | json '["id"]')
BUILDING=$(api POST "/api/v1/admin/dormitories/$DORM/buildings" "$ADMIN" \
  "{\"code\":\"E$STAMP\",\"name\":\"E2E building\"}" | json '["id"]')
ROOM=$(api POST "/api/v1/admin/buildings/$BUILDING/spaces" "$ADMIN" \
  "{\"code\":\"R$STAMP\",\"name\":\"E2E room\",\"type\":\"ROOM\",\"floor\":1}" | json '["id"]')
CATEGORY=$(api POST /api/v1/admin/categories "$ADMIN" \
  "{\"code\":\"E2E$STAMP\",\"name\":\"E2E check\",\"defaultPriority\":\"NORMAL\",\"sortOrder\":99}" | json '["id"]')
TODAY=$(TZ=Asia/Seoul date +%F)
api POST /api/v1/admin/residences "$ADMIN" \
  "{\"residentId\":$RESIDENT_ID,\"roomSpaceId\":$ROOM,\"startDate\":\"$TODAY\"}" >/dev/null
echo "ok: throwaway dormitory, room, category and residence created"
else
CATEGORY=$(api POST /api/v1/admin/categories "$ADMIN" \
  "{\"code\":\"E2E$STAMP\",\"name\":\"E2E check\",\"defaultPriority\":\"NORMAL\",\"sortOrder\":99}" | json '["id"]')
echo "ok: reusing the resident's current room $ROOM"
fi

REQUEST=$(api POST /api/v1/maintenance-requests "$RESIDENT" \
  "{\"spaceId\":$ROOM,\"categoryId\":$CATEGORY,\"title\":\"E2E attachment check\",\"description\":\"S3 end-to-end check\",\"entryPolicy\":\"RESIDENT_PRESENT_REQUIRED\",\"contactBeforeEntry\":true}" \
  | json '["id"]')
echo "ok: request $REQUEST filed"

printf 'DormFix S3 end-to-end check %s\n' "$STAMP" > "$WORK/file.txt"
SIZE=$(wc -c < "$WORK/file.txt")
presign() {
  api POST "/api/v1/maintenance-requests/$REQUEST/attachments/presigned-url" "$RESIDENT" \
    "{\"type\":\"REPORT\",\"originalFilename\":\"e2e-check.pdf\",\"contentType\":\"application/pdf\",\"fileSize\":$SIZE}" \
    > "$WORK/presign.json"
}

# Diagnostics never print the URL or signature: only S3's error code and the signed names.
s3_error() {
  python3 - "$1" "$2" <<'PY'
import re, sys, urllib.parse
body = open(sys.argv[1], errors="replace").read()
url = sys.argv[2]
code = re.search(r"<Code>([^<]+)</Code>", body)
query = urllib.parse.parse_qs(urllib.parse.urlparse(url).query)
print("  S3 error:", code.group(1) if code else "(none)")
print("  query params:", sorted(query))
print("  signed headers:", query.get("X-Amz-SignedHeaders", ["?"])[0])
PY
}

# Every header the presign returned is sent as is, like a real client (ADR-027); the signed
# x-amz-tagging header marks the upload pending (ADR-034). curl sets Content-Length itself.
# An optional content type replaces the signed one, to prove S3 rejects the mismatch.
upload_headers() {
  python3 - "$WORK/presign.json" "${1:-}" <<'PY'
import json, sys
headers = json.load(open(sys.argv[1]))["headers"]
for name, value in headers.items():
    if name.lower() == "content-length":
        continue
    if name.lower() == "content-type" and sys.argv[2]:
        value = sys.argv[2]
    print(f"{name}: {value}")
PY
}
put_upload() {
  local args=(-sS -o "$WORK/s3.xml" -w '%{http_code}' -X PUT "$(json '["uploadUrl"]' < "$WORK/presign.json")"
    --data-binary "@$WORK/file.txt")
  while IFS= read -r header; do args+=(-H "$header"); done < <(upload_headers "${1:-}")
  curl "${args[@]}"
}

presign
echo "  presign told the client to send: $(python3 -c "import json;print(sorted(json.load(open('$WORK/presign.json'))['headers']))")"
WRONG=$(put_upload image/png)
[ "$WRONG" = "403" ] || { echo "FAIL: S3 accepted a different content type ($WRONG)" >&2; exit 1; }
echo "ok: S3 rejected an upload with a different content type (403)"

presign
KEY=$(json '["objectKey"]' < "$WORK/presign.json")
UPLOAD_URL=$(json '["uploadUrl"]' < "$WORK/presign.json")
UPLOADED=$(put_upload)
if [ "$UPLOADED" != "200" ]; then
  echo "FAIL: upload through the presigned URL returned $UPLOADED" >&2
  s3_error "$WORK/s3.xml" "$UPLOAD_URL" >&2
  exit 1
fi
echo "ok: uploaded through the presigned URL"

api POST "/api/v1/maintenance-requests/$REQUEST/attachments" "$RESIDENT" \
  "{\"objectKey\":\"$KEY\",\"type\":\"REPORT\",\"originalFilename\":\"e2e-check.pdf\"}" > "$WORK/attachment.json"
ATTACHMENT=$(json '["id"]' < "$WORK/attachment.json")
[ "$(json '["fileSize"]' < "$WORK/attachment.json")" = "$SIZE" ] || { echo "FAIL: registered size differs" >&2; exit 1; }
echo "ok: registered attachment $ATTACHMENT with the size S3 reported"

api GET "/api/v1/attachments/$ATTACHMENT/download-url" "$RESIDENT" > "$WORK/download.json"
curl -sS -o "$WORK/downloaded.txt" "$(json '["url"]' < "$WORK/download.json")"
cmp -s "$WORK/file.txt" "$WORK/downloaded.txt" || { echo "FAIL: downloaded bytes differ" >&2; exit 1; }
echo "ok: downloaded the same bytes back"

echo "ATTACHMENT E2E CHECK PASSED"
