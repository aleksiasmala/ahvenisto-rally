// A closed loop of real country roads. The land is far bigger than a circuit, so the fine ground grid is kept only near the road.
// No rendering here, so it also runs in Node for tests.
(function (root) {
  const T0 = root.TrackLib || require('./track.js'); const { Track, clamp, lerp, sstep, noise, fbm, inPoly } = T0;
  const T = 32, RAD = 26, S1 = T + 1;
  const bytes = s => { if (typeof Buffer !== 'undefined') return Buffer.from(s, 'base64'); const a = atob(s), u = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) u[i] = a.charCodeAt(i); return u; };
  const segDist = (px, pz, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t); };

  class RoadTrack extends Track {
    constructor(d) {
      if (!d.dem.h) { // heights are stored as differences from a simple prediction
        const D = d.dem, e = bytes(D.d), h = (D.h = new Float32Array(D.nx * D.nz)), r = new Int32Array(h.length); for (let j = 0, k = 0; j < D.nz; j++) for (let i = 0; i < D.nx; i++, k++) { r[k] = (i && j ? r[k - 1] + r[k - D.nx] - r[k - D.nx - 1] : i ? r[k - 1] : j ? r[k - D.nx] : D.h0) + e[k] - 128; h[k] = r[k] * D.q + D.base; } D.d = null;
        // the lake bed
        d.lake = d.water.map(p => { let m = 1e9; for (let j = 0; j < D.nz; j++) for (let i = 0; i < D.nx; i++) if (inPoly(p, D.x0 + i * D.g, D.z0 + j * D.g)) m = Math.min(m, h[j * D.nx + i]); for (let j = 0; j < D.nz; j++) for (let i = 0; i < D.nx; i++) if (inPoly(p, D.x0 + i * D.g, D.z0 + j * D.g)) h[j * D.nx + i] = m - 1.3; return m + 0.12; });
      }
      super(d); const D = d.dem; this.gx0 = D.x0; this.gz0 = D.z0; this.gw = (D.nx - 1) * D.g + 1; this.gh = (D.nz - 1) * D.g + 1; this.far(); this.sideRoads();
    }
    // rough distance to the route everywhere, 8 m cells, by two sweeps
    far() { const G = (this.fg = 8), W = (this.fw = Math.ceil(this.gw / G) + 1), H = (this.fh = Math.ceil(this.gh / G) + 1), F = (this.ff = new Float32Array(W * H).fill(1e4)); for (let i = 0; i < this.N; i++) { const a = Math.round((this.x[i] - this.gx0) / G), b = Math.round((this.z[i] - this.gz0) / G), k = b * W + a; F[k] = Math.min(F[k], Math.hypot(this.gx0 + a * G - this.x[i], this.gz0 + b * G - this.z[i])); } const q = Math.SQRT2 * G; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i; let v = F[k]; if (i) v = Math.min(v, F[k - 1] + G); if (j) { v = Math.min(v, F[k - W] + G); if (i) v = Math.min(v, F[k - W - 1] + q); if (i < W - 1) v = Math.min(v, F[k - W + 1] + q); } F[k] = v; } for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) { const k = j * W + i; let v = F[k]; if (i < W - 1) v = Math.min(v, F[k + 1] + G); if (j < H - 1) { v = Math.min(v, F[k + W] + G); if (i < W - 1) v = Math.min(v, F[k + W + 1] + q); if (i) v = Math.min(v, F[k + W - 1] + q); } F[k] = v; } }
    farAt(x, z) { const a = clamp((x - this.gx0) / this.fg, 0, this.fw - 1.001), b = clamp((z - this.gz0) / this.fg, 0, this.fh - 1.001), i = a | 0, j = b | 0, u = a - i, v = b - j, k = j * this.fw + i, F = this.ff, W = this.fw; return lerp(lerp(F[k], F[k + 1], u), lerp(F[k + W], F[k + W + 1], u), v); }
    // side roads as a 1 m raster: 0 none, 1 beside, 2 on it
    sideRoads() { const W = this.gw, H = this.gh, X0 = this.gx0, Z0 = this.gz0, R = (this.side = new Uint8Array(W * H)); for (const r of this.d.roads) for (let q = 1; q < r.p.length; q++) { const a = r.p[q - 1], b = r.p[q], e = r.w / 2 + 2.4; for (let z = Math.max(Z0, Math.floor(Math.min(a[1], b[1]) - e)); z <= Math.min(Z0 + H - 1, Math.max(a[1], b[1]) + e); z++) for (let x = Math.max(X0, Math.floor(Math.min(a[0], b[0]) - e)); x <= Math.min(X0 + W - 1, Math.max(a[0], b[0]) + e); x++) { const d = segDist(x, z, a, b); if (d > e) continue; const k = (z - Z0) * W + x - X0; R[k] = Math.max(R[k], d < r.w / 2 + 0.2 ? 2 : 1); } } }
    sideAt(x, z) { const i = Math.round(x - this.gx0), j = Math.round(z - this.gz0); return i < 0 || j < 0 || i >= this.gw || j >= this.gh ? 0 : this.side[j * this.gw + i]; }
    // gravel country roads have a real ditch, except where a side road or a yard joins
    ditch(d, fill) { const v = -0.06 * clamp(d, 0, 1.0) - 0.62 * fill * Math.exp(-Math.pow((d - 2.7) / 1.05, 2)); if (this.surf === 2) return v * 0.6 + fill * 0.42 * Math.exp(-Math.pow((d - 1.05) / 0.55, 2)) + 0.14 * sstep(0.2, 2, d); return v; }
    // most of the traffic keeps to the middle, so the wheel tracks wander less than the racing line does
    lineAt(s) { return this.line ? this.at(this.line, s) * 0.45 : 0; }
    base(x, z) { return this.dem(x, z) + (fbm(x * 0.07, z * 0.07) - 0.5) * 0.55 * sstep(5, 24, this.farAt(x, z)) + (noise(x * 0.5, z * 0.5) - 0.5) * 0.07; }

    build(surf) {
      this.surf = surf; if (!this.line) this.makeLine(); const X0 = this.gx0, Z0 = this.gz0, N = this.N; const TW = (this.tw = Math.ceil(this.gw / T)), TH = (this.th = Math.ceil(this.gh / T)); this.tiles = new Array(TW * TH).fill(null);
      // the lap is cut into legs at its sharp corners so that both arms of a hairpin blend
      const cut = new Set([0]); for (const n of this.d.names) cut.add(n[0] % N); for (let i = 0; i < N; i += 215) { let ok = true; for (const c of cut) if (Math.abs(c - i) < 110 || N - Math.abs(c - i) < 110) ok = false; if (ok) cut.add(i); } const C = [...cut].sort((a, b) => a - b), leg = new Uint8Array(N); C.forEach((c, k) => { for (let i = c; i < (C[k + 1] || N); i++) leg[i] = k; });
      const near = new Map(); for (let i = 0; i < N; i++) { const a = this.x[i] - X0, b = this.z[i] - Z0; for (let v = Math.max(0, Math.floor((b - RAD - 1) / T)); v <= Math.min(TH - 1, Math.floor((b + RAD + 1) / T)); v++) for (let u = Math.max(0, Math.floor((a - RAD - 1) / T)); u <= Math.min(TW - 1, Math.floor((a + RAD + 1) / T)); u++) { const k = v * TW + u; let q = near.get(k); if (!q) near.set(k, (q = new Map())); const l = leg[i]; let e = q.get(l); if (!e) q.set(l, (e = [])); e.push(i); } }
      const out = {}, R2 = RAD * RAD; const dit = []; for (const s of this.d.stream) for (let q = 1; q < s.p.length; q++) dit.push([s.p[q - 1], s.p[q], s.w]); const db = new Map(); for (const e of dit) { const [a, b] = e; for (let v = Math.floor((Math.min(a[1], b[1]) - Z0 - 4) / T); v <= Math.floor((Math.max(a[1], b[1]) - Z0 + 4) / T); v++) for (let u = Math.floor((Math.min(a[0], b[0]) - X0 - 4) / T); u <= Math.floor((Math.max(a[0], b[0]) - X0 + 4) / T); u++) { const k = v * TW + u; (db.get(k) || db.set(k, []).get(k)).push(e); } }
      for (const [k, legs] of near) {
        const tx = (k % TW) * T, tz = ((k / TW) | 0) * T; const g = new Float32Array(S1 * S1), ds = new Float32Array(S1 * S1).fill(99), si = new Int16Array(S1 * S1).fill(-1), ws = new Float32Array(S1 * S1), hs = new Float32Array(S1 * S1);
        for (const list of legs.values()) for (let j = 0; j < S1; j++) for (let i = 0; i < S1; i++) {
          const x = X0 + tx + i, z = Z0 + tz + j; let b = R2, bi = -1; for (const n of list) { const dx = x - this.x[n], dz = z - this.z[n], q = dx * dx + dz * dz; if (q < b) { b = q; bi = n; } } if (bi < 0) continue;
          this.project(x, z, bi, out); const c = j * S1 + i, al = Math.abs(out.l), d = al - out.hw; if (d < ds[c]) { ds[c] = d; si[c] = Math.round(out.s) % N; } const t = clamp(d / 18, 0, 1); if (t >= 1) continue;
          let y = this.at(this.y, out.s) + this.at(this.bank, out.s) * clamp(out.l, -out.hw - 1, out.hw + 1) - 0.0022 * out.hw * out.hw; if (d > 0) y += this.ditch(d, this.sideAt(x, z) ? 0 : 1); const a = (1 - t) * (1 - t) / (t * t + 0.0015); ws[c] += a; hs[c] += a * y;
        }
        const D = db.get(k); for (let j = 0; j < S1; j++) for (let i = 0; i < S1; i++) { const c = j * S1 + i, x = X0 + tx + i, z = Z0 + tz + j; let h = this.base(x, z); const d = ds[c]; if (D && d > 1.2) for (const e of D) { const q = segDist(x, z, e[0], e[1]), w = e[2] > 1 ? 2.5 : 1.25; if (q < w && !this.sideAt(x, z)) h -= (e[2] > 1 ? 0.95 : 0.42) * (1 - sstep(0.25, 1, q / w)) * sstep(1.5, 5, d); } if (ws[c] > 0) h = (hs[c] + h * 0.6) / (ws[c] + 0.6); g[c] = h; }
        this.tiles[k] = { g, ds, si };
      }
      this.waterY = this.d.lake; return this;
    }
    ground(x, z) {
      const a = clamp(x - this.gx0, 0, this.gw - 1.001), b = clamp(z - this.gz0, 0, this.gh - 1.001), i = a | 0, j = b | 0, t = this.tiles[((j / T) | 0) * this.tw + ((i / T) | 0)]; if (!t) return this.base(x, z);
      const u = a - i, v = b - j, c = (j % T) * S1 + (i % T), G = t.g; return lerp(lerp(G[c], G[c + 1], u), lerp(G[c + S1], G[c + S1 + 1], u), v);
    }
    cell(x, z, f) { const i = clamp(Math.round(x - this.gx0), 0, this.gw - 1), j = clamp(Math.round(z - this.gz0), 0, this.gh - 1), t = this.tiles[((j / T) | 0) * this.tw + ((i / T) | 0)]; return t ? t[f][(j % T) * S1 + (i % T)] : f === 'ds' ? 99 : -1; }
    distAt(x, z) { const d = this.cell(x, z, 'ds'); return d < 99 ? d : Math.max(RAD - 5, this.farAt(x, z) - 3); }
    sAt(x, z) { return this.cell(x, z, 'si'); }
    query(x, z, hint, o) { super.query(x, z, hint, o); if (o.d > 0 && this.sideAt(x, z) === 2) o.kind = this.surf; return o; }
    // only the two stream crossings on Pinsiöntie and Virtasentie carry a short rail
    barriers() { const N = this.N; this.bl = new Float32Array(N); this.br = new Float32Array(N); this.tl = new Uint8Array(N); this.tr = new Uint8Array(N); this.brooks = [];
      for (const s of this.d.stream) if (s.w > 1) for (let q = 1; q < s.p.length; q++) { const a = s.p[q - 1], b = s.p[q]; for (let i = 0; i < N; i++) { const j = (i + 1) % N, ax = this.x[i], az = this.z[i]; if (Math.abs(ax - a[0]) > 60 || Math.abs(az - a[1]) > 60) continue; const rx = this.x[j] - ax, rz = this.z[j] - az, sx = b[0] - a[0], sz = b[1] - a[1], den = rx * sz - rz * sx; if (Math.abs(den) < 1e-9) continue; const t = ((a[0] - ax) * sz - (a[1] - az) * sx) / den, u = ((a[0] - ax) * rz - (a[1] - az) * rx) / den; if (t >= 0 && t < 1 && u >= 0 && u <= 1) this.brooks.push(i); } }
      for (const c of this.brooks) for (let i = c - 13; i <= c + 13; i++) { this.bl[this.w(i)] = 0.85; this.br[this.w(i)] = 0.85; } }
  }
  root.RoadLib = { RoadTrack, segDist }; if (typeof module !== 'undefined') module.exports = root.RoadLib;
})(typeof window !== 'undefined' ? window : globalThis);
