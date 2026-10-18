#!/bin/bash
# Full sprite sets for the chained models (1x DitherDeleter -> 4x upscaler).
cd "/e/Ai Projects/Crusader 1"
for m in dd-lollypop dd-sgi; do
	echo "== $m"
	node tools/hd/make_hd_shapes.js Play/STATIC/SHAPES.FLX Play/STATIC/GAMEPAL.PAL Media/hdshapes_$m --no-cycle-skip --work work/hw_$m --model $m --models tools/models | tail -1
	cp work/signs_xbr/*.png Media/hdshapes_$m/
done
echo ALL DONE
