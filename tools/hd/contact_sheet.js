// Contact sheets of frame 0 of every shape, to find shapes visually.
//   node contact_sheet.js <FLX> <PAL> <outDir> [cols] [rows] [cell]
// Sheet N covers shapes N*cols*rows .. ; cell (row r, col c) = first + r*cols + c.
// A small tick mark every 10 cells along the top edge of each cell row helps counting.
const fs = require("fs");
const path = require("path");
const png = require("./png");
const [flxPath, palPath, outDir, colsA, rowsA, cellA] = process.argv.slice(2);
const cols = Number(colsA || 16), rows = Number(rowsA || 8), cell = Number(cellA || 96);
const flx = fs.readFileSync(flxPath), palRaw = fs.readFileSync(palPath);
const pal = Array.from(palRaw, (v) => Math.floor((v * 255) / 63));
const count = flx.readUInt32LE(0x54);
fs.mkdirSync(outDir, { recursive: true });

function decode(s) {
  const off = flx.readUInt32LE(0x80 + s * 8), size = flx.readUInt32LE(0x84 + s * 8);
  if (!size) return null;
  const sh = flx.subarray(off, off + size);
  if (sh.readUInt16LE(4) < 1) return null;
  const f = sh.subarray(sh.readUIntLE(6, 3));
  let hdr = 8;
  if (f.readUInt32LE(8) > 1 || !f.readUInt32LE(12) || !f.readUInt32LE(16)) hdr = 0;
  const comp = f.readUInt32LE(hdr), w = f.readUInt32LE(hdr + 4), h = f.readUInt32LE(hdr + 8);
  if (comp > 1 || !w || !h || w > 2048 || h > 2048) return null;
  const lines = hdr + 20, rle = lines + h * 4;
  const idx = new Int16Array(w * h).fill(-1);
  for (let y = 0; y < h; y++) {
    let p = rle + f.readUInt32LE(lines + y * 4) - (h - y) * 4, x = 0;
    while (x < w) {
      x += f[p++];
      if (x >= w) break;
      let len = f[p++], fill = false;
      if (comp) { fill = (len & 1) === 1; len >>= 1; }
      for (let i = 0; i < len && x < w; i++, x++) idx[y * w + x] = fill ? f[p] : f[p + i];
      p += fill ? 1 : len;
    }
  }
  return { w, h, idx };
}

const per = cols * rows;
for (let sheet = 0; sheet * per < count; sheet++) {
  const W = cols * cell, H = rows * cell;
  const rgba = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) { rgba[i * 4] = 40; rgba[i * 4 + 1] = 0; rgba[i * 4 + 2] = 40; rgba[i * 4 + 3] = 255; }
  for (let k = 0; k < per; k++) {
    const s = sheet * per + k;
    if (s >= count) break;
    const fr = decode(s);
    const cx = (k % cols) * cell, cy = Math.floor(k / cols) * cell;
    // cell border
    for (let x = 0; x < cell; x++) for (const y of [0]) { const o = ((cy + y) * W + cx + x) * 4; rgba[o] = 90; rgba[o + 1] = 90; rgba[o + 2] = 90; }
    for (let y = 0; y < cell; y++) { const o = ((cy + y) * W + cx) * 4; rgba[o] = 90; rgba[o + 1] = 90; rgba[o + 2] = 90; }
    if (!fr) continue;
    const sc = Math.min(1, (cell - 4) / Math.max(fr.w, fr.h));
    const dw = Math.max(1, Math.floor(fr.w * sc)), dh = Math.max(1, Math.floor(fr.h * sc));
    for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) {
      const c = fr.idx[Math.floor(y / sc) * fr.w + Math.floor(x / sc)];
      if (c < 0) continue;
      const o = ((cy + 2 + y) * W + cx + 2 + x) * 4;
      rgba[o] = pal[c * 3]; rgba[o + 1] = pal[c * 3 + 1]; rgba[o + 2] = pal[c * 3 + 2];
    }
  }
  const name = path.join(outDir, `sheet_${String(sheet * per).padStart(4, "0")}.png`);
  fs.writeFileSync(name, png.encode(W, H, rgba));
}
console.log("sheets written to", outDir);
