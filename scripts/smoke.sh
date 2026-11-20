#!/bin/sh
# Smoke check for the S2 API against a running Worker.
# Local:  npm run build && npm run db:migrate:local && npx wrangler dev   (with ACCESS_DEV_BYPASS=1 in .dev.vars)
#         wrangler dev serves the last build in dist/, so build first.
#         sh scripts/smoke.sh
# It writes sample rows (a session, a routine, a check-in, a review) — run it on a local database only.
set -eu

BASE="${1:-http://localhost:8787}/api"
failed=0

req() {
  method=$1
  path=$2
  body=${3:-}
  if [ -n "$body" ]; then
    out=$(curl -sS -o /tmp/ordinex-smoke.out -w '%{http_code}' -X "$method" -H 'content-type: application/json' -d "$body" "$BASE$path")
  else
    out=$(curl -sS -o /tmp/ordinex-smoke.out -w '%{http_code}' -X "$method" "$BASE$path")
  fi
  case $out in
    2??) echo "ok   $out $method $path" ;;
    *) echo "FAIL $out $method $path: $(head -c 300 /tmp/ordinex-smoke.out)"; failed=1 ;;
  esac
}

field() { sed -n "s/.*\"$1\":\"\([^\"]*\)\".*/\1/p" /tmp/ordinex-smoke.out | head -n 1; }

req GET /health
req PATCH /settings '{"name":"Smoke","timezone":"Asia/Jakarta"}'
req GET /me
req POST /sessions '{"name":"Smoke session"}'
session=$(field id)
req POST /routines "{\"name\":\"Smoke routine\",\"full_version\":\"full\",\"minimum_version\":\"min\",\"color\":\"#2F80ED\",\"session_id\":\"$session\"}"
routine=$(field id)
req GET /routines
req PATCH "/routines/$routine" '{"place":"desk"}'
req PUT /plan '{"name":"Smoke plan","start_date":"2026-01-05","weeks":[{"week_no":1,"title":"Week one","topics":["a"]}]}'
req GET /plan
req PUT /checkins "{\"routine_id\":\"$routine\",\"value\":\"full\",\"source\":\"app\"}"
req GET /today
date=$(field date)
req PUT "/reviews/$date" "{\"mode\":\"normal\",\"sessions_done\":[\"$session\"],\"tomorrow_target\":\"keep going\"}"
req POST /off '{"reason":"smoke"}'
req DELETE /off
req GET '/stats?days=7'
req GET /export.csv
req GET /sessions

rm -f /tmp/ordinex-smoke.out
[ "$failed" = 0 ] && echo "All smoke checks passed." || { echo "Some smoke checks failed."; exit 1; }
