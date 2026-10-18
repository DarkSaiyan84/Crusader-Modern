// List palette indices used by gump shapes, flagging green ones (likely lettering).
//   node green_indices.js <FLX> <PAL> <shape,shape,...>
const fs = require("fs");
const [flxPath, palPath, list] = process.argv.slice(2);
const flx = fs.readFileSync(flxPath), pal = fs.readFileSync(palPath);
const hist = {};
for (const s of list.split(",").map(Number)) {
  const off = flx.readUInt32LE(0x80 + s * 8), size = flx.readUInt32LE(0x84 + s * 8);
  const sh = flx.subarray(off, off + size);
  for (let fi = 0; fi < sh.readUInt16LE(4); fi++) {
    const f = sh.subarray(sh.readUIntLE(6 + fi * 8, 3));
    let hdr = 8;
    if (f.readUInt32LE(8) > 1 || !f.readUInt32LE(12) || !f.readUInt32LE(16)) hdr = 0;
    const comp = f.readUInt32LE(hdr), w = f.readUInt32LE(hdr + 4), h = f.readUInt32LE(hdr + 8);
    const lines = hdr + 20, rle = lines + h * 4;
    for (let y = 0; y < h; y++) {
      let p = rle + f.readUInt32LE(lines + y * 4) - (h - y) * 4, x = 0;
      while (x < w) {
        x += f[p++];
        if (x >= w) break;
        let len = f[p++], fill = false;
        if (comp) { fill = (len & 1) === 1; len >>= 1; }
        for (let i = 0; i < len && x < w; i++, x++) { const c = fill ? f[p] : f[p + i]; hist[c] = (hist[c] || 0) + 1; }
        p += fill ? 1 : len;
      }
    }
  }
}
const g = [];
for (const c in hist) {
  const R = pal[c * 3], G = pal[c * 3 + 1], B = pal[c * 3 + 2];
  if (G >= 6 && G > R * 1.6 && G > B * 1.6) g.push(`${c}:${hist[c]}(${R * 4},${G * 4},${B * 4})`);
}
console.log("green:", g.join(" "));
