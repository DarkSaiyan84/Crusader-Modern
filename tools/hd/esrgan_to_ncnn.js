// Convert an ESRGAN (RRDBNet 64nf/23nb, 4x) PyTorch .pth into ncnn weights for
// realesrgan-ncnn-vulkan, reusing Real-ESRGAN x4plus's .param (same network).
//   node esrgan_to_ncnn.js <model.pth> <template.param> <out-name>
// Writes <out-name>.param and <out-name>.bin.
//
// The .pth is read as data only: a small pickle reader that understands the
// opcodes torch uses and records "calls" as plain objects; nothing in the file
// is executed. Handles the legacy (pre-1.6) format and the zip format.
const fs = require("fs");
const zlib = require("zlib");
const [pthPath, templateParam, outName] = process.argv.slice(2);
const buf = fs.readFileSync(pthPath);

// ---------- minimal pickle reader ----------
function unpickle(b, pos, persistentLoad) {
  const stack = [], marks = [], memo = new Map();
  const popMark = () => { const m = marks.pop(); return stack.splice(m); };
  for (;;) {
    const op = b[pos++];
    switch (op) {
      case 0x80: pos++; break;                                   // PROTO
      case 0x95: pos += 8; break;                                // FRAME
      case 0x2e: return { value: stack.pop(), pos };             // STOP
      case 0x28: marks.push(stack.length); break;                // MARK
      case 0x4e: stack.push(null); break;                        // NONE
      case 0x88: stack.push(true); break;                        // NEWTRUE
      case 0x89: stack.push(false); break;                       // NEWFALSE
      case 0x4b: stack.push(b[pos++]); break;                    // BININT1
      case 0x4d: stack.push(b.readUInt16LE(pos)); pos += 2; break; // BININT2
      case 0x4a: stack.push(b.readInt32LE(pos)); pos += 4; break;  // BININT
      case 0x8a: {                                               // LONG1
        const n = b[pos++]; let v = 0n;
        for (let i = n - 1; i >= 0; i--) v = (v << 8n) | BigInt(b[pos + i]);
        if (n && (b[pos + n - 1] & 0x80)) v -= 1n << BigInt(8 * n);
        pos += n; stack.push(Number(v)); break;
      }
      case 0x47: stack.push(b.readDoubleBE(pos)); pos += 8; break; // BINFLOAT
      case 0x58: { const n = b.readUInt32LE(pos); pos += 4; stack.push(b.toString("utf8", pos, pos + n)); pos += n; break; } // BINUNICODE
      case 0x8c: { const n = b[pos++]; stack.push(b.toString("utf8", pos, pos + n)); pos += n; break; } // SHORT_BINUNICODE
      case 0x55: { const n = b[pos++]; stack.push(b.toString("latin1", pos, pos + n)); pos += n; break; } // SHORT_BINSTRING
      case 0x54: { const n = b.readUInt32LE(pos); pos += 4; stack.push(b.toString("latin1", pos, pos + n)); pos += n; break; } // BINSTRING
      case 0x43: { const n = b[pos++]; stack.push(b.subarray(pos, pos + n)); pos += n; break; } // SHORT_BINBYTES
      case 0x42: { const n = b.readUInt32LE(pos); pos += 4; stack.push(b.subarray(pos, pos + n)); pos += n; break; } // BINBYTES
      case 0x7d: stack.push(new Map()); break;                   // EMPTY_DICT
      case 0x5d: stack.push([]); break;                          // EMPTY_LIST
      case 0x29: stack.push([]); break;                          // EMPTY_TUPLE
      case 0x74: stack.push(popMark()); break;                   // TUPLE
      case 0x85: stack.push([stack.pop()]); break;               // TUPLE1
      case 0x86: { const b2 = stack.pop(), a = stack.pop(); stack.push([a, b2]); break; } // TUPLE2
      case 0x87: { const c = stack.pop(), b2 = stack.pop(), a = stack.pop(); stack.push([a, b2, c]); break; } // TUPLE3
      case 0x6c: stack.push(popMark()); break;                   // LIST
      case 0x61: { const v = stack.pop(); stack[stack.length - 1].push(v); break; } // APPEND
      case 0x65: { const items = popMark(); stack[stack.length - 1].push(...items); break; } // APPENDS
      case 0x73: { const v = stack.pop(), k = stack.pop(); setItem(stack[stack.length - 1], k, v); break; } // SETITEM
      case 0x75: { const items = popMark(); const d = stack[stack.length - 1]; for (let i = 0; i < items.length; i += 2) setItem(d, items[i], items[i + 1]); break; } // SETITEMS
      case 0x71: memo.set(b[pos++], stack[stack.length - 1]); break;              // BINPUT
      case 0x72: memo.set(b.readUInt32LE(pos), stack[stack.length - 1]); pos += 4; break; // LONG_BINPUT
      case 0x94: memo.set(memo.size, stack[stack.length - 1]); break;             // MEMOIZE
      case 0x68: stack.push(memo.get(b[pos++])); break;                           // BINGET
      case 0x6a: stack.push(memo.get(b.readUInt32LE(pos))); pos += 4; break;      // LONG_BINGET
      case 0x63: {                                                // GLOBAL "module\nname\n"
        const e1 = b.indexOf(0x0a, pos), mod = b.toString("latin1", pos, e1);
        const e2 = b.indexOf(0x0a, e1 + 1), name = b.toString("latin1", e1 + 1, e2);
        pos = e2 + 1; stack.push({ global: `${mod}.${name}` }); break;
      }
      case 0x93: { const name = stack.pop(), mod = stack.pop(); stack.push({ global: `${mod}.${name}` }); break; } // STACK_GLOBAL
      case 0x52: {                                                // REDUCE: record, don't call
        const args = stack.pop(), fn = stack.pop();
        stack.push(fn.global === "collections.OrderedDict" ? new Map() : { call: fn.global, args });
        break;
      }
      case 0x81: { const args = stack.pop(), cls = stack.pop(); stack.push({ call: cls.global, args }); break; } // NEWOBJ
      case 0x62: { const state = stack.pop(); const o = stack[stack.length - 1]; if (o && typeof o === "object" && !(o instanceof Map)) o.state = state; break; } // BUILD
      case 0x51: stack.push(persistentLoad(stack.pop())); break; // BINPERSID
      default: throw new Error(`unsupported pickle opcode 0x${op.toString(16)} at ${pos - 1}`);
    }
  }
}
function setItem(d, k, v) { if (d instanceof Map) d.set(k, v); else d[k] = v; }

// ---------- load tensors ----------
const ELEM = { FloatStorage: 4, HalfStorage: 2, DoubleStorage: 8 };
const storages = new Map(); // key -> { type, data }
let stateDict;

if (buf.readUInt32LE(0) === 0x04034b50) {
  // zip format: archive/data.pkl + archive/data/<key>
  const files = readZip(buf);
  const pkl = [...files.keys()].find((f) => f.endsWith("data.pkl"));
  const prefix = pkl.slice(0, -"data.pkl".length);
  const { value } = unpickle(files.get(pkl), 0, (pid) => {
    const [, typ, key] = pid;
    const type = typ.global.split(".").pop();
    if (!storages.has(key)) storages.set(key, { type, data: files.get(`${prefix}data/${key}`) });
    return { storage: key };
  });
  stateDict = value;
} else {
  // legacy: magic, protocol, sys_info, object, storage keys, then storages
  let p = 0;
  p = unpickle(buf, p, () => null).pos; // magic
  p = unpickle(buf, p, () => null).pos; // protocol
  p = unpickle(buf, p, () => null).pos; // sys info
  const types = new Map();
  const obj = unpickle(buf, p, (pid) => {
    const [, typ, key] = pid;
    types.set(key, typ.global.split(".").pop());
    return { storage: key };
  });
  p = obj.pos;
  const keys = unpickle(buf, p, () => null);
  p = keys.pos;
  for (const key of keys.value) {
    const n = Number(buf.readBigInt64LE(p)); p += 8;
    const size = n * ELEM[types.get(key)];
    storages.set(key, { type: types.get(key), data: buf.subarray(p, p + size) });
    p += size;
  }
  stateDict = obj.value;
}
if (!(stateDict instanceof Map)) {
  // some files wrap the weights: {"params_ema": {...}} or {"params": {...}} or {"state_dict": ...}
  for (const k of ["params_ema", "params", "state_dict", "model"]) {
    const v = stateDict && (stateDict instanceof Map ? stateDict.get(k) : stateDict[k]);
    if (v) { stateDict = v; break; }
  }
} else {
  for (const k of ["params_ema", "params", "state_dict"]) if (stateDict.has(k)) { stateDict = stateDict.get(k); break; }
}

function tensor(name) {
  const t = stateDict.get(name);
  if (!t || t.call !== "torch._utils._rebuild_tensor_v2") throw new Error(`missing tensor ${name}`);
  const [st, offset, shape] = t.args;
  const s = storages.get(st.storage);
  const n = shape.reduce((a, c) => a * c, 1);
  const out = new Float32Array(n);
  const es = ELEM[s.type];
  for (let i = 0; i < n; i++) {
    const o = (offset + i) * es;
    out[i] = es === 4 ? s.data.readFloatLE(o) : es === 2 ? halfToFloat(s.data.readUInt16LE(o)) : s.data.readDoubleLE(o);
  }
  return { shape, data: out };
}

// ---------- layer order (matches the x4plus param's 351 convolutions) ----------
const keys = [...stateDict.keys()];
const oldArch = keys.includes("model.0.weight");
const convs = [];
if (oldArch) {
  convs.push("model.0");
  for (let i = 0; i < 23; i++) for (let r = 1; r <= 3; r++) for (let c = 1; c <= 5; c++) convs.push(`model.1.sub.${i}.RDB${r}.conv${c}.0`);
  convs.push("model.1.sub.23", "model.3", "model.6", "model.8", "model.10");
} else {
  convs.push("conv_first");
  for (let i = 0; i < 23; i++) for (let r = 1; r <= 3; r++) for (let c = 1; c <= 5; c++) convs.push(`body.${i}.rdb${r}.conv${c}`);
  convs.push("conv_body", "conv_up1", "conv_up2", "conv_hr", "conv_last");
}
const param = fs.readFileSync(templateParam, "utf8");
const nConv = (param.match(/^Convolution /gm) || []).length;
if (nConv !== convs.length) throw new Error(`template has ${nConv} convolutions, model needs ${convs.length}`);

const parts = [];
for (const c of convs) {
  const w = tensor(`${c}.weight`), bias = tensor(`${c}.bias`);
  const tag = Buffer.alloc(4); tag.writeUInt32LE(0x01306b47, 0); // fp16 weight blob
  const wb = Buffer.alloc(w.data.length * 2);
  for (let i = 0; i < w.data.length; i++) wb.writeUInt16LE(floatToHalf(w.data[i]), i * 2);
  const bb = Buffer.alloc(bias.data.length * 4);
  for (let i = 0; i < bias.data.length; i++) bb.writeFloatLE(bias.data[i], i * 4);
  parts.push(tag, wb, bb);
}
fs.writeFileSync(`${outName}.bin`, Buffer.concat(parts));
fs.copyFileSync(templateParam, `${outName}.param`);
console.log(`converted ${convs.length} layers (${oldArch ? "old" : "new"} ESRGAN keys) -> ${outName}.bin`);

// ---------- helpers ----------
function halfToFloat(h) {
  const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 0x1f, f = h & 0x3ff;
  if (e === 0) return s * f * 2 ** -24;
  if (e === 31) return f ? NaN : s * Infinity;
  return s * (1 + f / 1024) * 2 ** (e - 15);
}
function floatToHalf(v) {
  const f32 = new Float32Array([v]), u = new Uint32Array(f32.buffer)[0];
  const sign = (u >>> 16) & 0x8000;
  let e = ((u >>> 23) & 0xff) - 127 + 15, m = u & 0x7fffff;
  if (e <= 0) { if (e < -10) return sign; m |= 0x800000; const sh = 14 - e; return sign | ((m + (1 << (sh - 1))) >> sh); }
  if (e >= 31) return sign | 0x7c00;
  const r = sign | (e << 10) | (m >> 13);
  return (m & 0x1000) ? r + 1 : r; // round
}
function readZip(b) {
  const files = new Map();
  let eocd = b.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const n = b.readUInt16LE(eocd + 10);
  let p = b.readUInt32LE(eocd + 16);
  for (let i = 0; i < n; i++) {
    const method = b.readUInt16LE(p + 10), csize = b.readUInt32LE(p + 20);
    const nl = b.readUInt16LE(p + 28), xl = b.readUInt16LE(p + 30), cl = b.readUInt16LE(p + 32);
    const lho = b.readUInt32LE(p + 42), name = b.toString("utf8", p + 46, p + 46 + nl);
    const dstart = lho + 30 + b.readUInt16LE(lho + 26) + b.readUInt16LE(lho + 28);
    const raw = b.subarray(dstart, dstart + csize);
    files.set(name, method === 8 ? zlib.inflateRawSync(raw) : raw);
    p += 46 + nl + xl + cl;
  }
  return files;
}
