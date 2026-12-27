#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")/backend"
if ! node -e "require('express');require('sharp')" >/dev/null 2>&1; then npm ci; fi
exec node server.js
