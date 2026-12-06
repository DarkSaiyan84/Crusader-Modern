// HD versions of gump frames with lettering painted in (difficulty buttons,
// menu entries). The AI upscaler mangles pixel lettering, so text and
// background are done separately:
//   background: text pixels filled in from their surroundings, then AI 4x,
//               area-downscaled to 2x;
//   text:       the original letters scaled 2x with hq2x (clean pixel-art
//               edges), with a matching alpha mask;
// and the text is composited back over the background.
//
//   node make_hd_text_gumps.js <GUMPS.FLX> <PALETTE> <outDir> --shapes 74,75 --text 163,169,240,241
//        [--preview dir] [--work dir]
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
const shapes = opt("--shapes", "").split(",").filter(Boolean).map(Number);
const textIdx = new Set(opt("--text", "").split(",").filter(Boolean).map(Number));
const previewDir = opt("--preview", null);
const workDir = opt("--work", path.join(outDir, "..", "_text_work"));
// Real-ESRGAN ncnn-vulkan: on the PATH, or set REALESRGAN to the exe.
const esrgan = process.env.REALESRGAN || "realesrgan-ncnn-vulkan";
const PAD = 12;

const flx = fs.readFileSync(flxPath);
const pal = Array.from(fs.readFileSync(palPath), (v) => Math.floor((v * 255) / 63));

function decodeFrame(shape, fi) {
  const frameOff = shape.readUIntLE(6 + fi * 8, 3);
  const f = shape.subarray(frameOff);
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

// RGBA of the given pixels; others are filled from known neighbours
// (repeatedly) so nothing is left blank. known(i) says which pixels to keep.
function bled(w, h, idx, known0, passes) {
  const rgba = Buffer.alloc(w * h * 4);
  const known = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (!known0(i)) continue;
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

function run(exe, a) {
  execFileSync(exe, a, { stdio: "ignore", timeout: 120000 });
}

fs.mkdirSync(outDir, { recursive: true });
fs.rmSync(workDir, { recursive: true, force: true, maxRetries: 20, retryDelay: 500 });
fs.mkdirSync(workDir, { recursive: true });
if (previewDir) fs.mkdirSync(previewDir, { recursive: true });

const count = flx.readUInt32LE(0x54);
for (const s of shapes) {
  if (s >= count) continue;
  const off = flx.readUInt32LE(0x80 + s * 8), size = flx.readUInt32LE(0x84 + s * 8);
  const shape = flx.subarray(off, off + size);
  const frames = shape.readUInt16LE(4);
  for (let fi = 0; fi < frames; fi++) {
    const name = `${String(s).padStart(4, "0")}_${String(fi).padStart(4, "0")}`;
    const { w, h, idx } = decodeFrame(shape, fi);
    const isText = (i) => idx[i] >= 0 && textIdx.has(idx[i]);
    const isBack = (i) => idx[i] >= 0 && !textIdx.has(idx[i]);

    if (previewDir) {
      // Text pixels white, background dimmed, transparent black.
      const prev = Buffer.alloc(w * h * 4);
      for (let i = 0; i < w * h; i++) {
        const v = isText(i) ? 255 : isBack(i) ? 50 : 0;
        prev[i * 4] = prev[i * 4 + 1] = prev[i * 4 + 2] = v; prev[i * 4 + 3] = 255;
      }
      fs.writeFileSync(path.join(previewDir, name + "_mask.png"), png.encode(w, h, prev));
      continue;
    }

    const W = w * 2, H = h * 2;
    let hasBack = false;
    for (let i = 0; i < w * h && !hasBack; i++) hasBack = isBack(i);
    let out;
    if (hasBack) out = upscaleBackground(name, w, h, idx);
    else out = Buffer.alloc(W * H * 4); // text only: edges fade to transparent

    // --- text: hq2x of the letters (colours bled outward) and of a mask ---
    const textCol = bled(w, h, idx, isText, 4);
    const mask = Buffer.alloc(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      const v = isText(i) ? 255 : 0;
      mask[i * 4] = mask[i * 4 + 1] = mask[i * 4 + 2] = v; mask[i * 4 + 3] = 255;
    }
    const tcPath = path.join(workDir, name + "_tc.png"), tc2 = path.join(workDir, name + "_tc2.png");
    const tmPath = path.join(workDir, name + "_tm.png"), tm2 = path.join(workDir, name + "_tm2.png");
    fs.writeFileSync(tcPath, png.encode(w, h, textCol));
    fs.writeFileSync(tmPath, png.encode(w, h, mask));
    for (const [a, b] of [[tcPath, tc2], [tmPath, tm2]])
      run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", a, "-vf", "format=rgb32,hqx=2", "-pix_fmt", "rgba", b]);
    const col = png.readFile(tc2), msk = png.readFile(tm2);
    if (col.w !== W || msk.w !== W) throw new Error(`hq2x size mismatch for ${name}`);
    let any = false;
    for (let i = 0; i < W * H; i++) {
      const a = msk.rgba[i * 4];
      if (!a) continue;
      any = true;
      const o = i * 4;
      if (hasBack) {
        for (let c = 0; c < 3; c++) out[o + c] = Math.round((col.rgba[o + c] * a + out[o + c] * (255 - a)) / 255);
        out[o + 3] = 255;
      } else {
        for (let c = 0; c < 3; c++) out[o + c] = col.rgba[o + c];
        out[o + 3] = a;
      }
    }
    fs.writeFileSync(path.join(outDir, name + ".png"), png.encode(W, H, out));
    console.log(`${name}: ${w}x${h}${hasBack ? "" : " text only"}${any ? "" : " (no text found)"}`);
  }
}
if (!args.includes("--keep")) fs.rmSync(workDir, { recursive: true, force: true, maxRetries: 20, retryDelay: 500 });

// Background with the text filled in from its surroundings: padded, AI 4x,
// area-downscaled to 2x. Pixels transparent in the original stay so.
function upscaleBackground(name, w, h, idx) {
    const cw = w + 2 * PAD, ch = h + 2 * PAD;
    const pidx = new Int16Array(cw * ch).fill(-1);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) pidx[(y + PAD) * cw + x + PAD] = idx[y * w + x];
    const back = bled(cw, ch, pidx, (i) => pidx[i] >= 0 && !textIdx.has(pidx[i]), PAD + 8);
    const inPath = path.join(workDir, name + "_bg.png"), upPath = path.join(workDir, name + "_bg4.png");
    fs.writeFileSync(inPath, png.encode(cw, ch, back));
    run(esrgan, ["-i", inPath, "-o", upPath, "-n", "realesrgan-x4plus-anime", "-s", "4", "-f", "png"]);
    const up = png.readFile(upPath);
    const W = w * 2, H = h * 2;
    const out = Buffer.alloc(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < 2; sy++) for (let sx = 0; sx < 2; sx++) {
        const i = ((PAD * 4 + y * 2 + sy) * up.w + (PAD * 4 + x * 2 + sx)) * 4;
        r += up.rgba[i]; g += up.rgba[i + 1]; b += up.rgba[i + 2];
      }
      const o = (y * W + x) * 4;
      const orig = idx[(y >> 1) * w + (x >> 1)];
      out[o] = r / 4; out[o + 1] = g / 4; out[o + 2] = b / 4; out[o + 3] = orig >= 0 ? 255 : 0;
    }
    return out;
}
