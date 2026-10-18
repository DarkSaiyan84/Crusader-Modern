// Extract the audio track of a Crusader AVI as WAV by walking the 'movi' chunks
// directly (ffmpeg is confused by some broken chunk headers in these files).
//   node avi_audio.js <in.avi> <out.wav>      (out "-" = just report)
const fs = require("fs");
const [inPath, outPath] = process.argv.slice(2);
const b = fs.readFileSync(inPath);
const fourcc = (o) => b.toString("latin1", o, o + 4);

// Audio format from the 'strf' of the 'auds' stream.
let rate = 22050, channels = 1, bits = 8, audioStream = -1;
{
  let o = 12, idx = 0;
  // hdrl LIST
  const scan = (start, end) => {
    let p = start;
    while (p + 8 <= end) {
      const id = fourcc(p), size = b.readUInt32LE(p + 4);
      if (id === "LIST") { scan(p + 12, p + 8 + size); }
      else if (id === "strh") { if (b.toString("latin1", p + 8, p + 12) === "auds") audioStream = idx; idx++; }
      else if (id === "strf" && idx - 1 === audioStream && audioStream >= 0 && size >= 16) {
        channels = b.readUInt16LE(p + 10); rate = b.readUInt32LE(p + 12); bits = b.readUInt16LE(p + 22);
      }
      p += 8 + size + (size & 1);
    }
  };
  const hdrlSize = b.readUInt32LE(o + 4);
  scan(o + 12, o + 8 + hdrlSize);
}
const tag = String(audioStream).padStart(2, "0") + "wb";

// Find 'movi' and walk its chunks; on a broken size, resync to the next valid chunk id.
let movi = b.indexOf("movi", 0, "latin1");
let p = movi + 4;
const parts = [];
let bad = 0, frames = 0;
const valid = (o) => /^[0-9]{2}(wb|dc|db|pc)$/.test(fourcc(o)) || fourcc(o) === "LIST" || fourcc(o) === "JUNK" || fourcc(o) === "idx1";
while (p + 8 <= b.length) {
  const id = fourcc(p), size = b.readUInt32LE(p + 4);
  if (id === "idx1") break;
  if (!valid(p) || p + 8 + size > b.length) {
    // resync: search forward for the next plausible chunk header
    bad++;
    let q = p + 1;
    while (q + 8 <= b.length && !(valid(q) && q + 8 + b.readUInt32LE(q + 4) <= b.length)) q++;
    p = q;
    continue;
  }
  if (id === "LIST") { p += 12; continue; }
  if (id === tag) parts.push(b.subarray(p + 8, p + 8 + size));
  if (/dc$|db$/.test(id)) frames++;
  p += 8 + size + (size & 1);
}
const data = Buffer.concat(parts);
const secs = data.length / (rate * channels * bits / 8);
console.log(`${inPath}: audio ${rate}Hz ${channels}ch ${bits}bit, ${secs.toFixed(2)}s, video chunks ${frames}, resyncs ${bad}`);
if (outPath && outPath !== "-") {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0, "latin1"); h.writeUInt32LE(36 + data.length, 4); h.write("WAVEfmt ", 8, "latin1");
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(channels, 22); h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * channels * bits / 8, 28); h.writeUInt16LE(channels * bits / 8, 32); h.writeUInt16LE(bits, 34);
  h.write("data", 36, "latin1"); h.writeUInt32LE(data.length, 40);
  fs.writeFileSync(outPath, Buffer.concat([h, data]));
}
