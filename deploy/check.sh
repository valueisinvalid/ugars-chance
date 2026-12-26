#!/usr/bin/env bash
# Run in CI with Docker and a disposable data directory.
set -euo pipefail
cd "$(dirname "$0")"
export COMPOSE_PROJECT_NAME="ugars-test-$$"
bash -n install.sh
bash -n update.sh
python3 test_backup.py
work=$(mktemp -d)
export APP_ENV_FILE="$work/app.env" APP_DATA_DIR="$work/data" BACKUP_DIR="$work/backup"
export TUNNEL_TOKEN_FILE="$work/tunnel.token" RELEASE=local
echo 'PUBLIC_ORIGIN=https://reader.example.com' > "$APP_ENV_FILE"
touch "$TUNNEL_TOKEN_FILE"
sudo install -d -m 0700 -o 1000 -g 1000 "$APP_DATA_DIR"
trap 'docker compose down; sudo rm -rf -- "$work"' EXIT
docker compose --profile public config -q
docker compose up --no-build -d --wait --wait-timeout 75 reader
curl -fsS http://127.0.0.1:3000/api/session | grep -q '"registration":false'
sudo env APP_DATA_DIR="$APP_DATA_DIR" BACKUP_DIR="$BACKUP_DIR" python3 backup.py
docker compose exec -T reader node -e 'const db = new (require("node:sqlite").DatabaseSync)("/data/library.sqlite"); db.exec("CREATE TABLE smoke(value INTEGER); INSERT INTO smoke VALUES(42)")'
docker compose up --force-recreate --no-build -d --wait --wait-timeout 75 reader
docker compose exec -T reader node -e 'const db = new (require("node:sqlite").DatabaseSync)("/data/library.sqlite"); require("node:assert").equal(db.prepare("SELECT value FROM smoke").get().value,42)'
curl -fsS http://127.0.0.1:3000/status | grep -q '"ok":true'
