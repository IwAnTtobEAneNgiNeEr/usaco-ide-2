#!/usr/bin/env bash
set -eu
: "${USACO_IDE_USER_DATA_DIR:?Set your Practice data directory first. See README.md.}"
repo="$(cd "$(dirname "$0")/.." && pwd)"
export USACO_IDE_HOST=127.0.0.1 USACO_COMPANION_PORT=0
exec npm --prefix "$repo" start
