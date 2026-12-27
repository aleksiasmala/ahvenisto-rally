// Random tracks without a browser: a seed always gives the same track, every seed gives a sound one, and the rival gets around it.
// usage: node test/stages.js [number of seeds] [number of seeds the rival drives]
const crypto = require('crypto'),
  { game } = require('../lib/paths.js');
globalThis.TrackLib = require(game('js/track.js'));
const { RoadTrack } = require(game('js/road.js')),
  Stage = require(game('js/stage.js')),
  Phys = require(game('js/physics.js'));
const [seeds = 60, driven = 6] = process.argv.slice(2).map(Number),
  DT = 1 / 120;
let failed = 0;
const fail = (t) => ((failed = 1), console.log('FAILED ' + t));

// These tracks have been driven, so they may not change. If a change to the generator is meant to alter old tracks, players lose the
// ones they know: do it only on purpose, and then write the new sums here.
const KNOWN = { 1: 'a4705f6b99102922', AHVENISTO: '2dfd349770a2d4a5', 482913: 'a57e64dc8174d44b' };
const sum = (d) =>
  crypto
    .createHash('sha256')
    .update(JSON.stringify([d.name, d.names, d.x, d.z, d.y, d.hw, d.roads, d.buildings, d.fields, d.stream, d.water, d.wire, d.stones, d.joins, d.pine]))
    .update(Buffer.from(d.land.v))
    .digest('hex')
    .slice(0, 16);
for (const [seed, want] of Object.entries(KNOWN)) {
  const is = sum(Stage.make(seed));
  if (is !== want) fail(`seed ${seed} gives another track than before: ${is}, not ${want}`);
  if (sum(Stage.make(seed)) !== is) fail(`seed ${seed} gives two different tracks`);
}
if (Stage.clean('  kesä-ilta  <b>2027</b> ') !== 'KESÄ ILTA B 2027') fail('seeds are not cleaned: ' + Stage.clean('  kesä-ilta  <b>2027</b> '));
if (sum(Stage.make('kesä')) !== sum(Stage.make(' KESÄ '))) fail('upper and lower case give different tracks');
if (Stage.clean(' -<> ') || Stage.clean(null)) fail('an empty seed is not noticed');
if (!/^\d{6}$/.test(Stage.roll())) fail('a drawn seed is not six digits');

const lengths = [],
  seen = new Set();
let slowest = 0;
for (let i = 0; i < seeds; i++) {
  const seed = 'T' + i,
    t0 = performance.now(),
    d = Stage.make(seed);
  slowest = Math.max(slowest, performance.now() - t0);
  const T = new RoadTrack(d),
    N = T.N,
    bad = (t) => fail(`seed ${seed}: ${t}`);
  seen.add(sum(d));
  lengths.push(N);
  if (N < 2400 || N > 6500) bad(N + ' m long');
  for (const k of ['x', 'z', 'y', 'hw', 'tx', 'k', 'gy']) if (!T[k].every(Number.isFinite)) bad(k + ' holds something that is not a number');
  if (!d.dem.h.every(Number.isFinite)) bad('a hole in the ground');
  if (Math.max(...T.k.map(Math.abs)) > 0.12) bad('a bend tighter than 8 m');
  if (Math.max(...T.gy.map(Math.abs)) > 0.16) bad('a hill steeper than 16 %');
  if (d.names.length !== 4 || new Set(d.names.map((n) => n[1])).size !== 3) bad('not three roads with names');
  if (Math.max(...T.k.slice(25, 110).map(Math.abs)) > 0.012) bad('a bend at the start');
  for (const w of d.water) for (const p of w) if (T.farAt(...p) < 12) bad('a lake on the road');
  for (const b of d.buildings) for (const q of b.q) if (T.farAt(q[0], q[1]) - Math.hypot(q[2], q[3]) / 2 < 3) bad('a building on the road');
  if (i >= driven) continue;
  for (const [surface, wet] of [
    [1, 0],
    [1, 1],
    [2, 0],
  ]) {
    T.build(surface);
    // the road lies on the ground, not in the air or under it
    for (let s = 0; s < N; s += 7) {
      const p = T.pos(s, 0),
        gap = p.y - T.ground(p.x, p.z);
      if (Math.abs(gap) > 0.6) {
        bad(`the ground is ${gap.toFixed(1)} m off the road at ${s} m`);
        break;
      }
    }
    for (const kind of Object.keys(Phys.CARS)) {
      const car = new Phys.Car(T, wet, kind),
        driver = new Phys.Driver(T, wet, 1, kind);
      car.place(35);
      for (let k = 0; k < 60; k++) car.step(DT, { steer: 0, thr: 0, brk: 1, hb: 1 });
      let t = 0,
        gone = -5,
        last = car.s,
        off = 0;
      while (gone < N && t < 400) {
        car.step(DT, driver.think(car, DT));
        t += DT;
        let ds = car.s - last;
        if (ds < -900) ds += N;
        if (ds > 900) ds -= N;
        gone += ds;
        last = car.s;
        if (car.d > 0.3) off += DT;
      }
      if (gone < N || off > 15 || driver.resets) bad(`the rival in ${kind} on surface ${surface}${wet ? ', wet' : ''}: ${t.toFixed(0)} s, ${off.toFixed(1)} s off the road, stuck ${driver.resets || 0} times`);
    }
  }
}
if (seen.size !== seeds) fail('two seeds give the same track');
lengths.sort((a, b) => a - b);
console.log(`${seeds} seeds, ${lengths[0]} to ${lengths.at(-1)} m, slowest made in ${slowest.toFixed(0)} ms; the rival drove ${driven} of them in every car on every surface`);
process.exit(failed);
