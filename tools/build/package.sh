#!/bin/bash
# Package the ScummVM build into a standalone folder with its DLLs.
# Run from the MSYS2 UCRT64 shell: bash package.sh <scummvm source dir> <output dir>
set -e
src="$1"
out="$2"
mkdir -p "$out"
strip -o "$out/scummvm.exe" "$src/scummvm.exe"
for dll in $(ldd "$src/scummvm.exe" | grep -i ucrt64 | awk '{print $3}'); do
	cp -u "$dll" "$out/"
done
# Engine data files the Crusader engine needs at runtime.
cp -u "$src/dists/engine-data/ultima8.dat" "$out/" 2>/dev/null || true
cp -u "$src/gui/themes/"*.zip "$out/" 2>/dev/null || true
ls "$out"
