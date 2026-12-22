#!/usr/bin/env bash
set -euo pipefail
# Keep the original optional output-path argument for local builds.
out=()
if [[ -n "${1:-}" ]]; then
  case "$1" in
    /*) out=(--out "$1") ;;
    *)  out=(--out "$PWD/$1") ;;
  esac
fi
cd "$(dirname "$0")"
exec npm run package -- "${out[@]}"
