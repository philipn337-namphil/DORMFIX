#!/usr/bin/env bash
# ADR-035: fetch the production env files from SSM Parameter Store right before the containers
# start. Run by infra/systemd/dormfix.service (ExecStartPre) and by the operator before any manual
# `docker compose` run. Each group /dormfix/prod/<group> becomes /run/dormfix/<group>.env, mode 0600,
# on tmpfs, so no secret is left on disk. Any failure exits non-zero and nothing starts.
#
# Settings (from /etc/dormfix/release.env):
#   AWS_REGION            required, e.g. ap-northeast-2
#   DORMFIX_SSM_GROUPS    groups to fetch, default "app migrate db" (drop db once RDS is used)
#   DORMFIX_SSM_PREFIX    default /dormfix/prod
#   DORMFIX_ENV_DIR       default /run/dormfix
# Test-only overrides: AWS_ENDPOINT_URL, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY and
# DORMFIX_SSM_NETWORK (docker network) let the smoke run against LocalStack. On the server the
# credentials come from the EC2 instance role through IMDS (hop limit 2).
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# AWS CLI 2.43.2, pinned by digest like every other production image (ADR-032).
AWS_CLI_IMAGE="amazon/aws-cli@sha256:a78e90514d530c381797ce712a684c3213a0ef12b984837891041aa35766fd49"
REGION="${AWS_REGION:?set AWS_REGION in /etc/dormfix/release.env}"
PREFIX="${DORMFIX_SSM_PREFIX:-/dormfix/prod}"
OUT="${DORMFIX_ENV_DIR:-/run/dormfix}"
GROUP_LIST="${DORMFIX_SSM_GROUPS:-app migrate db}"

install -d -m 700 "$OUT"

docker_args=(run --rm -e "AWS_REGION=$REGION")
for name in AWS_ENDPOINT_URL AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY; do
  if [ -n "${!name:-}" ]; then docker_args+=(-e "$name"); fi
done
if [ -n "${DORMFIX_SSM_NETWORK:-}" ]; then docker_args+=(--network "$DORMFIX_SSM_NETWORK"); fi

for group in $GROUP_LIST; do
  # The listing holds decrypted values: it only ever travels through this pipe.
  docker "${docker_args[@]}" "$AWS_CLI_IMAGE" ssm get-parameters-by-path \
      --path "$PREFIX/$group" --recursive --with-decryption --output json \
    | python3 "$HERE/render_env.py" --group "$group" --prefix "$PREFIX/$group" \
      --out "$OUT/$group.env"
  echo "ssm env: wrote $OUT/$group.env"
done
