// The stick and the tilt steering: values, the choice in the menu, and what happens without a sensor.
const $ = (id) => document.getElementById(id);
const g = await boot({ track: 0, cond: 1, quality: 0 });
document.body.classList.add('touch');
const near = async (what, got, want, by = 0.02) => {
  if (!(Math.abs(got - want) <= by)) await fail(`${what}: expected ${want}, got ${got}`);
};

// ---- lean: readings of a phone in known positions, positive = right edge down
const { lean } = TouchLib;
for (const [what, beta, gamma, turned, want] of [
  ['flat, upright picture', 0, 20, 0, 20],
  ['standing sideways, top to the left', 0, -90, 90, 0],
  ['the same, turned right', 20, -90, 90, 20],
  ['the same, turned left', -20, -90, 90, -20],
  ['standing sideways, top to the right', 0, 90, 270, 0],
  ['the same, turned right', -20, 90, 270, 20],
  ['lying flat, top to the left, right edge down', 20, 0, 90, 20],
  ['leaning back, top to the left', 0, -45, 90, 0],
])
  await near(what, lean(beta, gamma, turned), want);

// ---- no sensor: the buttons come back and the player is told
$('ct-tilt').click();
if (g.opt.ctl !== 'tilt') await fail('tilt was not chosen');
for (let i = 0; i < 100 && g.opt.ctl === 'tilt'; i++) await wait(50);
if (g.opt.ctl !== 'buttons' || g.touch.mode !== 'buttons') await fail('the buttons did not come back without a sensor');
if (document.querySelector('#menu .tiltnote').hidden) await fail('no word about the missing sensor');

// ---- tilt
const tilt = (gamma) => dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: 0, gamma }));
$('ct-tilt').click();
await wait(200);
tilt(0);
await wait(200);
if (g.opt.ctl !== 'tilt' || !document.querySelector('#menu .tiltnote').hidden) await fail('tilt is not in use with a sensor');
if (JSON.parse(localStorage.getItem('ahv.opt')).ctl !== 'tilt') await fail('the choice is not remembered');
for (const [deg, steer] of [[0, 0], [1, 0], [28, 1], [-28, -1], [60, 1]]) {
  tilt(deg);
  await near(`tilt ${deg}`, g.readInput().steer, steer);
}
tilt(-12);
const part = g.readInput().steer;
if (!(part < -0.1 && part > -0.6)) await fail('a small tilt should steer a little, got ' + part);
g.keys.ArrowRight = 1;
await near('a key wins over tilt', g.readInput().steer, 1);
g.keys.ArrowRight = 0;

// ---- stick
await g.startStage();
g.togglePause();
$('cp-stick').click();
if (g.touch.mode !== 'stick' || $('cp-stick').getAttribute('aria-pressed') !== 'true') await fail('stick was not chosen during the pause');
g.togglePause();
const s = $('stick'),
  r = s.getBoundingClientRect(),
  cx = r.x + r.width / 2,
  cy = r.y + r.height / 2;
const at = (type, x, y, id = 5) => s.dispatchEvent(new PointerEvent(type, { pointerId: id, bubbles: true, cancelable: true, clientX: cx + x, clientY: cy + y }));
const expect = async (what, steer, thr, brk) => {
  const i = g.touch.read();
  await near(what + ', steering', i.steer, steer);
  await near(what + ', throttle', i.thr, thr);
  await near(what + ', brake', i.brk, brk);
};
at('pointerdown', 10, 10);
await expect('press', 0, 0, 0);
at('pointermove', 10, -45);
await expect('up', 0, 1, 0);
at('pointermove', 70, -45);
await expect('up and right', 1, 1, 0);
at('pointermove', -50, 60);
await expect('down and left', -1, 0, 1);
at('pointermove', 0, 0, 6);
await expect('another finger', -1, 0, 1);
at('pointerup', -50, 60);
await expect('let go', 0, 0, 0);
console.log('stick, tilt and the way back to the buttons work');
