#!/usr/bin/env bash
# ADR-035 one-time import: copy the old /etc/dormfix/<group>.env files into Parameter Store without
# the values ever leaving the server or appearing on a command line. Each file is validated with
# the same rules fetch-env.sh renders with, turned into one put-parameter JSON per key on a 0700
# temporary directory, and sent by the pinned AWS CLI image. Existing parameters are never
# overwritten: the import fails instead, so a rerun cannot clobber a value changed in the console.
#
# Needs a temporary ssm:PutParameter permission on the instance role (see the Phase 8-3 guide);
# remove it right after. Same settings as fetch-env.sh, plus DORMFIX_IMPORT_DIR (default
# /etc/dormfix).
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AWS_CLI_IMAGE="$(sed -n 's/^AWS_CLI_IMAGE="\(.*\)"$/\1/p' "$HERE/fetch-env.sh")"
REGION="${AWS_REGION:?set AWS_REGION in /etc/dormfix/release.env}"
PREFIX="${DORMFIX_SSM_PREFIX:-/dormfix/prod}"
SOURCE="${DORMFIX_IMPORT_DIR:-/etc/dormfix}"
GROUP_LIST="${DORMFIX_SSM_GROUPS:-app migrate db}"

WORK="$(mktemp -d)"
chmod 700 "$WORK"
trap 'rm -rf "$WORK"' EXIT

docker_args=(run --rm -e "AWS_REGION=$REGION")
for name in AWS_ENDPOINT_URL AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY; do
  if [ -n "${!name:-}" ]; then docker_args+=(-e "$name"); fi
done
if [ -n "${DORMFIX_SSM_NETWORK:-}" ]; then docker_args+=(--network "$DORMFIX_SSM_NETWORK"); fi

# Validate every group before sending anything, so a bad file never leaves a half import.
for group in $GROUP_LIST; do
  python3 "$HERE/render_env.py" --group "$group" --prefix "$PREFIX/$group" \
    --from-env "$SOURCE/$group.env" --json-dir "$WORK/$group"
done

for group in $GROUP_LIST; do
  docker "${docker_args[@]}" -v "$WORK/$group:/parameters:ro" --entrypoint sh "$AWS_CLI_IMAGE" -c \
    'for f in /parameters/*.json; do aws ssm put-parameter --cli-input-json "file://$f" >/dev/null || exit 1; done'
  echo "ssm import: $group -> $PREFIX/$group ($(ls "$WORK/$group" | wc -l) parameters)"
done
