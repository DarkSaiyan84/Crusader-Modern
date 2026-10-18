// Minimal ISO 9660 extractor: node extract_iso.js <image> <outDir>
const fs = require('fs');
const path = require('path');
const [img, out] = process.argv.slice(2);
const fd = fs.openSync(img, 'r');
const SEC = 2048;
function read(lba, len) {
  const b = Buffer.alloc(len);
  fs.readSync(fd, b, 0, len, lba * SEC);
  return b;
}
const pvd = read(16, SEC);
if (pvd.toString('ascii', 1, 6) !== 'CD001') throw new Error('not ISO9660');
const root = pvd.subarray(156, 156 + 34);
let files = 0;
function walk(lba, size, dir) {
  fs.mkdirSync(dir, { recursive: true });
  const data = read(lba, size);
  let off = 0;
  while (off < size) {
    const len = data[off];
    if (len === 0) { off = (Math.floor(off / SEC) + 1) * SEC; continue; }
    const rec = data.subarray(off, off + len);
    off += len;
    const elba = rec.readUInt32LE(2), esize = rec.readUInt32LE(10), flags = rec[25];
    const nlen = rec[32];
    const raw = rec.toString('latin1', 33, 33 + nlen);
    if (nlen === 1 && (raw === '\0' || raw === '\x01')) continue;
    const name = raw.replace(/;\d+$/, '').replace(/\.$/, '');
    const p = path.join(dir, name);
    if (flags & 2) walk(elba, esize, p);
    else {
      const w = fs.openSync(p, 'w');
      let done = 0;
      while (done < esize) {
        const n = Math.min(8 << 20, esize - done);
        const b = Buffer.alloc(n);
        fs.readSync(fd, b, 0, n, elba * SEC + done);
        fs.writeSync(w, b);
        done += n;
      }
      fs.closeSync(w);
      files++;
    }
  }
}
walk(root.readUInt32LE(2), root.readUInt32LE(10), out);
console.log('extracted', files, 'files');
