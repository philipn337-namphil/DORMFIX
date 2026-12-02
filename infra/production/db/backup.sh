#!/usr/bin/env bash
# ADR-033 Phase 7 daily logical backup of the single-host PostgreSQL container.
# Install as root cron, e.g.  15 3 * * * /opt/dormfix/infra/production/db/backup.sh
# Keeps the newest 7 dumps in /var/backups/dormfix. The dumps stay on the same host, so they
# protect against operator mistakes, not against losing the instance (see ADR-033).
set -euo pipefail
set -a
. /etc/dormfix/release.env
set +a
DEST=/var/backups/dormfix
install -d -m 700 "$DEST"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom' \
  > "$DEST/dormfix-$STAMP.dump.partial"
mv "$DEST/dormfix-$STAMP.dump.partial" "$DEST/dormfix-$STAMP.dump"
chmod 600 "$DEST/dormfix-$STAMP.dump"
ls -1t "$DEST"/dormfix-*.dump | tail -n +8 | xargs -r rm --
