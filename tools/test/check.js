// Run every pass/fail check: rival laps, clear road, sound levels, menu switching, graphics levels and settings, touch steering, Finnish texts, random tracks and a full stage in every car on both tracks in all conditions. About ten minutes.
const { spawn } = require('child_process'),
  path = require('path');
const run = (label, file, ...a) =>
  new Promise((done) => {
    let text = '';
    const p = spawn(process.execPath, [path.join(__dirname, file), ...a]);
    p.stdout.on('data', (d) => (text += d));
    p.stderr.on('data', (d) => (text += d));
    p.on('close', (code) => {
      console.log(`${code ? 'FAILED' : 'ok'}  ${label}\n${text.trimEnd().replace(/^/gm, '    ')}`);
      done(code ? 1 : 0);
    });
  });
const page = (label, name, args, ...a) =>
  run(label, 'browser.js', path.join(__dirname, 'pages', name + '.js'), JSON.stringify(args), '--size', '900x500', ...a);
(async () => {
  let failed = 0;
  const batch = async (...jobs) => (failed += (await Promise.all(jobs.map((j) => j()))).reduce((a, b) => a + b));
  await batch(
    () => run('rival laps', 'laps.js'),
    () => run('random tracks', 'stages.js'),
    () => page('clear road, Ahvenisto', 'clear', { track: 0 }),
    () => page('clear road, Pinsiö', 'clear', { track: 1 }),
    () => page('clear road, random tracks', 'clear', { track: 2, seeds: ['1', 'T2', 'T3', 'T6', 'T12', 'T18', 'T21', 'AHVENISTO'] }, '--timeout', '200'),
    () => page('sound levels', 'sound', {}),
    () => page('touch steering', 'touch', {}),
  );
  await batch(
    () => page('menu and track switching', 'switch', {}, '--timeout', '250'),
    () => page('seeds', 'seeds', {}, '--timeout', '200'),
    () => page('Finnish, computer', 'lang', {}, '--size', '1600x900', '--timeout', '200'),
    () => page('Finnish, phone', 'lang', {}, '--size', '516x800', '--timeout', '200'),
    () => page('Finnish, phone sideways', 'lang', {}, '--size', '844x390', '--timeout', '200'),
    () => page('Finnish, small phone sideways', 'lang', {}, '--size', '700x440', '--timeout', '200'),
  );
  await batch(...[0, 1].map((track) => () => page('graphics levels', 'quality', { track, cond: 1 + track * 2 }, '--timeout', '200')));
  for (const pause of [0, 1])
    await batch(...[0, 1].map((part) => () => page('graphics settings', 'look', { track: pause, cond: pause ? 2 : 1, base: 2 + pause, pause, part }, '--timeout', '200')));
  for (const car of ['modern', 'groupb', 'group4'])
    for (const track of [0, 1]) await batch(...[0, 1, 2, 3].map((cond) => () => page('full stage', 'drive', { track, cond, car })));
  await batch(...[0, 1, 2, 3].map((cond) => () => page('full stage, random track', 'drive', { track: 2, seed: 'T' + cond, cond, car: ['modern', 'groupb', 'group4', 'modern'][cond] })));
  await batch(...['stick', 'tilt'].flatMap((ctl) => [0, 1].map((track) => () => page('full stage, ' + ctl, 'drive', { track, cond: track, ctl }))));
  console.log(failed ? `\n${failed} checks failed` : '\nAll checks passed');
  process.exit(failed ? 1 : 0);
})();
