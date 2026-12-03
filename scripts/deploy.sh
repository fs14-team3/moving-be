#!/usr/bin/env bash
# Runs on the EC2 server as moving-dev or moving-prod, started by moving-deploy-run:
#   scripts/deploy.sh <dev|prod> <release dir>
# Builds the release, applies migrations, then switches `current` and reloads PM2.
# Migrations are not rolled back if the new release fails its health check.
set -euo pipefail

ENV=$1
RELEASE=$2
BASE=/srv/moving/$ENV
NAME=moving-be-$ENV

# fd 9 is the gate's per-environment lock, inherited through exec; keep it open.
exec 8>"$HOME/deploy.lock"
if ! flock -n 8; then
  echo "== Waiting for another deploy on this server"
  flock 8
fi

if [[ "$RELEASE" -ef "$BASE/current" ]]; then
  echo "Cannot deploy into the live release. Install the updated moving-deploy-run." >&2
  exit 1
fi

cd "$RELEASE"

echo "== Config"
(
  umask 077
  aws ssm get-parameters-by-path --region ap-southeast-2 --path "/moving/$ENV" \
    --with-decryption --output json | node scripts/render-env.mjs >.env.next
)
PORT=$(node scripts/check-deploy-env.mjs .env.next "$ENV")
mv -f .env.next .env

echo "== Install"
CI=true npm ci --no-audit --no-fund --loglevel=error

echo "== Build"
npm run build

echo "== Migrate"
PRISMA_HIDE_UPDATE_MESSAGE=1 npx prisma migrate deploy

switch_to() {
  ln -sfn "$1" "$BASE/current.next" || return
  mv -Tf "$BASE/current.next" "$BASE/current" || return
  if pm2 describe "$NAME" >/dev/null 2>&1; then
    pm2 reload "$NAME" --update-env || return
  else
    # kill-timeout exceeds the app's 10s graceful shutdown (src/server.ts)
    pm2 start "$BASE/current/dist/server.js" --name "$NAME" \
      --cwd "$BASE/current" --kill-timeout 12000 --time || return
  fi
  pm2 save --force >/dev/null
}

ready() {
  local port=$1
  for _ in $(seq 1 15); do
    curl -fsS --connect-timeout 2 --max-time 5 "http://127.0.0.1:$port/api/ready" >/dev/null 2>&1 && return 0
    sleep 2
  done
  return 1
}

PREVIOUS=$(readlink "$BASE/current" || true)

echo "== Release"
if ! switch_to "$RELEASE" || ! ready "$PORT"; then
  echo "$NAME failed to start or become ready" >&2
  pm2 logs "$NAME" --lines 40 --nostream || true
  if [ -n "$PREVIOUS" ] && [ "$PREVIOUS" != "$RELEASE" ]; then
    echo "Rolling back to $PREVIOUS" >&2
    if switch_to "$PREVIOUS" &&
      previous_port=$(node scripts/check-deploy-env.mjs "$PREVIOUS/.env") &&
      ready "$previous_port"; then
      echo "$NAME is ready again on $PREVIOUS" >&2
    else
      echo "$NAME is not ready after rolling back either" >&2
    fi
  fi
  exit 1
fi
echo "$NAME is ready on port $PORT"

# Keep the three newest releases plus whatever is live.
LIVE=$(realpath "$BASE/current")
ls -1dt "$BASE"/releases/*/ | tail -n +4 | while read -r dir; do
  [ "$(realpath "$dir")" = "$LIVE" ] || rm -rf "$dir"
done
