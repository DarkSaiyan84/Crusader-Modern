#!/bin/bash
# Sprite look experiments: de-dither strength x AI model (output in Media/hdshapes_v*).
# Works in the repo root, with the game data in Play/ (Media/ and work/ are made there).
cd "$(dirname "$0")/../.."
run() {
	echo "== $1: $2"
	node tools/hd/make_hd_shapes.js Play/STATIC/SHAPES.FLX Play/STATIC/GAMEPAL.PAL Media/hdshapes_$1 --no-cycle-skip --work work/hw_$1 $2 | tail -1
	cp work/signs_xbr/*.png Media/hdshapes_$1/
}
run v1 "--dedither 300 --dedither-passes 1"
run v2 "--dedither 300 --dedither-passes 2"
run v3 "--dedither 765 --dedither-passes 1"
echo ALL DONE
