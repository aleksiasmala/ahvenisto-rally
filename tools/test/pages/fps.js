// Real frame rate at places along the lap: every frame waits for the GPU. Run it alone, with --size 1920x1167 for a 1080p view.
// args: track, seed (of a random track), cond, q, look {setting: value} on top of that level, at [metres, ...], ms per place
const g = await boot({ track: args.track ?? 1, seed: args.seed, cond: args.cond ?? 0, quality: args.look ? LookLib.CUSTOM : args.q ?? 2, look: args.look && { ...LookLib.level(args.q ?? 2), ...args.look } });
const gl = g.gfx.r.getContext(),
  px = new Uint8Array(4),
  view = document.getElementById('view');
const frame = () => {
  g.tick(1 / 60);
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
};
await g.startStage();
g.cd = 0.01;
const driver = new PhysLib.Driver(g.track, g.C.wet, 1);
g.readInput = () => driver.think(g.phys, 1 / 60);
console.log(`${g.T.name}, ${g.C.name}, quality ${g.opt.quality}, ${view.width}x${view.height}`);
for (const at of args.at || [40, 700, 1400, 2100, 2800, 3500, 4200, 5000, 5700].filter((s) => s < g.track.N)) {
  const c = g.phys;
  c.place(at, 0);
  c.v.x = c.R.zx * 20;
  c.v.z = c.R.zz * 20;
  g.ps = c.s;
  g.prog = at - 40;
  g.gfx.cut = g.camInit = true;
  for (let i = 0; i < 6; i++) frame();
  const T = [],
    stop = performance.now() + (args.ms || 1500);
  for (let a = performance.now(); a < stop;) {
    frame();
    const b = performance.now();
    T.push(b - a);
    a = b;
    if (T.length % 20 === 0) {
      await wait(0);
      a = performance.now();
    }
  }
  T.sort((x, y) => x - y);
  const mean = T.reduce((x, y) => x + y) / T.length;
  console.log(
    `  ${at} m: ${(1000 / mean).toFixed(0)} fps, slowest 1% ${T[Math.floor(T.length * 0.99)].toFixed(0)} ms, ${g.gfx.r.info.render.calls} draw calls`,
  );
}
