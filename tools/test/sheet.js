// Put pictures side by side. usage: node test/sheet.js <out.jpg> <columns> <width> <height> <pictures...>
const sharp = require('sharp');
const [out, cols, w, h, ...files] = process.argv.slice(2);
const C = +cols,
  W = +w,
  H = +h,
  GAP = 6;
(async () => {
  const all = await Promise.all(
    files.map(async (f, i) => ({
      input: await sharp(f).resize(W, H, { fit: 'cover' }).toBuffer(),
      left: (i % C) * (W + GAP),
      top: Math.floor(i / C) * (H + GAP),
    })),
  );
  const size = { width: C * (W + GAP), height: Math.ceil(files.length / C) * (H + GAP) };
  await sharp({ create: { ...size, channels: 3, background: '#223' } })
    .composite(all)
    .jpeg({ quality: 85 })
    .toFile(out);
})();
