#!/usr/bin/env bash
# Startet ein leeres PocketBase 0.22 mit den Migrationen und Hooks aus server/ im Hintergrund.
#   bash server/test/start-pb.sh <Arbeitsordner> <Port>
# Legt einen Superuser an (superuser@example.test / test-superuser-123) und schreibt die Prozess-ID
# nach <Arbeitsordner>/pb.pid. Wird von run.sh und den Oberflächen-Tests (2_code/e2e) benutzt.
set -euo pipefail

WORK="$1"
PORT="$2"
PB_VERSION="${PB_VERSION:-0.22.27}"
HERE="$(cd "$(dirname "$0")" && pwd)"
SERVER="$(dirname "$HERE")"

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

"$PB_BIN" migrate up --dir "$WORK/pb_data" --migrationsDir "$WORK/pb_migrations" >/dev/null
"$PB_BIN" admin create superuser@example.test test-superuser-123 --dir "$WORK/pb_data" >/dev/null

"$PB_BIN" serve --http "127.0.0.1:$PORT" --dir "$WORK/pb_data" \
  --migrationsDir "$WORK/pb_migrations" --hooksDir "$WORK/pb_hooks" >"$WORK/pb.log" 2>&1 &
echo $! >"$WORK/pb.pid"

for _ in $(seq 1 50); do
  curl -sf "http://127.0.0.1:$PORT/api/health" >/dev/null && exit 0
  sleep 0.2
done
echo "PocketBase startet nicht:" >&2
cat "$WORK/pb.log" >&2
exit 1
