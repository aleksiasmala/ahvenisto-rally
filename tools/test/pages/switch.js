// Change track, season and car with the real menu buttons, first with a broken connection.
// The number of textures may grow during the first two rounds, while everything loads once, but not after that.
const g = await boot({ track: 0, cond: 3, quality: 1 }),
  $ = (id) => document.getElementById(id);
const click = async (id) => {
  $(id).click();
  await wait(120);
  while (g.state !== 'menu') await wait(40);
};
const real = window.fetch;
window.fetch = (u, ...a) => (String(u).includes('pinsio') ? Promise.resolve(new Response('', { status: 503 })) : real(u, ...a));
await click('track-pin');
window.fetch = real;
console.log(`broken connection: stays on ${g.T.name}, "${$('m-text').textContent}"`);
if (g.T.id !== 'ahv' || !/did not load/.test($('m-text').textContent)) await fail('a failed download is not handled');

const start = async () => {
  await g.startStage();
  g.cd = 0.01;
  g.readInput = () => ({ steer: 0, thr: 1, brk: 0, hb: 0 });
  for (let i = 0; i < 150; i++) g.tick(1 / 60);
  delete g.readInput;
  const v = g.phys.speed * 3.6;
  if (v < 40) await fail(`${g.T.name}, ${g.C.name}: only ${v.toFixed(0)} km/h after the start`);
  await g.toMenu();
};
const rounds = async (buttons) => {
  const count = [];
  for (let r = 0; r < 3; r++)
    for (const id of buttons) {
      await click(id);
      if (!['track-' + g.T.id, 'cond-' + g.C.id, 'car-' + g.car.K.id].includes(id)) await fail(id + ' was not loaded');
      if (r === 0) await start();
      count.push(g.gfx.r.info.memory.textures);
    }
  console.log(buttons.join(' and '), '- textures:', count.join(' '));
  const n = buttons.length;
  buttons.forEach((id, i) => count[2 * n + i] > count[n + i] && fail(`${id}: textures grow from ${count[n + i]} to ${count[2 * n + i]}`));
};
await rounds(['track-pin', 'track-ahv']);
await rounds(['track-gen', 'track-pin']);
await rounds(['cond-gravel', 'cond-snow']);
await rounds(['car-groupb', 'car-group4', 'car-modern']);
