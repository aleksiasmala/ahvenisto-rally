// Cut a menu picture from a screenshot. usage: node data/tile.js <picture> <name> [left top width], as fractions of the picture
// example: node data/tile.js work/shots/shot_at2440c3.jpg pin_tarmac 0.1 0.2 0.8
const sharp = require('sharp'),
  { game } = require('../lib/paths.js');
const [src, name, left = 0, top = 0, width = 1] = process.argv.slice(2);
if (!name) {
  console.error('usage: node data/tile.js <picture> <name> [left top width]');
  process.exit(1);
}
(async () => {
  const m = await sharp(src).metadata();
  const w = Math.floor(m.width * width),
    h = Math.min(m.height, Math.round((w * 370) / 800));
  const box = { left: Math.min(m.width - w, Math.round(m.width * left)), top: Math.min(m.height - h, Math.round(m.height * top)), width: w, height: h };
  const to = game('tex', `tile_${name}.webp`);
  const i = await sharp(src).extract(box).resize(800, 370).sharpen(0.6).webp({ quality: 76 }).toFile(to);
  console.log(to, i.size, 'bytes');
})();
