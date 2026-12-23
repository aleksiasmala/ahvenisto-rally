// The rival drives laps in every car without a browser: a quick check after changes to the road, the ground or the physics.
// usage: node test/laps.js [ahv|pin|all] [car]
const { game } = require('../lib/paths.js');
globalThis.TrackLib = require(game('js/track.js'));
const { RoadTrack } = require(game('js/road.js')),
  Phys = require(game('js/physics.js'));
const [only = 'all', car] = process.argv.slice(2),
  DT = 1 / 120;
let failed = 0;
for (const [id, file, runs] of [
  [
    'ahv',
    'track',
    [
      ['tarmac', 0, 0],
      ['wet tarmac', 0, 1],
      ['gravel', 1, 0],
      ['snow', 2, 0],
    ],
  ],
  [
    'pin',
    'pinsio',
    [
      ['gravel', 1, 0],
      ['wet gravel', 1, 1],
      ['snow', 2, 0],
    ],
  ],
]) {
  if (only !== 'all' && only !== id) continue;
  const data = require(game('data', file + '.json'));
  for (const [name, surface, wet] of runs) {
    const T = data.kind === 'road' ? new RoadTrack(data) : new TrackLib.Track(data);
    T.build(surface);
    for (const kind of car ? [car] : Object.keys(Phys.CARS)) lap(T, wet, kind, `${kind}, ${id} ${name}`);
  }
}
function lap(T, wet, kind, title) {
  const car = new Phys.Car(T, wet, kind),
    driver = new Phys.Driver(T, wet, 1, kind);
  car.place(35);
  for (let i = 0; i < 60; i++) car.step(DT, { steer: 0, thr: 0, brk: 1, hb: 1 });
  let t = 0,
    gone = -5,
    last = car.s,
    off = 0,
    top = 0;
  while (gone < T.N && t < 400) {
    car.step(DT, driver.think(car, DT));
    t += DT;
    let ds = car.s - last;
    if (ds < -900) ds += T.N;
    if (ds > 900) ds -= T.N;
    gone += ds;
    last = car.s;
    if (car.d > 0.3) off += DT;
    top = Math.max(top, car.speed);
  }
  const ok = gone >= T.N && off < 5;
  if (!ok) failed = 1;
  console.log(
    `${ok ? 'ok    ' : 'FAILED'} ${title}: ${t.toFixed(1)} s, top ${(top * 3.6).toFixed(0)} km/h, ${off.toFixed(1)} s off the road, ${T.notes.length} pace notes`,
  );
}
process.exit(failed);
