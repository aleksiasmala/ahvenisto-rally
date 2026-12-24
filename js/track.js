// Track geometry and ground surface. No rendering here, so it also runs in Node for tests.
// World frame: x = east, y = up, z = south, metres. "l" is lateral offset, positive to the right.
(function (root) {
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  // cheap value noise
  const hash = (i, j) => { let h = (i * 374761393 + j * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  // the same as hash() of the four corners around the point, with the products shared: this is called more than anything else
  const mixh = h => { h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const h = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) | 0, a = mixh(h), b = mixh((h + 374761393) | 0), c = mixh((h + 668265263) | 0), d = mixh((h + 1043026656) | 0), e = a + (b - a) * u; return e + (c + (d - c) * u - e) * v; };
  const fbm = (x, y) => noise(x, y) * 0.55 + noise(x * 2.1 + 7, y * 2.1 - 3) * 0.3 + noise(x * 4.3 - 5, y * 4.3 + 11) * 0.15;
  const inPoly = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };

  const LINE = 40;            // start / finish line, metres from s = 0
  const DECK = 13;            // half length of the bridge deck
  const PADDOCK = [[141, -52], [152, 12], [155, 71], [173, 112], [220, 106], [258, 64], [212, 0], [160, -70], [114, -141], [85, -153], [100, -105]];

  class Track {
    constructor(d) {
      this.d = d; const N = (this.N = d.N);
      this.x = Float64Array.from(d.x); this.z = Float64Array.from(d.z); this.y = Float64Array.from(d.y);
      this.tx = new Float64Array(N); this.tz = new Float64Array(N); this.k = new Float64Array(N);
      this.hw = new Float64Array(N); this.bank = new Float64Array(N); this.gy = new Float64Array(N);
      const w = i => ((i % N) + N) % N; this.w = w; this.LINE = LINE; this.DECK = DECK;
      this.upS = d.cross ? d.cross[0] : -1e5; this.loS = d.cross ? d.cross[1] : -1e5; // where the lap crosses itself, if it does
      for (let i = 0; i < N; i++) { const a = w(i - 1), b = w(i + 1); let x = this.x[b] - this.x[a], z = this.z[b] - this.z[a]; const l = Math.hypot(x, z); this.tx[i] = x / l; this.tz[i] = z / l; this.gy[i] = (this.y[b] - this.y[a]) / l; }
      for (let i = 0; i < N; i++) { const a = w(i - 3), b = w(i + 3); let t = Math.atan2(this.tz[b], this.tx[b]) - Math.atan2(this.tz[a], this.tx[a]); if (t > Math.PI) t -= 2 * Math.PI; if (t < -Math.PI) t += 2 * Math.PI; this.k[i] = t / 6; }
      this.k = this.smooth(this.k, 5);
      for (let i = 0; i < N; i++) {
        const ds = Math.min(w(i - 2690), w(2690 - i)); // the pit straight is widest
        const strt = i > 2640 || i < 235 ? 1 - Math.max(0, i < 235 ? sstep(150, 235, i) : 1 - sstep(2640, 2730, i)) : 0;
        this.hw[i] = d.hw ? d.hw[i] + clamp(Math.abs(this.k[i]) * 14, 0, 0.7) : 4.7 + 2.1 * strt + clamp(Math.abs(this.k[i]) * 32, 0, 1.3); this.bank[i] = clamp(-this.k[i] * 1.5, -0.06, 0.06);
      }
      this.hw = this.smooth(this.hw, 8); this.bank = this.smooth(this.bank, 9);
      this.buildHash(); this.notes = this.makeNotes(); this.barriers();
    }
    smooth(a, s) { const N = a.length, r = Math.ceil(s * 3), o = new Float64Array(N), g = []; let q = 0; for (let k = -r; k <= r; k++) { const v = Math.exp(-k * k / (2 * s * s)); g.push(v); q += v; } for (let i = 0; i < N; i++) { let v = 0; for (let k = -r; k <= r; k++) v += a[(i + k + 4 * N) % N] * g[k + r]; o[i] = v / q; } return o; }
    buildHash() { this.cells = new Map(); for (let i = 0; i < this.N; i++) { const key = Math.floor(this.x[i] / 20) + ',' + Math.floor(this.z[i] / 20); (this.cells.get(key) || this.cells.set(key, []).get(key)).push(i); } }
    nearest(x, z, y) { // global search, used for resets only
      let b = 1e9, bi = 0; for (let i = 0; i < this.N; i++) { const dx = x - this.x[i], dz = z - this.z[i], dy = y == null ? 0 : (y - this.y[i]) * 3, d = dx * dx + dz * dz + dy * dy; if (d < b) { b = d; bi = i; } } return bi;
    }
    // project onto the centreline near a known s; out = {s, l, hw}
    project(x, z, hint, out) {
      const N = this.N, PX = this.x, PZ = this.z; let i = this.w(Math.round(hint)), b = 1e9, bi = i;
      for (let k = i - 12; k <= i + 12; k++) { const j = k < 0 ? k + N : k >= N ? k - N : k, dx = x - PX[j], dz = z - PZ[j], d = dx * dx + dz * dz; if (d < b) { b = d; bi = j; } }
      if (b > 40 && (bi === this.w(i - 12) || bi === this.w(i + 12))) { for (let k = -60; k <= 60; k++) { const j = this.w(i + k), dx = x - this.x[j], dz = z - this.z[j], d = dx * dx + dz * dz; if (d < b) { b = d; bi = j; } } }
      const dx = x - this.x[bi], dz = z - this.z[bi], a = clamp(dx * this.tx[bi] + dz * this.tz[bi], -0.7, 0.7);
      const s = bi + a, i0 = Math.floor(s), f = s - i0, p = i0 < 0 ? i0 + N : i0 >= N ? i0 - N : i0, q = p + 1 < N ? p + 1 : 0;
      const cx = lerp(this.x[p], this.x[q], f), cz = lerp(this.z[p], this.z[q], f), tx = lerp(this.tx[p], this.tx[q], f), tz = lerp(this.tz[p], this.tz[q], f);
      out.s = s < 0 ? s + this.N : s >= this.N ? s - this.N : s; out.l = -(x - cx) * tz + (z - cz) * tx; out.i = p; out.j = q; out.f = f; out.hw = lerp(this.hw[p], this.hw[q], f); return out;
    }
    at(arr, s) { const i = Math.floor(s), f = s - i; if (i >= 0 && i + 1 < this.N) { const a = arr[i]; return a + (arr[i + 1] - a) * f; } return lerp(arr[this.w(i)], arr[this.w(i + 1)], f); }
    pos(s, l, o = {}) { const x = this.at(this.x, s), z = this.at(this.z, s), tx = this.at(this.tx, s), tz = this.at(this.tz, s); o.x = x - tz * l; o.z = z + tx * l; o.tx = tx; o.tz = tz; o.y = this.roadY(s, l); return o; }
    // small-scale roughness, depends on the surface that is laid down
    micro(s, l) {
      if (this.surf === 0) return (noise(s * 0.22, l * 0.5) - 0.5) * 0.022;
      if (this.surf === 1) { const rut = Math.exp(-Math.pow((Math.abs(l - this.lineAt(s)) - 0.85) / 0.35, 2)); return (noise(s * 0.45, l * 0.9) - 0.5) * 0.06 + (noise(s * 0.09, l * 0.3) - 0.5) * 0.07 - rut * 0.045; }
      const rut = Math.exp(-Math.pow((Math.abs(l - this.lineAt(s)) - 0.85) / 0.4, 2)); return (noise(s * 0.3, l * 0.8) - 0.5) * 0.04 - rut * 0.03;
    }
    lineAt(s) { return this.line ? this.at(this.line, s) : 0; }
    roadY(s, l) { return this.at(this.y, s) + this.at(this.bank, s) * l - 0.0022 * l * l + this.micro(s, l); }
    // shape beside the road, d = metres outside the road edge
    verge(d) {
      const dip = -0.05 * clamp(d, 0, 1.2) - 0.42 * Math.exp(-Math.pow((d - 3.1) / 1.15, 2));
      if (this.surf === 2) return dip * 0.45 + 0.5 * Math.exp(-Math.pow((d - 1.25) / 0.62, 2)) + 0.16 * sstep(0.2, 2, d);
      return dip;
    }
    dem(x, z) { const D = this.d.dem; const a = clamp((x - D.x0) / D.g, 0, D.nx - 1.001), b = clamp((z - D.z0) / D.g, 0, D.nz - 1.001), i = a | 0, j = b | 0, u = a - i, v = b - j, h = D.h, n = D.nx; return lerp(lerp(h[j * n + i], h[j * n + i + 1], u), lerp(h[(j + 1) * n + i], h[(j + 1) * n + i + 1], u), v); }

    // lay the stage for a surface: 0 asphalt, 1 gravel, 2 snow. Builds a 1 m ground grid.
    build(surf) {
      this.surf = surf; if (!this.line) this.makeLine();
      const D = this.d.dem, X0 = (this.gx0 = D.x0), Z0 = (this.gz0 = D.z0), W = (this.gw = (D.nx - 1) * D.g + 1), H = (this.gh = (D.nz - 1) * D.g + 1);
      const G = (this.grid = new Float32Array(W * H)), DE = (this.dist = new Float32Array(W * H).fill(99)), SI = (this.sidx = new Int16Array(W * H).fill(-1));
      const N = this.N, legW = new Float32Array(W * H), legH = new Float32Array(W * H), best = new Float32Array(W * H), bs = new Int16Array(W * H).fill(-1);
      const RAD = 24, out = {};
      // split the lap into legs so nearby parts of the lap blend instead of fighting
      const legs = 14, L = Math.ceil(N / legs);
      const flush = (list) => { for (const c of list) { const s = bs[c], x = X0 + (c % W), z = Z0 + ((c / W) | 0); this.project(x, z, s, out); const d = Math.abs(out.l) - out.hw; bs[c] = -1; best[c] = 0; const t = clamp(d / 16, 0, 1); if (t >= 1) continue; const y = this.at(this.y, out.s) + this.at(this.bank, out.s) * clamp(out.l, -out.hw - 1, out.hw + 1) - 0.0022 * out.hw * out.hw + (d > 0 ? this.verge(d) : 0); const a = (1 - t) * (1 - t) / (t * t + 0.0015); legW[c] += a; legH[c] += a * y; if (d < DE[c]) { DE[c] = d; SI[c] = Math.round(out.s) % N; } } };
      for (let g = 0; g < legs; g++) {
        const list = [];
        for (let i = g * L; i < Math.min(N, (g + 1) * L); i++) {
          const fromUp = Math.abs(i - this.upS); if (fromUp < DECK) continue;
          const nearX = fromUp < 60, cx = Math.round(this.x[i] - X0), cz = Math.round(this.z[i] - Z0), R = RAD + 1;
          for (let b = Math.max(0, cz - R); b <= Math.min(H - 1, cz + R); b++) for (let a = Math.max(0, cx - R); a <= Math.min(W - 1, cx + R); a++) {
            const dx = X0 + a - this.x[i], dz = Z0 + b - this.z[i], d2 = dx * dx + dz * dz; if (d2 > RAD * RAD) continue; const c = b * W + a;
            if (bs[c] < 0) { if (nearX && this.lowClear(X0 + a, Z0 + b)) continue; list.push(c); bs[c] = i; best[c] = d2; } else if (d2 < best[c]) { best[c] = d2; bs[c] = i; }
          }
        }
        flush(list);
      }
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const c = j * W + i, x = X0 + i, z = Z0 + j; let h = this.dem(x, z) + (fbm(x * 0.07, z * 0.07) - 0.5) * 1.3 * sstep(5, 20, DE[c]); if (legW[c] > 0) h = (legH[c] + h * 0.6) / (legW[c] + 0.6); h += (noise(x * 0.5, z * 0.5) - 0.5) * 0.13 * sstep(0.6, 3, DE[c]); G[c] = h; }
      // ponds sit in shallow basins
      this.waterY = this.d.water.map(p => { let m = 1e9, xs = p.map(q => q[0]), zs = p.map(q => q[1]); for (const q of p) m = Math.min(m, this.ground(q[0], q[1])); const x0 = Math.max(X0, Math.floor(Math.min(...xs) - 6)), x1 = Math.min(X0 + W - 1, Math.ceil(Math.max(...xs) + 6)), z0 = Math.max(Z0, Math.floor(Math.min(...zs) - 6)), z1 = Math.min(Z0 + H - 1, Math.ceil(Math.max(...zs) + 6)); const y = m - 0.25; for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (inPoly(p, x, z)) { const c = (z - Z0) * W + x - X0; if (DE[c] > 3) G[c] = Math.min(G[c], y - 0.9); } return y; });
      return this;
    }
    lowClear(x, z) { const o = this._lc || (this._lc = {}); let b = 1e9; for (let k = -26; k <= 26; k += 2) { const j = this.w(this.loS + k), d = Math.hypot(x - this.x[j], z - this.z[j]); if (d < b) { b = d; o.k = j; } } if (b > 14) return false; this.project(x, z, o.k, o); return Math.abs(o.l) - o.hw < 1.7; }
    ground(x, z) { const a = clamp(x - this.gx0, 0, this.gw - 1.001), b = clamp(z - this.gz0, 0, this.gh - 1.001), i = a | 0, j = b | 0, u = a - i, v = b - j, G = this.grid, c = j * this.gw + i; return lerp(lerp(G[c], G[c + 1], u), lerp(G[c + this.gw], G[c + this.gw + 1], u), v); }
    distAt(x, z) { const i = clamp(Math.round(x - this.gx0), 0, this.gw - 1), j = clamp(Math.round(z - this.gz0), 0, this.gh - 1); return this.dist[j * this.gw + i]; }

    // what is under a point: height, normal, surface kind. hint = last known s
    query(x, z, hint, o) { return this.slope(x, z, this.level(x, z, hint, o)); }
    // only the place on the road and the height: enough for points that are likely to be in the air
    level(x, z, hint, o) {
      this.project(x, z, hint, o); const d = Math.abs(o.l) - o.hw; o.d = d; if (d >= 0.9) { o.y = this.ground(x, z); return o; }
      const y = this.roadY(o.s, o.l); o.y = d > 0 ? lerp(y, this.ground(x, z), sstep(0, 0.9, d)) : y; return o;
    }
    // the rest, for a point that level() has just been asked about
    slope(x, z, o) {
      const d = o.d;
      if (d < 0.9) {
        const s = o.s, l = o.l, e = 0.35, ys = (this.roadY(s + e, l) - this.roadY(s - e, l)) / (2 * e), yl = (this.roadY(s, l + e) - this.roadY(s, l - e)) / (2 * e);
        const tx = lerp(this.tx[o.i], this.tx[o.j], o.f), tz = lerp(this.tz[o.i], this.tz[o.j], o.f); const gx = ys * tx - yl * tz, gz = ys * tz + yl * tx, m = 1 / Math.sqrt(gx * gx + gz * gz + 1);
        o.nx = -gx * m; o.ny = m; o.nz = -gz * m; o.kind = d < 0 ? this.surf : 3; return o;
      }
      const e = 0.6, gx = (this.ground(x + e, z) - this.ground(x - e, z)) / (2 * e), gz = (this.ground(x, z + e) - this.ground(x, z - e)) / (2 * e), m = 1 / Math.sqrt(gx * gx + gz * gz + 1);
      o.nx = -gx * m; o.ny = m; o.nz = -gz * m; o.kind = d < 2 ? 3 : this.surf === 2 ? 5 : 4; return o;
    }

    // minimum-curvature style line inside the road
    makeLine() {
      const N = this.N, off = new Float64Array(N), st = 4, M = Math.floor(N / st), P = [];
      for (let i = 0; i < M; i++) P.push({ i: i * st, o: 0, m: this.hw[i * st] - 1.35 });
      const X = p => this.x[p.i] - this.tz[p.i] * p.o, Z = p => this.z[p.i] + this.tx[p.i] * p.o;
      for (let it = 0; it < 900; it++) for (let q = 0; q < M; q++) { const a = P[(q + M - 1) % M], b = P[q], c = P[(q + 1) % M], a2 = P[(q + M - 3) % M], c2 = P[(q + 3) % M]; const mx = (X(a) + X(c)) * 0.42 + (X(a2) + X(c2)) * 0.08, mz = (Z(a) + Z(c)) * 0.42 + (Z(a2) + Z(c2)) * 0.08; const l = -(mx - this.x[b.i]) * this.tz[b.i] + (mz - this.z[b.i]) * this.tx[b.i]; b.o = clamp(b.o + (l - b.o) * 0.7, -b.m, b.m); }
      for (let i = 0; i < N; i++) { const a = P[Math.min(M - 1, (i / st) | 0)], b = P[(((i / st) | 0) + 1) % M]; off[i] = lerp(a.o, b.o, (i % st) / st); }
      this.line = this.smooth(off, 4);
      const px = new Float64Array(N), pz = new Float64Array(N); for (let i = 0; i < N; i++) { px[i] = this.x[i] - this.tz[i] * this.line[i]; pz[i] = this.z[i] + this.tx[i] * this.line[i]; }
      const k = new Float64Array(N); for (let i = 0; i < N; i++) { const a = this.w(i - 5), c = this.w(i + 5), ax = px[i] - px[a], az = pz[i] - pz[a], bx = px[c] - px[i], bz = pz[c] - pz[i]; let t = Math.atan2(bz, bx) - Math.atan2(az, ax); if (t > Math.PI) t -= 2 * Math.PI; if (t < -Math.PI) t += 2 * Math.PI; k[i] = t / ((Math.hypot(ax, az) + Math.hypot(bx, bz)) / 2); }
      this.lineK = this.smooth(k, 4);
    }
    // target speeds along the racing line for a given grip
    speeds(mu, acc, brk, vmax) {
      const N = this.N, v = new Float64Array(N); for (let i = 0; i < N; i++) { const kv = (this.gy[this.w(i + 8)] - this.gy[this.w(i - 8)]) / 16; const g = Math.max(5.5, 9.81 + Math.min(0, kv) * 700); v[i] = Math.min(vmax, Math.sqrt(mu * g / Math.max(Math.abs(this.lineK[i]), 0.0015))); }
      for (let p = 0; p < 2; p++) { for (let i = 2 * N - 1; i >= 0; i--) { const a = i % N, b = (i + 1) % N; v[a] = Math.min(v[a], Math.sqrt(v[b] * v[b] + 2 * brk * (1 + this.gy[a] * 1.2))); } for (let i = 0; i < 2 * N; i++) { const a = i % N, b = (i + 1) % N; v[b] = Math.min(v[b], Math.sqrt(v[a] * v[a] + 2 * acc * Math.max(0.12, 1 - v[a] / vmax))); } }
      return v;
    }
    makeNotes() {
      const N = this.N, k = this.k, c = []; let cur = null;
      for (let i = 0; i < N; i++) if (Math.abs(k[i]) > 0.0075) { const g = Math.sign(k[i]); if (!cur || cur.g !== g || i - cur.b > 16) c.push((cur = { a: i, b: i, g, ang: 0, mk: 0, mi: i })); cur.b = i; cur.ang += Math.abs(k[i]); if (Math.abs(k[i]) > cur.mk) { cur.mk = Math.abs(k[i]); cur.mi = i; } }
      const o = []; for (const q of c) { const deg = q.ang * 57.3, r = 1 / q.mk; if (deg < 9 || q.b - q.a < 10) continue; let sev = r < 21 ? 1 : r < 28 ? 2 : r < 38 ? 3 : r < 58 ? 4 : r < 95 ? 5 : 6; const len = q.b - q.a, pos = (q.mi - q.a) / len; o.push({ s: q.a, e: q.b, dir: q.g, sev, hair: sev <= 2 && deg > 125, long: len > 95, tight: pos > 0.66 && len > 45 && sev < 6, open: pos < 0.3 && len > 45 && sev < 6 }); }
      // crests: strong negative vertical curvature
      for (const n of o) { n.crest = false; for (let i = n.s - 22; i < n.s + 18; i++) if (this.gy[this.w(i + 10)] - this.gy[this.w(i - 10)] < -0.075) n.crest = true; }
      for (let i = 0; i < o.length; i++) { const nx = o[(i + 1) % o.length]; let gap = nx.s - o[i].e; if (gap < 0) gap += N; o[i].gap = gap; }
      return o;
    }
    // guard rails: distance from the road edge on each side, 0 = open to the forest
    barriers() {
      const N = this.N; this.bl = new Float32Array(N); this.br = new Float32Array(N); this.tl = new Uint8Array(N); this.tr = new Uint8Array(N);
      const set = (arr, a, b, d) => { for (let i = a; i <= b; i++) arr[this.w(i)] = d; };
      set(this.bl, 2660, N + 215, 5.5); set(this.br, 2700, N + 175, 5.2); // pit straight
      for (const n of this.notes) { const out = n.dir > 0 ? this.bl : this.br, ty = n.dir > 0 ? this.tl : this.tr; if (n.sev <= 4) { set(out, n.s - 10, n.e + 26, 7.5); for (let i = Math.round(lerp(n.s, n.e, 0.25)); i <= n.e + 6; i++) ty[this.w(i)] = 1; } else set(out, n.s - 12, n.e + 12, 6.5); }
      set(this.bl, this.upS - 46, this.upS + 46, 1.0); set(this.br, this.upS - 46, this.upS + 46, 1.0);
      set(this.bl, this.loS - 17, this.loS + 17, 1.15); set(this.br, this.loS - 17, this.loS + 17, 1.15);
      // ease offsets in and out so the rail never jumps sideways
      for (const a of [this.bl, this.br]) for (let p = 0; p < 40; p++) for (let i = 0; i < N; i++) { const l = a[this.w(i - 1)], r = a[this.w(i + 1)]; if (a[i] && l && a[i] > l + 0.14) a[i] = l + 0.14; if (a[i] && r && a[i] > r + 0.14) a[i] = r + 0.14; }
    }
  }
  root.TrackLib = { Track, clamp, lerp, sstep, noise, fbm, hash, inPoly, PADDOCK, LINE };
  if (typeof module !== 'undefined') module.exports = root.TrackLib;
})(typeof window !== 'undefined' ? window : globalThis);
