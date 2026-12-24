#!/usr/bin/env bash
# Starts the image and checks that the game is served. Usage: test/smoke.sh <image>
set -euo pipefail

image=${1:?usage: test/smoke.sh <image>}
root=$(cd "$(dirname "$0")/.." && pwd)
body=$(mktemp)
id=""

cleanup() {
  status=$?
  if [ -n "$id" ]; then
    [ "$status" -eq 0 ] || docker logs "$id" || true
    docker rm -f "$id" >/dev/null
  fi
  rm -f "$body"
}
trap cleanup EXIT

fail() { echo "FAIL: $*" >&2; exit 1; }

# A short health interval so the test does not wait for the 30 s default.
id=$(docker run -d --health-interval=2s -p 127.0.0.1::8080 "$image")
url="http://$(docker port "$id" 8080/tcp | head -n1)/"

code=""
for _ in $(seq 30); do
  code=$(curl -s -o "$body" -w '%{http_code}' --max-time 3 "$url") || true
  [ "$code" = 200 ] && break
  sleep 1
done
[ "$code" = 200 ] || fail "front page answered '$code', expected 200"
cmp -s "$body" "$root/index.html" || fail "front page is not index.html"
echo "ok: front page answers 200 with index.html"

for file in norsk engelsk; do
  curl -sf --max-time 3 "${url}oppgaver/$file.js" | cmp -s - "$root/oppgaver/$file.js" || fail "oppgaver/$file.js is not served"
done
echo "ok: question files are served"

room=$(curl -s --max-time 3 -X POST -H 'content-type: application/json' -d '{"board":0}' "${url}matchmake/create/coop") || true
[[ "$room" == *'"roomId"'* ]] || fail "could not create a multiplayer room: $room"
echo "ok: multiplayer server creates rooms"

health=""
for _ in $(seq 30); do
  health=$(docker inspect -f '{{.State.Health.Status}}' "$id")
  [ "$health" = healthy ] && break
  sleep 1
done
[ "$health" = healthy ] || fail "health check is '$health', expected healthy"
echo "ok: health check is healthy"

uid=$(docker exec "$id" id -u)
[ "$uid" != 0 ] || fail "container runs as root"
echo "ok: runs as uid $uid"
