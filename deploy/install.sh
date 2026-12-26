#!/usr/bin/env bash
# Provision only the reader. Public access is a separate explicit step.
set -euo pipefail
cd "$(dirname "$0")"
[[ $EUID == 0 ]] || { echo "Run with sudo" >&2; exit 1; }
[[ "${1:-}" =~ ^https://[a-z0-9.-]+$ ]] || { echo "Supply an HTTPS site origin without a trailing slash" >&2; exit 1; }
docker compose version
docker info >/dev/null
install -d -m 0700 /etc/ugars-chance /var/lib/ugars-chance /var/backups/ugars-chance
install -d -m 0700 -o 1000 -g 1000 /var/lib/ugars-chance/data
install -d -m 0755 /opt/ugars-chance
install -m 0644 backup.py update.sh compose.yaml /opt/ugars-chance/
install -m 0644 ugars-*.service ugars-*.timer /etc/systemd/system/
if [[ ! -f /etc/ugars-chance/app.env ]]; then
  install -m 0600 /dev/null /etc/ugars-chance/app.env
  printf 'PUBLIC_ORIGIN=%s\n' "$1" > /etc/ugars-chance/app.env
else
  grep -Fxq "PUBLIC_ORIGIN=$1" /etc/ugars-chance/app.env || { echo "Check existing PUBLIC_ORIGIN"; exit 1; }
fi
systemctl daemon-reload
systemctl start ugars-update.service
test -s /var/lib/ugars-chance/current || { echo "No successful build yet. Re-run after CI passes."; exit 1; }
systemctl start ugars-backup.service
systemctl enable --now ugars-update.timer ugars-backup.timer
