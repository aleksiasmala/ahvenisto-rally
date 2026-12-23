// Every single setting of the graphics panel, moved with its real slider or buttons in the menu or during a paused stage.
// Checks that each value is taken into use, saved and drawn without errors, and that the panel opens, closes and moves with the keyboard.
// args: track, cond, base (the level to start from), pause, part (0 or 1: only the first or the last groups of settings)
const g = await boot({ track: args.track ?? 0, cond: args.cond ?? 1, quality: args.base ?? 2, fps: 0 }),
  $ = (id) => document.getElementById(id),
  G = g.gfx,
  gl = G.r.getContext(),
  dot = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
dot.canvas.width = 64;
dot.canvas.height = 36;
const key = (code, el = document.activeElement) => {
  el.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }));
  el.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
};
const draw = async (what) => {
  await g.work;
  G.cut = true;
  for (let i = 0; i < 3; i++) g.tick(1 / 60);
  const e = gl.getError();
  if (e) await fail(`${what}: WebGL error ${e}`);
  dot.drawImage(G.r.domElement, 0, 0, 64, 36);
  const p = dot.getImageData(0, 0, 64, 36).data;
  let sum = 0,
    dark = 0;
  for (let i = 0; i < p.length; i += 4) (sum += p[i + 1]), (dark += p[i] + p[i + 1] + p[i + 2] === 0);
  if (sum / 2304 < 12 || dark > 60) await fail(`${what}: the picture is broken: mean ${(sum / 2304).toFixed(0)}, ${dark} black points`);
};
const saved = () => JSON.parse(localStorage.getItem('ahv.opt'));
if (args.pause) {
  await g.startStage();
  g.cd = 0.01;
  g.readInput = () => ({ steer: 0, thr: 1, brk: 0, hb: 0 });
  for (let i = 0; i < 150; i++) g.tick(1 / 60);
  g.togglePause();
}
const door = $(args.pause ? 'p-adv' : 'adv'),
  home = args.pause ? 'pause' : 'menu',
  before = g.time;
door.click();
if (!g.panel.open || document.body.dataset.s !== 'look') await fail('the panel does not open');
if (document.querySelector('#look [data-opt=quality] [aria-pressed=true]').dataset.v !== String(args.base ?? 2)) await fail('the level in use is not marked');
await draw('panel');

let n = 0;
// broken saved values do no harm
{
  const a = LookLib.pick({ quality: 5, look: { far: 1e9, near: 'x', msaa: 3, ao: null, res: -5, extra: 1 } }),
    b = LookLib.level(3);
  if (a.far !== 4000 || a.near !== b.near || a.msaa !== b.msaa || a.ao !== b.ao || a.res !== 50 || 'extra' in a) await fail('broken saved values are used: ' + JSON.stringify(a));
  if (LookLib.pick({ quality: 9 }).far !== LookLib.level(2).far || LookLib.pick({ quality: 5 }).far !== b.far) await fail('an unknown level is not replaced');
}
const list = LookLib.GROUPS.filter((_, i) => args.part == null || (args.part ? i > 1 : i < 2)).flatMap((x) => x[1]);
for (const s of list) {
  const values = s.r ? [s.r[0], s.r[1], s.r[0] + s.r[2] * Math.round((s.r[1] - s.r[0]) / s.r[2] / 2)] : s.o.map((o) => o[0]);
  for (const v of values) {
    if (s.r) {
      const i = $('lk-' + s.k);
      i.value = v;
      for (const t of ['input', 'change']) i.dispatchEvent(new Event(t, { bubbles: true }));
    } else document.querySelector(`#look [data-set=${s.k}][data-v="${v}"]`).click();
    const what = `${s.k} ${v}`;
    await draw(what);
    n++;
    if (s.k === 'mid' ? !!G.Q.mid !== v > 0 : G.Q[s.k] !== v) await fail(`${what}: ${G.Q[s.k]} is in use`);
    if (g.opt.quality !== LookLib.CUSTOM || $('l-5').hidden || saved().look[s.k] !== g.opt.look[s.k]) await fail(`${what}: not kept as the player's own level`);
    if (s.r ? !$('lk-' + s.k).nextElementSibling.textContent : document.querySelector(`#look [data-set=${s.k}][aria-pressed=true]`).dataset.v !== String(v)) await fail(`${what}: the panel shows something else`);
  }
  // back to the level's own value, so that each setting is tried alone
  g.opt.look = LookLib.level(args.base ?? 2);
}
// several heavy ones together, then a level and back to the own settings
for (const [k, v] of Object.entries({ mid: 200, ao: 3, soft: 2, con: 1, msaa: 0, taa: 0, shd: 1400 })) g.panel.set(k, v, true);
await draw('together');
if (G.Q.mid !== 200 || G.Q.ao !== 3 || G.sun.length !== 4) await fail('settings made in a row are lost');
$('l-1').click();
await draw('level Medium');
if (G.Q.ao !== 1 || +$('lk-near').value !== 28 || G.sun.length !== 3) await fail('a level does not set everything');
$('l-5').click();
await draw('own level');
if (G.Q.ao !== 3 || G.Q.mid !== 200 || $('lk-mid').value !== '200') await fail('the own settings are gone after choosing a level');
// the simple trees cannot end before the full ones
g.panel.set('near', 180, true);
await g.work;
if (g.opt.look.mid < 220) await fail('the second ring ends before the first: ' + g.opt.look.mid);
g.panel.set('mid', 100, true);
await g.work;
if (g.opt.look.mid !== 0) await fail('the second ring does not switch off');

// keyboard: up and down move between the settings, Escape closes and the focus returns
$('lk-near').focus();
key('ArrowDown');
if (document.activeElement === $('lk-near') || !$('look').contains(document.activeElement)) await fail('the down arrow does not leave a slider');
key('Escape');
if (g.panel.open || document.body.dataset.s !== home || document.activeElement !== door) await fail('Escape does not close the panel');
if (G.cam.view && G.cam.view.enabled) await fail('the picture stays off centre');
if (args.pause) {
  if (g.state !== 'pause' || g.time !== before) await fail('the race went on behind the panel');
  g.togglePause();
  for (let i = 0; i < 30; i++) g.tick(1 / 60);
  if (g.state !== 'race') await fail('the race does not continue');
} else for (let i = 0; i < 5; i++) g.tick(1 / 60);
if (gl.getError()) await fail('WebGL error after closing');
console.log(`${g.T.name}, ${g.C.id}, ${home}: ${n} values of ${list.length} settings`);
