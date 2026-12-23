// Print the small track outlines that the menu buttons draw (`d` in TRACKS, js/game.js).
const { game } = require('../lib/paths.js');
const W = 64,
  H = 48;
for (const name of ['track', 'pinsio']) {
  const d = require(game('data', name + '.json'));
  const x0 = Math.min(...d.x),
    x1 = Math.max(...d.x),
    z0 = Math.min(...d.z),
    z1 = Math.max(...d.z);
  const s = Math.min((W - 6) / (x1 - x0), (H - 6) / (z1 - z0)),
    ox = (W - (x1 - x0) * s) / 2,
    oz = (H - (z1 - z0) * s) / 2;
  let p = '';
  for (let i = 0; i < d.N; i += Math.round(d.N / 110)) p += (i ? 'L' : 'M') + (ox + (d.x[i] - x0) * s).toFixed(1) + ' ' + (oz + (d.z[i] - z0) * s).toFixed(1);
  console.log(name + '\n' + p + 'Z\n');
}
