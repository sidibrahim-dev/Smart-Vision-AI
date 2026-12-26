#!/usr/bin/env bash
# Installs or updates Smart Vision AI on a fresh Ubuntu 24.04 computer. Run inside the unpacked folder:  sudo bash deploy/install.sh
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Run it with sudo."; exit 1; }
cd "$(dirname "$0")/.."
[ -f server/index.ts ] && [ -f dist/index.html ] || { echo "Files are missing. Unpack the package again."; exit 1; }
CONF=/etc/smart-vision ENVF=/etc/smart-vision/env DATA=/var/lib/smart-vision APP=/opt/smart-vision

if [ ! -f "$ENVF" ]; then
  read -rp "Name of the site (for example vision.example.com): " SITE
  [[ "$SITE" =~ ^([a-z0-9-]+\.)+[a-z]{2,}$ ]] || { echo "This is not a site name."; exit 1; }
  read -rp "WhatsApp number or address where people ask for a deletion: " CONTACT
  [[ -n "$CONTACT" && ! "$CONTACT" =~ [\"\'\\\$\`] ]] || { echo "A contact is needed."; exit 1; }
fi

apt-get update -q && apt-get install -yq caddy curl xz-utils ufw unattended-upgrades

# Node.js from its own site; the download is compared with the published checksum.
if ! /opt/node/bin/node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a===22&&b>=18?0:1)' 2>/dev/null; then
  case "$(uname -m)" in x86_64) ARCH=x64;; aarch64) ARCH=arm64;; *) echo "Unknown processor"; exit 1;; esac
  T=$(mktemp -d); BASE=https://nodejs.org/dist/latest-v22.x
  curl -fsSL "$BASE/SHASUMS256.txt" -o "$T/sums"; F=$(grep -oE "node-v22[0-9.]+-linux-$ARCH\.tar\.xz" "$T/sums" | head -1)
  curl -fsSL "$BASE/$F" -o "$T/$F"; (cd "$T" && grep " $F\$" sums | sha256sum -c -)
  rm -rf /opt/node && mkdir -p /opt/node && tar -xJf "$T/$F" -C /opt/node --strip-components=1; rm -rf "$T"
fi

id smartvision >/dev/null 2>&1 || useradd --system --home-dir "$DATA" --shell /usr/sbin/nologin smartvision
install -d -o smartvision -g smartvision -m 700 "$DATA" "$CONF"
if [ ! -f "$ENVF" ]; then
  printf 'PUBLIC=1\nHOSTS=%s\nTRUST_PROXY=1\nPORT=5180\nCONTACT="%s"\nKEEP_DAYS=365\nBACKUP_DAYS=7\n# Open these two only after the permission of the authority and a look at the terms (deploy/README.md):\nPUBLIC_CHECK=0\nPUBLIC_AI=0\n' "$SITE" "$CONTACT" > "$ENVF"
  chown smartvision: "$ENVF"; chmod 600 "$ENVF"
  sed "s/SITE_NAME/$SITE/" deploy/Caddyfile > /etc/caddy/Caddyfile
fi

systemctl stop smart-vision 2>/dev/null || true
rm -rf "$APP.new"; mkdir "$APP.new"; cp -r . "$APP.new/"; chown -R root:root "$APP.new"; chmod -R u=rwX,go=rX "$APP.new"
rm -rf "$APP.old"; [ -d "$APP" ] && mv "$APP" "$APP.old"; mv "$APP.new" "$APP"

run() { (cd "$APP" && sudo -u smartvision env ENV_FILE="$ENVF" DATA_DIR="$DATA" /opt/node/bin/node --disable-warning=ExperimentalWarning "$@"); }
run scripts/ready.mjs
until run scripts/admin.mjs --check; do run scripts/admin.mjs || true; done

cp deploy/smart-vision.service /etc/systemd/system/; systemctl daemon-reload; systemctl enable --now smart-vision
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile; systemctl enable caddy; systemctl reload-or-restart caddy
# Only the remote control (22) and the site (80, 443) can be reached from outside. The panel (5182) cannot.
ufw allow OpenSSH; ufw allow 80/tcp; ufw allow 443/tcp; ufw --force enable
sleep 3; systemctl is-active smart-vision && echo "Done. Open https://$(grep -oP '^HOSTS=\K[^,]+' "$ENVF")"
