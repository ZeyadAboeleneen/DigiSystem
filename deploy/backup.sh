#!/bin/sh
# Nightly backup (spec §9): the database and the stored contracts, kept 30 days, copied off the server.
# The secrets (.env) are NOT in here; back them up separately (see DEPLOY.md).
#
# Cron, as root, from the repo folder (03:30 Cairo time = server time if the server is on Africa/Cairo):
#   30 3 * * * cd /opt/digitiva-os && sh deploy/backup.sh >> /var/log/digitiva-os-backup.log 2>&1
#
# Settings (optional, in the environment or at the top of this file):
#   BACKUP_DIR   where dumps are kept on the server        (default /var/backups/digitiva-os)
#   OFFSITE      an rclone destination, like "b2:digitiva-backups/os". Empty = no off-server copy (warned).
#   KEEP_DAYS    how long to keep them, here and off-server (default 30)
set -eu

BACKUP_DIR="${BACKUP_DIR:-/var/backups/digitiva-os}"
OFFSITE="${OFFSITE:-}"
KEEP_DAYS="${KEEP_DAYS:-30}"
COMPOSE="docker compose -f deploy/docker-compose.yml --env-file .env"
STAMP="$(date +%Y-%m-%d_%H%M)"

umask 077
mkdir -p "$BACKUP_DIR"

# Database: custom format (compressed, restorable table by table).
$COMPOSE exec -T db pg_dump -U digitiva -d digitiva_os -Fc > "$BACKUP_DIR/db_$STAMP.dump.tmp"
mv "$BACKUP_DIR/db_$STAMP.dump.tmp" "$BACKUP_DIR/db_$STAMP.dump"

# Stored files: generated contracts and signed copies.
$COMPOSE exec -T app tar -C /data -czf - storage > "$BACKUP_DIR/storage_$STAMP.tar.gz.tmp"
mv "$BACKUP_DIR/storage_$STAMP.tar.gz.tmp" "$BACKUP_DIR/storage_$STAMP.tar.gz"

find "$BACKUP_DIR" -type f -name 'db_*.dump' -mtime +"$KEEP_DAYS" -delete
find "$BACKUP_DIR" -type f -name 'storage_*.tar.gz' -mtime +"$KEEP_DAYS" -delete

if [ -n "$OFFSITE" ]; then
  rclone copy "$BACKUP_DIR" "$OFFSITE" --include 'db_*.dump' --include 'storage_*.tar.gz'
  rclone delete "$OFFSITE" --min-age "${KEEP_DAYS}d"
  echo "$(date -Is) backup $STAMP done, copied to $OFFSITE"
else
  echo "$(date -Is) backup $STAMP done. WARNING: OFFSITE is not set, so it exists only on this server."
fi
