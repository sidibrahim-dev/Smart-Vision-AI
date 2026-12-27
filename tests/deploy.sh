#!/usr/bin/env bash
# The whole installation on a throw-away Ubuntu 24.04 (GitHub Actions). Never run it on a real server: it needs CI=true.
set -euo pipefail
[ "${CI:-}" = true ] && [ "$(id -u)" = 0 ] || { echo "Only for the automatic test."; exit 1; }
S=vision-test.example; W=throw-away-1; HERE=$(pwd); PK=$HERE/release; bad=0
ok() { if eval "$2" >/dev/null 2>&1; then echo "PASS  $1"; else echo "FAIL  $1"; bad=1; fi; }
C=(curl -sk -m 15 --resolve "$S:443:127.0.0.1" --resolve "$S:80:127.0.0.1" --resolve "www.$S:443:127.0.0.1" --resolve "other.example:443:127.0.0.1"); code() { "${C[@]}" -o /dev/null -w '%{http_code}' "$@"; }
mkdir -p /tmp/in && tar -xzf "$PK/smart-vision-ai.tar.gz" -C /tmp/in; install -d -m 700 /root/.ssh; [ -s /root/.ssh/authorized_keys ] || ssh-keygen -q -t ed25519 -N '' -f /tmp/k; [ -s /root/.ssh/authorized_keys ] || cp /tmp/k.pub /root/.ssh/authorized_keys
printf '%s\n%s\n' $W $W | SITE=$S CONTACT='+222 00 00 00 00' TEST_CERT=1 bash /tmp/in/smart-vision-ai/deploy/install.sh

ok "site over https" '[ "$(code https://$S/)" = 200 ]'
ok "http goes to https" '[ "$(code http://$S/x)" = 301 ]'
ok "www goes to the name without www" '"${C[@]}" -o /dev/null -w "%{redirect_url}" https://www.$S/x | grep -qx "https://$S/x"'
ok "another name gets no answer" '[ "$(code https://other.example/)" = 000 ]'
ok "check and AI are closed at first" '"${C[@]}" https://$S/api/status | grep "\"ai\":false,\"accounts\":false,\"hosted\":true"'
ok "security headers" '"${C[@]}" -I https://$S/ | tr A-Z a-z | grep -c "strict-transport-security\|content-security-policy\|x-content-type-options" | grep -x 3'
ok "no secret file is served" '! "${C[@]}" --path-as-is https://$S/../etc/smart-vision/env https://$S/.env https://$S/data/records.db | grep DATA_KEY'
ok "site and panel listen on this computer only" '! ss -Hltn | grep -E ":(5180|5182) " | grep -vE "127\.0\.0\.1|\[::1\]"'
ok "the panel answers behind the tunnel only" '[ "$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:5182/)" = 200 ] && [ "$(code https://$S/api/people)" != 200 ]'
ok "firewall on" 'ufw status | grep "Status: active" && ! ufw status | grep -E "518[0-9]"'
ok "no password over ssh" 'install -d /run/sshd; sshd -T | grep -x "passwordauthentication no"'
ok "settings are private" '[ "$(stat -c "%a %U" /etc/smart-vision/env)" = "600 smartvision" ]'
ok "starts again with the computer" 'systemctl is-enabled smart-vision nginx'

# The second stage, only here: an account, kept through a restart, a copy and a restoration
sed -i 's/^PUBLIC_CHECK=0/PUBLIC_CHECK=1/' /etc/smart-vision/env; systemctl restart smart-vision; bash /opt/smart-vision/deploy/health.sh
TERMS=$(grep -oP "TERMS\s*=\s*'\K[^']+" src/lib/terms.ts)
new() { "${C[@]}" -c "/tmp/c$1" -H "origin: https://$S" -H 'content-type: application/json' -d "{\"name\":\"$2\",\"phone\":\"$3\",\"age\":\"40\",\"sex\":\"f\",\"agree\":true,\"terms\":\"$TERMS\"}" -o "/tmp/a$1" -w '%{http_code}' https://$S/api/account/start; }
me() { "${C[@]}" -b "/tmp/c$1" https://$S/api/account; }
ok "an account is made" '[ "$(new 1 "Essai Premier" 22000001)" = 200 ] && me 1 | grep Premier'
systemctl kill -s KILL smart-vision; sleep 7; bash /opt/smart-vision/deploy/health.sh
ok "it is still there after a crash; the site came back alone" 'me 1 | grep Premier'
rm -f /var/lib/smart-vision/backups/*; systemctl restart smart-vision; bash /opt/smart-vision/deploy/health.sh; sleep 1
ok "the daily copy is made" 'ls /var/lib/smart-vision/backups/records-*.db'
ok "nobody reads a name in the copy" '! grep -a Premier /var/lib/smart-vision/backups/records-*.db'
ok "a second account after the copy" '[ "$(new 2 "Essai Second" 22000002)" = 200 ] && me 2 | grep Second'
bash /opt/smart-vision/deploy/restore.sh; ok "restored: the first is there, the later one is not" 'me 1 | grep Premier && ! me 2 | grep Second'
head -c 14000000 /dev/zero > /tmp/big; ok "a request of 14 MB passes nginx, 16 MB does not" '[ "$(code -H "origin: https://$S" --data-binary @/tmp/big https://$S/api/keep)" != 413 ] && head -c 16000000 /dev/zero > /tmp/big && [ "$(code --data-binary @/tmp/big https://$S/api/keep)" = 413 ]'

# Updates: a good one is taken over, a broken one is undone
up() { (cd "$1" && sha256sum smart-vision-ai.tar.gz > smart-vision-ai.tar.gz.sha256); FROM="file://$1" bash /opt/smart-vision/deploy/update.sh; }
mkdir -p /tmp/good /tmp/broken; cp -r /tmp/in/smart-vision-ai /tmp/good/; echo new > /tmp/good/smart-vision-ai/marker; tar -czf /tmp/good/smart-vision-ai.tar.gz -C /tmp/good smart-vision-ai
ok "a new package is installed, data stays" 'up /tmp/good && [ -f /opt/smart-vision/marker ] && me 1 | grep Premier'
cp -r /tmp/in/smart-vision-ai /tmp/broken/; echo 'throw 1' > /tmp/broken/smart-vision-ai/server/index.ts; tar -czf /tmp/broken/smart-vision-ai.tar.gz -C /tmp/broken smart-vision-ai
ok "a broken package is undone, the site stays" '! up /tmp/broken && [ -f /opt/smart-vision/marker ] && me 1 | grep Premier'
TEST_CERT=1 bash /tmp/in/smart-vision-ai/deploy/install.sh </dev/null >/tmp/again 2>&1 || bad=1
ok "installing again keeps data and password" 'bash /opt/smart-vision/deploy/health.sh && me 1 | grep Premier'

# A new name: refused while it points nowhere, then taken over with the old one leading to it, also after another installation
N=new-vision.example; C+=(--resolve "$N:443:127.0.0.1" --resolve "www.$N:443:127.0.0.1" --resolve "$N:80:127.0.0.1"); to() { "${C[@]}" -o /dev/null -w '%{redirect_url}' "$1"; }
ok "a name that points nowhere changes nothing" '! bash /opt/smart-vision/deploy/domain.sh nowhere.invalid && [ "$(code https://$S/)" = 200 ]'
named() { [ "$(code https://$N/)" = 200 ] && [ "$(to https://$S/x)" = "https://$N/x" ] && [ "$(to https://www.$N/x)" = "https://$N/x" ] && [ "$(to http://$N/x)" = "https://$N/x" ] && [ "$(code https://other.example/)" = 000 ]; }
TEST_CERT=1 bash /opt/smart-vision/deploy/domain.sh $N || bad=1; ok "the new name is the site, the old one leads to it" named
ok "data and private settings stay" '"${C[@]}" -H "cookie: $(awk "/HttpOnly/{print \$6\"=\"\$7}" /tmp/c1 | paste -sd";")" https://$N/api/account | grep Premier && [ "$(stat -c "%a %U" /etc/smart-vision/env)" = "600 smartvision" ]'
TEST_CERT=1 bash /tmp/in/smart-vision-ai/deploy/install.sh </dev/null >/tmp/again 2>&1 || bad=1; ok "installing again keeps both names" named
free -m | head -2; [ $bad = 0 ] && echo "ALL PASSED" || { journalctl -u smart-vision -n 40 --no-pager; tail -20 /tmp/again; exit 1; }
