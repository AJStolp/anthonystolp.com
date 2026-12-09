#!/usr/bin/env bash
# Builds this checkout, serves it, and snapshots every fixed public page (T-207).
#
#   tools/content-snapshot/take.sh <out.json> [port]
#
# Refuses a checkout with a .env.local: Supabase would make pages differ from one run to the next,
# and the snapshot would be a production read. Take one before a copy move and one after, then
#   bun tools/content-snapshot/compare.ts before.json after.json
set -euo pipefail
out=${1:?usage: tools/content-snapshot/take.sh <out.json> [port]}
port=${2:-4999}
cd "$(dirname "$0")/../.."
if [ -e .env.local ] || [ -e .env ]; then
  echo "content-snapshot: refusing, this checkout has an env file; snapshot one without Supabase" >&2
  exit 2
fi
bun run build >/dev/null
bunx next start -p "$port" >/dev/null 2>&1 &
server=$!
trap 'kill $server 2>/dev/null || true' EXIT
for _ in $(seq 1 60); do
  curl -s -o /dev/null "http://localhost:$port/" && break
  sleep 1
done
bun tools/content-snapshot/snapshot.ts "http://localhost:$port" "$out"
