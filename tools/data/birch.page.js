// Runs in the browser through test/browser.js. Grow a silver birch and a bushy young one leaf by leaf, then photograph them: twig cards, eight side views with normals, summer and bare.
let sd = 20261;
const R = () => {
  sd = (sd * 16807) % 2147483647;
  return sd / 2147483647;
};
const L = (a, b, t) => a + (b - a) * t,
  V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = new THREE.WebGLRenderer({ antialias: false, alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true });
rnd.outputColorSpace = THREE.LinearSRGBColorSpace;
// mesh collector: position, normal, colour, ao
class M {
  constructor() {
    this.p = [];
    this.n = [];
    this.c = [];
    this.a = [];
  }
  tri(a, b, c, n, col, ao) {
    for (const q of [a, b, c]) {
      this.p.push(q.x, q.y, q.z);
      this.n.push(n.x, n.y, n.z);
      this.c.push(...col);
      this.a.push(ao);
    }
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('col', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('ao', new THREE.Float32BufferAttribute(this.a, 1));
    return g;
  }
}
const tube = (m, pts, r0, r1, k, col, ao = 1) => {
  let U = V(0, 1, 0);
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i],
      b = pts[i + 1],
      d = b.clone().sub(a).normalize();
    const s = V(d.z, 0, -d.x);
    if (s.lengthSq() < 1e-4) s.set(1, 0, 0);
    s.normalize();
    const t = d.clone().cross(s);
    const ra = L(r0, r1, i / (pts.length - 1)),
      rb = L(r0, r1, (i + 1) / (pts.length - 1));
    for (let j = 0; j < k; j++) {
      const A = (j / k) * 6.2832,
        B = ((j + 1) / k) * 6.2832;
      const q = (o, A, r) =>
        o
          .clone()
          .addScaledVector(s, Math.cos(A) * r)
          .addScaledVector(t, Math.sin(A) * r);
      const n = q(V(0, 0, 0), (A + B) / 2, 1);
      const c = typeof col === 'function' ? col((a.y + b.y) / 2, j / k) : col;
      const e = q(a, A, ra),
        f = q(a, B, ra),
        g = q(b, A, rb),
        h = q(b, B, rb);
      m.tri(e, f, g, n, c, ao);
      m.tri(f, h, g, n, c, ao);
    }
  }
};
const leaf = (m, o, dir, nn, s, col, ao) => {
  const w = dir.clone().cross(nn).normalize(),
    P = (a, b, c = 0) =>
      o
        .clone()
        .addScaledVector(dir, a * s)
        .addScaledVector(w, b * s)
        .addScaledVector(nn, c * s);
  const a = P(0, 0),
    b = P(0.28, 0.36, 0.05),
    c = P(0.28, -0.36, 0.05),
    d = P(0.62, 0.26, 0.03),
    e = P(0.62, -0.26, 0.03),
    f = P(1.05, 0, -0.05);
  const n1 = nn.clone().addScaledVector(w, -0.18).normalize(),
    n2 = nn.clone().addScaledVector(w, 0.18).normalize(),
    mid = P(0.45, 0);
  m.tri(a, b, mid, n1, col, ao);
  m.tri(b, d, mid, n1, col, ao);
  m.tri(d, f, mid, n1, col, ao);
  const c2 = col.map((v) => v * 0.93);
  m.tri(a, mid, c, n2, c2, ao);
  m.tri(c, mid, e, n2, c2, ao);
  m.tri(e, mid, f, n2, c2, ao);
};
const green = () => {
  const t = R(),
    v = 0.8 + R() * 0.45;
  return [L(0.15, 0.235, t) * v, L(0.235, 0.3, t) * v, L(0.05, 0.08, t) * v];
};
const brown = [0.095, 0.062, 0.048];
// twenty hanging twig bunches, box half size about (.75,.8,.75)
const HB = [0.78, 0.82, 0.78],
  proto = [];
for (let q = 0; q < 20; q++) {
  const lf = new M(),
    tw = new M(),
    tb = new M(),
    dens = L(0.75, 1.15, R());
  const st = [];
  for (let i = 0; i < 4; i++) {
    const a = i * 1.57 + R() * 1.2,
      l = 0.4 + R() * 0.35,
      y0 = 0.05 + R() * 0.45;
    const p = [V(0, y0, 0)];
    for (let j = 1; j <= 4; j++)
      p.push(V((Math.cos(a + j * 0.08) * l * j) / 4, y0 + 0.07 + 0.2 * Math.sin((j / 4) * 2.2) - (0.05 * j * j) / 8, (Math.sin(a + j * 0.08) * l * j) / 4));
    tube(tw, p, 0.011, 0.005, 4, brown, 0.8);
    tube(tb, p, 0.016, 0.011, 4, brown, 0.8);
    st.push(p);
  }
  const nT = Math.round(46 * dens);
  for (let i = 0; i < nT; i++) {
    const p = st[i % 4],
      u = R() * 3.99,
      k = Math.floor(u);
    const o = p[k].clone().lerp(p[k + 1], u - k);
    const a = Math.atan2(o.z, o.x) + (R() - 0.5) * 2.4,
      fly = R() < 0.45,
      out = fly ? 0.25 + R() * 0.34 : 0.08 + R() * 0.24,
      len = fly ? 0.05 + R() * 0.3 : 0.3 + R() * 0.62;
    const pts = [];
    for (let j = 0; j <= 7; j++) {
      const t = j / 7;
      pts.push(
        V(
          o.x + Math.cos(a) * out * (1 - Math.pow(1 - t, 2)),
          o.y + (fly ? 0.2 : 0.05) * Math.sin(t * 2.6) - len * Math.pow(t, 1.35),
          o.z + Math.sin(a) * out * (1 - Math.pow(1 - t, 2)),
        ),
      );
    }
    tube(tw, pts, 0.0042, 0.0018, 3, brown, 0.8);
    tube(tb, pts, 0.0105, 0.0065, 3, brown, 0.8);
    const n = Math.round(len * 38);
    for (let j = 0; j < n; j++) {
      const t = ((j + R()) / n) * 6.99,
        k = Math.floor(t),
        c = pts[k].clone().lerp(pts[k + 1], t - k);
      const b = R() * 6.28,
        d = V(Math.cos(b), -0.7 - R() * 0.9, Math.sin(b)).normalize();
      const nn = V(R() - 0.5, 0.75 + R() * 0.5, R() - 0.5).normalize();
      nn.addScaledVector(d, -nn.dot(d)).normalize();
      const r = Math.hypot(c.x, c.y * 0.8, c.z);
      leaf(lf, c, d, nn, 0.04 + R() * 0.02, green(), L(0.55, 1, Math.min(1, r / 0.6)));
    }
    if (1) {
      for (let j = 0; j < 5; j++) {
        const t = R() * 6.5,
          k = Math.floor(t),
          c = pts[k].clone().lerp(pts[k + 1], t - k),
          b = R() * 6.28,
          l = 0.1 + R() * 0.18;
        {
          const e = [c, V(c.x + Math.cos(b) * l * 0.6, c.y - l * 0.7, c.z + Math.sin(b) * l * 0.6)];
          tube(tw, e, 0.0022, 0.0014, 3, brown, 0.8);
          tube(tb, e, 0.0065, 0.005, 3, brown, 0.8);
        }
      }
    }
  }
  proto.push({ lf: lf.geo(), tw: tw.geo(), tb: tb.geo() });
}
const mat = (mode) =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader:
      'attribute vec3 col; attribute float ao; varying vec3 c,n; varying float a; uniform float k; void main(){ mat3 im=mat3(1.); vec4 p=vec4(position,1.); float ia=1.; \n#ifdef USE_INSTANCING\n im=mat3(instanceMatrix); p=instanceMatrix*p; ia=length(im[1])>0.?1.:1.; \n#endif\n c=col; a=ao; vec3 q=(modelMatrix*p).xyz; n=normalize(normalMatrix*im*normal); gl_Position=projectionMatrix*viewMatrix*vec4(q,1.); }',
    fragmentShader: `varying vec3 c,n; varying float a; uniform vec4 cr; uniform vec2 res; void main(){ ${mode === 'c' ? 'vec3 v=pow(c*mix(.62,1.,a),vec3(1./2.2)); gl_FragColor=vec4(v,1.);' : 'vec3 m=normalize(n)*(gl_FrontFacing?1.:-1.); gl_FragColor=vec4(m.xy*.5+.5,a,1.);'} }`,
  });
const mC = mat('c'),
  mN = mat('n');
const tree = (o) => {
  // returns {trunk rings, branches geo, clusters}
  const H = o.H,
    wood = new M(),
    fine = new M(),
    cl = [],
    rings = [];
  const bx = R() * 6.28,
    bend = o.bend;
  const cx = (y) => {
    const t = y / H;
    return [
      Math.cos(bx) * bend * Math.sin(t * 2.6) * H * 0.5 + Math.cos(bx * 3) * 0.02 * H * Math.sin(t * 7),
      Math.sin(bx) * bend * Math.sin(t * 2.6) * H * 0.5 + Math.sin(bx * 3) * 0.02 * H * Math.sin(t * 6),
    ];
  };
  const rad = (y) => {
    const t = y / H;
    return o.r * (Math.pow(1 - t, 0.85) * 0.97 + 0.03) + o.r * 0.5 * Math.exp(-y / 0.35);
  };
  for (let i = 0; i <= 30; i++) {
    const y = (H * 0.97 * i) / 30,
      [x, z] = cx(y);
    rings.push([x, y, z, ...Array.from({ length: 10 }, (_, k) => rad(y) * (1 + 0.05 * Math.sin(k * 2.1 + i)))]);
  }
  const pts = [];
  for (let i = 0; i <= 60; i++) {
    const y = (H * 0.99 * i) / 60,
      [x, z] = cx(y);
    pts.push(V(x, y, z));
  }
  const white = (y, u) => {
    const b = Math.exp(-y / (H * 0.045)),
      s = R();
    const v = s < 0.03 + 0.5 * b ? 0.1 : 0.46 + 0.24 * R();
    const k = y > H * 0.72 ? L(1, 0.35, (y - H * 0.72) / (H * 0.28)) : 1;
    return [v * k * 1.02, v * k * 0.98, v * k * 0.92];
  };
  const tk = new M();
  for (let i = 0; i < 60; i++) tube(tk, [pts[i], pts[i + 1]], rad(pts[i].y), rad(pts[i + 1].y), 12, white, 1);
  const bi = { p: [], n: [], i: [] };
  const B = (p, r0, r1) => {
    tube(wood, p, r0, r1, 5, (y, u) => (r0 > 0.03 ? [0.3, 0.27, 0.25] : brown), 0.75);
    let U = 0;
    const base = bi.p.length / 3;
    for (let i = 0; i < p.length; i++) {
      const d = (p[i + 1] || p[i])
          .clone()
          .sub(p[i - 1] || p[i])
          .normalize(),
        s = V(d.z, 0, -d.x).normalize(),
        t = d.clone().cross(s),
        r = L(r0, r1, i / (p.length - 1));
      for (let k = 0; k < 3; k++) {
        const a = k * 2.094,
          n = s.clone().multiplyScalar(Math.cos(a)).addScaledVector(t, Math.sin(a));
        bi.p.push(p[i].x + n.x * r, p[i].y + n.y * r, p[i].z + n.z * r);
        bi.n.push(n.x, n.y, n.z);
      }
      if (i)
        for (let k = 0; k < 3; k++) {
          const a = base + (i - 1) * 3 + k,
            b = base + (i - 1) * 3 + ((k + 1) % 3);
          bi.i.push(a, b, a + 3, b, b + 3, a + 3);
        }
    }
  };
  const put = (p, s, yaw) => {
    cl.push({ p, s, yaw, rep: (R() * 20) | 0 });
  };
  let ga = R() * 6.28;
  for (let i = 0; i < o.nb; i++) {
    const t = L(o.base, 0.97, Math.pow((i + 0.5) / o.nb, 0.92)),
      y = t * H,
      [x, z] = cx(y);
    ga += 2.39996 + (R() - 0.5) * 0.5;
    const len = o.w * H * Math.pow(Math.sin(Math.PI * Math.pow((t - o.base + 0.05) / (1.05 - o.base), 0.78)), 0.75) * (0.75 + R() * 0.45),
      up = L(0.55, 1.35, t) * o.up;
    const p = [];
    for (let j = 0; j <= 6; j++) {
      const u = j / 6;
      p.push(V(x + Math.cos(ga + u * 0.25) * len * u, y + len * (up * u - 0.62 * up * u * u * (1.1 - t * 0.5)), z + Math.sin(ga + u * 0.25) * len * u));
    }
    B(p, Math.max(0.012, rad(y) * 0.34), 0.007);
    const n = Math.max(1, Math.round(len / o.sp));
    for (let j = 0; j < n; j++) {
      const u = L(0.32, 1, (j + 0.6) / n) * 5.99,
        k = Math.floor(u),
        q = p[k].clone().lerp(p[k + 1], u - k);
      const a = ga + (j % 2 ? 1 : -1) * (0.7 + R() * 0.6),
        l = (0.35 + R() * 0.5) * (o.sp * 1.1) * (j === n - 1 ? 0.2 : 1);
      const e = V(q.x + Math.cos(a) * l, q.y + 0.12 * l, q.z + Math.sin(a) * l);
      B(
        [
          q,
          q
            .clone()
            .lerp(e, 0.5)
            .add(V(0, 0.06 * l, 0)),
          e,
        ],
        0.012,
        0.006,
      );
      put(e, o.cs * (0.85 + R() * 0.4), R() * 6.28);
    }
  }
  for (let i = 0; i < 4; i++) {
    const y = H * (0.9 + 0.03 * i),
      [x, z] = cx(y);
    put(V(x + (R() - 0.5) * 0.3, y, z + (R() - 0.5) * 0.3), o.cs * (0.75 - 0.1 * i), R() * 6.28);
  }
  return { H, rings, tk, wood, cl, bi };
};
const A = tree({ H: 18.5, r: 0.155, bend: 0.035, nb: 46, base: 0.22, w: 0.2, up: 1.0, sp: 0.78, cs: 1.08 }),
  Bb = tree({ H: 9.5, r: 0.075, bend: 0.07, nb: 40, base: 0.09, w: 0.25, up: 1.2, sp: 0.62, cs: 0.8 });
console.log('clusters', A.cl.length, Bb.cl.length);
let SS = 3;
const shot = (sc, cam, w, h, m, vis) => {
  rnd.setSize(w * SS, h * SS, false);
  rnd.setClearColor(0, 0);
  sc.overrideMaterial = m;
  rnd.render(sc, cam);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(rnd.domElement, 0, 0, w, h);
  return c;
};
// twig cards
for (const bare of [0, 1]) {
  const T = bare ? 128 : 256;
  SS = bare ? 6 : 4;
  const C = document.createElement('canvas');
  C.width = C.height = T * 8;
  const g = C.getContext('2d');
  proto.forEach((q, i) => {
    const sc = new THREE.Scene();
    if (!bare) sc.add(new THREE.Mesh(q.lf, mC));
    sc.add(new THREE.Mesh(bare ? q.tb : q.tw, mC));
    for (let v = 0; v < 3; v++) {
      const a = v === 2 ? 1 : 0,
        b = v === 0 ? 1 : 2;
      const e = [V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)];
      const ha = HB[a] * 1.1,
        hb = HB[b] * 1.1;
      const cam = new THREE.OrthographicCamera(-ha, ha, hb, -hb, 0.01, 10);
      const d = e[a].clone().cross(e[b]);
      cam.up.copy(e[b]);
      cam.position.copy(d).multiplyScalar(4);
      cam.lookAt(0, 0, 0);
      const j = i * 3 + v;
      g.drawImage(shot(sc, cam, T, T, mC), (j % 8) * T, ((j / 8) | 0) * T);
    }
  });
  await save(`bir_${bare ? 'w' : 'c'}.png`, C);
}
// side views
const info = {};
for (const [name, t] of [
  ['birA', A],
  ['birB', Bb],
]) {
  let mr = 0,
    top = 0;
  for (const c of t.cl) {
    mr = Math.max(mr, Math.hypot(c.p.x, c.p.z) + 0.75 * c.s);
    top = Math.max(top, c.p.y + 0.95 * c.s);
  }
  const W = mr * 2.04,
    Hh = Math.max(top, t.H) + 0.12;
  info[name] = { w: W, h: Hh, tw: 512, th: 1024, cols: 4, rows: 2, views: 8 };
  console.log(name, 'w', W.toFixed(2), 'h', Hh.toFixed(2));
  for (const bare of [0, 1]) {
    SS = bare ? 6 : 4;
    const sc = new THREE.Scene(),
      g = new THREE.Group();
    sc.add(g);
    g.add(new THREE.Mesh(t.tk.geo(), mC), new THREE.Mesh(t.wood.geo(), mC));
    for (let r = 0; r < 20; r++) {
      const L2 = t.cl.filter((c) => c.rep === r);
      if (!L2.length) continue;
      for (const G of bare ? [proto[r].tb] : [proto[r].lf, proto[r].tw]) {
        const im = new THREE.InstancedMesh(G, mC, L2.length);
        L2.forEach((c, i) => im.setMatrixAt(i, new THREE.Matrix4().compose(c.p, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), c.yaw), V(c.s, c.s, c.s))));
        im.frustumCulled = false;
        g.add(im);
      }
    }
    for (const mode of ['a', 'n']) {
      const T = bare ? 256 : 512,
        C = document.createElement('canvas');
      C.width = T * 4;
      C.height = T * 4;
      const x = C.getContext('2d');
      for (let v = 0; v < 8; v++) {
        const a = (v / 8) * 6.283185;
        const cam = new THREE.OrthographicCamera(-W / 2, W / 2, Hh, 0, 0.01, 80);
        cam.position.set(Math.sin(a) * 30, 0, Math.cos(a) * 30);
        cam.lookAt(0, 0, 0);
        x.drawImage(shot(sc, cam, T, T * 2, mode === 'a' ? mC : mN), (v % 4) * T, ((v / 4) | 0) * T * 2);
      }
      await save(`${name}_${bare ? 'w' : ''}${mode}.png`, C);
    }
  }
}
const q16 = (a, k) => Array.from(a, (v) => Math.max(-32767, Math.min(32767, Math.round((v / k) * 32767))));
const b64 = (u) => {
  const b = new Uint8Array(u.buffer);
  let s = '';
  for (let i = 0; i < b.length; i += 8000) s += String.fromCharCode(...b.subarray(i, i + 8000));
  return btoa(s);
};
const out = { info };
for (const [name, t] of [
  ['birA', A],
  ['birB', Bb],
]) {
  const n = t.bi.p.length / 3,
    v = new Int16Array(n * 6);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) {
      v[i * 6 + k] = Math.round((t.bi.p[i * 3 + k] / 24) * 32767);
      v[i * 6 + 3 + k] = Math.round(t.bi.n[i * 3 + k] * 32767);
    }
  }
  out[name] = {
    cl: t.cl.map((c) => {
      const C = Math.cos(c.yaw),
        S = Math.sin(c.yaw);
      return [c.p.x, c.p.y, c.p.z, C, 0, -S, 0, 1, 0, S, 0, C, HB[0] * c.s, HB[1] * c.s, HB[2] * c.s, c.rep].map((v) => Math.round(v * 1000) / 1000);
    }),
    trunk: t.rings.map((r) => r.map((v) => Math.round(v * 1000) / 1000)),
    v: b64(v),
    i: b64(new Uint16Array(t.bi.i)),
  };
  console.log(name, 'branch verts', n);
}
await save('birch.json', new Blob([JSON.stringify(out)]));
