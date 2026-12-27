#!/usr/bin/env bash
# Takes the newest tested package from GitHub, every 10 minutes (smart-vision-update.timer). When the new one does not answer, the old one comes back.
# The server holds no key for GitHub, and GitHub holds no key for the server.
set -euo pipefail
FROM=${FROM:-https://github.com/sidibrahim-dev/Smart-Vision-AI/releases/latest/download} APP=/opt/smart-vision SEEN=/etc/smart-vision-tls/release
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; cd "$T"
curl -fsSL "$FROM/smart-vision-ai.tar.gz.sha256" -o sum; if cmp -s sum "$SEEN"; then exit 0; fi
curl -fsSL "$FROM/smart-vision-ai.tar.gz" -o smart-vision-ai.tar.gz; sha256sum -c sum
tar -xzf smart-vision-ai.tar.gz --no-same-owner; [ -f smart-vision-ai/server/index.ts ] && [ -f smart-vision-ai/dist/index.html ]
chown -R root:root smart-vision-ai; chmod -R u=rwX,go=rX smart-vision-ai
rm -rf "$APP.new" "$APP.old"; mv smart-vision-ai "$APP.new"
systemctl stop smart-vision; mv "$APP" "$APP.old"; mv "$APP.new" "$APP"; systemctl start smart-vision || true
cp sum "$SEEN" # a bad package is not tried again and again
if bash "$APP.old/deploy/health.sh"; then echo "Updated."; else systemctl stop smart-vision; rm -rf "$APP"; mv "$APP.old" "$APP"; systemctl start smart-vision; bash "$APP/deploy/health.sh"; echo "The new package did not work. The old one is back."; exit 1; fi
