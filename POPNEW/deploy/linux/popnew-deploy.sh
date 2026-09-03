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

restart_services() {
  log "restart popnew-backend"
  sudo systemctl restart popnew-backend
  sleep 3
  log "restart popnew-frontend"
  sudo systemctl restart popnew-frontend
  sleep 5
}

run_verify() {  # $1 = expected sha (may be empty -> V5 skipped)
  RELEASE_FILE="$CUR/RELEASE" EXPECT_SHA="${1:-}" bash "$BIN/verify.sh"
}

build_release() {  # $1 = sha, $2 = ref, $3 = release dir ; runs in a subshell with errexit
  local sha="$1" ref="$2" R="$3"
  (
    set -euo pipefail
    mkdir -p "$R"
    git -C "$REPO" archive --format=tar "$sha" POPNEW | tar -x -C "$R"
    local BE="$R/POPNEW/pop-monitoring-backend" FE="$R/POPNEW/pop-monitoring-frontend"
    [ -f "$SHARED/backend.env" ]        || die "missing $SHARED/backend.env"
    [ -f "$SHARED/frontend.env.local" ] || die "missing $SHARED/frontend.env.local"
    ln -s "$SHARED/backend.env"        "$BE/.env"          # before build: ConfigModule reads ./.env
    ln -s "$SHARED/frontend.env.local" "$FE/.env.local"    # before build: NEXT_PUBLIC_* is inlined at build time
    log "backend: npm ci"
    (cd "$BE" && npm ci --no-audit --no-fund --loglevel=error)
    log "backend: nest build (dist inside this release only)"
    (cd "$BE" && npx nest build)
    log "frontend: npm ci"
    (cd "$FE" && npm ci --no-audit --no-fund --loglevel=error)
    log "frontend: next build"
    (cd "$FE" && NEXT_TELEMETRY_DISABLED=1 npx next build)
    # artifact gates (spec §5 step 6)
    [ -f "$BE/dist/main.js" ] || die "gate: dist/main.js missing"
    local aliases; aliases="$( { grep -rl 'require("src/' "$BE/dist" || true; } | wc -l)"
    [ "$aliases" = "0" ] || die "gate: $aliases dist files still require(\"src/...\") (path alias not rewritten)"
    [ -f "$FE/.next/BUILD_ID" ] || die "gate: .next/BUILD_ID missing"
    printf 'sha=%s\nref=%s\nbuilt_at=%s\nnode=%s\n' "$sha" "$ref" "$(date -Iseconds)" "$(node -v)" > "$R/RELEASE"
  )
}

prune_releases() {  # keep newest $KEEP plus current and previous
  local keep_cur keep_prev
  keep_cur="$(current_target)"; keep_prev="$(cat "$PREV_FILE" 2>/dev/null || true)"
  ls -1d "$RELEASES"/*/ 2>/dev/null | sed 's#/$##' | sort -r | tail -n +$((KEEP + 1)) | while read -r d; do
    [ "$d" = "$keep_cur" ] && continue
    [ "$d" = "$keep_prev" ] && continue
    log "prune $d"; rm -rf "$d"
  done
}

install_tools() {  # keep /srv/popnew/bin in sync with the deployed release
  local src="$1/POPNEW/deploy/linux"
  [ -d "$src" ] || return 0
  install -m 755 "$src/popnew-deploy.sh" "$src/verify.sh" "$BIN/"
}

deploy() {
  local ref="${1:-master}"
  take_lock
  log "fetch origin"
  git -C "$REPO" fetch -q origin --prune
  local sha; sha="$(git -C "$REPO" rev-parse --verify "origin/$ref^{commit}")" || die "unknown ref origin/$ref"
  local stamp; stamp="$(date +%Y%m%d_%H%M%S)"
  local R="$RELEASES/$stamp"
  log "deploy origin/$ref = $sha -> $R"
  if ! build_release "$sha" "$ref" "$R"; then
    mv "$R" "$R.failed" 2>/dev/null || true
    die "build failed; current untouched. inspect $R.failed"
  fi
  local prev; prev="$(current_target)"
  switch_current "$R"
  [ -n "$prev" ] && printf '%s\n' "$prev" > "$PREV_FILE"
  log "current -> $R (prev: ${prev:-none})"
  restart_services
  if run_verify "$sha"; then
    install_tools "$R"
    prune_releases
    log "DEPLOY OK $sha"
  else
    if [ -n "$prev" ] && [ -d "$prev" ]; then
      log "verify failed -> rolling back to $prev"
      switch_current "$prev"
      restart_services
      run_verify "" || log "WARNING: rollback verify also failed"
      mv "$R" "$R.failed" 2>/dev/null || true
      die "DEPLOY FAILED; rolled back to $prev"
    fi
    die "DEPLOY FAILED and no previous release to roll back to (current -> $R)"
  fi
}

rollback() {
  take_lock
  local prev; prev="$(cat "$PREV_FILE" 2>/dev/null || true)"
  [ -n "$prev" ] && [ -d "$prev" ] || die "no previous release recorded in $PREV_FILE"
  local cur; cur="$(current_target)"
  log "rollback: current $cur -> $prev"
  switch_current "$prev"
  printf '%s\n' "$cur" > "$PREV_FILE"   # allow rolling forward again
  restart_services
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
    --*)       usage; die "unknown option $1" ;;
    *)         deploy "${1:-master}" ;;
  esac
}
main "$@"
