#!/usr/bin/env bash
# POPNEW deploy verification V1-V6 (spec §6). Exit 0 only when every check passes.
#   V1  backend-docs       GET $BE/docs                                        == 200
#   V2  anon-write-401     POST $BE/api/parts/item-categories (anon)           == 401
#   V3  frontend-login     GET $FE/login                                       == 200
#   V6  backend-data       GET $BE/api/pop/base/location/biz-units             == 200 + non-empty data[] (proves live MSSQL; /docs is Swagger and answers 200 regardless of DB state)
#   V4  chunks             every /_next/static/chunks/*.js referenced by /login HTML == 200
#   V5  release-sha        sha recorded in $RELEASE_FILE == $EXPECT_SHA
#   V5b served-build       every chunk served in /login HTML exists in $STATIC_DIR/chunks (this release's build output)
#   BE_URL / FE_URL           override targets (default 127.0.0.1:3003 / :3002)
#   RELEASE_FILE + EXPECT_SHA enable V5  (sha recorded at release == origin/<ref>)
#   STATIC_DIR                enable V5b (proves the running frontend is actually serving this release)
set -uo pipefail

BE="${BE_URL:-http://127.0.0.1:3003}"
FE="${FE_URL:-http://127.0.0.1:3002}"
RELEASE_FILE="${RELEASE_FILE:-}"
EXPECT_SHA="${EXPECT_SHA:-}"
STATIC_DIR="${STATIC_DIR:-}"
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

# V6: a real data read — proves the DB connection, which /docs cannot
body="$(curl -s --max-time "$T" "$BE/api/pop/base/location/biz-units" 2>/dev/null || true)"
if printf '%s' "$body" | grep -q '"success":true' && printf '%s' "$body" | grep -qE '"data":\[[^]]'; then
  echo "PASS V6-backend-data (non-empty data)"
else
  echo "FAIL V6-backend-data (no non-empty data array; DB or API broken)"; fail=1
fi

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

# V5b: the frontend is actually SERVING this release, not just that RELEASE says so (V5 alone
# compares $EXPECT_SHA against the file this same deploy run just wrote — a tautology).
# Next 16 does NOT put the build id in served paths (only /_next/static/{chunks,media}/ exist), so
# identity is proven by content: every chunk the running server references must exist as a file in
# THIS release's build output. A server still running an older release references chunk hashes that
# release never produced.
if [ -n "$STATIC_DIR" ]; then
  if [ ! -d "$STATIC_DIR/chunks" ]; then
    echo "FAIL V5b-served-build (no chunks dir: $STATIC_DIR/chunks)"; fail=1
  elif [ -z "$chunks" ]; then
    echo "FAIL V5b-served-build (no chunk references in /login HTML)"; fail=1
  else
    n=0; missing=0
    while IFS= read -r c; do
      n=$((n+1))
      [ -f "$STATIC_DIR/chunks/${c##*/chunks/}" ] || { missing=$((missing+1)); echo "  not in release: $c"; }
    done <<<"$chunks"
    if [ "$missing" -eq 0 ]; then echo "PASS V5b-served-build ($n/$n chunks are this release's)"
    else echo "FAIL V5b-served-build ($missing/$n served chunks absent from this release — the running server is on a different build)"; fail=1; fi
  fi
else
  echo "SKIP V5b-served-build (STATIC_DIR unset)"
fi

if [ "$fail" -eq 0 ]; then echo "VERIFY OK"; exit 0
else echo "VERIFY FAILED"; exit 1; fi
