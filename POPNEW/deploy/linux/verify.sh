#!/usr/bin/env bash
# POPNEW deploy verification V1-V5 (spec §6). Exit 0 only when every check passes.
#   BE_URL / FE_URL           override targets (default 127.0.0.1:3003 / :3002)
#   RELEASE_FILE + EXPECT_SHA enable V5 (sha recorded at release == origin/<ref>)
set -uo pipefail

BE="${BE_URL:-http://127.0.0.1:3003}"
FE="${FE_URL:-http://127.0.0.1:3002}"
RELEASE_FILE="${RELEASE_FILE:-}"
EXPECT_SHA="${EXPECT_SHA:-}"
T="${CURL_TIMEOUT:-15}"
fail=0

code() { local c; c="$(curl -s -o /dev/null -w '%{http_code}' --max-time "$T" "$@" 2>/dev/null)"; echo "${c:-000}"; }
check() {
  local name="$1" got="$2" want="$3"
  if [ "$got" = "$want" ]; then echo "PASS $name ($got)"
  else echo "FAIL $name (got '$got', want '$want')"; fail=1; fi
}

check V1-backend-docs      "$(code "$BE/docs")" 200
check V2-anon-write-401    "$(code -X POST -H 'Content-Type: application/json' -d '{}' "$BE/api/parts/item-categories")" 401
check V3-frontend-login    "$(code "$FE/login")" 200

# V4: every JS chunk referenced by /login HTML must be 200 (blank-page incident guard)
html="$(curl -s --max-time "$T" "$FE/login" || true)"
chunks="$(printf '%s' "$html" | grep -o '/_next/static/chunks/[^"]*\.js' | sort -u || true)"
if [ -z "$chunks" ]; then
  echo "FAIL V4-chunks (no /_next/static/chunks/*.js reference in /login HTML)"; fail=1
else
  n=0; bad=0
  while IFS= read -r c; do
    n=$((n+1))
    if [ "$(code "$FE$c")" != "200" ]; then bad=$((bad+1)); echo "  not-200 chunk: $c"; fi
  done <<<"$chunks"
  if [ "$bad" -eq 0 ]; then echo "PASS V4-chunks ($n/$n 200)"
  else echo "FAIL V4-chunks ($bad/$n not 200)"; fail=1; fi
fi

# V5: deployed sha matches expectation
if [ -n "$RELEASE_FILE" ] && [ -n "$EXPECT_SHA" ]; then
  got="$(sed -n 's/^sha=//p' "$RELEASE_FILE" 2>/dev/null || true)"
  check V5-release-sha "$got" "$EXPECT_SHA"
else
  echo "SKIP V5-release-sha (RELEASE_FILE/EXPECT_SHA unset)"
fi

if [ "$fail" -eq 0 ]; then echo "VERIFY OK"; exit 0
else echo "VERIFY FAILED"; exit 1; fi
