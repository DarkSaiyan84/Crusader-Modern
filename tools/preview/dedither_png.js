// Apply the sprite de-dither filter to a whole PNG (preview only): node dedither_png.js in.png out.png threshold passes
const fs = require("fs");
const png = require("../hd/png");
const [inp, out, thr = "90", passes = "1"] = process.argv.slice(2);
const img = png.readFile(inp);
const { w, h } = img;
let rgba = Buffer.from(img.rgba);
for (let p = 0; p < Number(passes); p++) {
  const src = Buffer.from(rgba);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    const r0 = src[i], g0 = src[i + 1], b0 = src[i + 2];
    let r = r0 * 2, g = g0 * 2, b = b0 * 2, n = 2;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = (ny * w + nx) * 4;
      if (Math.abs(src[j] - r0) + Math.abs(src[j + 1] - g0) + Math.abs(src[j + 2] - b0) > Number(thr)) continue;
      const wgt = dx && dy ? 1 : 2;
      r += src[j] * wgt; g += src[j + 1] * wgt; b += src[j + 2] * wgt; n += wgt;
    }
    rgba[i] = Math.round(r / n); rgba[i + 1] = Math.round(g / n); rgba[i + 2] = Math.round(b / n);
  }
}
fs.writeFileSync(out, png.encode(w, h, rgba));
