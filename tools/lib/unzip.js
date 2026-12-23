// Minimal zip reader for the map sheets: unzip(file, dir, wanted) writes the entries whose name passes wanted().
const fs = require('fs'),
  path = require('path'),
  zlib = require('zlib');
module.exports = (file, dir, wanted = () => true) => {
  const b = fs.readFileSync(file);
  let e = b.length - 22;
  while (e >= 0 && b.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error(file + ' is not a zip file');
  fs.mkdirSync(dir, { recursive: true });
  const names = [];
  for (let i = 0, p = b.readUInt32LE(e + 16), n = b.readUInt16LE(e + 10); i < n; i++) {
    const method = b.readUInt16LE(p + 10),
      size = b.readUInt32LE(p + 20),
      nameLen = b.readUInt16LE(p + 28),
      skip = b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32),
      at = b.readUInt32LE(p + 42);
    // only the bare file name is used, so an entry can never land outside dir
    const name = path.basename(b.toString('utf8', p + 46, p + 46 + nameLen));
    p += 46 + nameLen + skip;
    if (!name || !size || !wanted(name)) continue;
    const start = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28),
      raw = b.subarray(start, start + size);
    fs.writeFileSync(path.join(dir, name), method === 8 ? zlib.inflateRawSync(raw) : raw);
    names.push(name);
  }
  return names;
};
