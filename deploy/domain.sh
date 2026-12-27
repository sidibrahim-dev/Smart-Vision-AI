#!/usr/bin/env bash
# Moves the site to a new name:  sudo bash /opt/smart-vision/deploy/domain.sh vision.example.com
# The old names stay and lead to the new one. Nothing changes until the new name has its certificate; if the site then does not answer, all is put back.
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Run it with sudo."; exit 1; }
NEW=${1:-} ENVF=/etc/smart-vision/env CONF=/etc/nginx/conf.d/smart-vision.conf TLS=/etc/smart-vision-tls APP=/opt/smart-vision
[[ "$NEW" =~ ^([a-z0-9-]+\.)+[a-z]{2,}$ ]] || { echo "This is not a site name."; exit 1; }
HAD=$(grep -oP '^HOSTS=\K.*' "$ENVF"); ALL=$NEW; for n in ${HAD//,/ }; do [ "$n" = "$NEW" ] || ALL+=",$n"; done
if [ -z "${TEST_CERT:-}" ]; then
  MINE=" $(hostname -I) "; here() { local a; a=$(getent ahosts "$1" | awk '{print $1}' | sort -u); [ -n "$a" ] && for x in $a; do [[ "$MINE" == *" $x "* ]] || return 1; done; }
  here "$NEW" || { echo "$NEW does not point to this computer yet, or not with all its addresses. Nothing was changed."; exit 1; }
  D=(); for n in ${ALL//,/ }; do D+=(-d "$n"); if here "www.$n"; then D+=(-d "www.$n"); fi; done
  certbot certonly --webroot -w /var/www/certbot "${D[@]}" --cert-name smart-vision --expand --renew-with-new-domains --keep-until-expiring --non-interactive --agree-tos --register-unsafely-without-email --deploy-hook "systemctl reload nginx"
else
  S=; for n in ${ALL//,/ }; do S+="${S:+,}DNS:$n,DNS:www.$n"; done
  openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj "/CN=$NEW" -addext "subjectAltName=$S" -keyout "$TLS/privkey.pem" -out "$TLS/fullchain.pem" 2>/dev/null
fi
cp -p "$ENVF" "$ENVF.before"; cp -p "$CONF" /root/smart-vision-nginx.before
sed -i "s/^HOSTS=.*/HOSTS=$ALL/" "$ENVF"; bash "$APP/deploy/names.sh" "$APP" > "$CONF"
if nginx -t && systemctl restart smart-vision && bash "$APP/deploy/health.sh" && systemctl reload nginx && sleep 1 && curl -fsSk -m 8 --resolve "$NEW:443:127.0.0.1" "https://$NEW/api/status" | grep -q '"hosted":true'; then
  rm -f "$ENVF.before" /root/smart-vision-nginx.before; echo "Done. Open https://$NEW"
else
  mv "$ENVF.before" "$ENVF"; mv /root/smart-vision-nginx.before "$CONF"; systemctl restart smart-vision; systemctl reload nginx; echo "It did not work: the old name is back."; exit 1
fi
