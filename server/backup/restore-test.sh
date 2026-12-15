#!/usr/bin/env bash
# Probe-Wiederherstellung: startet eine Sicherung als zweites PocketBase auf Port 8095, ohne den
# laufenden Dienst zu berühren. Danach im Browser über den SSH-Tunnel prüfen und mit Strg+C beenden.
#   bash restore-test.sh /var/backups/pb_inventur/keller_2026-12-16_0330.tar.gz
set -euo pipefail
ARCHIVE="$1"
PB_BIN="${PB_BIN:-/opt/pb_inventur/pocketbase}"
WORK="$(mktemp -d /root/pb_restore_test.XXXX)"
trap 'rm -rf "$WORK"' EXIT

tar -xzf "$ARCHIVE" -C "$WORK"
mkdir -p "$WORK/pb_data"
mv "$WORK/data.db" "$WORK/pb_data/data.db"
[ -f "$WORK/logs.db" ] && mv "$WORK/logs.db" "$WORK/pb_data/logs.db"
[ -d "$WORK/storage" ] && mv "$WORK/storage" "$WORK/pb_data/storage"

echo "Artikel:   $(sqlite3 "$WORK/pb_data/data.db" 'SELECT count(*) FROM keller_items;')"
echo "Buchungen: $(sqlite3 "$WORK/pb_data/data.db" 'SELECT count(*) FROM keller_transactions;')"
echo "Konten:    $(sqlite3 "$WORK/pb_data/data.db" 'SELECT count(*) FROM users;')"
echo "Starte Probe-Server auf 127.0.0.1:8095 (Strg+C beendet und löscht die Kopie) …"
"$PB_BIN" serve --http 127.0.0.1:8095 --dir "$WORK/pb_data" \
  --hooksDir "$WORK/pb_hooks" --migrationsDir "$WORK/pb_migrations"
