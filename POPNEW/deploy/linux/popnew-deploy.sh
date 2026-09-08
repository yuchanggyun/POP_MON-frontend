#!/usr/bin/env bash
# POPNEW release tool (spec §5):
#   popnew-deploy [ref]        fetch origin/<ref> (default master) -> build releases/<stamp> -> switch current -> restart -> verify (auto-rollback)
#   popnew-deploy --rollback   switch current to the previous successful release, restart, verify
#   popnew-deploy --list       list releases (current/prev marked)
set -euo pipefail

ROOT=/srv/popnew
REPO="$ROOT/repo"
RELEASES="$ROOT/releases"
SHARED="$ROOT/shared"
CUR="$ROOT/current"
PREV_FILE="$ROOT/.previous"      # path of the release that was current before the last switch
BIN="$ROOT/bin"
KEEP=5

log() { printf '[%s] %s\n' "$(date +%H:%M:%S)" "$*"; }
die() { echo "ERROR: $*" >&2; exit 1; }

usage() {
  cat <<'EOF'
usage: popnew-deploy [ref]        deploy origin/<ref> (default: master)
       popnew-deploy --rollback   switch current to previous release and restart
       popnew-deploy --list       list releases
       popnew-deploy --help
EOF
}

take_lock() {
  exec 9>"$ROOT/.deploy.lock"
  flock -n 9 || die "another popnew-deploy is running (lock $ROOT/.deploy.lock)"
}

current_target() { [ -L "$CUR" ] && readlink -f "$CUR" || true; }

switch_current() {  # atomic: new symlink then rename over the old one
  ln -sfn "$1" "$CUR.tmp"
  mv -T "$CUR.tmp" "$CUR"
}

wait_ready() {  # $1 = unit, $2 = port. Poll up to 60s until the unit is active AND the port answers HTTP.
  # Type=simple units are 'active' the moment the process is forked, long before the app listens.
  local unit="$1" port="$2" i code
  for i in $(seq 1 30); do
    if systemctl is-active --quiet "$unit"; then
      code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 "http://127.0.0.1:$port/" 2>/dev/null || true)"
      if [ -n "$code" ] && [ "$code" != "000" ]; then return 0; fi
    fi
    sleep 2
  done
  log "$unit not ready on :$port after 60s (state: $(systemctl is-active "$unit" 2>/dev/null || true))"
  return 1
}

restart_services() {  # returns 1 on any failure; callers run it in a test context, so every step is explicit
  log "restart popnew-backend"
  sudo systemctl restart popnew-backend || return 1
  wait_ready popnew-backend 3003 || return 1
  log "restart popnew-frontend"
  sudo systemctl restart popnew-frontend || return 1
  wait_ready popnew-frontend 3002 || return 1
}

run_verify() {  # $1 = expected sha (may be empty -> V5 skipped). Uses the installed (known-good) verify.sh in $BIN.
  [ -f "$BIN/verify.sh" ] || die "missing $BIN/verify.sh (run bootstrap.sh first)"
  RELEASE_FILE="$CUR/RELEASE" EXPECT_SHA="${1:-}" \
    STATIC_DIR="$CUR/POPNEW/pop-monitoring-frontend/.next/static" \
    bash "$BIN/verify.sh"
}

build_release() {  # $1 = sha, $2 = ref, $3 = release dir ; runs in a subshell with errexit.
                    # caller MUST invoke this outside a test context (if/!/&&/||) — those disable
                    # errexit for the whole command, including inside this subshell (bash rule),
                    # so a failure would be swallowed. Capture rc explicitly instead (see deploy()).
  local sha="$1" ref="$2" R="$3"
  (
    set -euo pipefail
    mkdir -p "$R"
    git -C "$REPO" archive --format=tar "$sha" POPNEW | tar -x -C "$R"
    local BE="$R/POPNEW/pop-monitoring-backend" FE="$R/POPNEW/pop-monitoring-frontend"
    [ -f "$SHARED/backend.env" ]        || die "missing $SHARED/backend.env"
    [ -f "$SHARED/frontend.env.local" ] || die "missing $SHARED/frontend.env.local"
    local k
    for k in POPNEW_SESSION_SECRET MSSQL_HOST MSSQL_PORT MSSQL_DB MSSQL_USER MSSQL_PASSWORD; do
      grep -qE "^$k=.+" "$SHARED/backend.env" || die "shared/backend.env: $k is missing or empty"
    done
    # NEXT_PUBLIC_API_URL 은 동일출처 프록시 전환(81107f5) 이후 의도적으로 빈 값이다.
    # 키를 지우면 코드 3곳의 `?? 'http://localhost:3003'` 폴백이 살아나 브라우저가 자기
    # localhost 를 부르므로, 키 존재만 요구하고 값이 비어 있어도 통과시킨다.
    grep -qE "^NEXT_PUBLIC_API_URL=" "$SHARED/frontend.env.local" \
      || die "shared/frontend.env.local: NEXT_PUBLIC_API_URL 키가 없다 (빈 값은 정상)"
    # BACKEND_ORIGIN 은 서버사이드 fetch(로그인 검증·svc 메뉴)와 next.config rewrite 대상이라
    # 비면 로그인 500·메뉴 throw 가 난다 — 값이 반드시 있어야 한다.
    for k in POPNEW_SESSION_SECRET BACKEND_ORIGIN; do
      grep -qE "^$k=.+" "$SHARED/frontend.env.local" || die "shared/frontend.env.local: $k is missing or empty"
    done
    # the two apps mirror the same HMAC secret; a mismatch makes every authenticated request fail
    [ "$(sed -n 's/^POPNEW_SESSION_SECRET=//p' "$SHARED/backend.env")" \
      = "$(sed -n 's/^POPNEW_SESSION_SECRET=//p' "$SHARED/frontend.env.local")" ] \
      || die "POPNEW_SESSION_SECRET differs between backend.env and frontend.env.local"
    ln -s "$SHARED/backend.env"        "$BE/.env"          # before build: ConfigModule reads ./.env
    ln -s "$SHARED/frontend.env.local" "$FE/.env.local"    # before build: NEXT_PUBLIC_* is inlined at build time
    log "backend: npm ci"
    (cd "$BE" && npm ci --include=dev --no-audit --no-fund --loglevel=error)
    log "backend: nest build (dist inside this release only)"
    (cd "$BE" && "$BE/node_modules/.bin/nest" build)
    log "frontend: npm ci"
    (cd "$FE" && npm ci --include=dev --no-audit --no-fund --loglevel=error)
    log "frontend: next build"
    (cd "$FE" && NEXT_TELEMETRY_DISABLED=1 env -u NEXT_DIST_DIR "$FE/node_modules/.bin/next" build)
    # artifact gates (spec §5 step 6)
    [ -f "$BE/dist/main.js" ] || die "gate: dist/main.js missing"
    local aliases; aliases="$( { grep -rl 'require("src/' "$BE/dist" || true; } | wc -l)"
    [ "$aliases" = "0" ] || die "gate: $aliases dist files still require(\"src/...\") (path alias not rewritten)"
    [ -f "$FE/.next/BUILD_ID" ] || die "gate: .next/BUILD_ID missing"
    printf 'sha=%s\nref=%s\nbuilt_at=%s\nnode=%s\n' "$sha" "$ref" "$(date -Iseconds)" "$(node -v)" > "$R/RELEASE"
  )
}

prune_releases() {  # keep newest $KEEP good releases plus current and previous; keep newest 2 .failed dirs
  local keep_cur keep_prev d
  keep_cur="$(current_target)"; keep_prev="$(readlink -f "$(cat "$PREV_FILE" 2>/dev/null || echo /nonexistent)" 2>/dev/null || true)"
  for d in $(ls -1d "$RELEASES"/*/ 2>/dev/null | sed 's#/$##' | grep -v '\.failed$' | sort -r | tail -n +$((KEEP + 1)) || true); do
    [ "$(readlink -f "$d")" = "$keep_cur" ] && continue
    [ "$(readlink -f "$d")" = "$keep_prev" ] && continue
    log "prune $d"; rm -rf "$d"
  done
  for d in $(ls -1d "$RELEASES"/*.failed/ 2>/dev/null | sed 's#/$##' | sort -r | tail -n +3 || true); do
    log "prune $d"; rm -rf "$d"
  done
}

install_tools() {  # keep /srv/popnew/bin in sync with the deployed release
  local src="$1/POPNEW/deploy/linux"
  [ -d "$src" ] || return 0
  # GNU install unlinks and recreates the target (new inode); the running bash keeps reading the
  # old inode. Do NOT replace with cp (in-place truncate would corrupt the running script).
  install -m 755 "$src/popnew-deploy.sh" "$src/verify.sh" "$BIN/"
}

deploy() {
  local ref="${1:-master}"
  take_lock
  local SWITCHED_FROM=""
  trap 'if [ -n "${SWITCHED_FROM:-}" ] && [ -d "$SWITCHED_FROM" ]; then log "interrupted after switch — restoring current -> $SWITCHED_FROM"; ln -sfn "$SWITCHED_FROM" "$CUR.tmp" && mv -T "$CUR.tmp" "$CUR"; fi' INT TERM
  local avail; avail="$(df --output=avail -k "$ROOT" | tail -1 | tr -d ' ')"
  [ "$avail" -ge 2097152 ] || die "less than 2 GiB free under $ROOT (${avail} KiB) — clean up before deploying"
  for d in $(ls -1d "$RELEASES"/*.failed/ 2>/dev/null | sed 's#/$##' | sort -r | tail -n +3 || true); do
    log "prune $d"; rm -rf "$d"
  done
  mkdir -p "$ROOT/log"
  exec > >(tee -a "$ROOT/log/deploy-$(date +%Y%m%d_%H%M%S).log") 2>&1
  log "fetch origin"
  git -C "$REPO" fetch -q origin --prune
  local sha; sha="$(git -C "$REPO" rev-parse --verify "origin/$ref^{commit}")" || die "unknown ref origin/$ref"
  local stamp; stamp="$(date +%Y%m%d_%H%M%S)"
  local R="$RELEASES/$stamp"
  log "deploy origin/$ref = $sha -> $R"
  local rc=0
  set +e; build_release "$sha" "$ref" "$R"; rc=$?; set -e
  if [ "$rc" -ne 0 ]; then
    mv "$R" "$R.failed" 2>/dev/null || true
    printf '%s %s %s %s %s\n' "$(date -Iseconds)" "$(id -un)" "$ref" "$sha" FAILED >> "$ROOT/deploy-history" 2>/dev/null || true
    die "build failed (rc=$rc); current untouched. inspect $R.failed"
  fi
  local prev; prev="$(current_target)"
  local prev_prev; prev_prev="$(cat "$PREV_FILE" 2>/dev/null || true)"
  switch_current "$R"
  SWITCHED_FROM="$prev"
  if [ -n "$prev" ]; then printf '%s\n' "$prev" > "$PREV_FILE"; else rm -f "$PREV_FILE"; fi   # #6: no stale .previous on first deploy
  log "current -> $R (prev: ${prev:-none})"
  local ok=1
  if ! restart_services; then ok=0; log "restart failed"; fi
  if [ "$ok" -eq 1 ] && ! run_verify "$sha"; then ok=0; log "verify failed"; fi
  if [ "$ok" -eq 1 ]; then
    install_tools "$R" || log "WARNING: bin refresh failed (deploy itself is fine)"
    prune_releases
    SWITCHED_FROM=""; trap - INT TERM
    printf '%s %s %s %s %s\n' "$(date -Iseconds)" "$(id -un)" "$ref" "$sha" OK >> "$ROOT/deploy-history" 2>/dev/null || true
    log "DEPLOY OK $sha"
    return 0
  fi
  if [ -n "$prev" ] && [ -d "$prev" ]; then
    log "rolling back to $prev"
    SWITCHED_FROM=""; trap - INT TERM
    switch_current "$prev"
    if [ -n "$prev_prev" ]; then printf '%s\n' "$prev_prev" > "$PREV_FILE"; else rm -f "$PREV_FILE"; fi
    restart_services || log "WARNING: rollback restart failed"
    run_verify "" || log "WARNING: rollback verify also failed"
    mv "$R" "$R.failed" 2>/dev/null || true
    printf '%s %s %s %s %s\n' "$(date -Iseconds)" "$(id -un)" "$ref" "$sha" FAILED >> "$ROOT/deploy-history" 2>/dev/null || true
    die "DEPLOY FAILED; rolled back to $prev"
  fi
  SWITCHED_FROM=""; trap - INT TERM
  printf '%s %s %s %s %s\n' "$(date -Iseconds)" "$(id -un)" "$ref" "$sha" FAILED >> "$ROOT/deploy-history" 2>/dev/null || true
  die "DEPLOY FAILED and no previous release to roll back to (current -> $R)"
}

rollback() {
  take_lock
  local prev; prev="$(cat "$PREV_FILE" 2>/dev/null || true)"
  [ -n "$prev" ] && [ -d "$prev" ] || die "no previous release recorded in $PREV_FILE"
  local cur; cur="$(current_target)"
  log "rollback: current $cur -> $prev"
  switch_current "$prev"
  printf '%s\n' "$cur" > "$PREV_FILE"   # allow rolling forward again
  restart_services || die "ROLLBACK restart failed (current -> $prev)"
  run_verify "" && log "ROLLBACK OK" || die "ROLLBACK verify failed"
}

list_releases() {
  local cur prev; cur="$(current_target)"; prev="$(cat "$PREV_FILE" 2>/dev/null || true)"
  for d in $(ls -1d "$RELEASES"/*/ 2>/dev/null | sed 's#/$##' | sort -r); do
    local mark="  "
    [ "$d" = "$cur" ] && mark="* "
    [ "$d" = "$prev" ] && mark="p "
    printf '%s%s  %s\n' "$mark" "$(basename "$d")" "$(sed -n 's/^sha=//p' "$d/RELEASE" 2>/dev/null | cut -c1-12)"
  done
  echo "(* current, p previous)"
}

main() {
  case "${1:-}" in
    --help|-h) usage ;;
    --list)    list_releases ;;
    --rollback) rollback ;;
    -*)        usage; die "unknown option $1" ;;
    *)         deploy "${1:-master}" ;;
  esac
}
main "$@"; exit $?
