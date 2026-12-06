// Build HD replacement frames for Crusader's SHAPES.FLX.
//
//   node make_hd_shapes.js <SHAPES.FLX> <GAMEPAL.PAL> <outDir> [--shapes a-b] [--model name] [--work dir]
//
// For each frame: export RGBA (colours bled into transparent pixels so the AI
// doesn't darken edges) -> Real-ESRGAN 4x -> area-downscale to exactly 2x ->
// clean up alpha -> <outDir>/<shape>_<frame>.png.  Frames using the
// colour-cycling palette entries (8-14) are skipped so they keep animating.
// Work is done in batches; finished frames are skipped on re-run.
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
const [shapeFrom, shapeTo] = opt("--shapes", "0-99999").split("-").map(Number);
const model = opt("--model", "realesrgan-x4plus-anime");
const scaler = opt("--scaler", "ai"); // "ai" (Real-ESRGAN) or "xbr" (pixel-art text)
// Shapes whose floor diamonds are upscaled with copies of themselves around
// them (comma list, or a categories.json file + ":floor").
const CONTEXT_PAD = 40;
const contextShapes = new Set();
{
  const c = opt("--context", "");
  if (c.includes(".json:")) {
    const [file, cat] = c.split(".json:");
    const cats = JSON.parse(fs.readFileSync(file + ".json", "utf8"));
    for (const k in cats) if (cats[k] === cat) contextShapes.add(Number(k));
  } else if (c) for (const s of c.split(",")) contextShapes.add(Number(s));
}
const modelsDir = opt("--models", ""); // folder with extra ncnn models (e.g. tools/models/4x-sgi)
const dedither = Number(opt("--dedither", "0")); // colour threshold, 0 = off
const dedPasses = Number(opt("--dedither-passes", "1"));
const workDir = opt("--work", path.join(outDir, "..", "_hd_work"));
// Real-ESRGAN ncnn-vulkan: on the PATH, or set REALESRGAN to the exe.
const esrgan = process.env.REALESRGAN || "realesrgan-ncnn-vulkan";
const BATCH_FRAMES = 1500;
const PAD = 12;          // gap around each frame in an atlas sheet (original pixels)
const ATLAS_SIZE = 1024; // atlas sheet size (original pixels)
const CYCLE_FIRST = 8, CYCLE_LAST = 14;

const flx = fs.readFileSync(flxPath);
const palRaw = fs.readFileSync(palPath);
const pal = Array.from(palRaw, (v) => Math.floor((v * 255) / 63)); // matches PALETTE_6BIT_TO_8BIT
fs.mkdirSync(outDir, { recursive: true });

// --- decode one frame to palette indices (-1 = transparent) ---
function decodeFrame(shape, fi) {
  const frameOff = shape.readUIntLE(6 + fi * 8, 3);
  if (frameOff + 20 > shape.length) return null;
  const f = shape.subarray(frameOff);
  // Two frame header layouts: 3D shapes have 8 unknown bytes first (28-byte
  // header); "2D" shapes (most gumps, mouse) don't (20-byte header).
  let hdr = 8;
  if (f.readUInt32LE(8) > 1 || !f.readUInt32LE(12) || !f.readUInt32LE(16)) hdr = 0;
  const compressed = f.readUInt32LE(hdr), w = f.readUInt32LE(hdr + 4), h = f.readUInt32LE(hdr + 8);
  if (compressed > 1 || !w || !h || w > 2048 || h > 2048) return null;
  const lines = hdr + 20;
  const idx = new Int16Array(w * h).fill(-1);
  const rle = lines + h * 4;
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

// Smooth out dithering (No Remorse mixes colours in checkerboard patterns,
// which the AI turns into clay or grain): each opaque pixel is averaged with
// its opaque neighbours whose colour is within `dedither` (sum of RGB
// differences), so dither patterns melt but real edges stay sharp.
function deditherRGBA(rgba, known, w, h) {
  for (let pass = 0; pass < dedPasses; pass++) {
    const src = Buffer.from(rgba);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!known[i]) continue;
      const r0 = src[i * 4], g0 = src[i * 4 + 1], b0 = src[i * 4 + 2];
      let r = r0 * 2, g = g0 * 2, b = b0 * 2, n = 2;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (!known[j]) continue;
        const rj = src[j * 4], gj = src[j * 4 + 1], bj = src[j * 4 + 2];
        if (Math.abs(rj - r0) + Math.abs(gj - g0) + Math.abs(bj - b0) > dedither) continue;
        const wgt = dx && dy ? 1 : 2;
        r += rj * wgt; g += gj * wgt; b += bj * wgt; n += wgt;
      }
      rgba[i * 4] = Math.round(r / n); rgba[i * 4 + 1] = Math.round(g / n); rgba[i * 4 + 2] = Math.round(b / n);
    }
  }
}

// RGBA with colours bled outward into transparent pixels.
function toBledRGBA({ w, h, idx }, passes = 6) {
  const rgba = Buffer.alloc(w * h * 4);
  const known = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (idx[i] < 0) continue;
    const c = idx[i] * 3;
    rgba[i * 4] = pal[c]; rgba[i * 4 + 1] = pal[c + 1]; rgba[i * 4 + 2] = pal[c + 2]; rgba[i * 4 + 3] = 255;
    known[i] = 1;
  }
  if (dedither) deditherRGBA(rgba, known, w, h);
  for (let pass = 0; pass < passes; pass++) {
    const add = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (known[i]) continue;
      let r = 0, g = 0, b = 0, n = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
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
      rgba[i * 4] = r; rgba[i * 4 + 1] = g; rgba[i * 4 + 2] = b; known[i] = 1;
    }
  }
  return rgba;
}

// 4x AI output -> exactly 2x, alpha-weighted area average, alpha cleaned.
function downscaleToHD(up, w, h, mask, ox = 0, oy = 0, hardEdge = false) {
  const W = w * 2, H = h * 2;
  const out = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < 2; sy++) for (let sx = 0; sx < 2; sx++) {
      const i = ((oy + y * 2 + sy) * up.w + (ox + x * 2 + sx)) * 4;
      const pa = up.rgba[i + 3];
      r += up.rgba[i] * pa; g += up.rgba[i + 1] * pa; b += up.rgba[i + 2] * pa; a += pa;
    }
    const o = (y * W + x) * 4;
    // Pixels far from any opaque original pixel are forced transparent;
    // inside the original shape they're forced opaque.
    const cx = x >> 1, cy = y >> 1;
    const inside = mask[cy * w + cx];
    let near = inside;
    if (!near) for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1 && !near; dx++) {
      const nx = cx + dx, ny = cy + dy;
      if (nx >= 0 && ny >= 0 && nx < w && ny < h && mask[ny * w + nx]) near = 1;
    }
    let alpha = a / 4;
    // Tiles cut exactly along their own outline, so they don't overlap.
    if (hardEdge) alpha = inside ? 255 : 0;
    else if (!near || alpha < 24) alpha = 0;
    else if (inside && alpha > 160) alpha = 255;
    if (alpha) {
      out[o] = Math.round(r / a); out[o + 1] = Math.round(g / a); out[o + 2] = Math.round(b / a);
      out[o + 3] = Math.round(alpha);
    }
  }
  return out;
}

// --- collect work ---
const count = flx.readUInt32LE(0x54);
const todo = [];
let skippedCycle = 0, done = 0;
for (let s = Math.max(0, shapeFrom); s < Math.min(count, shapeTo + 1); s++) {
  const off = flx.readUInt32LE(0x80 + s * 8), size = flx.readUInt32LE(0x84 + s * 8);
  if (!size) continue;
  const shape = flx.subarray(off, off + size);
  const frames = shape.readUInt16LE(4);
  if (args.includes("--only-context") && !contextShapes.has(s)) continue;
  for (let fi = 0; fi < frames; fi++) {
    const name = `${String(s).padStart(4, "0")}_${String(fi).padStart(4, "0")}.png`;
    if (fs.existsSync(path.join(outDir, name))) { done++; continue; }
    todo.push({ s, fi, name, shape });
  }
}
console.log(`frames to do: ${todo.length} (already done: ${done})`);

const inDir = path.join(workDir, "in"), upDir = path.join(workDir, "up");
const t0 = Date.now();
for (let b = 0; b < todo.length; b += BATCH_FRAMES) {
  const batch = todo.slice(b, b + BATCH_FRAMES);
  fs.rmSync(workDir, { recursive: true, force: true, maxRetries: 20, retryDelay: 500 });
  fs.mkdirSync(inDir, { recursive: true });
  fs.mkdirSync(upDir, { recursive: true });
  // Real-ESRGAN corrupts many small images processed as separate files, so
  // frames are packed (with padding) into atlas sheets, upscaled, and cut out.
  const frames = [];
  for (const job of batch) {
    const fr = decodeFrame(job.shape, job.fi);
    if (!fr) continue;
    let cycles = false;
    // Only the game palette cycles colours 8-14; other palettes (menus) don't.
    if (!args.includes("--no-cycle-skip"))
      for (let i = 0; i < fr.idx.length && !cycles; i++) cycles = fr.idx[i] >= CYCLE_FIRST && fr.idx[i] <= CYCLE_LAST;
    if (cycles) { skippedCycle++; continue; }
    // Floor diamonds (2:1) get their surroundings filled with copies of
    // themselves, laid out as on the game floor, so the AI sees a continuous
    // surface and tile edges match their neighbours.
    const tiled = contextShapes.has(job.s) && fr.w >= 60 && Math.abs(fr.w / fr.h - 2) < 0.2;
    const pad = tiled ? CONTEXT_PAD : PAD;
    // Padded copy so colours bleed into the gap between atlas cells.
    const cw = fr.w + 2 * pad, ch = fr.h + 2 * pad;
    const idx = new Int16Array(cw * ch).fill(-1);
    const put = (ox, oy, onlyEmpty) => {
      for (let y = 0; y < fr.h; y++) for (let x = 0; x < fr.w; x++) {
        const v = fr.idx[y * fr.w + x];
        if (v < 0) continue;
        const cx = x + pad + ox, cy = y + pad + oy;
        if (cx < 0 || cy < 0 || cx >= cw || cy >= ch) continue;
        const o = cy * cw + cx;
        if (!onlyEmpty || idx[o] < 0) idx[o] = v;
      }
    };
    put(0, 0, false);
    if (tiled) {
      const H = fr.h, W = 2 * H;
      for (const [dx, dy] of [[W / 2, H / 2], [-W / 2, H / 2], [W / 2, -H / 2], [-W / 2, -H / 2], [W, 0], [-W, 0], [0, H], [0, -H]])
        put(Math.round(dx), Math.round(dy), true);
    }
    const mask = new Uint8Array(fr.w * fr.h);
    for (let i = 0; i < mask.length; i++) mask[i] = fr.idx[i] >= 0 ? 1 : 0;
    frames.push({ name: job.name, w: fr.w, h: fr.h, cw, ch, pad, tiled, cell: toBledRGBA({ w: cw, h: ch, idx }, pad), mask });
  }
  // Shelf packing into sheets.
  frames.sort((a, b) => b.ch - a.ch);
  const sheets = [];
  let sheet = null, sx = 0, sy = 0, rowH = 0;
  for (const f of frames) {
    const sheetW = Math.max(ATLAS_SIZE, f.cw);
    if (!sheet || sx + f.cw > sheet.w) { sx = 0; sy += rowH; rowH = 0; }
    if (!sheet || sy + f.ch > ATLAS_SIZE || f.cw > sheet.w) {
      sheet = { w: sheetW, h: 0, items: [] };
      sheets.push(sheet);
      sx = 0; sy = 0; rowH = 0;
    }
    sheet.items.push({ f, x: sx, y: sy });
    sheet.h = Math.max(sheet.h, sy + f.ch);
    sx += f.cw;
    rowH = Math.max(rowH, f.ch);
  }
  fs.writeFileSync(path.join(workDir, "layout.json"), JSON.stringify(sheets.map((sh) => ({
    w: sh.w, h: sh.h, items: sh.items.map(({ f, x, y }) => ({ name: f.name, x, y, w: f.w, h: f.h })) }))));
  sheets.forEach((sh, k) => {
    const buf = Buffer.alloc(sh.w * sh.h * 4);
    for (const { f, x, y } of sh.items)
      for (let row = 0; row < f.ch; row++) f.cell.copy(buf, ((y + row) * sh.w + x) * 4, row * f.cw * 4, (row + 1) * f.cw * 4);
    fs.writeFileSync(path.join(inDir, `sheet${String(k).padStart(3, "0")}.png`), png.encode(sh.w, sh.h, buf));
  });
  if (sheets.length) {
    sheets.forEach((sh, k) => {
      const sheetName = `sheet${String(k).padStart(3, "0")}.png`;
      const upPath = path.join(upDir, sheetName);
      // One sheet per run with a timeout: the upscaler occasionally hangs.
      for (let attempt = 0; attempt < 2 && !fs.existsSync(upPath); attempt++) {
        try {
          if (scaler === "xbr") {
            // xBR pixel-art scaler: smooths blocky lettering better than AI models.
            execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", path.join(inDir, sheetName),
              "-vf", "format=rgb32,xbr=n=4", "-pix_fmt", "rgba", upPath], { stdio: "ignore", timeout: 120000 });
          } else {
            execFileSync(esrgan, ["-i", path.join(inDir, sheetName), "-o", upPath, "-n", model, "-s", "4", "-f", "png",
              ...(modelsDir ? ["-m", modelsDir] : [])],
              { stdio: "ignore", timeout: 120000 });
          }
        } catch (e) {
          console.log(`  upscaler failed on sheet ${k} (attempt ${attempt + 1}): ${e.code || e.signal || e.message}`);
          fs.rmSync(upPath, { force: true });
        }
      }
      if (!fs.existsSync(upPath)) { console.log(`  skipping sheet ${k}; its frames keep the original art`); return; }
      const up = png.readFile(upPath);
      if (up.w !== sh.w * 4 || up.h !== sh.h * 4) { console.log(`  bad size for sheet ${k}`); return; }
      for (const { f, x, y } of sh.items)
        fs.writeFileSync(path.join(outDir, f.name),
          png.encode(f.w * 2, f.h * 2, downscaleToHD(up, f.w, f.h, f.mask, (x + f.pad) * 4, (y + f.pad) * 4, f.tiled)));
    });
  }
  const finished = Math.min(b + BATCH_FRAMES, todo.length);
  const mins = (Date.now() - t0) / 60000;
  console.log(`[${finished}/${todo.length}] ${mins.toFixed(1)} min, ~${((mins / finished) * (todo.length - finished)).toFixed(0)} min left`);
}
if (!args.includes("--keep")) fs.rmSync(workDir, { recursive: true, force: true, maxRetries: 20, retryDelay: 500 });
console.log(`done. skipped (colour cycling): ${skippedCycle}`);
