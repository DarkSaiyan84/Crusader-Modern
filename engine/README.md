# Building the Crusader Modern engine

The engine is ScummVM with the patches in `patches/` applied (they're `git format-patch` output, in order).

```sh
git clone https://github.com/scummvm/scummvm.git
cd scummvm
git checkout v2026.4.0
git am /path/to/crusader-modern/engine/patches/*.patch
```

Build on Windows with MSYS2 (UCRT64 shell), Ultima engine only:

```sh
pacman -S --needed mingw-w64-ucrt-x86_64-{toolchain,SDL2,freetype,libpng,libjpeg-turbo,libogg,libvorbis,libtheora,flac,libmad,fribidi,zlib}
./configure --disable-all-engines --enable-engine=ultima8 --enable-release --disable-debug
make -j$(nproc)
```

`tools/build/package.sh` copies `scummvm.exe` and the DLLs it needs into a folder. `tools/release/make_release.ps1` then builds the release folders and zips (it renames the exe to `CrusaderEngine.exe`); see [`tools/README.md`](../tools/README.md) for the whole release build.

## What the patches change (all in `engines/ultima/ultima8` unless noted)

- Fluid movement, mouse/stick aiming, run-and-gun and strafing animations for Crusader.
- Render scale and HD replacement art (`gfx/hd_shape_cache.cpp`): `<shape>_<frame>.png` files per archive and palette in `hdshapes/`, `hdgumps*/`, `hdmouse/` and `hdfonts/` in the game folder, with colour-cycling pixels drawn over the HD art and see-through effects kept.
- HD Theora cutscenes from `flics_hd/`.
- Crusader-style Save/Load/Options/Controls screens, controller support in menus, widescreen layout.
- Optional sharpen and glow post-processing, cubic interpolation for the MOD player (`audio/mods`).
- Mouse-following targeting reticle.
- No ScummVM splash or titles for Crusader (`base/main.cpp`, `dists/scummvm.rc`, SDL backend).
- An autotest script driver (`misc/autotest.cpp`, config key `cru_autotest`) used to test all of the above.
