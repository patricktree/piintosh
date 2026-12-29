#!/bin/sh
set -eu
image=$(docker build -q .)
container=$(docker run --read-only --network none --cap-drop ALL -d "$image")
trap 'docker rm -f "$container" >/dev/null' EXIT
for attempt in 1 2 3 4 5; do
  sleep 1
  if docker exec "$container" node --input-type=module -e '
    const base="http://127.0.0.1:1984";
    if (!(await (await fetch(base+"/health")).json()).ok || !(await (await fetch(base)).text()).includes("<title>Piintosh</title>")) process.exit(1);'; then
    exit 0
  fi
done
docker logs "$container"
exit 1
