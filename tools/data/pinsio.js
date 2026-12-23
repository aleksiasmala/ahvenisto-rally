// Bake the Pinsiö track (data/pinsio.json, tex/pin_det.webp, tex/pin_land.webp) from the files that fetch.js downloads: NLS topographic database, 2 m elevation model, aerial photo 2020, Luke forest inventory 2023.
const fs = require('fs'),
  sharp = require('sharp');
const { read } = require('../lib/shp.js'),
  { game, work } = require('../lib/paths.js');
const G = game('/');
const E0 = 311000,
  N0 = 6830200,
  X0 = -960,
  Z0 = -1440,
  W = 2000,
  H = 2800,
  GD = 4;
const w2 = (e, n) => [e - E0, N0 - n];
const bb = [E0 + X0 - 50, N0 - Z0 - H - 50, E0 + X0 + W + 50, N0 - Z0 + 50];
const r1 = (v) => Math.round(v * 10) / 10,
  r2 = (v) => Math.round(v * 100) / 100;
const B = work('map/');
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
  lerp = (a, b, t) => a + (b - a) * t;
(async () => {
  const { fromFile } = await import('geotiff');
  const tf = await fromFile(work('dem.tif')),
    im = await tf.getImage(),
    [ox, oy] = im.getOrigin();
  const c0 = Math.floor((bb[0] - ox) / 2),
    r0 = Math.floor((oy - bb[3]) / 2),
    cw = Math.ceil((bb[2] - bb[0]) / 2) + 2,
    ch = Math.ceil((bb[3] - bb[1]) / 2) + 2;
  const DM = (await im.readRasters({ window: [c0, r0, c0 + cw, r0 + ch] }))[0];
  const dem = (x, z) => {
    const a = clamp((x + E0 - ox) / 2 - 0.5 - c0, 0, cw - 1.001),
      b = clamp((oy - (N0 - z)) / 2 - 0.5 - r0, 0, ch - 1.001),
      i = a | 0,
      j = b | 0,
      u = a - i,
      v = b - j,
      k = j * cw + i;
    return lerp(lerp(DM[k], DM[k + 1], u), lerp(DM[k + cw], DM[k + cw + 1], u), v);
  };
  // ---- the route
  const L = read(B + 'l_M4212L_v', bb),
    nm = (e) => e.a.TEKSTI || '';
  const chain = (name, from) => {
    const S = L.filter((e) => nm(e) === name).map((e) => e.pts[0].map((p) => [p[0], p[1]]));
    let out = [],
      cur = from,
      used = new Set();
    for (;;) {
      let b = null;
      S.forEach((s, i) => {
        if (b || used.has(i)) return;
        for (const r of [0, 1]) {
          const a = r ? s.at(-1) : s[0];
          if (Math.hypot(a[0] - cur[0], a[1] - cur[1]) < 2.5) {
            b = [i, r ? [...s].reverse() : s];
            break;
          }
        }
      });
      if (!b) break;
      used.add(b[0]);
      out.push(...(out.length ? b[1].slice(1) : b[1]));
      cur = out.at(-1);
    }
    return out;
  };
  const cut = (p, q) => {
    let b = 1e9,
      k = 0;
    p.forEach((a, i) => {
      const d = Math.hypot(a[0] - q[0], a[1] - q[1]);
      if (d < b) {
        b = d;
        k = i;
      }
    });
    return p.slice(0, k + 1);
  };
  const J1 = [311038.51, 6831378.13],
    J2 = [311750.39, 6829645.3],
    J3 = [310334.01, 6829125.67];
  const V = chain('Virtasentie', J1),
    R = cut(chain('Rajalantie', J3), J2).reverse(),
    P = cut(chain('Pinsiöntie', J3), J1);
  const len = (p) => p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0);
  console.log('Virtasentie', len(V) | 0, 'Rajalantie', len(R) | 0, 'Pinsiontie', len(P) | 0);
  const res = (p, st) => {
    const o = [p[0]];
    let c = 0;
    for (let i = 1; i < p.length; i++) {
      let a = p[i - 1],
        b = p[i],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]),
        t = st - c;
      while (t <= l) {
        o.push([a[0] + ((b[0] - a[0]) * t) / l, a[1] + ((b[1] - a[1]) * t) / l]);
        t += st;
      }
      c = l - (t - st);
    }
    return o;
  };
  // each leg on its own, then a fillet between legs
  const legs = [
    [V, 1],
    [R, 2],
    [P, 3],
  ].map(([p, k]) => ({
    k,
    p: res(
      p.map((q) => w2(...q)),
      1,
    ),
  }));
  const fil = (a, b, rad) => {
    // trim both legs so an arc of radius rad joins them
    const A = a.p,
      Bp = b.p;
    const dir = (p, i, j) => {
      const x = p[j][0] - p[i][0],
        z = p[j][1] - p[i][1],
        l = Math.hypot(x, z);
      return [x / l, z / l];
    };
    let da = dir(A, A.length - 30, A.length - 8),
      db = dir(Bp, 8, 30);
    const C = A.at(-1);
    const ang = Math.acos(clamp(da[0] * db[0] + da[1] * db[1], -1, 1)),
      T = Math.min(rad * Math.tan(ang / 2), 41);
    const n = Math.round(T);
    const pa = A[A.length - 1 - n],
      pb = Bp[n];
    a.p = A.slice(0, A.length - n);
    b.p = Bp.slice(n);
    const arc = [];
    const cr = da[0] * db[1] - da[1] * db[0],
      s = Math.sign(cr),
      r = T / Math.tan(ang / 2);
    da = dir(A, A.length - 1 - n - 6, A.length - 1 - n);
    const cx = pa[0] - da[1] * s * r,
      cz = pa[1] + da[0] * s * r;
    let a0 = Math.atan2(pa[1] - cz, pa[0] - cx),
      a1 = Math.atan2(pb[1] - cz, pb[0] - cx);
    let d = a1 - a0;
    while (d * s < 0) d += s * 2 * Math.PI;
    const m = Math.max(4, Math.round(Math.abs(d) * r));
    const rb = Math.hypot(pb[0] - cx, pb[1] - cz);
    for (let i = 1; i < m; i++) {
      const t = i / m,
        q = a0 + d * t,
        R = lerp(r, rb, t);
      arc.push([cx + Math.cos(q) * R, cz + Math.sin(q) * R]);
    }
    console.log('junction turn', (ang * 57.3).toFixed(0), 'deg radius', r.toFixed(1), 'cut', n);
    return { k: 0, p: arc };
  };
  const f1 = fil(legs[0], legs[1], 11.5),
    f2 = fil(legs[1], legs[2], 11.5),
    f3 = fil(legs[2], legs[0], 10.5);
  const seq = [legs[0], f1, legs[1], f2, legs[2], f3];
  let pts = [],
    kd = [];
  for (const q of seq)
    for (const p of q.p) {
      pts.push(p);
      kd.push(q.k);
    }
  const smooth = (a, s) => {
    const N = a.length,
      r = Math.ceil(s * 3),
      g = [];
    let q = 0;
    for (let k = -r; k <= r; k++) {
      const v = Math.exp((-k * k) / (2 * s * s));
      g.push(v);
      q += v;
    }
    return a.map((_, i) => {
      let v = 0;
      for (let k = -r; k <= r; k++) v += a[(i + k + N * 4) % N] * g[k + r];
      return v / q;
    });
  };
  let sx = smooth(
      pts.map((p) => p[0]),
      3.6,
    ),
    sz = smooth(
      pts.map((p) => p[1]),
      3.6,
    );
  // resample to about one metre, closed
  const M = sx.length;
  let D = [0];
  for (let i = 1; i <= M; i++) D.push(D[i - 1] + Math.hypot(sx[i % M] - sx[i - 1], sz[i % M] - sz[i - 1]));
  const TL = D[M],
    N = Math.round(TL);
  const st = TL / N;
  const x = [],
    z = [],
    kk = [];
  let j = 0;
  const off = 6;
  for (let i = 0; i < N; i++) {
    const t = (i * st + off) % TL;
    if (t < D[j]) j = 0;
    while (D[j + 1] < t) j++;
    const u = (t - D[j]) / (D[j + 1] - D[j]);
    x.push(lerp(sx[j], sx[(j + 1) % M], u));
    z.push(lerp(sz[j], sz[(j + 1) % M], u));
    kk.push(kd[j]);
  }
  let y = x.map((_, i) => {
    const a = (i + N - 1) % N,
      b = (i + 1) % N;
    let tx = x[b] - x[a],
      tz = z[b] - z[a];
    const l = Math.hypot(tx, tz);
    tx /= l;
    tz /= l;
    return [-1.5, 0, 1.5].reduce((s, o) => s + dem(x[i] - tz * o, z[i] + tx * o), 0) / 3;
  });
  y = smooth(y, 4);
  const hw = smooth(
    kk.map((k) => (k === 1 ? 2.85 : k === 2 ? 2.85 : k === 3 ? 3.35 : 4.3)),
    6,
  );
  const g = y.map((v, i) => (y[(i + 5) % N] - y[(i + N - 5) % N]) / 10);
  console.log(
    'N',
    N,
    'step',
    st.toFixed(4),
    'height',
    Math.min(...y).toFixed(1),
    Math.max(...y).toFixed(1),
    'steepest',
    (Math.max(...g.map(Math.abs)) * 100).toFixed(1) + '%',
  );
  const names = [];
  {
    let c = -1;
    kk.forEach((k, i) => {
      if (k && k !== c) {
        c = k;
        names.push([i, ['', 'Virtasentie', 'Rajalantie', 'Pinsiöntie'][k]]);
      }
    });
  }
  const cells = new Map();
  x.forEach((v, i) => {
    const k = Math.floor(v / 20) + ',' + Math.floor(z[i] / 20);
    (cells.get(k) || cells.set(k, []).get(k)).push(i);
  });
  const dist = (a, b, R = 60) => {
    let m = R;
    const n = Math.ceil(R / 20),
      cx = Math.floor(a / 20),
      cz = Math.floor(b / 20);
    for (let i = -n; i <= n; i++)
      for (let j = -n; j <= n; j++)
        for (const k of cells.get(cx + i + ',' + (cz + j)) || []) {
          const d = Math.hypot(a - x[k], b - z[k]);
          if (d < m) m = d;
        }
    return m;
  };
  // ---- aerial photo at 1 m
  const fd = fs.openSync(work('ortho1.raw')),
    AW = W,
    AH = H,
    ph = Buffer.alloc(AW * AH * 3);
  const L0 = E0 + X0 - 308000,
    T0 = 6834000 - (N0 - Z0);
  for (let j = 0; j < AH; j++) fs.readSync(fd, ph, j * AW * 3, AW * 3, ((T0 + j) * 6000 + L0) * 3);
  const px = (a, b) => {
    const i = clamp(Math.round(a - X0 - 0.5), 0, AW - 1),
      j = clamp(Math.round(b - Z0 - 0.5), 0, AH - 1);
    return (j * AW + i) * 3;
  };
  const inP = (p, a, b) => {
    let c = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const q = p[i],
        r = p[j];
      if (q[1] > b !== r[1] > b && a < ((r[0] - q[0]) * (b - q[1])) / (r[1] - q[1]) + q[0]) c = !c;
    }
    return c;
  };
  const simp = (p, e) => {
    if (p.length < 4) return p;
    const keep = new Uint8Array(p.length);
    keep[0] = keep[p.length - 1] = 1;
    const go = (a, b) => {
      let m = 0,
        k = -1;
      const dx = p[b][0] - p[a][0],
        dz = p[b][1] - p[a][1],
        l = Math.hypot(dx, dz) || 1e-9;
      for (let i = a + 1; i < b; i++) {
        const d = l < 1e-6 ? Math.hypot(p[i][0] - p[a][0], p[i][1] - p[a][1]) : Math.abs((p[i][0] - p[a][0]) * dz - (p[i][1] - p[a][1]) * dx) / l;
        if (d > m) {
          m = d;
          k = i;
        }
      }
      if (m > e) {
        keep[k] = 1;
        go(a, k);
        go(k, b);
      }
    };
    if (Math.hypot(p[0][0] - p.at(-1)[0], p[0][1] - p.at(-1)[1]) < 0.5) {
      const h = p.length >> 1;
      keep[h] = 1;
      go(0, h);
      go(h, p.length - 1);
    } else go(0, p.length - 1);
    return p.filter((_, i) => keep[i]);
  };
  const conv = (l, e = 0.5) =>
    simp(
      l.map((q) => w2(q[0], q[1])),
      e,
    ).map((q) => [r1(q[0]), r1(q[1])]);
  // ---- land polygons
  const LP = read(B + 'm_M4212L_p', bb),
    cls = (c) => LP.filter((e) => e.a.LUOKKA === c);
  const poly = (e) => ({ p: conv(e.pts[0]), h: e.pts.slice(1).map((q) => conv(q)) });
  const fields = cls('32611').map((e) => {
    const q = poly(e);
    let sx2 = 0,
      sy2 = 0,
      A = 0;
    const p = q.p;
    for (let i = 0; i < p.length - 1; i++) {
      const dx = p[i + 1][0] - p[i][0],
        dz = p[i + 1][1] - p[i][1],
        l = Math.hypot(dx, dz),
        t = 2 * Math.atan2(dz, dx);
      sx2 += Math.cos(t) * l * l;
      sy2 += Math.sin(t) * l * l;
      A += p[i][0] * p[i + 1][1] - p[i + 1][0] * p[i][1];
    }
    q.a = r1(((Math.atan2(sy2, sx2) / 2 + Math.PI) % Math.PI) * 10) / 10;
    const xs = p.map((v) => v[0]),
      zs = p.map((v) => v[1]);
    const s = [0, 0, 0];
    let n = 0;
    for (let k = 0; k < 4000 && n < 300; k++) {
      const a = lerp(Math.min(...xs), Math.max(...xs), (k * 0.7548776662) % 1),
        b = lerp(Math.min(...zs), Math.max(...zs), (k * 0.569840291) % 1);
      if (a < X0 || a > X0 + W || b < Z0 || b > Z0 + H || !inP(p, a, b)) continue;
      const o = px(a, b);
      n++;
      for (let c = 0; c < 3; c++) s[c] += ph[o + c];
    }
    q.m = s.map((v) => Math.round(v / Math.max(1, n)));
    q.A = Math.round(Math.abs(A / 2));
    return q;
  });
  fields.forEach((f) => {
    const [r, g2, b] = f.m,
      l = (r + g2 + b) / 3,
      war = (r - b) / l;
    f.c = l > 150 || war > 0.36 ? 1 : 2;
  });
  console.log('fields', fields.length, 'hay', fields.filter((f) => f.c === 1).length, 'cereal', fields.filter((f) => f.c === 2).length);
  const VW = read(B + 'n_M4212L_p', bb).filter((e) => e.a.LUOKKA === '39110');
  const wat = read(B + 'm_M4212L_p', bb).filter((e) => /^362|^36313/.test(e.a.LUOKKA));
  const water = wat.filter((e) => e.a.LUOKKA === '36200').map((e) => conv(e.pts[0], 0.8));
  const str = read(B + 'm_M4212L_v', bb)
    .filter((e) => /^3631[12]/.test(e.a.LUOKKA))
    .map((e) => ({ w: e.a.LUOKKA === '36312' ? 2.6 : 0.9, p: conv(e.pts[0], 0.35) }));
  const roads = L.filter((e) => /^12(1|316|314)/.test(e.a.LUOKKA) && e.a.LUOKKA !== '12313').map((e) => ({
    w: { 12122: 6.5, 12131: 5.8, 12132: 4.4, 12141: 3.2, 12316: 2.3, 12314: 2.6 }[e.a.LUOKKA] || 3,
    v: e.a.PAALLY === '2' ? 1 : 0,
    p: conv(e.pts[0], 0.3),
  }));
  const stones = read(B + 'm_M4212L_s', bb)
    .filter((e) => /^34[26]00/.test(e.a.LUOKKA))
    .map((e) => w2(...e.pts[0][0]).map(r1));
  const cliff = cls('34100').map((e) => conv(e.pts[0], 0.8));
  const wire = read(B + 'j_M4212L_v', bb).map((e) => ({ h: e.a.LUOKKA === '22311' ? 1 : 0, p: conv(e.pts[0], 0.2) }));
  // ---- buildings with their real roof colour
  const bl = read(B + 'r_M4212L_p', bb)
    .filter((e) => /^422/.test(e.a.LUOKKA))
    .map((e) => {
      const p = conv(e.pts[0], 0.15);
      const cx = p.slice(0, -1).reduce((s, q) => s + q[0], 0) / (p.length - 1),
        cz = p.slice(0, -1).reduce((s, q) => s + q[1], 0) / (p.length - 1);
      const smp = [];
      const xs = p.map((v) => v[0]),
        zs = p.map((v) => v[1]);
      for (let a = Math.min(...xs); a <= Math.max(...xs); a += 0.9)
        for (let b = Math.min(...zs); b <= Math.max(...zs); b += 0.9) {
          const ia = cx + (a - cx) * 1.12,
            ib = cz + (b - cz) * 1.12;
          if (!inP(p, ia, ib) || a < X0 || a > X0 + W || b < Z0 || b > Z0 + H) continue;
          const o = px(a, b);
          smp.push([ph[o], ph[o + 1], ph[o + 2]]);
        }
      smp.sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]));
      const hi = smp.slice(Math.floor(smp.length * 0.55), Math.ceil(smp.length * 0.95));
      const m = [0, 1, 2].map((c) => (hi.length ? Math.round(hi.reduce((s, q) => s + q[c], 0) / hi.length) : 110));
      return { k: { 42211: 1, 42221: 2, 42231: 3, 42241: 4 }[e.a.LUOKKA] || 0, p: p.slice(0, -1), r: m };
    });
  // split every footprint into rectangles so each part can carry its own gable roof
  let moved = 0,
    parts = 0;
  for (const b of bl) {
    let p = b.p;
    for (let it = 0; it < 12; it++) {
      let m = 1e9,
        q = null,
        h = 0;
      for (let i = 0; i < p.length; i++) {
        const a = p[i],
          c = p[(i + 1) % p.length];
        for (let u = 0; u < 1; u += 0.2) {
          const X = lerp(a[0], c[0], u),
            Z = lerp(a[1], c[1], u);
          for (let n = 0; n < N; n += 2) {
            const d = Math.hypot(X - x[n], Z - z[n]) - hw[n];
            if (d < m) {
              m = d;
              q = [X - x[n], Z - z[n]];
              h = n;
            }
          }
        }
      }
      if (m > 3.2 || m > 50) break;
      if (it === 0) moved++;
      const l = Math.hypot(...q) || 1,
        cx = p.reduce((s, e) => s + e[0], 0) / p.length - x[h],
        cz = p.reduce((s, e) => s + e[1], 0) / p.length - z[h],
        cl = Math.hypot(cx, cz);
      p = p.map((e) => [r1(e[0] + (cx / cl) * Math.max(0.5, 3.4 - m)), r1(e[1] + (cz / cl) * Math.max(0.5, 3.4 - m))]);
    }
    b.p = p;
    let bi = 0,
      bl2 = 0;
    for (let i = 0; i < p.length; i++) {
      const a = p[i],
        c = p[(i + 1) % p.length],
        l = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (l > bl2) {
        bl2 = l;
        bi = i;
      }
    }
    const a = p[bi],
      c = p[(bi + 1) % p.length],
      an = Math.atan2(c[1] - a[1], c[0] - a[0]),
      C = Math.cos(an),
      S = Math.sin(an);
    const lp = p.map((e) => [(e[0] - a[0]) * C + (e[1] - a[1]) * S, -(e[0] - a[0]) * S + (e[1] - a[1]) * C]);
    const uq = (v) => {
      const o = [...v].sort((a, b) => a - b),
        r = [];
      for (const e of o) if (!r.length || e - r.at(-1) > 0.7) r.push(e);
      return r;
    };
    const U = uq(lp.map((e) => e[0])),
      V2 = uq(lp.map((e) => e[1]));
    const nu = U.length - 1,
      nv = V2.length - 1;
    const F = [];
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) F.push(inP(lp, (U[i] + U[i + 1]) / 2, (V2[j] + V2[j + 1]) / 2) ? 1 : 0);
    const R = [];
    for (let g = 0; g < 5; g++) {
      let best = 0,
        B = null;
      for (let j0 = 0; j0 < nv; j0++)
        for (let i0 = 0; i0 < nu; i0++)
          for (let j1 = j0; j1 < nv; j1++)
            for (let i1 = i0; i1 < nu; i1++) {
              let ok = 1;
              for (let j = j0; j <= j1 && ok; j++)
                for (let i = i0; i <= i1; i++)
                  if (F[j * nu + i] !== 1) {
                    ok = 0;
                    break;
                  }
              if (!ok) continue;
              const w = U[i1 + 1] - U[i0],
                h = V2[j1 + 1] - V2[j0];
              if (w < 1.4 || h < 1.4) continue;
              if (w * h > best) {
                best = w * h;
                B = [i0, j0, i1, j1];
              }
            }
      if (!B || best < 5) break;
      const [i0, j0, i1, j1] = B;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) F[j * nu + i] = 2;
      const u = (U[i0] + U[i1 + 1]) / 2,
        v = (V2[j0] + V2[j1 + 1]) / 2;
      R.push(
        [a[0] + u * C - v * S, a[1] + u * S + v * C, U[i1 + 1] - U[i0], V2[j1 + 1] - V2[j0]]
          .map((e) => Math.round(e * 100) / 100)
          .concat(Math.round(an * 1000) / 1000),
      );
    }
    if (!R.length) {
      let u0 = 1e9,
        u1 = -1e9,
        v0 = 1e9,
        v1 = -1e9;
      for (const e of lp) {
        u0 = Math.min(u0, e[0]);
        u1 = Math.max(u1, e[0]);
        v0 = Math.min(v0, e[1]);
        v1 = Math.max(v1, e[1]);
      }
      const u = (u0 + u1) / 2,
        v = (v0 + v1) / 2;
      R.push([a[0] + u * C - v * S, a[1] + u * S + v * C, u1 - u0, v1 - v0].map((e) => Math.round(e * 100) / 100).concat(Math.round(an * 1000) / 1000));
    }
    b.q = R;
    parts += R.length;
    delete b.p;
  }
  console.log('buildings moved off the road', moved, 'roof parts', parts);
  const masts = read(B + 'j_M4212L_s', bb)
    .filter((e) => /^2239/.test(e.a.LUOKKA))
    .map((e) => w2(...e.pts[0][0]).map(r1));
  // side roads that meet the route: where, on which side, and their real names
  const joins = [];
  for (const e of L) {
    if (!/^12(1|316|314)/.test(e.a.LUOKKA) || /^(Virtasentie|Rajalantie|Pinsiöntie)$/.test(nm(e))) continue;
    const P2 = e.pts[0].map((q) => w2(q[0], q[1]));
    for (const [q, q2] of [
      [P2[0], P2[1]],
      [P2.at(-1), P2.at(-2)],
    ]) {
      let m = 1e9,
        k = 0;
      for (let i = 0; i < N; i++) {
        const d = Math.hypot(q[0] - x[i], q[1] - z[i]);
        if (d < m) {
          m = d;
          k = i;
        }
      }
      if (m > 7) continue;
      const a = (k + N - 1) % N,
        b = (k + 1) % N,
        tx = x[b] - x[a],
        tz = z[b] - z[a];
      const l2 = Math.hypot(tx, tz),
        dx = q2[0] - q[0],
        dz = q2[1] - q[1],
        dl = Math.hypot(dx, dz) || 1;
      const side = (dx * -tz + dz * tx) / (l2 * dl);
      joins.push({ s: k, g: side > 0 ? 1 : -1, n: nm(e), c: +e.a.LUOKKA, a: r2(Math.atan2(dz, dx)) });
    }
  }
  joins.sort((a, b) => a.s - b.s);
  console.log('side roads', joins.length, [...new Set(joins.map((j) => j.n).filter(Boolean))].join(', '));
  // ---- forest raster, 4 m: R canopy, G conifer share, B height in 0.15 m
  const nx = W / GD,
    nz = H / GD;
  const lum = new Float32Array(AW * AH),
    con = new Uint8Array(AW * AH);
  for (let i = 0; i < AW * AH; i++) {
    const r = ph[i * 3],
      g2 = ph[i * 3 + 1],
      b = ph[i * 3 + 2];
    lum[i] = r * 0.3 + g2 * 0.55 + b * 0.15;
    con[i] = lum[i] < 88 && g2 >= r - 2 && g2 > b - 8 ? 1 : 0;
  }
  const T = new Uint8Array(nx * nz);
  const mark = (p, v, h) => {
    const xs = p.map((q) => q[0]),
      zs = p.map((q) => q[1]);
    for (let j = Math.max(0, Math.floor((Math.min(...zs) - Z0) / GD)); j < Math.min(nz, (Math.max(...zs) - Z0) / GD + 1); j++)
      for (let i = Math.max(0, Math.floor((Math.min(...xs) - X0) / GD)); i < Math.min(nx, (Math.max(...xs) - X0) / GD + 1); i++) {
        const a = X0 + (i + 0.5) * GD,
          b = Z0 + (j + 0.5) * GD;
        if (inP(p, a, b) && !(h || []).some((q) => inP(q, a, b))) T[j * nx + i] = v;
      }
  };
  for (const e of VW) mark(conv(e.pts[0]), 4);
  for (const e of cls('32800'))
    mark(
      conv(e.pts[0]),
      2,
      e.pts.slice(1).map((q) => conv(q)),
    );
  for (const e of cls('35411')) mark(conv(e.pts[0]), 2);
  for (const f of fields) mark(f.p, 1, f.h);
  for (const p of water) mark(p, 3);
  for (const e of wat) mark(conv(e.pts[0]), 3);
  const near = new Uint8Array(nx * nz);
  for (const b of bl) {
    const cx = b.q[0][0],
      cz = b.q[0][1],
      R = b.k === 1 ? 20 : 11;
    for (let j = -6; j <= 6; j++)
      for (let i = -6; i <= 6; i++)
        if (Math.hypot(i, j) * GD < R) {
          const a = Math.floor((cx - X0) / GD) + i,
            c = Math.floor((cz - Z0) / GD) + j;
          if (a >= 0 && c >= 0 && a < nx && c < nz) near[c * nx + a] = 1;
        }
  }
  const vm = JSON.parse(fs.readFileSync(work('forest.json')));
  const vs = (k, a, b) => {
    const q = vm[k],
      u = clamp((a + E0 - q.x0) / 16 - 0.5, 0, q.nx - 1.001),
      v = clamp((q.y0 - (N0 - b)) / 16 - 0.5, 0, q.ny - 1.001),
      i = u | 0,
      j = v | 0,
      f = u - i,
      g2 = v - j,
      n = (i, j) => {
        const t = q.v[j * q.nx + i];
        return t > 32000 ? 0 : t;
      };
    return lerp(lerp(n(i, j), n(i + 1, j), f), lerp(n(i, j + 1), n(i + 1, j + 1), f), g2);
  };
  const out = Buffer.alloc(nx * nz * 3);
  let st0 = [0, 0, 0];
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      let c = 0,
        m = 0,
        m2 = 0;
      for (let b = -1; b < 5; b++)
        for (let a = -1; a < 5; a++) {
          const k = clamp(j * 4 + b, 0, AH - 1) * AW + clamp(i * 4 + a, 0, AW - 1);
          c += con[k];
          m += lum[k];
          m2 += lum[k] * lum[k];
        }
      c /= 36;
      m /= 36;
      const sd = Math.sqrt(Math.max(0, m2 / 36 - m * m));
      const a = X0 + (i + 0.5) * GD,
        b = Z0 + (j + 0.5) * GD,
        t = T[j * nx + i];
      const rough = clamp((sd - 13) / 14, 0, 1) * clamp((150 - m) / 40, 0, 1);
      const cov = vs('latvuspeitto', a, b) / 100,
        ht = vs('keskipituus', a, b) / 10,
        pi = vs('manty', a, b),
        sp = vs('kuusi', a, b),
        de = vs('koivu', a, b) + vs('muulp', a, b),
        tot = pi + sp + de + 1;
      let f;
      if (t === 3) f = 0;
      else if (t === 1 || t === 2) f = clamp(c * 1.5 + rough * 0.5 - 0.42, 0, 1) * (t === 1 ? 0.9 : 1);
      else if (near[j * nx + i]) f = clamp(c * 1.4 + rough * 0.35 - 0.2, 0, 1);
      else f = clamp(Math.max(c * 1.2, cov * (0.45 + 0.75 * rough), rough * 0.8) * (ht < 3 && c < 0.3 ? 0.45 : 1), 0, 1);
      const cs = clamp(0.65 * c * 1.25 + (0.35 * (pi + sp)) / tot, 0, 1);
      const h = clamp(Math.max(ht, c > 0.4 ? 11 : 6) + (c > 0.5 ? 2 : 0), 3, 30);
      const o = (j * nx + i) * 3;
      out[o] = Math.round(f * 255);
      out[o + 1] = Math.round(cs * 255);
      out[o + 2] = Math.round(h / 0.15);
      if (f > 0.5) st0[0]++;
      st0[1] += f > 0.5 && cs > 0.5 ? 1 : 0;
    }
  console.log('forest cells', ((st0[0] / (nx * nz)) * 100).toFixed(0) + '%, conifer', ((st0[1] / st0[0]) * 100).toFixed(0) + '%');
  // pine share against spruce goes in its own small raster
  const px16 = [];
  for (let j = 0; j < H / 16; j++)
    for (let i = 0; i < W / 16; i++) {
      const a = X0 + i * 16 + 8,
        b = Z0 + j * 16 + 8,
        p = vs('manty', a, b),
        s = vs('kuusi', a, b);
      px16.push(Math.round((p / (p + s + 1)) * 9));
    }
  const hx = W / GD + 1,
    hz = H / GD + 1,
    HB = Buffer.alloc(hx * hz * 3),
    raw = new Float32Array(hx * hz);
  const base = Math.floor(Math.min(...y)) - 30,
    DS = 0.05,
    del = Buffer.alloc(hx * hz);
  let worst = 0,
    h0 = 0;
  for (let j = 0; j < hz; j++)
    for (let i = 0; i < hx; i++) {
      const v = (dem(X0 + i * GD, Z0 + j * GD) - base) / DS,
        k = j * hx + i;
      const pr = i && j ? raw[k - 1] + raw[k - hx] - raw[k - hx - 1] : i ? raw[k - 1] : j ? raw[k - hx] : (h0 = Math.round(v));
      const e = clamp(Math.round(v - pr), -127, 127);
      raw[k] = pr + e;
      del[k] = e + 128;
      if (k) worst = Math.max(worst, Math.abs(raw[k] - v));
    }
  console.log('height coding error, m', (worst * DS).toFixed(2));

  // field and yard detail from the photo: brightness against its surroundings, forest left neutral
  {
    const S = 16,
      gw = W / S,
      gh = H / S,
      ms = new Float32Array(gw * gh),
      mc = new Float32Array(gw * gh);
    const ok = (i, j) => out[((j >> 2) * nx + (i >> 2)) * 3] < 90;
    for (let j = 0; j < AH; j++)
      for (let i = 0; i < AW; i++)
        if (ok(i, j)) {
          const k = ((j / S) | 0) * gw + ((i / S) | 0);
          ms[k] += lum[j * AW + i];
          mc[k]++;
        }
    const bl2 = (a) => {
      const o = new Float32Array(a.length);
      for (let j = 0; j < gh; j++)
        for (let i = 0; i < gw; i++) {
          let s = 0;
          for (let b = -2; b <= 2; b++) for (let c = -2; c <= 2; c++) s += a[clamp(j + b, 0, gh - 1) * gw + clamp(i + c, 0, gw - 1)];
          o[j * gw + i] = s;
        }
      return o;
    };
    const A1 = bl2(ms),
      A2 = bl2(mc);
    const det = Buffer.alloc(AW * AH);
    for (let j = 0; j < AH; j++)
      for (let i = 0; i < AW; i++) {
        const u = clamp(i / S - 0.5, 0, gw - 1.001),
          v = clamp(j / S - 0.5, 0, gh - 1.001),
          a = u | 0,
          b = v | 0,
          f = u - a,
          g2 = v - b,
          k = b * gw + a;
        const q = (A) => lerp(lerp(A[k], A[k + 1], f), lerp(A[k + gw], A[k + gw + 1], f), g2);
        const c = q(A2);
        const t = (j >> 2) * nx + (i >> 2);
        const fo = clamp((out[t * 3] - 40) / 70, 0, 1);
        const rel = c > 20 ? lum[j * AW + i] / (q(A1) / c) : 1;
        det[j * AW + i] = Math.round(clamp(128 + lerp((rel - 1) * 190, 0, fo), 0, 255));
      }
    await sharp(det, { raw: { width: AW, height: AH, channels: 1 } })
      .blur(0.5)
      .webp({ quality: 62, effort: 5 })
      .toFile(G + 'tex/pin_det.webp');
  }
  await sharp(out, { raw: { width: nx, height: nz, channels: 3 } })
    .webp({ lossless: true, effort: 5 })
    .toFile(G + 'tex/pin_land.webp');
  const data = {
    kind: 'road',
    name: 'Pinsiö',
    N,
    len: TL,
    x: x.map(r2),
    z: z.map(r2),
    y: y.map((v) => Math.round(v * 1000) / 1000),
    hw: hw.map(r2),
    names,
    dem: { x0: X0, z0: Z0, g: GD, nx: hx, nz: hz, base, q: DS, h0, d: del.toString('base64') },
    masts,
    joins,
    land: { g: GD, nx, nz },
    pine: { g: 16, nx: W / 16, nz: H / 16, v: px16.join('') },
    fields: fields.map((f) => ({ p: f.p, h: f.h, a: f.a, c: f.c })),
    meadow: cls('32800').map((e) => conv(e.pts[0])),
    water,
    stream: str,
    roads,
    buildings: bl,
    wire,
    stones,
    cliff,
    cross: null,
    wet: [],
    grass: [],
    wood: [],
  };
  fs.writeFileSync(G + 'data/pinsio.json', JSON.stringify(data));
  for (const f of ['data/pinsio.json', 'tex/pin_det.webp', 'tex/pin_land.webp']) console.log(f, (fs.statSync(G + f).size / 1e3) | 0, 'kB');
  console.log(
    'buildings',
    bl.length,
    'within 60 m',
    bl.filter((b) => dist(b.q[0][0], b.q[0][1]) < 60).length,
    'streams',
    str.length,
    'wires',
    wire.length,
    'stones',
    stones.length,
    'water',
    water.length,
  );
  console.log(JSON.stringify(names));
  // preview: forest raster + vectors + route
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1400">`;
  const pl = (p, s) => (svg += `<polyline points="${p.map((q) => ((q[0] - X0) / 2).toFixed(1) + ',' + ((q[1] - Z0) / 2).toFixed(1)).join(' ')}" ${s}/>`);
  for (const f of fields) pl(f.p, `fill="${f.c === 1 ? '#cfd86b' : '#d9b45a'}" fill-opacity=".45"`);
  for (const s of str) pl(s.p, `fill="none" stroke="#39f" stroke-width="${s.w > 1 ? 1.6 : 0.7}"`);
  for (const p of water) pl(p, 'fill="#24f"');
  for (const r of roads) pl(r.p, 'fill="none" stroke="#fff" stroke-width="1"');
  for (const w of wire) pl(w.p, 'fill="none" stroke="#f0f" stroke-width="1"');
  for (const b of bl)
    for (const q of b.q) {
      const C = Math.cos(q[4]),
        S = Math.sin(q[4]),
        f = (u, v) => [q[0] + u * C - v * S, q[1] + u * S + v * C];
      pl(
        [f(-q[2] / 2, -q[3] / 2), f(q[2] / 2, -q[3] / 2), f(q[2] / 2, q[3] / 2), f(-q[2] / 2, q[3] / 2), f(-q[2] / 2, -q[3] / 2)],
        `fill="rgb(${b.r})" stroke="#000" stroke-width=".4"`,
      );
    }
  pl(
    x.map((v, i) => [v, z[i]]),
    'fill="none" stroke="#f00" stroke-width="2.4"',
  );
  svg += '</svg>';
  const pv = Buffer.alloc(nx * nz * 3);
  for (let i = 0; i < nx * nz; i++) {
    const f = out[i * 3] / 255,
      c = out[i * 3 + 1] / 255;
    pv[i * 3] = lerp(190, lerp(120, 20, c), f);
    pv[i * 3 + 1] = lerp(190, lerp(150, 80, c), f);
    pv[i * 3 + 2] = lerp(175, lerp(60, 40, c), f);
  }
  await sharp(
    await sharp(pv, { raw: { width: nx, height: nz, channels: 3 } })
      .resize(1000, 1400, { kernel: 'nearest' })
      .png()
      .toBuffer(),
  )
    .composite([{ input: Buffer.from(svg) }])
    .jpeg({ quality: 88 })
    .toFile(work('preview.jpg'));
})().catch((e) => {
  console.log('ERR', e);
  process.exit(1);
});
