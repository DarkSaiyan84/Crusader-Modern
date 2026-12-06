#!/bin/bash
# Build the installer and the two launchers into <repo>/build/.
# Run from MSYS2 UCRT64 (gcc, windres) or anywhere with a MinGW-w64 cross
# compiler: CROSS=x86_64-w64-mingw32- bash tools/build/build_win32.sh
set -e
cd "$(dirname "$0")/../.."
out=build
mkdir -p "$out"
cc="${CROSS}gcc"
rc="${CROSS}windres"
flags="-O2 -municode -mwindows -Wall -s"

build() { # <source dir> <output exe> <libs...>
	local dir="$1" exe="$2"
	shift 2
	local res="$out/$(basename "$dir").res.o"
	rc_file=$(ls "$dir"/*.rc)
	(cd "$dir" && "$rc" "$(basename "$rc_file")" -O coff -o "../../$res")
	"$cc" $flags -o "$out/$exe" "$dir"/*.c "$res" "$@"
	echo "built $out/$exe"
}

build tools/installer "Install Crusader Modern.exe" -lcomctl32 -lshlwapi -lole32 -luuid -lshell32
build tools/launcher-remorse "Crusader No Remorse.exe" -lshlwapi
build tools/launcher-regret "Crusader No Regret.exe" -lshlwapi
