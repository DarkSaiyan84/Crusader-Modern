#!/bin/bash
# Incremental build of the shared Crusader ScummVM fork, packaged into the No Remorse dist.
# Run from MSYS2 UCRT64: bash build.sh
set -e
cd /c/dev/scummvm
if ! make -j"$(nproc)" > build.log 2>&1; then
	grep -E "error|Error" build.log | head -30
	echo "BUILD FAILED"
	exit 1
fi
grep -E "warning:" build.log | grep -v "^/ucrt64" | head -10 || true
bash "/e/Ai Projects/Crusader/tools/build/package.sh" /c/dev/scummvm /c/dev/crusader-dist-remorse > /dev/null
echo "BUILD OK"
