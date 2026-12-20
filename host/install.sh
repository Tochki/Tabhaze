#!/bin/sh
set -eu
DIR=$(cd "$(dirname "$0")/.." && pwd)
exec python3 "$DIR/install.py" "$@"
