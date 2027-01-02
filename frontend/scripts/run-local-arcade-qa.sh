#!/usr/bin/env bash
# Real, disposable local test instance. No production credentials or services.
# Requires Go 1.25+, npm ci, Python Playwright + Pillow, and local PostgreSQL binaries.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
PGBIN="${QA_PGBIN:-$(pg_config --bindir)}"
CHROME="${QA_CHROMIUM:-$(command -v chromium || command -v chromium-browser || command -v google-chrome)}"
export QA_CHROMIUM="$CHROME"
export NO_PROXY=localhost,127.0.0.1 no_proxy=localhost,127.0.0.1
WORK="$(mktemp -d /tmp/briworld-arcade-qa.XXXXXXXX)"
export QA_OUT="${QA_OUT:-$WORK/evidence}"
mkdir -p "$QA_OUT"
echo "QA evidence: $QA_OUT"
PGPID="" BE="" FE=""
cleanup() {
  for pid in "$FE" "$BE" "$PGPID"; do [[ -z "$pid" ]] || kill "$pid" 2>/dev/null || true; done
  wait 2>/dev/null || true
  # Keep screenshots/reports, but remove only the runner-owned disposable
  # database, production bundle and binary so repeated tests do not fill disk.
  rm -rf -- "$WORK/db" "$WORK/dist" "$WORK/backend"
}
trap cleanup EXIT
"$PGBIN/initdb" --pgdata="$WORK/db" --username=arcadeqa --auth=trust --locale=C --encoding=UTF8 >"$QA_OUT/pg-init.log" 2>&1
printf "\nunix_socket_directories = ''\nlisten_addresses = '127.0.0.1'\nshared_buffers = 24MB\n" >> "$WORK/db/postgresql.conf"
"$PGBIN/postgres" -D "$WORK/db" -p 55432 >"$QA_OUT/postgres.log" 2>&1 & PGPID=$!
for i in $(seq 1 30); do grep -q "ready to accept connections" "$QA_OUT/postgres.log" && break; sleep .3; done
# The postgres database is created by initdb, and the same app migrations run
# here as in a production startup. No external DB connection is configured.
cd "$ROOT/backend"
go build -buildvcs=false -o "$WORK/backend" ./cmd/server
ENV=development DB_HOST=127.0.0.1 DB_PORT=55432 DB_USER=arcadeqa DB_PASSWORD=local-only DB_NAME=postgres DB_SSL_MODE=disable JWT_SECRET="$(python -c 'import secrets; print(secrets.token_urlsafe(48))')" REDIS_ADDR=127.0.0.1:56379 PORT=8085 ARCADE_EIGHT_PLAYER_ROOMS=true "$WORK/backend" >"$QA_OUT/backend.log" 2>&1 & BE=$!
for i in $(seq 1 45); do curl -fsS --noproxy '*' http://localhost:8085/api/v2/health >/dev/null 2>&1 && break; sleep .5; done
curl -fsS --noproxy '*' http://localhost:8085/api/v2/health || { tail -40 "$QA_OUT/backend.log"; exit 1; }
cd "$ROOT/frontend"
VITE_API_URL=/api/v2 ./node_modules/.bin/vite build --outDir "$WORK/dist" >"$QA_OUT/build.log" 2>&1
./node_modules/.bin/vite preview --outDir "$WORK/dist" --host 127.0.0.1 --port 5173 --strictPort >"$QA_OUT/vite.log" 2>&1 & FE=$!
for i in $(seq 1 30); do curl -fsS --noproxy '*' http://localhost:5173/ >/dev/null 2>&1 && break; sleep .5; done
curl -fsS --noproxy '*' http://localhost:5173/ >/dev/null
if [[ "${QA_DISPLAY_ONLY:-0}" == 1 ]]; then
  python "$ROOT/frontend/scripts/qa-arcade-display.py" "$@"
else
  python "$ROOT/frontend/scripts/qa-arcade.py" "$@"
fi
