#!/usr/bin/env bash
# Tägliche Sicherung der Keller-Datenbank (PocketBase unter /opt/pb_inventur).
# Kopiert die Datenbank im laufenden Betrieb konsistent (sqlite3 .backup), packt sie mit den Hooks und
# Migrationen zusammen und behält die letzten 14 Sicherungen. Läuft über keller-backup.timer.
set -euo pipefail

PB_DIR="${PB_DIR:-/opt/pb_inventur}"
TARGET="${BACKUP_DIR:-/var/backups/pb_inventur}"
KEEP="${BACKUP_KEEP:-14}"
STAMP="$(date +%Y-%m-%d_%H%M)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

mkdir -p "$TARGET"
chmod 700 "$TARGET"

for db in data.db logs.db; do
  [ -f "$PB_DIR/pb_data/$db" ] && sqlite3 "$PB_DIR/pb_data/$db" ".backup '$TMP/$db'"
done
# Prüfen, dass die Kopie lesbar ist, bevor sie als Sicherung zählt
[ "$(sqlite3 "$TMP/data.db" 'PRAGMA integrity_check;')" = "ok" ]

[ -d "$PB_DIR/pb_data/storage" ] && cp -a "$PB_DIR/pb_data/storage" "$TMP/storage"
cp -a "$PB_DIR/pb_hooks" "$PB_DIR/pb_migrations" "$TMP/" 2>/dev/null || true

tar -czf "$TARGET/keller_$STAMP.tar.gz" -C "$TMP" .
chmod 600 "$TARGET/keller_$STAMP.tar.gz"

# Alte Sicherungen entfernen, die neuesten $KEEP bleiben
ls -1t "$TARGET"/keller_*.tar.gz | tail -n +"$((KEEP + 1))" | xargs -r rm -f
echo "Sicherung: $TARGET/keller_$STAMP.tar.gz"
