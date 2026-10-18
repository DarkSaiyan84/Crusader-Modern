// Blend two HD frame sets pixel by pixel: node blend_sets.js <dirA> <dirB> <out> [weightA=0.5]
// Frames present in only one set are copied as is.
const fs = require("fs");
const path = require("path");
const png = require("./png");
const [a, b, out, wA = "0.5"] = process.argv.slice(2);
const wa = Number(wA), wb = 1 - wa;
fs.mkdirSync(out, { recursive: true });
let n = 0;
for (const f of fs.readdirSync(a)) {
  if (!f.endsWith(".png")) continue;
  const pb = path.join(b, f);
  if (!fs.existsSync(pb)) { fs.copyFileSync(path.join(a, f), path.join(out, f)); continue; }
  const A = png.readFile(path.join(a, f)), B = png.readFile(pb);
  if (A.w !== B.w || A.h !== B.h) { fs.copyFileSync(path.join(a, f), path.join(out, f)); continue; }
  const o = Buffer.alloc(A.rgba.length);
  for (let i = 0; i < o.length; i++) o[i] = Math.round(A.rgba[i] * wa + B.rgba[i] * wb);
  fs.writeFileSync(path.join(out, f), png.encode(A.w, A.h, o));
  n++;
}
console.log("blended", n);
