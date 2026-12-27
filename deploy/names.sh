#!/usr/bin/env bash
# Prints the settings of nginx for the names in HOSTS: the first is the site, the others lead to it.   names.sh <folder of the site>
set -euo pipefail
IFS=, read -ra N < <(grep -oP '^HOSTS=\K.*' /etc/smart-vision/env); MORE=; for n in "${N[@]:1}"; do MORE+=" $n www.$n"; done
sed -e "s/server_name SITE_NAME www.SITE_NAME;/server_name SITE_NAME www.SITE_NAME$MORE;/" -e "s/SITE_NAME/${N[0]}/g" "$1/deploy/nginx.conf"
