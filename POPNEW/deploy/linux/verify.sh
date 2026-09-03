#!/usr/bin/env bash
# POPNEW deploy verification V1-V6 (spec §6). Exit 0 only when every check passes.
#   V1  backend-docs       GET $BE/docs                                        == 200
#   V2  anon-write-401     POST $BE/api/parts/item-categories (anon)           == 401
#   V3  frontend-login     GET $FE/login                                       == 200
#   V6  backend-data       GET $BE/api/pop/base/location/biz-units             == 200 + non-empty data[] (proves live MSSQL; /docs is Swagger and answers 200 regardless of DB state)
#   V4  chunks             every /_next/static/chunks/*.js referenced by /login HTML == 200
#   V5  release-sha        sha recorded in $RELEASE_FILE == $EXPECT_SHA
#   V5b build-id           build id in $BUILD_ID_FILE == build id served in /login HTML's /_next/static/<buildId>/ path
#   BE_URL / FE_URL           override targets (default 127.0.0.1:3003 / :3002)
#   RELEASE_FILE + EXPECT_SHA enable V5  (sha recorded at release == origin/<ref>)
#   BUILD_ID_FILE             enable V5b (proves the running frontend is actually serving this release)
set -uo pipefail

BE="${BE_URL:-http://127.0.0.1:3003}"
FE="${FE_URL:-http://127.0.0.1:3002}"
RELEASE_FILE="${RELEASE_FILE:-}"
EXPECT_SHA="${EXPECT_SHA:-}"
BUILD_ID_FILE="${BUILD_ID_FILE:-}"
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
# compares $EXPECT_SHA against the file this same deploy run just wrote — a tautology). Next
# embeds its build id in the served chunk paths as /_next/static/<buildId>/; compare that against
# the BUILD_ID file inside the release this run built.
if [ -n "$BUILD_ID_FILE" ]; then
  expected_build_id="$(cat "$BUILD_ID_FILE" 2>/dev/null | tr -d '[:space:]' || true)"
  served="$(printf '%s' "$html" | grep -o '/_next/static/[^/"]*/_buildManifest' | head -1 | cut -d/ -f4)"
  if [ -z "$expected_build_id" ]; then
    echo "FAIL V5b-build-id (unreadable BUILD_ID_FILE: $BUILD_ID_FILE)"; fail=1
  elif [ -z "$served" ]; then
    echo "FAIL V5b-build-id (no build id extractable from /login HTML; expected '$expected_build_id')"; fail=1
  else
    check V5b-build-id "$served" "$expected_build_id"
  fi
else
  echo "SKIP V5b-build-id (BUILD_ID_FILE unset)"
fi

if [ "$fail" -eq 0 ]; then echo "VERIFY OK"; exit 0
else echo "VERIFY FAILED"; exit 1; fi
