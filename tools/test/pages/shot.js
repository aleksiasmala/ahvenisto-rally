// Take pictures of the game.
// args: track 0 Ahvenisto, 1 Pinsiö, 2 a random track with its seed | cond 0-3 | car modern, groupb, group4 | livery 0-2 | q quality 0-4 | look {setting: value} on top of that level, see js/look.js | cam camera | name file prefix | menu true
//       at [[metres along the track, metres to the side, camera], ...]
//       free [[x, y, z, target x, y, z, field of view], ...] with y as height above the ground
const g = await boot({ track: args.track ?? 1, seed: args.seed, cond: args.cond ?? 0, quality: args.look ? LookLib.CUSTOM : args.q ?? 2, look: args.look && { ...LookLib.level(args.q ?? 2), ...args.look }, cam: args.cam ?? 0, car: args.car || 'modern', livery: args.livery || 0 });
const name = args.name || 'shot',
  view = document.getElementById('view');
const frames = (n) => {
  for (let i = 0; i < n; i++) g.tick(1 / 60);
};
const snap = async (n) => {
  frames(1);
  await save(`${name}_${n}.jpg`, view);
};
if (args.menu) {
  frames(30);
  await snap('menu');
}
if (args.at || args.free) {
  await g.startStage();
  g.cd = 0.01;
  frames(1);
  for (const [s, side = 0, cam] of args.at || []) {
    if (cam != null) g.opt.cam = cam;
    const c = g.phys;
    c.place(s, side);
    c.v.x = c.R.zx * 18;
    c.v.z = c.R.zz * 18;
    g.prog = s - 40;
    g.ps = c.s;
    g.camInit = g.gfx.cut = true;
    frames(args.frames || 14);
    await snap('at' + s + (cam != null ? 'c' + cam : ''));
    const i = g.gfx.r.info.render;
    console.log(`${s} m: ${i.calls} draw calls, ${(i.triangles / 1e6).toFixed(1)} M triangles`);
  }
  let n = 0;
  for (const [x, y, z, tx, ty, tz, fov = 50] of args.free || []) {
    g.camera = function () {
      const c = this.gfx.cam;
      c.up.set(0, 1, 0);
      c.position.set(x, this.track.ground(x, z) + y, z);
      c.lookAt(tx, this.track.ground(tx, tz) + ty, tz);
      c.fov = fov;
      c.updateProjectionMatrix();
      this.gfx.dof = this.gfx.blur = 0;
      this.cv = new THREE.Vector3();
    };
    g.gfx.cut = true;
    frames(10);
    await snap('free' + n++);
    delete g.camera;
  }
}
