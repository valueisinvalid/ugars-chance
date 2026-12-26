#!/usr/bin/env bash
# Run from the installed, operator-owned directory. The repository never
# supplies host commands or Compose options to the unattended updater.
set -euo pipefail
umask 077
cd /opt/ugars-chance
repo=valueisinvalid/ugars-chance
branch=feature/reading-editor
state=/var/lib/ugars-chance
exec 9>/run/ugars-chance-update.lock
flock -n 9 || exit 0
export GIT_TERMINAL_PROMPT=0
remote="https://github.com/$repo.git"
sha=$(git ls-remote --exit-code "$remote" "refs/heads/$branch" | cut -f1)
[[ "$sha" =~ ^[0-9a-f]{40}$ ]]
old=$(cat "$state/current" 2>/dev/null || true)
if [[ "$old" == "$sha" ]]; then exit 0; fi
if [[ -n "$old" && ! "$old" =~ ^[0-9a-f]{40}$ ]]; then exit 1; fi
if [[ -n "$old" && ! -s "$state/data/library.sqlite" ]]; then
  echo "Database missing, refusing to replace the running service" >&2
  exit 1
fi
# Only accept the latest push workflow for this exact commit and branch.
run=$(curl -fsS --max-time 25 --get \
  "https://api.github.com/repos/$repo/actions/workflows/check.yml/runs" \
  --data-urlencode "branch=$branch" --data-urlencode "event=push" \
  --data-urlencode "head_sha=$sha" --data-urlencode "per_page=1" |
  python3 -c 'import sys,json
runs=json.load(sys.stdin)["workflow_runs"]
if runs:
    run=runs[0]
    if (run["head_sha"],run["head_branch"],run["event"],run["head_repository"]["full_name"]) == (sys.argv[1],sys.argv[2],"push",sys.argv[3]):
        print(run["conclusion"])' "$sha" "$branch" "$repo")
if [[ "$run" != success ]]; then
  echo "Waiting for a successful GitHub check for $sha"
  exit 0
fi
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
git clone --quiet --depth 1 --single-branch --branch "$branch" "$remote" "$tmp/src"
[[ "$(git -C "$tmp/src" rev-parse HEAD)" == "$sha" ]]
docker build --pull -t "ugars-chance:$sha" "$tmp/src"
if [[ -f "$state/data/library.sqlite" ]]; then python3 backup.py; fi
start() {
  RELEASE="$1" docker compose up -d --no-build --wait --wait-timeout 90 reader
}
if ! start "$sha"; then
  echo "Reader failed its health check" >&2
  if [[ -n "$old" ]]; then start "$old"; fi
  exit 1
fi
printf '%s\n' "$sha" > "$state/current.new"
mv "$state/current.new" "$state/current"
if [[ -n "$old" ]]; then
  expired=$(cat "$state/previous" 2>/dev/null || true)
  printf '%s\n' "$old" > "$state/previous"
  if [[ "$expired" =~ ^[0-9a-f]{40}$ && "$expired" != "$sha" && "$expired" != "$old" ]]; then
    docker image rm "ugars-chance:$expired" || true
  fi
fi
