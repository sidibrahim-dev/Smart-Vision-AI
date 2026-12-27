#!/usr/bin/env bash
# Does the site answer? Waits up to 20 seconds.
SITE=$(grep -oP '^HOSTS=\K[^,]+' /etc/smart-vision/env)
for _ in $(seq 20); do curl -fsS -m 3 -H "Host: $SITE" http://127.0.0.1:5180/api/status 2>/dev/null | grep -q '"hosted":true' && exit 0; sleep 1; done
echo "The site does not answer."; exit 1
