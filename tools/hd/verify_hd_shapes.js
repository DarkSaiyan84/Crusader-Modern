// Check every HD frame against its original: size must be exactly 2x and the
// visible (alpha > 0) area should roughly match the original's opaque area.
//   node verify_hd_shapes.js <SHAPES.FLX> <hdDir>
const fs = require("fs");
const path = require("path");
const png = require("./png");

const [flxPath, hdDir] = process.argv.slice(2);
const flx = fs.readFileSync(flxPath);
const count = flx.readUInt32LE(0x54);

function opaqueCount(shape, fi) {
  const f = shape.subarray(shape.readUIntLE(6 + fi * 8, 3));
  let hdr = 8;
  if (f.readUInt32LE(8) > 1 || !f.readUInt32LE(12) || !f.readUInt32LE(16)) hdr = 0;
  const compressed = f.readUInt32LE(hdr), w = f.readUInt32LE(hdr + 4), h = f.readUInt32LE(hdr + 8);
  let n = 0;
  const lines = hdr + 20, rle = lines + h * 4;
  for (let y = 0; y < h; y++) {
    let p = rle + f.readUInt32LE(lines + y * 4) - (h - y) * 4, x = 0;
    while (x < w) {
      x += f[p++];
      if (x >= w) break;
      let len = f[p++], fill = false;
      if (compressed) { fill = (len & 1) === 1; len >>= 1; }
      const take = Math.min(len, w - x);
      n += take; x += take;
      p += fill ? 1 : len;
    }
  }
  return { w, h, n };
}

let checked = 0, bad = [];
for (const file of fs.readdirSync(hdDir)) {
  const m = /^(\d+)_(\d+)\.png$/.exec(file);
  if (!m) continue;
  const s = +m[1], fi = +m[2];
  const off = flx.readUInt32LE(0x80 + s * 8), size = flx.readUInt32LE(0x84 + s * 8);
  const shape = flx.subarray(off, off + size);
  const o = opaqueCount(shape, fi);
  const hd = png.readFile(path.join(hdDir, file));
  checked++;
  if (hd.w !== o.w * 2 || hd.h !== o.h * 2) { bad.push(`${file} size ${hd.w}x${hd.h} expected ${o.w * 2}x${o.h * 2}`); continue; }
  let vis = 0;
  for (let i = 3; i < hd.rgba.length; i += 4) if (hd.rgba[i] > 0) vis++;
  const ratio = o.n ? vis / (o.n * 4) : 1;
  if (ratio < 0.7 || ratio > 1.6) bad.push(`${file} coverage ${(ratio * 100).toFixed(0)}% (orig opaque ${o.n}px)`);
}
console.log(`checked ${checked}, problems ${bad.length}`);
fs.writeFileSync(path.join(hdDir, "..", "hd_verify_report.txt"), bad.join("\n") + "\n");
console.log(bad.slice(0, 25).join("\n"));
