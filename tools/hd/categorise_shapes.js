// Sort SHAPES.FLX shapes into rough groups from the game's own TYPEFLAG.DAT
// (Crusader layout, 9 bytes per shape), so each group can use the HD set that
// suits it best.
//   node categorise_shapes.js <SHAPES.FLX> <TYPEFLAG.DAT> <out.json>
// Groups: actor (people, robots: many frames, not fixed), floor (fixed and
// flat), structure (other fixed scenery: walls, machinery), item (the rest).
const fs = require("fs");
const [flxPath, tfPath, out] = process.argv.slice(2);
const flx = fs.readFileSync(flxPath), tf = fs.readFileSync(tfPath);
const count = flx.readUInt32LE(0x54);
const cats = {}, totals = {};
for (let s = 0; s < count; s++) {
  const off = flx.readUInt32LE(0x80 + s * 8), size = flx.readUInt32LE(0x84 + s * 8);
  if (!size) continue;
  const frames = flx.readUInt16LE(off + 4);
  const d = tf.subarray(s * 9, s * 9 + 9);
  if (d.length < 9) continue;
  const fixed = d[0] & 0x01;
  const z = ((d[4] << 1) | (d[3] >> 7)) & 0x1F; // height (Crusader typeflag layout)
  let c;
  if ((d[6] & 0x20) || (!fixed && frames >= 64)) c = "actor"; // NPC flag
  else if (fixed && z <= 1) c = "floor";
  else if (fixed) c = "structure";
  else c = "item";
  cats[s] = c;
  totals[c] = (totals[c] || 0) + 1;
}
fs.writeFileSync(out, JSON.stringify(cats));
console.log(totals);
