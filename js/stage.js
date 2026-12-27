// Invented gravel roads. One seed gives one closed loop with its hills, lakes, fields, farms and side roads, in the same form as data/pinsio.json.
// Players come back to their old tracks by the seed, so a seed has to give the same track for ever: all chance comes from it, and
// tools/test/stages.js notices when a change here alters the tracks that already exist.
// No rendering here, so it also runs in Node for tests. Only paint() needs a browser.
(function (root) {
  const { clamp, lerp, sstep, noise, fbm, inPoly } = root.TrackLib || require('./track.js');
  const TAU = Math.PI * 2, DEG = Math.PI / 180, MARGIN = 290, G = 4; // metres of land around the road, and between two height points
  const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;

  // ---- seeds: any letters and digits, whatever the case
  const clean = s => String(s ?? '').normalize('NFC').toUpperCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().slice(0, 16).trim();
  const roll = () => String(100000 + Math.floor(Math.random() * 900000));
  // every part of the track draws from its own row of numbers, so that one part does not disturb the others
  const chance = text => { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 16777619); return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const smooth = (a, s, ring = true) => { const N = a.length, r = Math.ceil(s * 3), g = [], o = new Array(N); let q = 0; for (let k = -r; k <= r; k++) { const v = Math.exp(-k * k / (2 * s * s)); g.push(v); q += v; } for (let i = 0; i < N; i++) { let v = 0; for (let k = -r; k <= r; k++) { const j = i + k; v += (ring ? a[(j % N + N) % N] : a[j] || 0) * g[k + r]; } o[i] = v / q; } return o; };

  // ---- names, put together the way Finnish villages and roads are
  const FIRST = ['Kuusi', 'Hirvi', 'Karhu', 'Susi', 'Mylly', 'Haapa', 'Koivu', 'Petäjä', 'Kivi', 'Harju', 'Lato', 'Kurki', 'Joutsen', 'Ilves', 'Metso', 'Teeri', 'Terva', 'Saari', 'Hauki', 'Kettu', 'Leppä', 'Honka', 'Rauta', 'Pitkä', 'Musta', 'Talvi', 'Pihlaja', 'Kataja', 'Lampi', 'Vasara'];
  const LAST = [['mäki', 'mäen'], ['järvi', 'järven'], ['niemi', 'niemen'], ['kylä', 'kylän'], ['korpi', 'korven'], ['lahti', 'lahden'], ['perä', 'perän'], ['oja', 'ojan'], ['suo', 'suon'], ['kangas', 'kankaan'], ['vaara', 'vaaran'], ['ranta', 'rannan'], ['koski', 'kosken'], ['kulma', 'kulman'], ['aho', 'ahon'], ['nummi', 'nummen']];
  const naming = R => { const used = new Set(); return road => { for (;;) { const a = FIRST[Math.floor(R() * FIRST.length)], b = LAST[Math.floor(R() * LAST.length)], n = a + (a.at(-1) === b[0][0] ? '-' : '') + (road ? b[1] + 'tie' : b[0]); if (used.has(a)) continue; used.add(a); return n; } }; };

  // ---- the route: three roads that meet at three junctions
  // one road from (0, 0) to (D, 0): straights and corners around a heading that first leads away from the inside of the loop and then back
  function leg(R, D, turn, wild, start) {
    for (let n = 0; n < 40; n++) {
      const out = turn * lerp(6, 25, R()) * DEG, sway = lerp(8, 52, R()) * wild * DEG, f = lerp(0.6, 1.7, R()) * TAU, ph = R() * TAU, aim = u => -out * (1 - 2 * u) + sway * Math.sin(f * u + ph);
      const K = []; let h = aim(0), x = 0; const h0 = h, run = (m, k) => { for (let i = 0; i < m; i++) { K.push(k); h += k; x += Math.cos(h); } };
      run(start ? 150 + R() * 60 : 50 + R() * 40, 0);
      while (x < D - 75) {
        const to = clamp(aim(x / D + 0.05) + (R() * 2 - 1) * (8 + lerp(12, 66, R()) * wild) * DEG, -82 * DEG, 82 * DEG), d = to - h, a = Math.abs(d); if (a < 7 * DEG) { run(25, 0); continue; }
        const q = R(); let r = q < 0.24 ? lerp(19, 34, R()) : q < 0.62 ? lerp(34, 70, R()) : lerp(70, 190, R()); if (a < 20 * DEG) r = Math.max(r, 60); r = Math.min(r, Math.max(42, 58 / a)); // no long even bends: they are dull, and the computer driver cuts them
        const m = Math.max(8, Math.round(a * r)); run(m, d / m); // then room to change sides before the next one
        const p = R(); run(p < 0.35 ? 40 + R() * 20 : p < 0.86 ? 55 + R() * 75 : 120 + R() * 160, 0);
      }
      run(55, 0);
      const k = smooth(K, 6, false), P = [[0, 0]]; let a = h0, px = 0, pz = 0; for (const v of k) { a += v; px += Math.cos(a); pz += Math.sin(a); P.push([px, pz]); }
      const s = D / Math.hypot(px, pz), t = Math.atan2(pz, px); if (s < 0.9 || s > 1.12 || Math.abs(t) > 25 * DEG) continue;
      const c = Math.cos(t) * s, e = Math.sin(t) * s; return P.map(([u, v]) => [u * c + v * e, v * c - u * e]);
    }
    return null;
  }
  // round off the corner between two roads: both lose their ends and an arc of the given radius takes their place
  function corner(A, B, rad, turn) {
    const dir = (p, i, j) => { const x = p[j][0] - p[i][0], z = p[j][1] - p[i][1], l = Math.hypot(x, z); return [x / l, z / l]; }; const a = dir(A, A.length - 30, A.length - 8), b = dir(B, 8, 30), ang = Math.acos(clamp(a[0] * b[0] + a[1] * b[1], -1, 1)), cr = a[0] * b[1] - a[1] * b[0];
    if (cr * turn <= 0 || ang < 48 * DEG || ang > 126 * DEG) return null; const T = rad * Math.tan(ang / 2), n = Math.round(T); if (n > 42) return null;
    const p = A[A.length - 1 - n], q = B[n]; A.length -= n; B.splice(0, n); const cx = p[0] - a[1] * turn * rad, cz = p[1] + a[0] * turn * rad, a0 = Math.atan2(p[1] - cz, p[0] - cx), ra = Math.hypot(p[0] - cx, p[1] - cz), rb = Math.hypot(q[0] - cx, q[1] - cz); let d = Math.atan2(q[1] - cz, q[0] - cx) - a0; while (d * turn < 0) d += turn * TAU; while (d * turn > TAU) d -= turn * TAU; if (Math.abs(d) > 170 * DEG) return null;
    const m = Math.max(4, Math.round(Math.abs(d) * rad)), o = []; for (let i = 1; i < m; i++) { const t = i / m, r = lerp(ra, rb, t); o.push([cx + Math.cos(a0 + d * t) * r, cz + Math.sin(a0 + d * t) * r]); } return o;
  }
  function loop(R, wild) {
    const turn = R() < 0.5 ? 1 : -1, len = lerp(3000, 5400, R()), a0 = R() * TAU, V = [0, 1, 2].map(k => { const a = a0 + turn * (k * TAU / 3 + (R() - 0.5) * 44 * DEG), r = lerp(0.78, 1.22, R()); return [Math.cos(a) * r, Math.sin(a) * r]; });
    const side = k => Math.hypot(V[(k + 1) % 3][0] - V[k][0], V[(k + 1) % 3][1] - V[k][1]), sc = len / 1.2 / (side(0) + side(1) + side(2)); const legs = [];
    for (let k = 0; k < 3; k++) { const D = side(k) * sc; if (D < 420) return null; const p = leg(R, D, turn, wild, !k); if (!p) return null; const A = V[k], B = V[(k + 1) % 3], c = (B[0] - A[0]) * sc / D, s = (B[1] - A[1]) * sc / D; legs.push(p.map(([u, v]) => [A[0] * sc + u * c - v * s, A[1] * sc + u * s + v * c])); }
    const arcs = []; for (let k = 0; k < 3; k++) { const c = corner(legs[k], legs[(k + 1) % 3], lerp(10.5, 14, R()), turn); if (!c) return null; arcs.push(c); }
    const pts = [], kind = []; for (let k = 0; k < 3; k++) { for (const p of legs[k]) { pts.push(p); kind.push(k + 1); } for (const p of arcs[k]) { pts.push(p); kind.push(0); } }
    // even steps of about one metre, starting a little after the last junction
    const sx = smooth(pts.map(p => p[0]), 3.6), sz = smooth(pts.map(p => p[1]), 3.6), M = sx.length, D = [0]; for (let i = 1; i <= M; i++) D.push(D[i - 1] + Math.hypot(sx[i % M] - sx[i - 1], sz[i % M] - sz[i - 1]));
    const N = Math.round(D[M]), st = D[M] / N, x = [], z = [], kd = []; for (let i = 0, j = 0; i < N; i++) { const t = (i * st + 6) % D[M]; if (t < D[j]) j = 0; while (D[j + 1] < t) j++; const u = (t - D[j]) / (D[j + 1] - D[j]); x.push(lerp(sx[j], sx[(j + 1) % M], u)); z.push(lerp(sz[j], sz[(j + 1) % M], u)); kd.push(kind[j]); }
    const w = i => ((i % N) + N) % N; let k = x.map((_, i) => { const a = w(i - 3), b = w(i + 3), c = w(i - 4), d = w(i + 2); let t = Math.atan2(z[b] - z[d], x[b] - x[d]) - Math.atan2(z[a] - z[c], x[a] - x[c]); if (t > Math.PI) t -= TAU; if (t < -Math.PI) t += TAU; return t / 6; }); k = smooth(k, 3); if (k.some(v => Math.abs(v) > 0.105)) return null;
    // two parts of the road stay well apart from each other
    const S = 52, cells = new Map(); for (let i = 0; i < N; i += 4) { const c = Math.floor(x[i] / S) + ',' + Math.floor(z[i] / S); (cells.get(c) || cells.set(c, []).get(c)).push(i); }
    for (let i = 0; i < N; i += 4) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of cells.get((Math.floor(x[i] / S) + a) + ',' + (Math.floor(z[i] / S) + b)) || []) { const e = Math.abs(i - j); if (Math.min(e, N - e) > 125 && Math.hypot(x[i] - x[j], z[i] - z[j]) < S) return null; }
    const wide = a => Math.max(...a) - Math.min(...a) + 2 * MARGIN; if (wide(x) * wide(z) > 6.4e6) return null;
    return { N, len: D[M], x, z, k, kd, w, turn };
  }
  function route(R) { for (let n = 0; n < 4000; n++) { const o = loop(R, Math.max(0, 1 - n / 400)); if (o) return o; } throw new Error('no route'); }

  // convex polygons: keep the side of a line where nx * x + nz * z <= e
  const cut = (p, nx, nz, e) => { const o = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], u = nx * a[0] + nz * a[1] - e, v = nx * b[0] + nz * b[1] - e; if (u <= 0) o.push(a); if ((u < 0 && v > 0) || (u > 0 && v < 0)) { const t = u / (u - v); o.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]); } } return o; };
  const area = p => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };

  function make(text) {
    const seed = clean(text), at = part => chance(seed + '/' + part), name = naming(at('names')), T = route(at('route')), { N, x, z, k, kd, w } = T; const village = name(false);
    // move the land so that its corner falls on whole metres
    const X0 = Math.floor((Math.min(...x) - MARGIN) / G) * G, Z0 = Math.floor((Math.min(...z) - MARGIN) / G) * G, W = Math.ceil((Math.max(...x) + MARGIN - X0) / 48) * 48, H = Math.ceil((Math.max(...z) + MARGIN - Z0) / 48) * 48;
    const names = [], arc = []; kd.forEach((c, i) => { if (c && (!names.length || c !== names.at(-1)[2])) names.push([i, '', c]); if (!c && kd[w(i - 1)]) arc.push(i); }); const roadNames = [name(true), name(true), name(true)]; names.forEach(n => { n[1] = roadNames[n[2] - 1]; n.length = 2; });
    const tan = i => { const a = w(i - 1), b = w(i + 1), l = Math.hypot(x[b] - x[a], z[b] - z[a]); return [(x[b] - x[a]) / l, (z[b] - z[a]) / l]; }, bend = (s, m) => { let v = 0; for (let i = -m; i <= m; i++) v = Math.max(v, Math.abs(k[w(s + i)])); return v; }, along = (a, b) => { const e = Math.abs(a - b) % N; return Math.min(e, N - e); }, junction = s => Math.min(...names.map(n => along(s, n[0])));

    // ---- heights: hills, a graded road over them, and the land bent to meet the road
    const RH = at('hills'), ox = RH() * 4000, oz = RH() * 4000, big = lerp(16, 46, RH()), mid = lerp(3, 10, RH()), hill = (a, b) => 110 + (fbm((a + ox) / 620, (b + oz) / 620) - 0.5) * big * 1.6 + (noise((a - oz) / 190, (b + ox) / 190) - 0.5) * mid;
    let y = smooth(x.map((v, i) => hill(v, z[i])), 16); const grade = () => { let m = 0; for (let i = 0; i < N; i++) m = Math.max(m, Math.abs(y[w(i + 5)] - y[w(i - 5)]) / 10); return m; }; while (grade() > 0.085) y = smooth(y, 14);
    // brooks cross at the lowest places
    const brooks = []; for (let s = 130, c = []; s <= N - 70; s++) { let low = true; for (let e = -40; e <= 40 && low; e += 4) if (y[w(s + e)] < y[s]) low = false; if (low && bend(s, 18) < 0.007 && junction(s) > 60) c.push(s); if (s === N - 70) { const R = at('brooks'); c.sort((a, b) => y[a] - y[b]); for (const q of c) if (brooks.length < 3 && brooks.every(b => along(b, q) > 300) && R() < 0.75) brooks.push(q); } }
    // and short crests make the car light
    { const R = at('crests'), n = Math.round(lerp(1, 7, R())), c = []; for (let i = 0; i < 200 && c.length < n; i++) { const s = Math.floor(lerp(190, N - 90, R())); if (bend(s, 34) > 0.006 || junction(s) < 80 || c.some(q => along(q, s) < 220) || brooks.some(q => along(q, s) < 70)) continue; c.push(s); const h = lerp(0.45, 1.05, R()), g = lerp(14, 19, R()); for (let e = -60; e <= 60; e++) y[w(s + e)] += h * Math.exp(-e * e / (2 * g * g)); } }
    const nx = W / G + 1, nz = H / G + 1, h = new Float32Array(nx * nz), near = new Float32Array(nx * nz).fill(99), REACH = 84;
    { const ws = new Float32Array(nx * nz), hs = new Float32Array(nx * nz); for (let i = 0; i < N; i += 3) for (let b = Math.ceil((z[i] - REACH - Z0) / G); b <= (z[i] + REACH - Z0) / G; b++) for (let a = Math.ceil((x[i] - REACH - X0) / G); a <= (x[i] + REACH - X0) / G; a++) { const d = Math.hypot(X0 + a * G - x[i], Z0 + b * G - z[i]); if (d >= REACH) continue; const c = b * nx + a, v = (1 - d / REACH) ** 2 / (d * d + 40); ws[c] += v; hs[c] += v * y[i]; if (d < near[c]) near[c] = d; } for (let j = 0, c = 0; j < nz; j++) for (let i = 0; i < nx; i++, c++) { h[c] = hill(X0 + i * G, Z0 + j * G); if (ws[c]) h[c] = lerp(hs[c] / ws[c], h[c], sstep(12, REACH, near[c])); } }
    const cell = (a, b) => clamp(Math.round((b - Z0) / G), 0, nz - 1) * nx + clamp(Math.round((a - X0) / G), 0, nx - 1), away = (a, b) => near[cell(a, b)], inside = (a, b, m) => a > X0 + m && b > Z0 + m && a < X0 + W - m && b < Z0 + H - m;
    const gap = (a, b) => { let m = 1e9; for (let i = 0; i < N; i += 4) m = Math.min(m, (x[i] - a) ** 2 + (z[i] - b) ** 2); return Math.sqrt(m); };

    // ---- lakes in the lowest free places
    const lakes = []; { const R = at('lakes'), n = Math.floor(R() * 3.4), c = []; for (let i = 0; i < 90; i++) { const s = Math.floor(R() * N), g = R() < 0.5 ? 1 : -1, r = lerp(30, 92, R() * R() + 0.1 * R()), t = tan(s), o = g * (r * 1.3 + lerp(36, 90, R())), a = x[s] - t[1] * o, b = z[s] + t[0] * o, ph = [R() * TAU, R() * TAU]; if (inside(a, b, r * 1.4 + 60) && gap(a, b) > r * 1.3 + 32) c.push({ x: a, z: b, r, ph, y: hill(a, b) }); } c.sort((a, b) => a.y - b.y); for (const q of c) if (lakes.length < n && lakes.every(l => Math.hypot(l.x - q.x, l.z - q.z) > 2 * (l.r + q.r) + 60)) lakes.push(q); }
    const shore = (l, a, b) => { const t = Math.atan2(b - l.z, a - l.x); return Math.hypot(a - l.x, b - l.z) - l.r * (1 + 0.2 * Math.sin(2 * t + l.ph[0]) + 0.1 * Math.sin(3 * t + l.ph[1])); }, wet = (a, b, m) => lakes.some(l => shore(l, a, b) < m);
    for (const l of lakes) { l.p = Array.from({ length: 36 }, (_, i) => { const t = i / 36 * TAU, r = l.r * (1 + 0.2 * Math.sin(2 * t + l.ph[0]) + 0.1 * Math.sin(3 * t + l.ph[1])); return [r1(l.x + Math.cos(t) * r), r1(l.z + Math.sin(t) * r)]; }); l.y = Math.min(...l.p.map(p => h[cell(...p)])) - 0.3; const R = l.r * 1.3 + 60; for (let b = Z0 + Math.ceil((l.z - R - Z0) / G) * G; b < l.z + R; b += G) for (let a = X0 + Math.ceil((l.x - R - X0) / G) * G; a < l.x + R; a += G) { const c = cell(a, b), d = shore(l, a, b); if (d < 0) h[c] = l.y - 1.3 * sstep(0, -7, d); else if (d < 56) h[c] = lerp(h[c], lerp(Math.max(l.y + 0.4, lerp(l.y + 0.5, h[c], sstep(0, 44, d))), h[c], sstep(24, 56, d)), sstep(10, 30, near[c])); } }

    // ---- brooks and side roads wander off until something is in the way
    const roads = [], stream = [], joins = [], taken = []; // taken: places along the route where something already leaves it
    const stray = (R, a, b, dir, len, free = 34) => { const p = [[a, b]]; let t = dir, st = 12; for (let d = 0; d < len; d += st) { if (d > 34) t = clamp(t + (R() - 0.5) * 0.34, dir - 0.6, dir + 0.6); a += Math.cos(t) * st; b += Math.sin(t) * st; if (!inside(a, b, -30) || wet(a, b, 9) || (d > 40 && away(a, b) < free)) break; if (d + st > 26 && away(a, b) < Math.min(20, d * 0.5)) break; p.push([a, b]); } return p; };
    const lengthOf = p => (p.length - 1) * 12, round = p => p.map(q => [r1(q[0]), r1(q[1])]), room = (s, m) => s > 118 && s < N - 30 && junction(s) > m + 12 && taken.every(q => along(q, s) > m) && [1, 2].every(q => along(s, 40 + Math.round(q * N / 3)) > 16);
    { const R = at('water'); for (const s of brooks) { const t = Math.atan2(tan(s)[1], tan(s)[0]), p = [1, -1].map(g => stray(R, x[s], z[s], t + g * (Math.PI / 2 + (R() - 0.5) * 0.3), lerp(150, 420, R()), 30)); if (p.some(q => q.length < 4)) continue; stream.push({ w: 2.6, p: round([...p[0].reverse(), ...p[1].slice(1)]) }); taken.push(s); } }
    { const R = at('roads'); arc.forEach((s, i) => { const t = tan(s - 2), p = stray(R, x[w(s - 2)], z[w(s - 2)], Math.atan2(t[1], t[0]), 1500); if (lengthOf(p) > 40) roads.push({ w: r1(2 * lerp(2.5, 2.9, R())), v: 0, p: round(p) }); });
      const go = (n, tries, f) => { for (let i = 0, k2 = 0; i < tries && k2 < n; i++) { const s = Math.floor(R() * N), g = R() < 0.5 ? 1 : -1; if (!room(s, 46) || bend(s, 10) > 0.02) continue; const t = tan(s), o = f(s), a = Math.atan2(g * t[0], -g * t[1]) + (R() - 0.5) * 0.7, p = stray(R, x[s], z[s], a, o.len); if (lengthOf(p) < 72) continue; roads.push({ w: o.w, v: 0, p: round(p) }); joins.push({ s, g, n: o.n, c: o.c, a: r2(a) }); taken.push(s); k2++; } };
      go(1 + Math.floor(R() * 3), 60, () => ({ w: R() < 0.5 ? 4.4 : 3.6, c: 12132, len: 1500, n: name(true) })); go(2 + Math.floor(R() * 4), 80, () => ({ w: 2.3, c: 12316, len: lerp(80, 320, R()), n: '' })); }
    const lines = [...roads, ...stream].flatMap(r => r.p), clear = (a, b, m) => lines.every(q => Math.abs(q[0] - a) > m || Math.abs(q[1] - b) > m || Math.hypot(q[0] - a, q[1] - b) > m);

    // ---- farms: a yard at the end of a drive, with a house, a barn and sheds around it
    const yards = [], buildings = [], RF = at('fields'), fx = RF() * 4000, fz = RF() * 4000, open = (a, b) => noise((a + fx) / 330, (b + fz) / 330) * 0.7 + noise((a - fz) / 140, (b + fx) / 140) * 0.3, limit = lerp(0.64, 0.43, RF());
    { const R = at('farms'), n = Math.round(lerp(5, 19, R()) * N / 4500), ROOF = [[172, 171, 169], [110, 110, 110], [150, 72, 55], [92, 95, 98], [128, 58, 46], [140, 138, 130]];
      for (let i = 0; i < 500 && yards.length < n; i++) {
        const s = Math.floor(R() * N), g = R() < 0.5 ? 1 : -1, off = lerp(34, 66, R()), lead = (R() - 0.5) * 26; if (!room(s, 34) || bend(s, 10) > 0.02) continue; const t = tan(s), P = (u, v) => [x[s] - t[1] * g * u + t[0] * v, z[s] + t[0] * g * u + t[1] * v], c = P(off, lead); if (R() > sstep(limit - 0.3, limit + 0.05, open(...c)) || away(...c) < off - 9 || !inside(...c, 70) || wet(...c, 42) || !clear(...c, 40) || yards.some(q => Math.hypot(q[0] - c[0], q[1] - c[1]) < 84)) continue;
        const dir = Math.atan2(c[1] - P(12, 0)[1], c[0] - P(12, 0)[0]), done = [], put = (kind, turn, dist, lx, lz, tilt) => { const a = dir + turn, bx = c[0] + Math.cos(a) * dist, bz = c[1] + Math.sin(a) * dist, R0 = Math.hypot(lx, lz) / 2; if (away(bx, bz) < R0 + 8 || done.some(q => Math.hypot(q[0] - bx, q[1] - bz) < q[2] + R0 + 1.5)) return; done.push([bx, bz, R0]); const A = a + Math.PI / 2 + tilt, q = [[r2(bx), r2(bz), r2(lx), r2(lz), r3(A)]]; if (kind === 1 && R() < 0.4) { const e = lx * 0.22, f = lz * 0.5 + 2; q.push([r2(bx + Math.cos(A) * e - Math.sin(A) * f), r2(bz + Math.sin(A) * e + Math.cos(A) * f), r2(lx * 0.4), 4.4, r3(A)]); } buildings.push({ k: kind, r: ROOF[Math.floor(R() * ROOF.length)], q }); };
        put(1, (R() - 0.5) * 0.7, 15 + R() * 4, lerp(10.5, 15, R()), lerp(7.5, 9.5, R()), (R() - 0.5) * 0.2); if (!done.length) continue; const m = R() < 0.5 ? 1 : -1; if (R() < 0.8) put(0, m * lerp(1.35, 1.75, R()), 23 + R() * 6, lerp(14, 27, R()), lerp(8.5, 12, R()), (R() - 0.5) * 0.12); if (R() < 0.75) put(0, -m * lerp(1.2, 1.8, R()), 17 + R() * 7, lerp(5, 11, R()), lerp(4, 6.5, R()), (R() - 0.5) * 0.3); if (R() < 0.5) put(0, m * lerp(0.75, 1.0, R()), 34 + R() * 6, lerp(4, 8, R()), lerp(3.5, 5, R()), (R() - 0.5) * 0.4);
        yards.push(c); taken.push(s); const a = P(0, 0), b = P(12, 0); roads.push({ w: 3.2, v: 0, p: round([a, b, P(off * 0.6, lead * 0.55), c]) }); joins.push({ s, g, n: '', c: 12141, a: r2(dir) });
      } }
    for (const c of yards) { const y0 = h[cell(...c)], R = 62; for (let b = Z0 + Math.ceil((c[1] - R - Z0) / G) * G; b < c[1] + R; b += G) for (let a = X0 + Math.ceil((c[0] - R - X0) / G) * G; a < c[0] + R; a += G) { const e = cell(a, b); h[e] = lerp(h[e], lerp(y0, h[e], sstep(26, R, Math.hypot(a - c[0], b - c[1]))), sstep(8, 26, near[e])); } }

    // ---- fields: neighbouring plots with straight borders, wherever the land is open
    const fields = [], C = 150, plots = new Map(); { const cols = Math.ceil(W / C) + 1, rows = Math.ceil(H / C) + 1; for (let j = -2; j <= rows + 1; j++) for (let i = -2; i <= cols + 1; i++) { const a = X0 + (i + 0.5 + (RF() - 0.5) * 0.95) * C, b = Z0 + (j + 0.5 + (RF() - 0.5) * 0.95) * C; plots.set(i + ',' + j, { a, b, i, j, on: open(a, b) + 0.07 * sstep(150, 40, away(a, b)) > limit && !wet(a, b, 95), c: RF() < 0.62 ? 1 : 2, d: RF() }); }
      for (const q of plots.values()) { if (!q.on || q.i < -1 || q.j < -1 || q.i > cols || q.j > rows) continue; let p = [[q.a - 260, q.b - 260], [q.a + 260, q.b - 260], [q.a + 260, q.b + 260], [q.a - 260, q.b + 260]]; const edge = [];
        for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const o = plots.get((q.i + i) + ',' + (q.j + j)); if (!o || o === q) continue; const l = Math.hypot(o.a - q.a, o.b - q.b), ux = (o.a - q.a) / l, uz = (o.b - q.b) / l, m = (ux * (o.a + q.a) + uz * (o.b + q.b)) / 2; p = cut(p, ux, uz, m - (o.on ? 1.3 : 3)); if (o.on && (o.j > q.j || (o.j === q.j && o.i > q.i))) edge.push([ux, uz, m]); }
        if (p.length < 3 || Math.abs(area(p)) < 1800) continue; let best = 0, a = 0; for (let i = 0; i < p.length; i++) { const u = p[i], v = p[(i + 1) % p.length], l = Math.hypot(v[0] - u[0], v[1] - u[1]); if (l > best) { best = l; a = Math.atan2(v[1] - u[1], v[0] - u[0]); } if (q.d < 0.75 && l > 30) for (const [ux, uz, m] of edge) if (Math.abs(ux * u[0] + uz * u[1] - m + 1.3) < 0.05 && Math.abs(ux * v[0] + uz * v[1] - m + 1.3) < 0.05) stream.push({ w: 0.9, p: round([[u[0] + ux * 1.3, u[1] + uz * 1.3], [v[0] + ux * 1.3, v[1] + uz * 1.3]]) }); }
        const holes = []; for (const c of yards) { let o = Array.from({ length: 14 }, (_, i) => [c[0] + Math.cos(i / 14 * TAU) * 33, c[1] + Math.sin(i / 14 * TAU) * 33]); const s = Math.sign(area(p)); for (let i = 0; i < p.length && o.length > 2; i++) { const u = p[i], v = p[(i + 1) % p.length], l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1, ex = s * (v[1] - u[1]) / l, ez = -s * (v[0] - u[0]) / l; o = cut(o, ex, ez, ex * u[0] + ez * u[1] - 0.2); } if (o.length > 2 && Math.abs(area(o)) > 20) holes.push(round(o)); }
        fields.push({ p: round([...p, p[0]]), h: holes, a: r1((a % Math.PI + Math.PI) % Math.PI), c: q.c }); } }

    // ---- forest: how dense, how much of it conifers and how tall, 4 m cells
    const fw = W / G, fh = H / G, v = new Uint8Array(fw * fh * 3), bare = new Uint8Array(fw * fh); for (const f of fields) { const xs = f.p.map(q => q[0]), zs = f.p.map(q => q[1]); for (let j = Math.max(0, Math.floor((Math.min(...zs) - Z0) / G)); j < Math.min(fh, (Math.max(...zs) - Z0) / G); j++) for (let i = Math.max(0, Math.floor((Math.min(...xs) - X0) / G)); i < Math.min(fw, (Math.max(...xs) - X0) / G); i++) if (inPoly(f.p, X0 + (i + 0.5) * G, Z0 + (j + 0.5) * G)) bare[j * fw + i] = 1; }
    const RW = at('forest'), wx = RW() * 4000, wz = RW() * 4000, con = lerp(0.48, 0.85, RW()), tall = lerp(14, 20, RW()), n2 = (a, b, s, o) => noise((a + wx + o) / s, (b + wz - o) / s); for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) { const a = X0 + (i + 0.5) * G, b = Z0 + (j + 0.5) * G, o = (j * fw + i) * 3; let f = 0.58 + 0.5 * n2(a, b, 46, 0), t = tall + (n2(a, b, 170, 500) - 0.5) * 17; const young = sstep(0.70, 0.76, n2(a, b, 150, 900)); f *= 1 - 0.55 * young; t = lerp(t, 3.6, young); if (bare[j * fw + i] || wet(a, b, 5)) f = 0; else for (const c of yards) { const d = Math.hypot(a - c[0], b - c[1]); if (d < 50) f *= lerp(0.08, 1, sstep(32, 48, d)); } v[o] = Math.round(clamp(f, 0, 1) * 255); v[o + 1] = Math.round(clamp(con + (n2(a, b, 95, 1500) - 0.5) * 1.3, 0.05, 0.98) * 255); v[o + 2] = Math.round(clamp(t, 3, 27) / 0.15); }
    let pine = ''; for (let j = 0; j < H / 16; j++) for (let i = 0; i < W / 16; i++) pine += Math.round(clamp(0.5 + (n2(X0 + i * 16, Z0 + j * 16, 210, 2500) - 0.5) * 2, 0, 1) * 9);

    // ---- power lines from edge to edge, away from the houses, and big stones in the woods
    const wire = []; { const R = at('wires'), far = Math.hypot(W, H), want = [R() < 0.5 ? 1 : 0, 0, 0].slice(0, 1 + Math.floor(R() * 2.6)); for (const high of want) for (let i = 0; i < 30; i++) { const s = Math.floor(R() * N), t = tan(s), a = Math.atan2(t[1], t[0]) + lerp(0.7, 2.4, R()), p = [-1, 0, 1].map(g => { const e = a + g * (R() - 0.5) * 0.3; return [r1(x[s] + Math.cos(e) * far * g), r1(z[s] + Math.sin(e) * far * g)]; }); const hits = (c, m) => [0, 1].some(e => { const A = p[e], B = p[e + 1], dx = B[0] - A[0], dz = B[1] - A[1], u = clamp(((c[0] - A[0]) * dx + (c[1] - A[1]) * dz) / (dx * dx + dz * dz), 0, 1); return Math.hypot(c[0] - A[0] - dx * u, c[1] - A[1] - dz * u) < m; }); if (junction(s) < 60 || s < 130 || yards.some(c => hits(c, high ? 62 : 48)) || lakes.some(l => hits([l.x, l.z], l.r * 1.3 + 12))) continue; wire.push({ h: high, p }); break; } }
    const stones = []; { const R = at('stones'); for (let i = 0; i < 260 && stones.length < 40; i++) { const s = Math.floor(R() * N), t = tan(s), o = (R() < 0.5 ? 1 : -1) * lerp(11, 60, R()), a = x[s] - t[1] * o, b = z[s] + t[0] * o; if (away(a, b) > 10 && !wet(a, b, 8) && v[(Math.floor((b - Z0) / G) * fw + Math.floor((a - X0) / G)) * 3] > 110) stones.push([r1(a), r1(b)]); } }

    const RR = at('width'), wide = [0, 1, 2].map(() => lerp(3.1, 3.7, RR())); const hw = smooth(kd.map(c => (c ? wide[c - 1] : 4.3)), 6);
    return { kind: 'road', seed, name: village, N, len: T.len, x: x.map(r2), z: z.map(r2), y: y.map(r3), hw: hw.map(r2), names, dem: { x0: X0, z0: Z0, g: G, nx, nz, h }, land: { g: G, nx: fw, nz: fh, v }, pine: { g: 16, nx: W / 16, nz: H / 16, v: pine }, fields, water: lakes.map(l => l.p), lake: lakes.map(l => l.y + 0.12), stream, roads, joins, buildings, wire, masts: [], stones, cross: null };
  }

  // the two pictures of the land that a real place has as files: the forest, and the light and dark patches of the open ground
  function paint(d) {
    const pic = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), m = g.createImageData(w, h), a = m.data; for (let i = 0; i < w * h; i++) { f(a, i * 4, i); a[i * 4 + 3] = 255; } g.putImageData(m, 0, 0); return c; };
    const { nx, nz, v } = d.land; return [pic(nx, nz, (a, o, i) => { a[o] = v[i * 3]; a[o + 1] = v[i * 3 + 1]; a[o + 2] = v[i * 3 + 2]; }), pic(nx, nz, (a, o, i) => { const x = i % nx, z = (i / nx) | 0; a[o] = a[o + 1] = a[o + 2] = 128 + (fbm(x / 9, z / 9) - 0.5) * 70 + (noise(x * 0.9, z * 0.9) - 0.5) * 26; })];
  }
  root.StageLib = { make, paint, clean, roll }; if (typeof module !== 'undefined') module.exports = root.StageLib;
})(typeof window !== 'undefined' ? window : globalThis);
