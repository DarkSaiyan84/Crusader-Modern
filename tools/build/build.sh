#!/bin/bash
# Incremental build of the Crusader ScummVM fork, packaged into a dist folder.
# Run from MSYS2 UCRT64: bash build.sh [scummvm source dir] [dist dir]
# (defaults: $SCUMMVM_SRC or /c/dev/scummvm, $CRUSADER_DIST or /c/dev/crusader-dist)
set -e
here="$(cd "$(dirname "$0")" && pwd)"
src="${1:-${SCUMMVM_SRC:-/c/dev/scummvm}}"
dist="${2:-${CRUSADER_DIST:-/c/dev/crusader-dist}}"
cd "$src"
if ! make -j"$(nproc)" > build.log 2>&1; then
	grep -E "error|Error" build.log | head -30
	echo "BUILD FAILED"
	exit 1
fi
grep -E "warning:" build.log | grep -v "^/ucrt64" | head -10 || true
bash "$here/package.sh" "$src" "$dist" > /dev/null
echo "BUILD OK"
