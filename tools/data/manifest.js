// List the texture sizes in data/manifest.json, which the loading bar uses. Run after any change in tex/.
const fs = require('fs'),
  { game } = require('../lib/paths.js');
const file = game('data/manifest.json'),
  m = JSON.parse(fs.readFileSync(file));
m.files = {};
for (const f of fs.readdirSync(game('tex')).sort()) if (!f.startsWith('tile_')) m.files['tex/' + f] = fs.statSync(game('tex', f)).size;
fs.writeFileSync(file, JSON.stringify(m));
const sizes = Object.values(m.files);
console.log(sizes.length, 'textures', (sizes.reduce((a, b) => a + b) / 1e6).toFixed(1), 'MB');
