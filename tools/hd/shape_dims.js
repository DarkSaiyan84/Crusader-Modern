// Print frame sizes/offsets for shapes in a Flex: node shape_dims.js <FLX> <a,b,c>
const fs = require("fs");
const [flxPath, list] = process.argv.slice(2);
const flx = fs.readFileSync(flxPath);
for (const s of list.split(",").map(Number)) {
  const off = flx.readUInt32LE(0x80 + s * 8), size = flx.readUInt32LE(0x84 + s * 8);
  if (!size) { console.log(s, "empty"); continue; }
  const sh = flx.subarray(off, off + size);
  const frames = sh.readUInt16LE(4);
  const out = [];
  for (let fi = 0; fi < frames; fi++) {
    const fo = sh.readUIntLE(6 + fi * 8, 3);
    const f = sh.subarray(fo);
    let hdr = 8;
    if (f.readUInt32LE(8) > 1 || !f.readUInt32LE(12) || !f.readUInt32LE(16)) hdr = 0;
    const w = f.readUInt32LE(hdr + 4), h = f.readUInt32LE(hdr + 8), x = f.readInt32LE(hdr + 12), y = f.readInt32LE(hdr + 16);
    out.push(`${w}x${h}@${x},${y}`);
  }
  console.log(s, frames, out.join(" "));
}
