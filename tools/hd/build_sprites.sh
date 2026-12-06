#!/bin/bash
# Rebuild No Remorse's HD sprites (Media/hdshapes) from scratch. About 1.5 hours.
# Model files: tools/models (made by tools/hd/rrdb_ncnn.js from the OpenModelDB downloads).
# One consistent look for everything:
#   all sprites: 50/50 blend of Real-ESRGAN anime and 1x DitherDeleterV3 -> 4x Lollypop
#   floors:      1x DitherDeleterV3 then a smooth (bicubic) enlargement, each tile upscaled
#                with copies of itself around it and cut along its exact outline, so tiles
#                join without visible seams and no texture is invented
#   wall signs:  pixel-art scaler, so the lettering stays readable
set -e
# Works in the repo root, with the game data in Play/ (Media/ and work/ are made there).
cd "$(dirname "$0")/../.."
S="Play/STATIC/SHAPES.FLX Play/STATIC/GAMEPAL.PAL"
node tools/hd/categorise_shapes.js Play/STATIC/SHAPES.FLX Play/STATIC/TYPEFLAG.DAT work/categories.json
node tools/hd/make_hd_shapes.js $S Media/hdshapes_anime --no-cycle-skip --work work/hw_anime | tail -1
node tools/hd/make_hd_shapes.js $S Media/hdshapes_dd-lollypop --no-cycle-skip --work work/hw_ddl --model dd-lollypop --models tools/models | tail -1
rm -rf work/hdshapes_new
node tools/hd/blend_sets.js Media/hdshapes_dd-lollypop Media/hdshapes_anime work/hdshapes_new 0.5
node tools/hd/make_hd_shapes.js $S work/floor_ddbic --no-cycle-skip --work work/hw_fb --model dd-bicubic --models tools/models \
	--context work/categories.json:floor --only-context | tail -1
cp work/floor_ddbic/*.png work/hdshapes_new/
node tools/hd/make_hd_shapes.js $S work/signs_xbr --shapes 186-187 --scaler xbr --no-cycle-skip --work work/hw_signs | tail -1
cp work/signs_xbr/*.png work/hdshapes_new/
rm -rf Media/hdshapes && mv work/hdshapes_new Media/hdshapes
echo "sprites rebuilt"
