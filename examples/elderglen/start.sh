#!/bin/sh
# Start the Elderglen on Ink Studio game server.
# Usage: ./start.sh            (http://127.0.0.1:8787/examples/elderglen/)
#        PORT=9000 ./start.sh
cd "$(dirname "$0")" || exit 1
ROOT="$(cd ../.. && pwd)"
# make sure the browser bundle exists (the WebGL renderer needs it)
if [ ! -f "$ROOT/dist/ink-studio.browser.js" ]; then
  echo "Building the Ink Studio browser bundle…"
  (cd "$ROOT" && node scripts/build.js development)
fi
exec node server.js
