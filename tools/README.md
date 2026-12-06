# Tools

## Building a release (Windows, MSYS2 UCRT64)

1. Build the engine (see `engine/README.md`), then package it with its DLLs:
   `bash tools/build/package.sh <scummvm source> <dist folder>`
   (`tools/build/build.sh` does an incremental build and the packaging in one go.)
2. Build the installer and launchers into `build/`:
   `bash tools/build/build_win32.sh`
   (from macOS/Linux with MinGW-w64: `CROSS=x86_64-w64-mingw32- bash tools/build/build_win32.sh`)
3. Assemble the release folders and zips into `release-out/`:
   `powershell -File tools/release/make_release.ps1 -Engine <dist folder> -RemorsePlay <No Remorse game folder> -RegretPlay <No Regret game folder>`

`tools/build/make_package.ps1` makes a ready-to-run No Remorse folder without the installer, for testing.

## HD art and cutscenes

The scripts in `tools/hd` work in the repo root, with the game's data copied to `Play/` (`Play/STATIC/SHAPES.FLX` and so on); they write to `Media/` and `work/` (all ignored by git).
They need [Node.js](https://nodejs.org) and Real-ESRGAN ncnn-vulkan, either on the `PATH` or named by the `REALESRGAN` environment variable. The OpenModelDB models go in `tools/models` (converted with `tools/hd/rrdb_ncnn.js`).

- `tools/hd/build_sprites.sh`: No Remorse's main sprites (`Media/hdshapes`).
- `tools/hd/hd_rest.sh`: everything else (gumps, mouse, fonts).
- Cutscenes: export the frames with the engine (`cru_dump_movies=<folder>` in its settings), then `tools/misc/upscale_movies.ps1`, `fix_movie_audio.ps1` and `make_hd_movies.ps1` (need ffmpeg with h264_nvenc).

## Development only

These were used while making the project and need things that aren't in this repo:

- `tools/build/startup_watch.ps1`: screenshots of a packaged build starting up.
- `tools/preview/scene_sets.ps1`: renders test scenes with an autotest runner script (`run_at.ps1`, not included).
- `tools/misc/run_ghidra.ps1`: runs Ghidra scripts (not included) against the original executables.
- `tools/hd/variants*.sh`, `tools/preview/*`, `tools/misc/make_compare.ps1`: look comparisons.
