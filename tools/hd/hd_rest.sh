#!/bin/bash
# Build every No Remorse HD asset apart from the main sprites, the way No Regret's were made.
# Run from Git Bash: bash tools/hd/hd_rest.sh
set -e
# Works in the repo root, with the game data in Play/ (Media/ and work/ are made there).
cd "$(dirname "$0")/../.."
T=tools/hd
S=Play/STATIC
W=work
mkdir -p $W Media

echo "== colour-cycling sprites (engine draws the cycling pixels on top)"
node $T/make_hd_shapes.js $S/SHAPES.FLX $S/GAMEPAL.PAL Media/hdshapes --no-cycle-skip --work $W/hw_cycle | tail -1

echo "== gumps (HUD, inventory, etc.) in the game palette"
node $T/make_hd_shapes.js $S/GUMPS.FLX $S/GAMEPAL.PAL Media/hdgumps --work $W/hw_gumps | tail -1

echo "== mouse cursor"
node -e '
const fs=require("fs");const sh=fs.readFileSync("Play/STATIC/MOUSE.SHP");
const hdr=Buffer.alloc(0x80+8);hdr.writeUInt32LE(1,0x54);hdr.writeUInt32LE(hdr.length,0x80);hdr.writeUInt32LE(sh.length,0x84);
fs.writeFileSync("work/mouse.flx",Buffer.concat([hdr,sh]));'
node $T/make_hd_shapes.js $W/mouse.flx $S/GAMEPAL.PAL Media/hdmouse --work $W/hw_mouse | tail -1

echo "== fonts"
node $T/make_hd_shapes.js $S/FONTS.FLX $S/GAMEPAL.PAL Media/hdfonts --no-cycle-skip --work $W/hw_fonts | tail -1

echo "== main menu: background joined from 4 pieces, entries with redrawn lettering"
mkdir -p Media/hdgumps_misc
node $T/make_hd_stitched.js $S/GUMPS.FLX $S/MISC.PAL $W/st_menu --pos "54:0@0,0 55:0@319,0 56:0@0,120 57:0@319,120" --work $W/sw_menu | tail -1
node $T/make_hd_text_gumps.js $S/GUMPS.FLX $S/MISC.PAL $W/mout --shapes 58,59,60,61,62,63 --text 12,28,127 --work $W/tw_menu | tail -1
cp $W/st_menu/*.png $W/mout/*.png Media/hdgumps_misc/

echo "== difficulty screen: title lettering, buttons joined from halves"
mkdir -p Media/hdgumps_diff
node $T/make_hd_text_gumps.js $S/GUMPS.FLX $S/DIFF.PAL $W/dout --shapes 73 --text 160,163,169,240,241 --work $W/tw_diff | tail -1
for s in 74 75 76 77; do
	node $T/make_hd_stitched.js $S/GUMPS.FLX $S/DIFF.PAL $W/st_diff --grid "$s:0,$s:1" --text 163,169,240,241 --work $W/sw_$s | tail -1
done
cp $W/dout/*.png $W/st_diff/*.png Media/hdgumps_diff/

echo "== verify"
node $T/verify_hd_shapes.js $S/GUMPS.FLX Media/hdgumps | head -3
node $T/verify_hd_shapes.js $S/FONTS.FLX Media/hdfonts | head -3
echo ALL DONE

# Wall signs (shapes 186, 187): tiny lettering that the AI erases; the pixel-art scaler keeps it readable.
# node tools/hd/make_hd_shapes.js Play/STATIC/SHAPES.FLX Play/STATIC/GAMEPAL.PAL work/signs_xbr --shapes 186-187 --scaler xbr --no-cycle-skip --work work/hw_signs
# cp work/signs_xbr/*.png Media/hdshapes/
