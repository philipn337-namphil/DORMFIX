#!/bin/sh
# Smoke-only: applies the production role bootstrap with generated passwords.
set -eu
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v migrator_password="$MIGRATOR_PASSWORD" -v app_password="$APP_PASSWORD" \
  -f /bootstrap/bootstrap-roles.sql
