// Build one HD sprite set taking each shape from the set chosen for its group.
//   node mix_by_category.js <categories.json> <out> actor=<dir> floor=<dir> structure=<dir> item=<dir> [default=<dir>]
// A frame missing from the chosen set falls back to the default set.
const fs = require("fs");
const path = require("path");
const [catFile, out, ...pairs] = process.argv.slice(2);
const cats = JSON.parse(fs.readFileSync(catFile, "utf8"));
const src = Object.fromEntries(pairs.map((p) => p.split("=")));
const def = src.default || src.structure;
fs.mkdirSync(out, { recursive: true });
const counts = {};
for (const f of fs.readdirSync(def)) {
  if (!f.endsWith(".png")) continue;
  const shape = Number(f.slice(0, 4));
  const c = cats[shape] || "item";
  let from = path.join(src[c] || def, f);
  if (!fs.existsSync(from)) from = path.join(def, f);
  fs.copyFileSync(from, path.join(out, f));
  counts[c] = (counts[c] || 0) + 1;
}
console.log(counts);
