#!/bin/sh
set -eu

wrapper_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
real_codex="$wrapper_dir/codex-cca-real"

if [ "${1:-}" = "exec" ]; then
  shift
  exec "$real_codex" exec --dangerously-bypass-hook-trust "$@"
fi

exec "$real_codex" "$@"
