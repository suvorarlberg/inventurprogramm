#!/usr/bin/env bash
# Prüft die Regeln aus server/ gegen ein echtes PocketBase 0.22 (Anmelden, Rechte, Logbuch, 2FA).
# Läuft in GitHub Actions und lokal:  bash server/test/run.sh
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
WORK="$(mktemp -d)"
PORT="${PB_TEST_PORT:-8099}"
trap 'kill "$(cat "$WORK/pb.pid" 2>/dev/null)" 2>/dev/null || true; rm -rf "$WORK"' EXIT

bash "$HERE/start-pb.sh" "$WORK" "$PORT"

if ! PB_URL="http://127.0.0.1:$PORT" SUPER_EMAIL="superuser@example.test" SUPER_PASSWORD="test-superuser-123" \
  node --test "$HERE/server.test.mjs"; then
  echo "--- PocketBase-Log ---"
  cat "$WORK/pb.log"
  exit 1
fi
