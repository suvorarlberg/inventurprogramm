#!/usr/bin/env bash
# Startet ein leeres PocketBase 0.22 mit den Migrationen und Hooks aus server/ und prüft die Regeln
# gegen den echten Server (Anmelden, Rechte, Logbuch, 2FA). Läuft in GitHub Actions und lokal:
#   bash server/test/run.sh
set -euo pipefail

PB_VERSION="${PB_VERSION:-0.22.27}"
HERE="$(cd "$(dirname "$0")" && pwd)"
SERVER="$(dirname "$HERE")"
WORK="$(mktemp -d)"
PORT="${PB_TEST_PORT:-8099}"
trap 'kill "${PB_PID:-0}" 2>/dev/null || true; rm -rf "$WORK"' EXIT

PB_BIN="${PB_BIN:-}"
if [ -z "$PB_BIN" ]; then
  CACHE="${PB_CACHE:-$HOME/.cache/pocketbase-$PB_VERSION}"
  PB_BIN="$CACHE/pocketbase"
  if [ ! -x "$PB_BIN" ]; then
    mkdir -p "$CACHE"
    curl -sSfL -o "$CACHE/pb.zip" \
      "https://github.com/pocketbase/pocketbase/releases/download/v$PB_VERSION/pocketbase_${PB_VERSION}_linux_amd64.zip"
    unzip -oq "$CACHE/pb.zip" -d "$CACHE"
  fi
fi

mkdir -p "$WORK/pb_migrations" "$WORK/pb_hooks"
cp "$HERE"/pb_migrations_base/*.js "$SERVER"/pb_migrations/*.js "$WORK/pb_migrations/"
cp "$SERVER"/pb_hooks/*.js "$WORK/pb_hooks/"

SUPER_EMAIL="superuser@example.test"
SUPER_PASSWORD="test-superuser-123"
"$PB_BIN" migrate up --dir "$WORK/pb_data" --migrationsDir "$WORK/pb_migrations" >/dev/null
"$PB_BIN" admin create "$SUPER_EMAIL" "$SUPER_PASSWORD" --dir "$WORK/pb_data" >/dev/null

"$PB_BIN" serve --http "127.0.0.1:$PORT" --dir "$WORK/pb_data" \
  --migrationsDir "$WORK/pb_migrations" --hooksDir "$WORK/pb_hooks" >"$WORK/pb.log" 2>&1 &
PB_PID=$!

for _ in $(seq 1 50); do
  curl -sf "http://127.0.0.1:$PORT/api/health" >/dev/null && break
  sleep 0.2
done

if ! PB_URL="http://127.0.0.1:$PORT" SUPER_EMAIL="$SUPER_EMAIL" SUPER_PASSWORD="$SUPER_PASSWORD" \
  node --test "$HERE/server.test.mjs"; then
  echo "--- PocketBase-Log ---"
  cat "$WORK/pb.log"
  exit 1
fi
