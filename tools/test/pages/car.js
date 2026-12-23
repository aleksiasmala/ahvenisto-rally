// Pictures of the cars alone in a studio, without the game around them: quick even without a GPU. Run it with --blank.
// args: cars ids | livery 0-2 | views front, rear, side, top, nose, tail or [x, y, z, target y, field of view, target x, target z] | dirt 0-1 | night | w, h
const load = (f) =>
  new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = '/js/' + f + '.js';
    s.onload = ok;
    s.onerror = () => no(new Error(f));
    document.head.append(s);
  });
for (const f of ['lang', 'track', 'physics', 'gfx', 'flora', 'world', 'car', 'classics']) await load(f);
await Promise.all([CarLib.load(), new FontFace('Saira Semi Condensed', 'local("Arial Narrow")').load().catch(() => 0)]);
const W = args.w || 960,
  H = args.h || 540,
  { U } = GFX;
const noise = new Uint8Array(256 * 256 * 4).map(() => Math.random() * 255);
U.tNoise.value = new THREE.DataTexture(noise, 256, 256);
U.tNoise.value.wrapS = U.tNoise.value.wrapT = THREE.RepeatWrapping;
U.tNoise.value.minFilter = U.tNoise.value.magFilter = THREE.LinearFilter;
U.tNoise.value.needsUpdate = true;
U.uDirt.value = args.dirt || 0;
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.setSize(W, H);
r.toneMapping = THREE.ACESFilmicToneMapping;
r.shadowMap.enabled = true;
r.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.append(r.domElement);
// sky, horizon, ground and two long softboxes to show how the panels bend the light
const sky = new THREE.Scene();
sky.add(
  new THREE.Mesh(
    new THREE.SphereGeometry(50, 48, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader:
        'varying vec3 d; void main(){ vec3 n=normalize(d); vec3 c=mix(vec3(.75,.82,.95),vec3(.22,.36,.66),smoothstep(0.,.8,n.y)); c=mix(vec3(.16,.15,.13),c,smoothstep(-.02,.02,n.y)); c+=2.6*smoothstep(.06,.03,abs(n.y-.62))*step(.2,abs(n.x)); gl_FragColor=vec4(c,1.); }',
    }),
  ),
);
const pm = new THREE.PMREMGenerator(r).fromScene(sky, 0, 0.1, 100).texture;
const VIEW = {
  front: [3.4, 1.35, 4.3, 0.62, 34],
  rear: [-3.5, 1.7, -4.2, 0.66, 34],
  side: [8, 1.0, 0, 0.68, 29],
  top: [2.6, 5.2, -2.2, 0.5, 40],
  nose: [0, 1.0, 7.4, 0.68, 24],
  tail: [0, 1.0, -7.4, 0.7, 24],
};
for (const id of args.cars || Object.keys(PhysLib.CARS)) {
  const s = new THREE.Scene();
  s.environment = pm;
  s.background = new THREE.Color(0x9fb0bd);
  const sun = new THREE.DirectionalLight(0xfff1dc, 3.4);
  sun.position.set(3, 6, 3.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
  sun.shadow.bias = -0.0006;
  s.add(sun);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x6b675f, roughness: 0.95 }));
  floor.receiveShadow = true;
  s.add(floor);
  const t0 = performance.now(),
    car = new CarLib.CarModel({ livery: args.livery || 0, car: id }),
    ms = performance.now() - t0,
    c = new PhysLib.Car({ surf: 0, at: () => 0, query: () => ({}) }, 0, id);
  const rest = (c.m * 9.81) / 4 / c.k;
  c.wh.forEach((w) => (w.comp = rest));
  c.p.y = 0.36 - rest + c.r;
  if (args.steer) for (const i of [0, 1]) c.wh[i].steer = args.steer;
  car.sync({ p: c.p, q: c.q, wh: c.wh, brk: 0, v: 0 }, args.night);
  car.night(args.night);
  s.add(car.g);
  let tri = 0;
  car.g.traverse((m) => m.isMesh && (tri += (m.geometry.index || m.geometry.attributes.position).count / 3));
  for (const [n, v] of (args.views || ['front', 'rear', 'side']).entries()) {
    const [x, y, z, ty, f, tx = 0, tz = 0] = VIEW[v] || v,
      cam = new THREE.PerspectiveCamera(f, W / H, 0.1, 100);
    cam.position.set(x, y, z);
    cam.lookAt(tx, ty, tz);
    r.render(s, cam);
    await save(`car_${id}_${VIEW[v] ? v : n}.jpg`, r.domElement);
  }
  console.log(`${id}: ${Math.round(tri / 1000)}k triangles, built in ${ms.toFixed(0)} ms`);
}
