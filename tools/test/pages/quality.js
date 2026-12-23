// Change the graphics level back and forth with the real buttons, starting from Low, on both tracks and in the middle of a stage.
// Checks that every level draws without errors and gets the trees, shadows and resolution its settings ask for,
// and that nothing of Overkill stays behind or piles up in memory.
const g = await boot({ track: args.track ?? 0, cond: args.cond ?? 1, quality: 0 }),
  $ = (id) => document.getElementById(id),
  G = g.gfx,
  gl = G.r.getContext();
const near = () => g.world.near,
  dot = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
dot.canvas.width = 64;
dot.canvas.height = 36;
const draw = async (level, where) => {
  g.opt.quality !== level && $('q-' + level).click();
  await g.work;
  for (let i = 0; i < 100 && level > 0 && !near(); i++) await wait(100);
  await g.work;
  await wait(30);
  G.cut = true;
  for (let i = 0; i < 5; i++) g.tick(1 / 60);
  const Q = LookLib.level(level),
    say = (t) => fail(`${where}, level ${level}: ${t}`);
  if ($('q-' + level).getAttribute('aria-pressed') !== 'true') await say('the button is not marked');
  if (G.sun.length !== (Q.shd > 517 ? 4 : 3)) await say(G.sun.length + ' sun shadows');
  if (level > 0 && !near()) await say('no 3D trees');
  const mid = near() ? near().reduce((s, n) => s + (n.mid ? n.mid.g[0].instanceCount : 0), 0) : 0;
  if (Q.mid > 0 !== mid > 0) await say(mid + ' trees in the second ring');
  const e = gl.getError();
  if (e) await say('WebGL error ' + e);
  dot.drawImage(G.r.domElement, 0, 0, 64, 36);
  const p = dot.getImageData(0, 0, 64, 36).data;
  let sum = 0,
    dark = 0;
  for (let i = 0; i < p.length; i += 4) (sum += p[i + 1]), (dark += p[i] + p[i + 1] + p[i + 2] === 0);
  if (sum / 2304 < 25 || dark > 4) await say(`the picture is broken: mean ${(sum / 2304).toFixed(0)}, ${dark} black points`);
  // a slow computer lowers the resolution, except on Overkill
  const scale = G.scale;
  g.an = 100;
  g.tried = null;
  g.ft = 40;
  g.adapt(0.04);
  if (G.scale < scale !== !!Q.hold) await say(`resolution went from ${scale} to ${G.scale}`);
  g.resize();
  if (G.scale !== Q.res / 100) await say('the resolution did not come back');
  const m = G.r.info.memory;
  return [m.textures, m.geometries];
};
const rounds = async (where) => {
  const seen = [];
  for (let r = 0; r < 3; r++) {
    const a = await draw(4, where),
      b = await draw(3, where);
    seen.push([...a, ...b]);
  }
  console.log(`${g.T.name}, ${where}: textures and geometries on Overkill and Ultra: ${seen.map((s) => s.join(' ')).join(' | ')}`);
  seen[2].forEach((n, i) => n > seen[1][i] * 1.25 + 2 && fail(`${where}: memory grows from ${seen[1][i]} to ${n}`));
};
await draw(0, 'menu');
await rounds('menu');
await draw(4, 'menu');
await g.startStage();
g.cd = 0.01;
for (let i = 0; i < 30; i++) g.tick(1 / 60);
await rounds('stage');
for (const l of [2, 1, 0]) await draw(l, 'stage');
