// Walk through the whole game in Finnish: no English text may be left, nothing may be cut off, and switching to English and back changes nothing else.
const $ = (id) => document.getElementById(id),
  L = LangLib;
const g = await boot({ track: 0, cond: 0, quality: 0, laps: 2, lang: 'fi' });
// the list of driven tracks scrolls sideways, so it may run on past its edge
const look = async (where) => {
  if (L.missing.size) await fail(`${where}: no Finnish for ${[...L.missing].join(' | ')}`);
  L.missing.clear();
  for (const e of document.querySelectorAll('button, .tile *, #seeds *, .seg span, .set *, .hint, #look h3, #tracks *, dt, dd, h2, #notes b, #notes span, #notes i, #r-next, #r-sub, #lap')) {
    if (!e.offsetParent || e.closest('svg')) continue;
    const r = e.getBoundingClientRect();
    if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' && e.id !== 'past-list')
      await fail(`${where}: "${e.textContent.trim()}" does not fit, ${e.scrollWidth} px in ${e.clientWidth} px`);
    if ((r.right > innerWidth + 1 || r.left < -1) && !e.closest('#past-list')) await fail(`${where}: "${e.textContent.trim()}" goes over the edge of the screen`);
  }
};
const click = async (id) => {
  $(id).click();
  await wait(60);
  while (!['menu', 'pause', 'count', 'race'].includes(g.state)) await wait(40);
};
const visible = () => $('menu').innerText;

document.querySelector('details').open = true;
await look('menu, Ahvenisto');
document.body.classList.add('touch');
g.tiltNote(true);
await look('menu, touch');
g.tiltNote(false);
document.body.classList.remove('touch');
// the graphics panel, with the player's own level and every "heavy" mark showing
g.panel.set('res', 200, true);
await g.work;
$('adv').click();
for (const e of document.querySelectorAll('.set em')) e.hidden = false;
await look('graphics panel');
$('lk-close').click();
$('q-0').click();
await g.work;
await look('menu, own graphics');
const fi = visible();
$('lang-en').click();
const en = visible();
if (L.id !== 'en' || document.documentElement.lang !== 'en' || !/Start stage/.test(en) || /Aja erikoiskoe/.test(en))
  await fail('the switch to English does not work');
if (JSON.parse(localStorage.getItem('ahv.opt')).lang !== 'en') await fail('the language is not remembered');
$('lang-fi').click();
if (visible() !== fi) await fail('the menu differs after a round trip to English');
await click('track-pin');
await look('menu, Pinsiö');
g.past = ['T1', 'T2', 'AHVENISTO RALLY'].map((seed, i) => ({ seed, name: 'Joutsenkangas', n: 3000 + i }));
g.opt.seed = 'T21';
await click('track-gen');
await look('menu, random track');
document.body.classList.add('touch');
await look('menu, random track, touch');
document.body.classList.remove('touch');
await click('track-pin');
// the rest of the walk is in the car with the longest name
for (const id of ['group4', 'groupb']) {
  await click('car-' + id);
  if (g.car.K.id !== id || g.phys.K.id !== id) await fail(id + ' was not chosen');
  await look('menu, ' + id);
}

await g.startStage();
g.cd = 0.01;
g.readInput = () => ({ steer: 0, thr: 1, brk: 0, hb: 0 });
for (let i = 0; i < 90; i++) g.tick(1 / 60);
await look('race');
// the split time and the messages must not run over the pace notes, the map or the touch buttons
const box = (e) => {
  const r = document.createRange();
  r.selectNodeContents(e);
  // width of the letters, height of the line: the font's own box has empty space above and below
  const { left, right } = r.getBoundingClientRect(),
    { top, bottom } = e.getBoundingClientRect();
  return { left, right, top, bottom };
};
document.body.classList.add('touch');
const over = (a, b) => a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom;
for (const [l, ctl] of ['fi', 'en'].flatMap((l) => ['buttons', 'stick', 'tilt'].map((c) => [l, c]))) {
  L.set(l);
  g.touch.setMode(ctl);
  const fixed = [...document.querySelectorAll('#notes li, #notes li.now i, #map path, .pads button, #stick, .tools button')].filter((e) => e.getClientRects().length);
  const pads = fixed.filter((e) => e.closest('.pads'));
  for (const p of pads)
    for (const e of [...document.querySelectorAll('#map path, #spd, #gear, #rev, .tools button'), ...pads])
      if (e !== p && over(p.getBoundingClientRect(), e.getBoundingClientRect())) await fail(`${l}, ${ctl}: ${p.dataset.t || p.id} runs over ${e.id || e.closest('[id]').id}`);
  g.msg(L.tr('Recovered, +3 seconds'));
  $('h-delta').textContent = L.tr('Split {0}', 1) + '  −12,34';
  $('h-bl').textContent = L.tr('Your best');
  for (const id of ['h-delta', 'msg', 'h-best', 'time'])
    for (const e of fixed)
      if (over(box($(id)), e.getBoundingClientRect())) await fail(`${l}: #${id} runs over ${e.closest('[id]').id || 'a button'} "${e.textContent.trim()}"`);
}
L.set('fi');
g.touch.setMode('buttons');
document.body.classList.remove('touch');
// every pace note of the stage, and the messages that a normal start does not show
for (const n of g.track.notes) {
  g.phys.s = n.s - 40;
  g.nk = 0;
  g.setNote();
}
await look('pace notes');
for (let i = 0; i < 4; i++) g.nextCam();
g.recover();
for (const touch of [true, false]) {
  document.body.classList.toggle('touch', touch);
  const c = g.phys;
  c.place(200, 0);
  g.ps = c.s + 1;
  g.wrong = 2;
  c.speed = 6;
  g.race(1 / 60);
  c.d = 5;
  c.speed = 1;
  g.offT = 5;
  g.race(1 / 60);
  await look('messages');
}
g.togglePause();
await look('pause');
document.body.classList.add('touch');
g.tiltNote(true);
await look('pause, touch');
g.tiltNote(false);
document.body.classList.remove('touch');
g.togglePause();

// the result page with each medal
const rival = g.rival.laps[g.opt.laps - 1];
for (const [medal, k] of [
  ['Maalissa', 1.5],
  ['Pronssia', 1.1],
  ['Hopeaa', 1],
  ['Kultaa', 0.9],
]) {
  g.time = rival * k;
  g.pen = k > 1 ? 3 : 0;
  g.finish();
  g.state = 'replay';
  g.show('result');
  if ($('r-medal').textContent !== medal) await fail(`expected ${medal}, got ${$('r-medal').textContent}`);
  await look('result, ' + medal);
}
console.log($('result').innerText.replace(/\s*\n\s*/g, ' | '));

// texts that are no longer used anywhere
const source = (await Promise.all(['index.html', 'js/game.js', 'js/look.js', 'js/touch.js', 'js/world.js'].map((f) => fetch(f).then((r) => r.text()))))
  .join('\n')
  .replace(/&shy;/g, '\u00ad');
const words = L.keys.filter((k) => !source.includes(k) && !/ needs \{0\}$/.test(k));
if (words.length) await fail('translated but not used: ' + words.join(' | '));
console.log(`${L.keys.length} texts, ${innerWidth}x${innerHeight}`);
