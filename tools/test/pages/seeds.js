// The seed controls of the random track: a new track, a typed seed, the list of driven ones, best times for each seed, and memory.
localStorage.clear();
const g = await boot({ track: 0, cond: 0, quality: 1 }),
  $ = (id) => document.getElementById(id);
const settle = async () => {
  await wait(120);
  while (g.state !== 'menu') await wait(40);
};
const click = async (e) => {
  e.click();
  await settle();
};
const type = async (text) => {
  $('seed').value = text;
  $('seed-open').click();
  await settle();
};
const shape = () => g.track.d.x.join() + g.track.d.z.join() + g.track.d.y.join();
const chips = () => [...document.querySelectorAll('#past-list button')];
if (!$('seeds').hidden) await fail('the seed shows on Ahvenisto');
await click($('track-gen'));
const first = g.opt.seed,
  shown = shape();
if ($('seeds').hidden || $('seed').value !== first || !/^\d{6}$/.test(first)) await fail(`the drawn seed does not show: ${first}`);
if (!$('past').hidden) await fail('there are driven tracks before the first drive');

// typing in the field may not steer the menu or switch the FPS counter
$('seed').focus();
for (const code of ['KeyF', 'KeyR', 'KeyC', 'Space', 'ArrowLeft']) {
  const e = new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true });
  $('seed').dispatchEvent(e);
  if (e.defaultPrevented) await fail(code + ' cannot be typed');
}
if (g.opt.fps || g.keys.KeyR || document.activeElement !== $('seed')) await fail('typing a seed works the game');

// drive the first track to the end, then leave it
await g.startStage();
g.cd = 0.01;
g.tick(1 / 60);
g.time = 100;
g.finish();
await g.toMenu();
const time = GameLib.fmt(100);
if (!$('conds').children[0].textContent.includes(time)) await fail('the best time does not show');
await click($('seed-new'));
if (g.opt.seed === first || shape() === shown) await fail('New random track gives the same track');
if ($('conds').children[0].textContent.includes(time)) await fail('the best time shows on another track');
if (chips().length !== 1 || !chips()[0].textContent.includes(first) || !chips()[0].textContent.includes(time)) await fail('the driven track is not in the list: ' + $('past').textContent);
await click(chips()[0]);
if (g.opt.seed !== first || shape() !== shown) await fail('the list does not bring the same track back');
if (!$('conds').children[0].textContent.includes(time)) await fail('the best time did not come back');

// typed seeds: any case and any signs, and the same track after a visit elsewhere
await type(' <b>kesä</b>-ilta ');
const seed = g.opt.seed,
  typed = shape();
console.log(`typed seed: ${seed}, ${g.place}, ${g.track.N} m`);
if (seed !== 'B KESÄ B ILTA' || $('seed').value !== seed) await fail('the typed seed is not cleaned: ' + seed);
await click($('track-pin'));
if (!$('seeds').hidden || g.track.d.seed) await fail('the seed stays on Pinsiö');
await click($('track-gen'));
if (shape() !== typed) await fail('another track after a visit to Pinsiö');
await type('');
if (!/^\d{6}$/.test(g.opt.seed)) await fail('an empty seed does not draw a new one');
const kept = JSON.parse(localStorage.getItem('ahv.opt'));
if (kept.seed !== g.opt.seed || JSON.parse(localStorage.getItem('ahv.past'))[0].seed !== first) await fail('the seeds are not remembered');

// every new track leaves nothing of the old one in memory
const count = [];
for (let i = 0; i < 8; i++) {
  await type('M' + (i % 4));
  for (let k = 0; k < 3; k++) g.tick(1 / 60);
  const m = g.gfx.r.info.memory;
  count.push([m.textures, m.geometries, g.gfx.r.info.programs.length]);
}
console.log('textures, geometries and programs: ' + count.map((c) => c.join('/')).join(' '));
for (let i = 4; i < 8; i++) for (const k of [0, 2]) if (count[i][k] > count[i - 4][k] + (i === 4 ? 1 : 0)) await fail(`memory grows: ${count[i - 4]} to ${count[i]}`);
