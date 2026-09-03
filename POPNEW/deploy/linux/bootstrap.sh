#!/usr/bin/env bash
# One-time (idempotent) server bootstrap for POPNEW on Ubuntu (spec §4).
# Run as everdigm (NOPASSWD sudo) from a copy of deploy/linux:  bash bootstrap.sh
set -euo pipefail

NODE_VERSION="${NODE_VERSION:-v24.20.0}"
REPO_URL="${REPO_URL:-git@github.com:everdigm-corp/ksystem-frontend.git}"
ROOT=/srv/popnew
NODE_DIST="node-$NODE_VERSION-linux-x64"
NODE_HOME="/usr/local/lib/nodejs/$NODE_DIST"
SELF_DIR="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"
ME="$(id -un)"

log() { printf '[bootstrap] %s\n' "$*"; }
die() { echo "ERROR: $*" >&2; exit 1; }

[ "$ME" = "everdigm" ] || die "run as everdigm (got $ME)"
sudo -n true 2>/dev/null || die "NOPASSWD sudo required"
for f in popnew-deploy.sh verify.sh popnew-backend.service popnew-frontend.service; do
  [ -f "$SELF_DIR/$f" ] || die "missing $SELF_DIR/$f"
done

# 1. Node (official tarball, checksum verified)
if [ "$(/usr/local/bin/node -v 2>/dev/null || true)" = "$NODE_VERSION" ]; then
  log "node $NODE_VERSION already installed"
else
  tmp="$(mktemp -d)"
  trap 'rm -rf "$tmp"' EXIT
  log "download $NODE_DIST"
  curl -fsSL -o "$tmp/$NODE_DIST.tar.xz" "https://nodejs.org/dist/$NODE_VERSION/$NODE_DIST.tar.xz"
  curl -fsSL -o "$tmp/SHASUMS256.txt" "https://nodejs.org/dist/$NODE_VERSION/SHASUMS256.txt"
  (cd "$tmp" && grep " $NODE_DIST.tar.xz\$" SHASUMS256.txt | sha256sum -c -)
  sudo mkdir -p /usr/local/lib/nodejs
  sudo tar -xJf "$tmp/$NODE_DIST.tar.xz" -C /usr/local/lib/nodejs
  for b in node npm npx corepack; do sudo ln -sfn "$NODE_HOME/bin/$b" "/usr/local/bin/$b"; done
  rm -rf "$tmp"
  log "node installed: $(/usr/local/bin/node -v)"
fi

# 2. layout
sudo mkdir -p "$ROOT"
sudo chown "$ME:$ME" "$ROOT"
mkdir -p "$ROOT/releases" "$ROOT/shared" "$ROOT/bin"
chmod 700 "$ROOT/shared"

# 3. repo clone (read-only deploy key via ~/.ssh/config Host github.com)
if [ -d "$ROOT/repo/.git" ] && git -C "$ROOT/repo" rev-parse --verify -q HEAD >/dev/null 2>&1; then
  log "repo exists, fetching"; git -C "$ROOT/repo" fetch -q origin --prune
else
  if [ -e "$ROOT/repo" ]; then log "repo incomplete (no HEAD) — removing and re-cloning"; rm -rf "$ROOT/repo"; fi
  log "clone $REPO_URL"; git clone -q "$REPO_URL" "$ROOT/repo"
fi

# 4. tools
install -m 755 "$SELF_DIR/popnew-deploy.sh" "$SELF_DIR/verify.sh" "$ROOT/bin/"
sudo ln -sfn "$ROOT/bin/popnew-deploy.sh" /usr/local/bin/popnew-deploy

# 5. systemd units (enabled, not started: nothing to serve until first deploy)
sudo install -m 644 "$SELF_DIR/popnew-backend.service" "$SELF_DIR/popnew-frontend.service" /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable -q popnew-backend popnew-frontend

for t in curl tar xz ufw systemctl git; do command -v "$t" >/dev/null || die "missing required tool: $t"; done

# 6. firewall (internal /16 only)
for p in 3002 3003; do sudo ufw allow from 172.18.0.0/16 to any port "$p" proto tcp >/dev/null; done
sudo ufw status | head -1 | grep -q "Status: active" || log "WARNING: ufw is NOT active — 3002/3003 are open to every network"

log "done"
log "  node      : $(/usr/local/bin/node -v) / npm $(/usr/local/bin/npm -v)"
log "  repo      : $(git -C "$ROOT/repo" rev-parse --short origin/master) (origin/master)"
log "  units     : $(systemctl is-enabled popnew-backend) / $(systemctl is-enabled popnew-frontend)"
log "  ufw       : $(sudo ufw status | head -1 | sed 's/^Status: //') / $(sudo ufw status | grep -cE '300[23]/tcp') rules for 3002/3003"
log "next: create $ROOT/shared/backend.env and frontend.env.local, then run: popnew-deploy master"
