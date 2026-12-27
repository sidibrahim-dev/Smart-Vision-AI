#!/usr/bin/env bash
# Puts a daily copy back in place of the database:  sudo bash /opt/smart-vision/deploy/restore.sh [records-2027-01-31.db]
set -euo pipefail
D=/var/lib/smart-vision; cd "$D/backups"; F=${1:-$(ls records-*.db | sort | tail -1)}; F=$(basename "$F"); [ -f "$F" ] || { echo "Copies here:"; ls; exit 1; }
systemctl stop smart-vision; [ ! -f "$D/records.db" ] || mv -f "$D/records.db" "$D/before-restore.db"; rm -f "$D/records.db-wal" "$D/records.db-shm"
install -o smartvision -g smartvision -m 600 "$F" "$D/records.db"; systemctl start smart-vision
bash /opt/smart-vision/deploy/health.sh && echo "Restored from $F. The database of before is $D/before-restore.db: delete it once all is well."
