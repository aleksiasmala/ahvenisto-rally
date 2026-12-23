// A keyboard player with a 150 ms reaction time drives a whole stage through the real game loop, with drawing switched off.
// args: track, cond, car, laps, skill (1 = the rival's line)
const laps = args.laps || 1,
  skill = args.skill || 0.86;
const g = await boot({ track: args.track ?? 1, cond: args.cond ?? 0, quality: 0, laps, car: args.car || 'modern' });
await g.startStage();
g.gfx.render = g.probe = g.world.update = g.fx.update = () => {};
const driver = new PhysLib.Driver(g.track, g.C.wet, skill, g.opt.car),
  late = [],
  K = g.keys;
let recoveries = 0,
  off = 0,
  still = 0,
  wasHit = false,
  n = 0;
const hits = [],
  recover = g.recover.bind(g);
g.recover = () => {
  recoveries++;
  recover();
};
while (g.state === 'count' || g.state === 'race') {
  const c = g.phys;
  late.push(g.state === 'race' ? driver.think(c, 1 / 60) : { steer: 0, thr: 1, brk: 0 });
  const d = late.length > 9 ? late.shift() : { steer: 0, thr: 0, brk: 0 };
  K.ArrowRight = d.steer > 0.1 ? 1 : 0;
  K.ArrowLeft = d.steer < -0.1 ? 1 : 0;
  K.ArrowUp = d.thr > 0.35 ? 1 : 0;
  K.ArrowDown = d.brk > 0.25 ? 1 : 0;
  g.tick(1 / 60);
  if (c.hit > 0.3 && !wasHit) hits.push(Math.round(c.s));
  wasHit = c.hit > 0.3;
  if (c.d > 0.6) off += 1 / 60;
  still = g.state === 'race' && c.speed < 1 ? still + 1 / 60 : 0;
  if (still > 3) {
    still = 0;
    g.recover();
  }
  if (++n > 60 * 420 * laps) break;
  if (n % 2000 === 0) await wait(0);
}
const stage = `${GameLib.CARS[g.opt.car].name}, ${g.T.name}, ${g.C.name}`;
if (g.state === 'count' || g.state === 'race') return fail(`${stage}: did not finish, stopped at ${Math.round(g.phys.s)} m`);
const time = GameLib.fmt(g.time + g.pen),
  rival = GameLib.fmt(g.rival.laps[laps - 1]);
console.log(
  `${stage}: ${time}, rival ${rival}, top speed ${(g.maxV * 3.6).toFixed(0)} km/h, ${off.toFixed(1)} s off the road, hits ${hits.length}, recoveries ${recoveries}`,
);
if (hits.length || recoveries) await fail(`${stage}: hit something at ${hits.slice(0, 8).join(', ')} m, ${recoveries} recoveries`);
