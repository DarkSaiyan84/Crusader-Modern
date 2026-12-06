#!/bin/bash
# Full sprite sets for the chained models (1x DitherDeleter -> 4x upscaler).
# Works in the repo root, with the game data in Play/ (Media/ and work/ are made there).
cd "$(dirname "$0")/../.."
for m in dd-lollypop dd-sgi; do
	echo "== $m"
	node tools/hd/make_hd_shapes.js Play/STATIC/SHAPES.FLX Play/STATIC/GAMEPAL.PAL Media/hdshapes_$m --no-cycle-skip --work work/hw_$m --model $m --models tools/models | tail -1
	cp work/signs_xbr/*.png Media/hdshapes_$m/
done
echo ALL DONE
