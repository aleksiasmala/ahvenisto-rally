// Pack the pictures from birch.page.js: fill the colour under transparent pixels so mipmaps get no dark edges, save as webp.
const sharp = require('sharp'),
  fs = require('fs');
const { game, work } = require('../lib/paths.js');
const G = game('tex/');
const job = async (f, o, q, alpha) => {
  const { data, info } = await sharp(work('birch', f + '.png'))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const W = info.width,
    H = info.height,
    n = W * H;
  let lv = [{ w: W, h: H, d: Float32Array.from({ length: n * 4 }, (_, i) => (i % 4 === 3 ? data[i] / 255 : (data[i] * data[i | 3]) / 255)) }];
  while (lv.at(-1).w > 4) {
    const a = lv.at(-1),
      w = a.w >> 1,
      h = a.h >> 1,
      d = new Float32Array(w * h * 4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        for (let c = 0; c < 4; c++)
          d[(y * w + x) * 4 + c] =
            a.d[(y * 2 * a.w + x * 2) * 4 + c] +
            a.d[(y * 2 * a.w + x * 2 + 1) * 4 + c] +
            a.d[((y * 2 + 1) * a.w + x * 2) * 4 + c] +
            a.d[((y * 2 + 1) * a.w + x * 2 + 1) * 4 + c];
    lv.push({ w, h, d });
  }
  const out = Buffer.alloc(n * (alpha ? 4 : 3));
  const k = alpha ? 4 : 3;
  for (let i = 0; i < n; i++) {
    const x = i % W,
      y = (i / W) | 0;
    let done = false;
    for (let l = 0; l < lv.length && !done; l++) {
      const a = lv[l],
        j = ((y >> l) * a.w + (x >> l)) * 4;
      if (a.d[j + 3] > (l ? 0.08 : 0.6)) {
        for (let c = 0; c < 3; c++) out[i * k + c] = Math.min(255, a.d[j + c] / a.d[j + 3]);
        done = true;
      }
    }
    if (alpha) out[i * k + 3] = data[i * 4 + 3];
  }
  let s = sharp(out, { raw: { width: W, height: H, channels: k } });
  await s.webp({ quality: q, alphaQuality: 88, effort: 5, smartSubsample: true }).toFile(G + o + '.webp');
  console.log(o, W, H, ((fs.statSync(G + o + '.webp').size / 1e3) | 0) + ' kB');
};
(async () => {
  await Promise.all([
    job('bir_c', 'bir_c', 80, 1),
    job('bir_w', 'bir_w', 78, 1),
    ...['birA', 'birB'].flatMap((b) => [
      job(b + '_a', b + '_a', 80, 1),
      job(b + '_n', b + '_n', 76, 0),
      job(b + '_wa', b + '_wa', 78, 1),
      job(b + '_wn', b + '_wn', 74, 0),
    ]),
  ]);
  const j = JSON.parse(fs.readFileSync(work('birch/birch.json')));
  fs.writeFileSync(game('data/birch.json'), JSON.stringify(j));
  console.log('json', fs.statSync(game('data/birch.json')).size);
})();
