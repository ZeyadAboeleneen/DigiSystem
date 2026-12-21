#!/bin/sh
# Restore a backup made by backup.sh. Replaces EVERYTHING in the database with the dump.
#   sh deploy/restore.sh /var/backups/digitiva-os/db_2027-01-05_0330.dump [storage_2027-01-05_0330.tar.gz]
# Test it once before real data goes in (spec §9), and never run it on the live database to "fix" a migration.
set -eu

DUMP="${1:?give the db_*.dump file}"
FILES="${2:-}"
COMPOSE="docker compose -f deploy/docker-compose.yml --env-file .env"

printf 'This replaces all data in digitiva_os with %s. Type RESTORE to go on: ' "$DUMP"
read -r answer
[ "$answer" = "RESTORE" ] || { echo "Stopped."; exit 1; }

$COMPOSE stop app
$COMPOSE exec -T db pg_restore -U digitiva -d digitiva_os --clean --if-exists --no-owner < "$DUMP"
if [ -n "$FILES" ]; then
  $COMPOSE run --rm --no-deps -T --entrypoint sh app -c "rm -rf /data/storage/* && tar -C /data -xzf -" < "$FILES"
fi
$COMPOSE start app
echo "Restored. Sign in and check Home and Money before anyone uses it."
