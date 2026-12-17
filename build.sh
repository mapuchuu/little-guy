#!/bin/sh
# Builds little-guy.min.js from little-guy.js.
# Needs Node. npx fetches terser the first time.
set -e
cd "$(dirname "$0")"

npx --yes terser@5 little-guy.js --compress --mangle --comments '/^!/' --preamble '/*! little guy | MIT License | github.com/mapuchuu/little-guy */' --output little-guy.min.js
node --check little-guy.min.js

echo "little-guy.js $(wc -c < little-guy.js | tr -d ' ') bytes -> little-guy.min.js $(wc -c < little-guy.min.js | tr -d ' ') bytes"
