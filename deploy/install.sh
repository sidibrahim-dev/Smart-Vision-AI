#!/usr/bin/env bash
# First installation of Smart Vision AI on a clean Ubuntu 24.04 computer. Run inside the unpacked folder:  sudo bash deploy/install.sh
# It may be run again at any time: data, settings and password stay. TEST_CERT=1 uses a self-made certificate (automatic tests only).
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Run it with sudo."; exit 1; }
cd "$(dirname "$0")/.."
[ -f server/index.ts ] && [ -f dist/index.html ] || { echo "Files are missing. Unpack the package again."; exit 1; }
CONF=/etc/smart-vision ENVF=/etc/smart-vision/env DATA=/var/lib/smart-vision APP=/opt/smart-vision TLS=/etc/smart-vision-tls

SITE=${SITE:-} CONTACT=${CONTACT:-}
if [ -f "$ENVF" ]; then SITE=$(grep -oP '^HOSTS=\K[^,]+' "$ENVF")
else
  [ -n "$SITE" ] || read -rp "Name of the site (for example vision.example.com): " SITE
  [[ "$SITE" =~ ^([a-z0-9-]+\.)+[a-z]{2,}$ ]] || { echo "This is not a site name."; exit 1; }
  [ -n "$CONTACT" ] || read -rp "WhatsApp number or address where people ask for a deletion: " CONTACT
  [[ -n "$CONTACT" && ! "$CONTACT" =~ [\"\'\\\$\`] ]] || { echo "A contact is needed."; exit 1; }
fi

export DEBIAN_FRONTEND=noninteractive
apt-get update -q </dev/null && apt-get install -yq nginx certbot openssl curl xz-utils ufw unattended-upgrades </dev/null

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
  printf 'PUBLIC=1\nHOSTS=%s\nTRUST_PROXY=1\nPORT=5180\nCONTACT="%s"\nKEEP_DAYS=365\nBACKUP_DAYS=2\n# Open these two only after the permission of the authority and a look at the terms (deploy/README.md):\nPUBLIC_CHECK=0\nPUBLIC_AI=0\n' "$SITE" "$CONTACT" > "$ENVF"
  chown smartvision: "$ENVF"; chmod 600 "$ENVF"
fi

# The files of the site, the database and the password of the panel
systemctl stop smart-vision 2>/dev/null || true
rm -rf "$APP.new"; mkdir "$APP.new"; cp -r . "$APP.new/"; chown -R root:root "$APP.new"; chmod -R u=rwX,go=rX "$APP.new"
rm -rf "$APP.old"; if [ -d "$APP" ]; then mv "$APP" "$APP.old"; fi; mv "$APP.new" "$APP"
run() { (cd "$APP" && sudo -u smartvision env ENV_FILE="$ENVF" DATA_DIR="$DATA" /opt/node/bin/node --disable-warning=ExperimentalWarning "$@"); }
run scripts/ready.mjs </dev/null
for _ in 1 2 3 4 5; do run scripts/admin.mjs --check </dev/null && break; run scripts/admin.mjs || true; done
run scripts/admin.mjs --check </dev/null || { echo "No password for the panel yet. Run the installer again."; exit 1; }
cp "$APP"/deploy/smart-vision.service "$APP"/deploy/smart-vision-update.service "$APP"/deploy/smart-vision-update.timer /etc/systemd/system/
systemctl daemon-reload; systemctl enable --now smart-vision

# Only the remote control (22) and the site (80, 443) can be reached from outside. The panel (5182) cannot.
ufw allow OpenSSH; ufw allow 80/tcp; ufw allow 443/tcp; ufw --force enable
# Passwords are no way into the computer, once somebody has a key.
if [ -s /root/.ssh/authorized_keys ] || { [ -n "${SUDO_USER:-}" ] && [ -s "$(getent passwd "$SUDO_USER" | cut -d: -f6)/.ssh/authorized_keys" ]; }; then
  printf 'PasswordAuthentication no\nKbdInteractiveAuthentication no\nPermitRootLogin prohibit-password\n' > /etc/ssh/sshd_config.d/00-smart-vision.conf
  install -d -m 755 /run/sshd; sshd -t && { systemctl try-reload-or-restart ssh || true; }
fi

# https. A self-made certificate first, so that nginx can start and answer the certificate authority.
install -d -m 700 "$TLS"; install -d /var/www/certbot
[ -e "$TLS/fullchain.pem" ] || openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj "/CN=$SITE" -addext "subjectAltName=DNS:$SITE,DNS:www.$SITE" -keyout "$TLS/privkey.pem" -out "$TLS/fullchain.pem" 2>/dev/null
bash "$APP/deploy/names.sh" "$APP" > /etc/nginx/conf.d/smart-vision.conf; rm -f /etc/nginx/sites-enabled/default
nginx -t; systemctl enable nginx; systemctl reload-or-restart nginx
if [ -z "${TEST_CERT:-}" ]; then
  NAMES=(); for n in $(grep -oP '^HOSTS=\K.*' "$ENVF" | tr , " "); do NAMES+=(-d "$n"); if getent ahostsv4 "www.$n" >/dev/null; then NAMES+=(-d "www.$n"); fi; done
  if certbot certonly --webroot -w /var/www/certbot "${NAMES[@]}" --cert-name smart-vision --expand --keep-until-expiring --non-interactive --agree-tos --register-unsafely-without-email --deploy-hook "systemctl reload nginx"; then
    ln -sfn /etc/letsencrypt/live/smart-vision/fullchain.pem "$TLS/fullchain.pem"; ln -sfn /etc/letsencrypt/live/smart-vision/privkey.pem "$TLS/privkey.pem"; nginx -t; systemctl reload nginx
  else echo "NO CERTIFICATE YET. Does $SITE point to this computer? Then run the installer again."; exit 1; fi
  systemctl enable --now smart-vision-update.timer
fi
bash "$APP/deploy/health.sh" && echo "Done. Open https://$SITE"
