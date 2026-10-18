// Convert one or more ESRGAN (RRDBNet, old "model.N" layout) .pth files into a
// single ncnn model for realesrgan-ncnn-vulkan. With several files the networks
// are chained in order (e.g. a 1x de-dither model, then a 4x upscaler), so one
// pass of the upscaler runs them all.
//   node rrdb_ncnn.js <out-name> <a.pth> [b.pth ...]
// Writes <out-name>.param and <out-name>.bin (fp16 weights).
const fs = require("fs");
const { loadPth, floatToHalf } = require("./pth_reader");

const [outName, ...pths] = process.argv.slice(2);
const layers = []; // { type, name, ins, outs, params, conv?: {w, b} }
let uid = 0;
const blob = () => `b${uid++}`;

function conv(m, key, input, lrelu) {
  const w = m.tensor(`${key}.weight`), b = m.tensor(`${key}.bias`);
  const out = blob();
  const [oc, ic, kh, kw] = w.shape;
  if (kh !== 3 || kw !== 3) throw new Error(`${key}: only 3x3 convolutions supported`);
  let params = `0=${oc} 1=3 4=1 5=1 6=${oc * ic * 9}`;
  if (lrelu) params += " 9=2 -23310=1,2.000000e-01";
  layers.push({ type: "Convolution", ins: [input], outs: [out], params, conv: { w, b } });
  return out;
}
const concat = (ins) => { const o = blob(); layers.push({ type: "Concat", ins, outs: [o], params: "" }); return o; };
// a * 0.2 + b
const scaledAdd = (a, b) => { const o = blob(); layers.push({ type: "Eltwise", ins: [a, b], outs: [o], params: "0=1 -23301=2,2.000000e-01,1.000000e+00" }); return o; };
const add = (a, b) => { const o = blob(); layers.push({ type: "BinaryOp", ins: [a, b], outs: [o], params: "" }); return o; };
const up2 = (a) => { const o = blob(); layers.push({ type: "Interp", ins: [a], outs: [o], params: "0=1 1=2.000000e+00 2=2.000000e+00" }); return o; };

let x = "data";
let totalScale = 1;
for (const p of pths) {
  // "bicubic4": plain smooth 4x enlargement (no AI), e.g. after a 1x de-dither model.
  if (p === "bicubic4") {
    const o = blob();
    layers.push({ type: "Interp", ins: [x], outs: [o], params: "0=3 1=4.000000e+00 2=4.000000e+00" });
    x = o;
    totalScale *= 4;
    continue;
  }
  const m = loadPth(p);
  if (!m.has("model.0.weight")) throw new Error(`${p}: not an old-layout ESRGAN model`);
  const nb = new Set(m.keys.map((k) => (k.match(/^model\.1\.sub\.(\d+)\.RDB/) || [])[1]).filter(Boolean)).size;
  const tail = [...new Set(m.keys.map((k) => (k.match(/^model\.(\d+)\.weight$/) || [])[1]).filter(Boolean).map(Number))]
    .filter((n) => n >= 2).sort((a, b) => a - b); // upconvs..., hr conv, last conv
  const ups = tail.length - 2;
  totalScale *= 2 ** ups;
  console.log(`${p}: ${nb} blocks, ${2 ** ups}x`);

  const fea = conv(m, "model.0", x, false);
  let t = fea;
  for (let i = 0; i < nb; i++) {
    const rrdbIn = t;
    let r = t;
    for (let k = 1; k <= 3; k++) {
      const pre = `model.1.sub.${i}.RDB${k}`;
      const feats = [r];
      for (let c = 1; c <= 4; c++) feats.push(conv(m, `${pre}.conv${c}.0`, feats.length === 1 ? r : concat([...feats]), true));
      const x5 = conv(m, `${pre}.conv5.0`, concat([...feats]), false);
      r = scaledAdd(x5, r);
    }
    t = scaledAdd(r, rrdbIn);
  }
  t = conv(m, `model.1.sub.${nb}`, t, false);
  t = add(fea, t);
  for (let u = 0; u < ups; u++) t = conv(m, `model.${tail[u]}`, up2(t), true);
  t = conv(m, `model.${tail[ups]}`, t, true);
  x = conv(m, `model.${tail[ups + 1]}`, t, false);
}
layers[layers.length - 1].outs = ["output"];

// Insert Split layers for blobs used more than once (ncnn needs them).
const uses = new Map();
for (const l of layers) for (const i of l.ins) uses.set(i, (uses.get(i) || 0) + 1);
const final = [{ type: "Input", ins: [], outs: ["data"], params: "" }];
const remap = new Map(); // blob -> list of split names still to hand out
const takeName = (bname) => { const q = remap.get(bname); return q ? q.shift() : bname; };
const addSplit = (bname) => {
  const n = uses.get(bname) || 0;
  if (n < 2) return;
  const outs = Array.from({ length: n }, (_, k) => `${bname}_s${k}`);
  final.push({ type: "Split", ins: [bname], outs, params: "" });
  remap.set(bname, [...outs]);
};
addSplit("data");
for (const l of layers) {
  l.ins = l.ins.map(takeName);
  final.push(l);
  for (const o of l.outs) addSplit(o);
}

const blobs = new Set();
for (const l of final) for (const o of l.outs) blobs.add(o);
let text = `7767517\n${final.length} ${blobs.size}\n`;
final.forEach((l, i) => {
  text += `${l.type} ${l.type}_${i} ${l.ins.length} ${l.outs.length} ${[...l.ins, ...l.outs].join(" ")}${l.params ? " " + l.params : ""}\n`;
});
fs.writeFileSync(`${outName}.param`, text);

const parts = [];
for (const l of final) {
  if (!l.conv) continue;
  const { w, b } = l.conv;
  const tag = Buffer.alloc(4); tag.writeUInt32LE(0x01306b47, 0);
  const wb = Buffer.alloc(w.data.length * 2);
  for (let i = 0; i < w.data.length; i++) wb.writeUInt16LE(floatToHalf(w.data[i]), i * 2);
  const bb = Buffer.alloc(b.data.length * 4);
  for (let i = 0; i < b.data.length; i++) bb.writeFloatLE(b.data[i], i * 4);
  parts.push(tag, wb, bb);
}
fs.writeFileSync(`${outName}.bin`, Buffer.concat(parts));
console.log(`wrote ${outName}.param/.bin: ${final.length} layers, total scale ${totalScale}x`);
