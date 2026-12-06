// HD versions of gump pictures stored as several pieces (the menu background
// in four quarters, the difficulty buttons in left/right halves). Upscaling
// pieces separately leaves seams, so they're joined, upscaled once, and cut
// back into the original pieces.
//
//   node make_hd_stitched.js <GUMPS.FLX> <PALETTE> <outDir> --grid "54:0,55:0;56:0,57:0" [--text i,j,k]
//
// --grid lists shape:frame pieces, "," between columns and ";" between rows.
// With --text, pixels of those palette entries are lettering: they're left
// out of the AI pass and redrawn with hq2x on top (see make_hd_text_gumps.js).
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const png = require("./png");

const args = process.argv.slice(2);
const [flxPath, palPath, outDir] = args;
const opt = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : def;
};
const grid = opt("--grid", "").split(";").map((row) => row.split(",").map((p) => p.split(":").map(Number)));
const textIdx = new Set(opt("--text", "").split(",").filter(Boolean).map(Number));
const workDir = opt("--work", path.join(outDir, "..", "_stitch_work"));
// Real-ESRGAN ncnn-vulkan: on the PATH, or set REALESRGAN to the exe.
const esrgan = process.env.REALESRGAN || "realesrgan-ncnn-vulkan";
const PAD = 12;

const flx = fs.readFileSync(flxPath);
const pal = Array.from(fs.readFileSync(palPath), (v) => Math.floor((v * 255) / 63));

function decodeFrame(s, fi) {
  const off = flx.readUInt32LE(0x80 + s * 8), size = flx.readUInt32LE(0x84 + s * 8);
  const shape = flx.subarray(off, off + size);
  const f = shape.subarray(shape.readUIntLE(6 + fi * 8, 3));
  let hdr = 8;
  if (f.readUInt32LE(8) > 1 || !f.readUInt32LE(12) || !f.readUInt32LE(16)) hdr = 0;
  const compressed = f.readUInt32LE(hdr), w = f.readUInt32LE(hdr + 4), h = f.readUInt32LE(hdr + 8);
  const lines = hdr + 20, rle = lines + h * 4;
  const idx = new Int16Array(w * h).fill(-1);
  for (let y = 0; y < h; y++) {
    let p = rle + f.readUInt32LE(lines + y * 4) - (h - y) * 4, x = 0;
    while (x < w) {
      x += f[p++];
      if (x >= w) break;
      let len = f[p++], fill = false;
      if (compressed) { fill = (len & 1) === 1; len >>= 1; }
      for (let i = 0; i < len && x < w; i++, x++) idx[y * w + x] = fill ? f[p] : f[p + i];
      p += fill ? 1 : len;
    }
  }
  return { w, h, idx };
}

function bled(w, h, idx, keep, passes) {
  const rgba = Buffer.alloc(w * h * 4);
  const known = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (!keep(i)) continue;
    const c = idx[i] * 3;
    rgba[i * 4] = pal[c]; rgba[i * 4 + 1] = pal[c + 1]; rgba[i * 4 + 2] = pal[c + 2]; rgba[i * 4 + 3] = 255;
    known[i] = 1;
  }
  for (let pass = 0; pass < passes; pass++) {
    const add = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (known[i]) continue;
      let r = 0, g = 0, b = 0, n = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (!known[j]) continue;
        r += rgba[j * 4]; g += rgba[j * 4 + 1]; b += rgba[j * 4 + 2]; n++;
      }
      if (n) add.push([i, r / n, g / n, b / n]);
    }
    if (!add.length) break;
    for (const [i, r, g, b] of add) {
      rgba[i * 4] = r; rgba[i * 4 + 1] = g; rgba[i * 4 + 2] = b; rgba[i * 4 + 3] = 255; known[i] = 1;
    }
  }
  return rgba;
}

const run = (exe, a) => execFileSync(exe, a, { stdio: "ignore", timeout: 300000 });

// --- join the pieces ---
// Positions: from --pos "s:f@x,y s:f@x,y ..." (as the game places them), or
// from --grid, each piece right of / below the previous ones.
let flat;
const posArg = opt("--pos", null);
if (posArg) {
  flat = posArg.trim().split(/\s+/).map((t) => {
    const [sf, xy] = t.split("@");
    const [s, f] = sf.split(":").map(Number), [x, y] = xy.split(",").map(Number);
    return { s, f, ox: x, oy: y, ...decodeFrame(s, f) };
  });
} else {
  flat = [];
  let oy = 0;
  for (const row of grid) {
    let ox = 0, rh = 0;
    for (const [s, f] of row) {
      const p = { s, f, ox, oy, ...decodeFrame(s, f) };
      flat.push(p);
      ox += p.w;
      rh = Math.max(rh, p.h);
    }
    oy += rh;
  }
}
const totalW = Math.max(...flat.map((p) => p.ox + p.w)), totalH = Math.max(...flat.map((p) => p.oy + p.h));
const all = new Int16Array(totalW * totalH).fill(-1);
for (const p of flat)
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++)
    if (p.idx[y * p.w + x] >= 0) all[(p.oy + y) * totalW + p.ox + x] = p.idx[y * p.w + x];
const pieces = [flat];

// --patch-rows r,s: rows with a dark line in the original art (where pieces
// meet). Pixels much darker than the rows above and below take the colour
// from above.
const lum = (i) => (all[i] < 0 ? -1 : pal[all[i] * 3] * 0.3 + pal[all[i] * 3 + 1] * 0.59 + pal[all[i] * 3 + 2] * 0.11);
for (const r of opt("--patch-rows", "").split(",").filter(Boolean).map(Number)) {
  let fixed = 0;
  for (let x = 0; x < totalW && r > 0 && r < totalH - 1; x++) {
    const i = r * totalW + x, up = i - totalW, dn = i + totalW;
    if (all[i] < 0 || all[up] < 0 || all[dn] < 0) continue;
    if (lum(i) < Math.min(lum(up), lum(dn)) - 30) {
      all[i] = all[up];
      fixed++;
    }
  }
  console.log(`row ${r}: ${fixed} pixels patched`);
}
const isText = (i) => all[i] >= 0 && textIdx.has(all[i]);

fs.rmSync(workDir, { recursive: true, force: true, maxRetries: 20, retryDelay: 500 });
fs.mkdirSync(workDir, { recursive: true });
fs.mkdirSync(outDir, { recursive: true });

// --- AI pass on the whole picture (text filled in from around it) ---
const cw = totalW + 2 * PAD, ch = totalH + 2 * PAD;
const pidx = new Int16Array(cw * ch).fill(-1);
for (let y = 0; y < totalH; y++) for (let x = 0; x < totalW; x++) pidx[(y + PAD) * cw + x + PAD] = all[y * totalW + x];
const back = bled(cw, ch, pidx, (i) => pidx[i] >= 0 && !textIdx.has(pidx[i]), PAD + 8);
const inPath = path.join(workDir, "in.png"), upPath = path.join(workDir, "up.png");
fs.writeFileSync(inPath, png.encode(cw, ch, back));
run(esrgan, ["-i", inPath, "-o", upPath, "-n", "realesrgan-x4plus-anime", "-s", "4", "-f", "png"]);
const up = png.readFile(upPath);
if (up.w !== cw * 4 || up.h !== ch * 4) throw new Error("upscaler output has the wrong size");
const W = totalW * 2, H = totalH * 2;
const hd = Buffer.alloc(W * H * 4);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  let r = 0, g = 0, b = 0;
  for (let sy = 0; sy < 2; sy++) for (let sx = 0; sx < 2; sx++) {
    const i = ((PAD * 4 + y * 2 + sy) * up.w + (PAD * 4 + x * 2 + sx)) * 4;
    r += up.rgba[i]; g += up.rgba[i + 1]; b += up.rgba[i + 2];
  }
  const o = (y * W + x) * 4;
  hd[o] = r / 4; hd[o + 1] = g / 4; hd[o + 2] = b / 4;
  hd[o + 3] = all[(y >> 1) * totalW + (x >> 1)] >= 0 ? 255 : 0;
}

// --- lettering redrawn with hq2x ---
if (textIdx.size) {
  const textCol = bled(totalW, totalH, all, isText, 4);
  const mask = Buffer.alloc(totalW * totalH * 4);
  for (let i = 0; i < totalW * totalH; i++) {
    const v = isText(i) ? 255 : 0;
    mask[i * 4] = mask[i * 4 + 1] = mask[i * 4 + 2] = v; mask[i * 4 + 3] = 255;
  }
  const files = ["tc", "tc2", "tm", "tm2"].map((n) => path.join(workDir, n + ".png"));
  fs.writeFileSync(files[0], png.encode(totalW, totalH, textCol));
  fs.writeFileSync(files[2], png.encode(totalW, totalH, mask));
  for (const [a, b] of [[files[0], files[1]], [files[2], files[3]]])
    run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", a, "-vf", "format=rgb32,hqx=2", "-pix_fmt", "rgba", b]);
  const col = png.readFile(files[1]), msk = png.readFile(files[3]);
  for (let i = 0; i < W * H; i++) {
    const a = msk.rgba[i * 4];
    if (!a) continue;
    const o = i * 4;
    for (let c = 0; c < 3; c++) hd[o + c] = Math.round((col.rgba[o + c] * a + hd[o + c] * (255 - a)) / 255);
    hd[o + 3] = 255;
  }
}

// --- cut back into pieces ---
for (const row of pieces) for (const p of row) {
  const pw = p.w * 2, ph = p.h * 2;
  const out = Buffer.alloc(pw * ph * 4);
  for (let y = 0; y < ph; y++) hd.copy(out, y * pw * 4, ((p.oy * 2 + y) * W + p.ox * 2) * 4, ((p.oy * 2 + y) * W + p.ox * 2 + pw) * 4);
  const name = `${String(p.s).padStart(4, "0")}_${String(p.f).padStart(4, "0")}.png`;
  fs.writeFileSync(path.join(outDir, name), png.encode(pw, ph, out));
  console.log(`${name}: ${p.w}x${p.h} at ${p.ox},${p.oy}`);
}
if (!args.includes("--keep")) fs.rmSync(workDir, { recursive: true, force: true, maxRetries: 20, retryDelay: 500 });
