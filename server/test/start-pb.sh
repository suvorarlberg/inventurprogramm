#!/usr/bin/env bash
# Startet ein Test-PocketBase mit den Migrationen und Hooks aus server/ im Hintergrund.
#   bash server/test/start-pb.sh <Arbeitsordner> <Port>
#
# PB_MODE=upgrade (Standard): baut den Stand des echten Servers nach. Zuerst PocketBase 0.22 mit den
#   alten Hooks (server/pocketbase-0.22), Testdaten aus seed-legacy.mjs, dann Umstieg auf
#   PocketBase 0.40 mit den neuen Hooks (server/pb_hooks) auf denselben Daten. Genau so läuft das Update.
# PB_MODE=legacy: nur PocketBase 0.22 mit den alten Hooks (für den Rückweg).
#
# Legt einen Superuser an (superuser@example.test / test-superuser-123) und schreibt die Prozess-ID
# nach <Arbeitsordner>/pb.pid. Wird von run.sh und den Oberflächen-Tests (2_code/e2e) benutzt.
set -euo pipefail

WORK="$1"
PORT="$2"
MODE="${PB_MODE:-upgrade}"
HERE="$(cd "$(dirname "$0")" && pwd)"
SERVER="$(dirname "$HERE")"
LEGACY_VERSION="0.22.27"
CURRENT_VERSION="$(cat "$SERVER/POCKETBASE_VERSION")"

# PocketBase herunterladen (einmal pro Version, im Cache)
pb_bin() {
  local version="$1"
  local cache="${PB_CACHE:-$HOME/.cache/pocketbase}/$version"
  local system="linux_amd64"
  if [ "$(uname -s)" = "Darwin" ]; then system="darwin_arm64"; fi
  if [ ! -x "$cache/pocketbase" ]; then
    mkdir -p "$cache"
    curl -sSfL -o "$cache/pb.zip" \
      "https://github.com/pocketbase/pocketbase/releases/download/v$version/pocketbase_${version}_${system}.zip"
    unzip -oq "$cache/pb.zip" -d "$cache"
  fi
  echo "$cache/pocketbase"
}

wait_healthy() {
  for _ in $(seq 1 75); do
    curl -sf "http://127.0.0.1:$PORT/api/health" >/dev/null && return 0
    sleep 0.2
  done
  echo "PocketBase startet nicht:" >&2
  cat "$WORK/pb.log" >&2
  return 1
}

serve() {
  local bin="$1" hooks="$2"
  "$bin" serve --http "127.0.0.1:$PORT" --dir "$WORK/pb_data" \
    --migrationsDir "$WORK/pb_migrations" --hooksDir "$hooks" >>"$WORK/pb.log" 2>&1 &
  echo $! >"$WORK/pb.pid"
  wait_healthy
}

LEGACY_BIN="$(pb_bin "$LEGACY_VERSION")"
mkdir -p "$WORK/pb_migrations" "$WORK/hooks_legacy" "$WORK/hooks_current"
cp "$HERE"/pb_migrations_base/*.js "$SERVER"/pb_migrations/*.js "$WORK/pb_migrations/"
# Migrationen im Format von 0.40 kommen erst nach dem Umstieg dazu, 0.22 kann sie nicht lesen
NEW_MIGRATIONS=(1797900000_keller_stay_signed_in.js 1798000000_keller_rate_limits.js 1798100000_keller_mail.js)
for file in "${NEW_MIGRATIONS[@]}"; do rm "$WORK/pb_migrations/$file"; done
cp "$SERVER"/pb_hooks/*.js "$WORK/hooks_legacy/"
rm -f "$WORK"/hooks_legacy/*.pb.js
cp "$SERVER"/pocketbase-0.22/pb_hooks/*.pb.js "$WORK/hooks_legacy/"
cp "$SERVER"/pb_hooks/*.js "$WORK/hooks_current/"

# 1. So sieht der Server heute aus: PocketBase 0.22 mit allen Migrationen
"$LEGACY_BIN" migrate up --dir "$WORK/pb_data" --migrationsDir "$WORK/pb_migrations" >/dev/null
"$LEGACY_BIN" admin create superuser@example.test test-superuser-123 --dir "$WORK/pb_data" >/dev/null

if [ "$MODE" = "legacy" ]; then
  serve "$LEGACY_BIN" "$WORK/hooks_legacy"
  exit 0
fi

# 2. Testdaten wie auf dem echten Server anlegen, dann 0.22 beenden
serve "$LEGACY_BIN" "$WORK/hooks_legacy"
PB_URL="http://127.0.0.1:$PORT" node "$HERE/seed-legacy.mjs"
kill "$(cat "$WORK/pb.pid")"
while kill -0 "$(cat "$WORK/pb.pid")" 2>/dev/null; do sleep 0.1; done

# 3. Das Update: neue PocketBase-Version, neue Hooks und neue Migrationen auf denselben Daten
for file in "${NEW_MIGRATIONS[@]}"; do cp "$SERVER/pb_migrations/$file" "$WORK/pb_migrations/"; done
serve "$(pb_bin "$CURRENT_VERSION")" "$WORK/hooks_current"
