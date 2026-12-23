// The two older cars, drawn from numbers: an outline seen from above, profiles for the sides, the nose and the tail, wheel arches, windows, lamps, wings, wheels and liveries.
// Both cars are invented. They follow the shapes and habits of their time, not any single model.
// Metres in the car's own frame: +z forward, +x the left side, y up from the ground.
(function () {
  const { clamp, lerp, sstep } = TrackLib, { Bld, canvas } = WorldLib, { text, foil, merge } = CarLib.kit, V3 = THREE.Vector3, PI = Math.PI;
  const keys = (...p) => x => { let i = 1; while (i < p.length - 1 && x > p[i][0]) i++; const a = p[i - 1], b = p[i]; return lerp(a[1], b[1], clamp((x - a[0]) / (b[0] - a[0]), 0, 1)); };
  const steps = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n));

  // ---- small tools for geometry
  const sheet = (nu, nv, f, uv) => { // a surface from a grid of points
    const p = [], t = [], ix = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { p.push(...f(i, j)); t.push(i / nu, j / nv); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * (nu + 1) + i; ix.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2)); g.setIndex(ix); g.computeVertexNormals(); return g; };
  const flip = g => { const i = g.index.array; for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 1]; i[k + 1] = t; } g.computeVertexNormals(); return g; };
  const mirror = g => { const c = g.clone(), p = c.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, -p.getX(i)); return flip(c); };
  const both = g => [g, mirror(g)];
  const round = (pts, r, n = 5) => { // polygon with rounded corners
    const o = []; pts.forEach((q, i) => { const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length], to = (u, v) => { const d = Math.hypot(v[0] - u[0], v[1] - u[1]), k = Math.min(r, d * 0.45) / d; return [lerp(u[0], v[0], k), lerp(u[1], v[1], k)]; }; const A = to(q, a), B = to(q, b); for (let j = 0; j <= n; j++) { const t = j / n, s = 1 - t; o.push([s * s * A[0] + 2 * s * t * q[0] + t * t * B[0], s * s * A[1] + 2 * s * t * q[1] + t * t * B[1]]); } }); return o; };
  const plate = (outer, holes, map) => { // flat pattern with holes, bent into place
    const path = q => q.map(v => new THREE.Vector2(v[0], v[1])), s = new THREE.Shape(path(outer)); for (const h of holes) s.holes.push(new THREE.Path(path(h))); const g = new THREE.ShapeGeometry(s), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, ...map(p.getX(i), p.getY(i))); g.deleteAttribute('uv'); g.computeVertexNormals(); return g; };
  const tube = (pts, r, closed, n = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(q => new V3(...q)), !!closed, 'catmullrom', 0.12), pts.length * 3, r, n, !!closed);
  const box = (x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z); return g; };
  const rod = (x, y, z, r0, r1, h, axis = 'y', n = 24, open = false) => { const g = new THREE.CylinderGeometry(r0, r1, h, n, 1, open); if (axis === 'z') g.rotateX(PI / 2); if (axis === 'x') g.rotateZ(PI / 2); g.translate(x, y, z); return g; };
  const slab = (pts, x, th) => { // side view pattern (z, y) with a thickness
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(q => new THREE.Vector2(-q[0], q[1]))), { depth: th, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1 }); g.rotateY(PI / 2); g.translate(x - th / 2, 0, 0); return g; };

  // ---- the body: one skin around the car, with the bonnet, boot and cabin on top of it
  function body(C, K) {
    const wide = z => C.w - (z > C.fz ? (C.w - C.wn) * ((z - C.fz) / (C.nose - C.fz)) ** 2 : z < C.rz ? (C.w - C.wt) * ((C.rz - z) / (C.rz - C.tail)) ** 2 : 0);
    const frontZ = x => C.nose - C.bowF * (x / C.wn) ** 2, rearZ = x => C.tail + C.bowR * (x / C.wt) ** 2;
    const col = (x, z, nx, nz, yb) => { const l = Math.hypot(nx, nz); nx /= l; nz /= l; return { x, z, nx, nz, yb: yb ?? lerp(C.sill, nz > 0 ? C.lowF : C.lowR, nz * nz) }; };
    const onSide = (z, yb) => col(wide(z), z, 1, -(wide(z + 0.01) - wide(z - 0.01)) / 0.02, yb), onFront = x => col(x, frontZ(x), (2 * C.bowF * x) / C.wn ** 2, 1), onRear = x => col(x, rearZ(x), (2 * C.bowR * x) / C.wt ** 2, -1);
    const corner = (a, b, q, n) => steps(0, 1, n).slice(1, -1).map(t => { const s = 1 - t, dx = s * (q[0] - a.x) + t * (b.x - q[0]), dz = s * (q[1] - a.z) + t * (b.z - q[1]); return col(s * s * a.x + 2 * s * t * q[0] + t * t * b.x, s * s * a.z + 2 * s * t * q[1] + t * t * b.z, dz, -dx); });
    const arch = zw => { const o = [onSide(zw - C.arch)]; for (const a of steps(PI, 0, 28)) o.push(onSide(zw + Math.cos(a) * C.arch, K.r + C.hubUp + Math.sin(a) * C.arch)); o.push(onSide(zw + C.arch)); return o; };
    const r0 = onRear(C.wt - C.rr), r1 = onSide(rearZ(C.wt) + C.rr), f0 = onSide(frontZ(C.wn) - C.rf), f1 = onFront(C.wn - C.rf);
    const run = (a, b) => { const z = steps(a, b, Math.ceil((b - a) / 0.035)); for (const zw of [K.zf, K.zr]) for (const e of steps(C.lip[0] - 0.02, C.lip[1] + 0.02, 7)) for (const d of [-1, 1]) z.push(zw + d * e * C.arch); return z.filter(v => v > a + 0.002 && v < b - 0.002).sort((u, v) => u - v).map(v => onSide(v)); };
    const cols = [...steps(0, r0.x, 10).map(onRear), ...corner(r0, r1, [wide(C.tail), rearZ(C.wt)], 9), r1, ...run(r1.z, K.zr - C.arch), ...arch(K.zr), ...run(K.zr + C.arch, K.zf - C.arch), ...arch(K.zf), ...run(K.zf + C.arch, f0.z), f0, ...corner(f0, f1, [wide(C.nose), frontZ(C.wn)], 9), ...steps(f1.x, 0, 10).map(onFront)];
    const inset = (c, y) => { const f = c.nz > 0 ? c.nz * c.nz : 0, b = c.nz < 0 ? c.nz * c.nz : 0; return C.side(y) * (1 - f - b) + C.front(y) * f + C.rear(y) * b; };
    const flare = (c, y) => { let o = 0; for (const zw of [K.zf, K.zr]) { const dz = Math.abs(c.z - zw) / C.arch, dy = Math.max(0, y - K.r - C.hubUp) / C.arch, q = (dz ** C.boxy + dy ** C.boxy) ** (1 / C.boxy); o = Math.max(o, C.flare * (1 - sstep(C.lip[0], C.lip[1], q))); } return o * c.nx * c.nx; };
    const P = (c, y, o = 0) => { const d = o + flare(c, y) - inset(c, y); return [c.x + c.nx * d, y, c.z + c.nz * d]; };
    const N = cols.length, M = 40, F = 6, at = i => (i < N ? [cols[i], 1] : [cols[2 * N - 1 - i], -1]);
    const edge = (c, k) => { const yt = C.top(c.z), a = k * PI / 2, q = P(c, yt - C.fil, -C.fil * (1 - Math.cos(a))); q[1] = yt - C.fil + C.fil * Math.sin(a); return q; };
    const skin = flip(sheet(2 * N - 1, M + F, (i, j) => { const [c, s] = at(i), q = j <= M ? P(c, lerp(c.yb, C.top(c.z) - C.fil, j / M)) : edge(c, (j - M) / F); return [q[0] * s, q[1], q[2]]; }));
    const under = sheet(2 * N - 1, 1, (i, j) => { const [c, s] = at(i), q = P(c, c.yb, -0.07 * (1 - j)); return [q[0] * s, q[1], q[2]]; });
    const lidY = (x, z, w0) => { const w = Math.max(w0, 1e-4); return C.top(z) + C.crown * (1 - Math.min(1, (x / w) ** 2)) * sstep(0, 0.5, w) + (C.bulge ? C.bulge(Math.abs(x), z) : 0); };
    const lid = list => sheet(24, list.length - 1, (i, j) => { const q = edge(list[j], 1), b = i / 12 - 1; return [-q[0] * b, lidY(q[0] * b, q[2], q[0]), q[2]]; });
    const bonnet = lid(cols.filter(c => c.z > C.cowl)), boot = lid(cols.filter(c => c.z < C.deck));
    const edgeX = z => edge(onSide(clamp(z, r1.z, f0.z)), 1)[0];
    // cabin: a side frame with window holes, two screens and the roof
    const G = C.cabin, [[az, ay], [bz, by], [cz, cy], [dz, dy]] = G.line, roof = z => { const t = clamp((z - cz) / (bz - cz), 0, 1); return lerp(cy, by, t) + G.arch * Math.sin(t * PI); };
    const sideX = (z, y) => { const y0 = C.top(z), t = clamp((y - y0) / (roof(z) - y0), 0, 1); return lerp(edgeX(z) - 0.012, G.top, t) + 0.014 * Math.sin(t * PI); };
    const on = (z, y, o = 0) => [sideX(z, y) + o, y + o * 0.35, z], line = (a, b, n) => steps(0, 1, n).map(t => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]);
    const outer = [...line([dz, dy], [az, ay], 16).map(([z]) => [z, C.top(z)]), ...line([az, ay], [bz, by], 10).slice(1), ...line([bz, by], [cz, cy], 16).slice(1).map(([z]) => [z, roof(z)]), ...line([cz, cy], [dz, dy], 10).slice(1, -1)], holes = G.windows.map(w => round(w, 0.035));
    const frame = flip(plate(outer, holes, (z, y) => on(z, y))), panes = holes.map(h => plate(h, [], (z, y) => on(z, y, -0.012)));
    const screen = (a, b, bow) => (s, t, o = 0) => { const z = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t), k = bow * (1 - s * s), n = Math.sign(bow); return [s * sideX(z, y), y + 0.006 * (1 - s * s) + o * 0.6, z + k + o * n * 0.7]; };
    const fs = screen([az, ay], [bz, by], G.bow[0]), rs = screen([dz, dy], [cz, cy], -G.bow[1]), rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], fine = q => q.flatMap((a, i) => line(a, q[(i + 1) % q.length], 14).slice(0, -1));
    const glazed = (S, m) => [plate(fine(rect(-1, 0, 1, 1)), [round(rect(-m[0], m[1], m[0], m[2]), 0.05)], (s, t) => S(s, t)), sheet(16, 6, (i, j) => S(lerp(-m[0], m[0], i / 16), lerp(m[1], m[2], j / 6), -0.012))];
    const [ff, fg] = glazed(fs, G.front), [rf, rg] = glazed(rs, G.back);
    const roofP = (s, t, o = 0) => { const z = lerp(bz, cz, t), b = 1 - s * s; return [s * sideX(z, roof(z)), roof(z) + G.crown * b * (0.55 + 0.45 * Math.sin(t * PI)) + o + 0.006 * b * (Math.abs(t - 0.5) * 2), z + b * (G.bow[0] * (1 - t) - G.bow[1] * t)]; };
    const top = flip(sheet(20, 16, (i, j) => roofP(1 - i / 10, j / 16)));
    const seals = [...holes.flatMap(h => both(tube(h.map(q => on(...q)), 0.007, true, 5))), tube(round(rect(-G.front[0], G.front[1], G.front[0], G.front[2]), 0.05).map(q => fs(...q)), 0.008, true, 5), tube(round(rect(-G.back[0], G.back[1], G.back[0], G.back[2]), 0.05).map(q => rs(...q)), 0.008, true, 5)];
    const gutter = both(tube(outer.slice(16, 16 + 10 + 16 + 9).map(q => on(...q, 0.004)), 0.0085));
    const strip = (from, to, prof, k = 1) => { const list = cols.filter(c => c.z >= from && c.z <= to), g = sheet(list.length - 1, prof.length - 1, (i, j) => P(list[i], prof[j][1], prof[j][0] * k)); return both(g); };
    const face = (S, x0, x1, y0, y1, o, n = 8) => sheet(n, 3, (i, j) => P(S(lerp(x0, x1, i / n)), lerp(y0, y1, j / 3), o));
    // wheel wells, floor and the dark inside
    const dark = []; for (const zw of [K.zf, K.zr]) { const x0 = K.x - 0.2, x1 = wide(zw) - 0.01, R = C.arch + 0.012, g = sheet(30, 1, (i, j) => { const a = lerp(-0.14, 1.14, i / 30) * PI; return [j ? x1 : x0, K.r + C.hubUp + Math.sin(a) * R, zw + Math.cos(a) * R]; }); dark.push(...both(g)); const d = new THREE.CircleGeometry(C.arch + 0.02, 30); d.rotateY(PI / 2); d.translate(x0, K.r + C.hubUp, zw); dark.push(...both(d)); }
    dark.push(box(0, 0.26, (C.nose + C.tail) / 2 + 0.05, 2 * (K.x - 0.17), 0.05, C.nose - C.tail - 0.30)); const mid = K.zf - K.zr - 2 * C.arch - 0.04; dark.push(box(0, 0.22, (K.zf + K.zr) / 2, 2 * (C.w - 0.06), 0.06, mid));
    const tub = sheet(24, 1, (i, j) => { const z = lerp(C.deck, C.cowl, i / 24), x = edgeX(z) - 0.004; return [x - 0.02 * (1 - j), lerp(0.3, C.top(z) - 0.002, j), z]; });
    return { cols, P, onFront, onRear, onSide, skin, under, bonnet, boot, frame, ff, rf, top, panes, fg, rg, seals, gutter, strip, face, dark, tub: both(tub), lidY: (x, z) => lidY(x, z, edgeX(z)), edgeX, sideX, fs, rs, roofP, paint: [skin, bonnet, boot, ...both(frame), ff, rf, top] };
  }

  // ---- what both cars carry: crew, seats, cage, wipers, pins, flaps, aerial
  function fit(car, k, C, b) {
    const { add, at, std, phy, shiny, L, K, D, blk, met, red, paint, B } = k, DS = THREE.DoubleSide, put = (list, m, sh = true, p = B) => add(list.length > 1 ? merge(list) : list[0], m, p, sh), G = C.cabin, [[az, ay], [bz, by], [cz, cy]] = G.line;
    const inn = std({ color: 0x0d0e10, roughness: 0.8, side: DS }), cage = shiny(std({ color: 0xd9dbd8, roughness: 0.45, metalness: 0.2 })), cloth = std({ color: new THREE.Color(L.b).multiplyScalar(0.55), roughness: 0.9, side: DS });
    put(b.paint, paint); add(b.under, inn, B, false); put(b.dark, inn, false); put(b.tub, inn, false); put(b.seals, blk, false); put(b.gutter, C.gutter ? met : blk, false);
    const glass = add(merge([...b.panes.flatMap(both), b.fg, b.rg]), car.glassM, B, false); glass.renderOrder = 5; car.shell = merge([...b.paint, glass.geometry]);
    // dash, wheel, seats, crew and roll cage
    const s = C.seat, xs = 0.35, hoop = s - 0.34, hx = b.sideX(hoop, 1.0) - 0.06, top = lerp(cy, by, (hoop - cz) / (bz - cz)) - 0.05, tx = G.top - 0.06, seat = [[0.24, 0.40], [0.26, 0.50], [-0.10, 0.44], [-0.24, 0.98], [-0.30, 1.0], [-0.33, 0.96], [-0.17, 0.36]];
    put([box(0, C.top(C.cowl) - 0.13, C.cowl - 0.10, 2 * b.edgeX(C.cowl) - 0.06, 0.22, 0.34), box(0, 0.34, s, 1.1, 0.03, 1.5), box(0, 0.62, C.deck + 0.02, 2 * b.edgeX(C.deck) - 0.04, 0.5, 0.03)], inn, false); put([box(xs, C.top(C.cowl) + 0.01, C.cowl - 0.2, 0.30, 0.07, 0.10)], blk, false);
    const sw = new THREE.TorusGeometry(0.165, 0.013, 8, 30); sw.rotateX(-0.42); sw.translate(xs, C.top(C.cowl) + 0.005, C.cowl - 0.33); put([sw, tube([[xs, C.top(C.cowl) - 0.03, C.cowl - 0.22], [xs, C.top(C.cowl) + 0.005, C.cowl - 0.33]], 0.02)], blk, false);
    put([xs, -xs].flatMap(x => { const g = slab(seat.map(q => [q[0] + s, q[1]]), x, 0.44); return [g]; }), cloth, false);
    const suit = std({ color: new THREE.Color(L.a), roughness: 0.85 }), hel = shiny(phy({ color: 0xf2f2f0, roughness: 0.25, clearcoat: 1 }));
    for (const x of [xs, -xs]) { const t = add(new THREE.SphereGeometry(0.2, 18, 12), suit, B, false); t.scale.set(1.0, 1.25, 0.66); at(t, x, 0.70, s - 0.03); const h = add(new THREE.SphereGeometry(0.122, 24, 16), hel, B, false); h.scale.set(0.95, 1.06, 1.1); at(h, x, C.head, s); const v = add(new THREE.SphereGeometry(0.126, 20, 8, 0, PI, 1.15, 0.6), blk, B, false); v.scale.set(0.95, 1.06, 1.08); at(v, x, C.head, s + 0.004); const h2 = add(new THREE.TorusGeometry(0.127, 0.014, 6, 24, PI * 0.8), std({ color: new THREE.Color(L.b), roughness: 0.4 }), B, false); h2.scale.set(1.08, 1.04, 0.95); at(h2, x, C.head, s, 0, PI / 2, 0); }
    const arms = [-1, 1].map(q => tube([[xs + q * 0.18, 0.82, s + 0.03], [xs + q * 0.24, 0.74, s + 0.2], [xs + q * 0.14, C.top(C.cowl) + 0.03, C.cowl - 0.35]], 0.042, false, 8)); put(arms, suit, false);
    const leg = [[b.sideX(az - 0.12, ay) - 0.07, 0.4, az - 0.16], [b.sideX(az - 0.12, ay + 0.02) - 0.06, ay + 0.02, az - 0.10], [tx, by - 0.055, bz - 0.05], [tx, top, hoop]];
    put([tube([[hx, 0.32, hoop], [hx, 0.9, hoop], [tx, top - 0.05, hoop], [tx - 0.08, top, hoop], [-tx + 0.08, top, hoop], [-tx, top - 0.05, hoop], [-hx, 0.9, hoop], [-hx, 0.32, hoop]], 0.019, false, 8), ...both(tube(leg, 0.019, false, 8)), ...both(tube([[tx - 0.06, top - 0.02, hoop], [b.edgeX(C.deck) - 0.16, C.top(C.deck) - 0.04, C.deck - 0.06]], 0.019, false, 8)), tube([[tx - 0.06, top - 0.02, hoop - 0.005], [-hx + 0.02, 0.4, hoop - 0.005]], 0.017, false, 8), tube([[tx, by - 0.055, bz - 0.05], [-tx, by - 0.055, bz - 0.05]], 0.017, false, 8), ...both(tube([[hx, 0.42, hoop], [b.sideX(az - 0.2, ay) - 0.07, 0.62, az - 0.2]], 0.017, false, 8))], cage, false);
    // screens: sun strip and wipers
    const sun = sheet(20, 2, (i, j) => b.fs(lerp(-G.front[0], G.front[0], i / 20), lerp(G.front[2] - 0.20, G.front[2] + 0.005, j / 2), 0.006), true); add(sun, shiny(std({ map: D.sun, roughness: 0.35, side: DS })), B, false);
    put([0.52, -0.12].map(x => tube([[x, 0.02], [x + 0.06, 0.25], [x + 0.10, 0.60]].map(([q, t]) => b.fs(q, t, 0.016)), 0.006)), blk, false);
    // bonnet pins, tow loops, flaps, plate, aerial
    put(both(rod(b.edgeX(C.pins) * 0.72, b.lidY(b.edgeX(C.pins) * 0.72, C.pins) + 0.006, C.pins, 0.017, 0.021, 0.016)), met, false);
    for (const [z, y, x] of [[C.nose + 0.03, 0.33, -0.44], [C.tail - 0.02, 0.35, 0.44]]) { const t = new THREE.TorusGeometry(0.042, 0.010, 8, 20); t.rotateY(PI / 2); t.translate(x, y, z); add(t, std({ color: 0xc4271a, roughness: 0.6 })); }
    for (const z of [K.zf - C.arch - 0.02, K.zr - C.arch - 0.02]) put(both(box(K.x + 0.01, 0.235, z, 0.25, 0.27, 0.012, z > 0 ? 0.10 : 0.16)), red);
    const pl = add(new THREE.PlaneGeometry(0.42, 0.095), std({ map: D.plate, roughness: 0.4 }), B, false); at(pl, 0, C.plate[0], C.tail - C.plate[1], 0, PI); car.plate = pl;
    put([rod(0, 0, 0, 0.0025, 0.005, 0.62).rotateX(-0.35).translate(0.24, b.roofP(0.4, 0.8)[1] + 0.28, b.roofP(0.4, 0.8)[2] - 0.10), rod(0.24, b.roofP(0.4, 0.8)[1] + 0.004, b.roofP(0.4, 0.8)[2], 0.016, 0.02, 0.02)], blk);
    return { put, inn };
  }

  // ---- flat artwork: number plates on the doors, sponsors, door seams
  const W = 2048, H = 680;
  const art = (C, L, draw, over) => {
    const side = canvas(W, H * 2, g => { g.clearRect(0, 0, W, H * 2); for (const d of [1, -1]) { const oy = d > 0 ? 0 : H, X = z => (d > 0 ? (2.1 - z) / 4.2 : (z + 2.1) / 4.2) * W, Y = y => oy + (1 - y / 1.4) * H, T = (s, z, y, h, c, o) => text(g, s, X(z), Y(y), h, c, o);
      const seam = (pts, w = 4.5) => { for (const [o, c, l] of [[2.2, 'rgba(255,255,255,.22)', w * 0.7], [0, 'rgba(6,7,9,.86)', w]]) { g.strokeStyle = c; g.lineWidth = l; g.lineJoin = 'round'; g.beginPath(); pts.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](X(q[0]) + o, Y(q[1]) + o)); g.stroke(); } };
      const disc = (z, y, w, h) => { g.fillStyle = '#fbfbf9'; g.beginPath(); g.roundRect(X(z) - w / 2, Y(y) - h / 2, w, h, 10); g.fill(); g.strokeStyle = '#12151a'; g.lineWidth = 4; g.stroke(); };
      for (const s of C.seams) seam(round(s, 0.05, 4)); { const [z, y] = C.handle; g.fillStyle = '#0a0b0c'; g.beginPath(); g.roundRect(X(z) - 26, Y(y) - 8, 52, 16, 5); g.fill(); } draw(T, disc, g, X, Y); } });
    const top = canvas(1024, 2048, g => { g.clearRect(0, 0, 1024, 2048); const T = (s, z, x, h, c, o) => text(g, s, ((1 - x) / 2) * 1024, ((2.1 - z) / 4.2) * 2048, h, c, o); over(T, g); });
    const sun = canvas(1024, 96, (g, w, h) => { g.fillStyle = L.a; g.fillRect(0, 0, w, h); text(g, 'VUORENHARJU', w / 2, h / 2 + 5, 74, '#ffffff', { w: 900, max: 760 }); });
    const wing = canvas(1024, 128, (g, w, h) => { g.fillStyle = L.b; g.fillRect(0, 0, w, h); text(g, 'KAHTOILA ENERGY', w / 2, h / 2 + 6, 100, L.id === 'kelo' ? '#17191c' : '#ffffff', { max: 820 }); });
    return { side, top, sun, wing };
  };
  const PAINT = { // the paint of this shader works on oP, the place on the body
    // a dark lower half, three stripes that climb over the rear wing, a wide band over the bonnet
    groupb: `float d=oP.z+1.05*(oP.y-.62), hx=abs(oP.x); pc=cB; pc=mix(pc,cA,1.-smoothstep(-.70-fwidth(d),-.70+fwidth(d),d)); pc=mix(pc,cS,max(bandS(d,-.70,-.57),bandS(d,-.45,-.36))); pc=mix(pc,cA,bandS(d,-.57,-.45)*step(oP.y,1.2)); pc=mix(pc,cA,1.-smoothstep(.405-fwidth(oP.y),.405+fwidth(oP.y),oP.y)); pc=mix(pc,cS,bandS(oP.y,.405,.432));
      if(oP.z>.60&&oP.y>.60){ float q=hx-.10*(oP.z-.6); pc=mix(cB,cA,1.-smoothstep(.27-fwidth(q),.27+fwidth(q),q)); pc=mix(pc,cS,bandS(q,.30,.345)); }`,
    // one broad stripe along the sides, a matt black bonnet and two stripes over the roof
    group4: `float hx=abs(oP.x), y=oP.y-.16*smoothstep(-.75,-1.9,oP.z); pc=cB; pc=mix(pc,cA,bandS(y,.475,.635)); pc=mix(pc,cS,max(bandS(y,.650,.672),bandS(y,.440,.460))); if(oP.y>.72){ float up=smoothstep(.55,.8,oA.y); float two=bandS(hx,.10,.27); pc=mix(pc,cA,two*up*step(oP.z,.6)); pc=mix(pc,cS,bandS(hx,.29,.31)*up*step(oP.z,.6)); if(oP.z>.6){ float m=1.-smoothstep(.50-fwidth(hx),.50+fwidth(hx),hx); pc=mix(pc,vec3(.018,.019,.021),m*up); pc=mix(pc,cS,bandS(hx,.50,.52)*up); } }` };

  // ---- 1985: short wheelbase, box arches, a snow plough in front and a shelf at the back
  const B_ = {
    w: 0.835, wn: 0.795, wt: 0.80, nose: 1.93, tail: -2.00, fz: 0.9, rz: -1.0, rf: 0.13, rr: 0.09, bowF: 0.07, bowR: 0.03, sill: 0.215, lowF: 0.23, lowR: 0.30, arch: 0.395, hubUp: 0.01, flare: 0.078, lip: [1.11, 1.25], boxy: 5, fil: 0.028, crown: 0.022, cowl: 0.60, deck: -1.24, pins: 1.62, seat: -0.16, head: 1.055, plate: [0.45, 0.02],
    top: keys([-2.0, 0.905], [-1.24, 0.892], [-0.8, 0.86], [0.55, 0.835], [0.75, 0.822], [1.55, 0.755], [1.93, 0.712]), side: keys([0.2, 0.05], [0.30, 0.012], [0.44, 0], [0.605, 0], [0.63, 0.014], [0.90, 0.042]), front: keys([0.2, 0.03], [0.28, 0], [0.46, 0], [0.48, 0.02], [0.72, 0.055]), rear: keys([0.28, 0.05], [0.36, 0], [0.62, 0], [0.90, 0.045]),
    bulge: (x, z) => 0.026 * (1 - sstep(0.20, 0.29, x)) * sstep(0.62, 0.8, z) * (1 - sstep(1.35, 1.62, z)),
    cabin: { line: [[0.64, 0.832], [0.02, 1.315], [-0.80, 1.300], [-1.34, 0.894]], top: 0.575, arch: 0.018, crown: 0.026, bow: [0.10, 0.06], front: [0.925, 0.075, 0.945], back: [0.90, 0.10, 0.92], windows: [[[0.48, 0.872], [0.03, 1.245], [-0.36, 1.262], [-0.36, 0.888]], [[-0.44, 0.892], [-0.44, 1.258], [-0.74, 1.236], [-1.02, 0.925]]] },
    seams: [[[0.56, 0.83], [0.60, 0.60], [0.56, 0.27], [-0.44, 0.27], [-0.44, 0.60], [-0.40, 0.87]]], handle: [-0.30, 0.765] };
  // ---- 1978: three boxes, round lamps, bolted arches and a small lip on the boot
  const G4 = {
    w: 0.755, wn: 0.715, wt: 0.725, nose: 1.84, tail: -2.06, fz: 0.8, rz: -1.1, rf: 0.085, rr: 0.10, bowF: 0.035, bowR: 0.03, sill: 0.24, lowF: 0.31, lowR: 0.33, arch: 0.355, hubUp: 0.01, flare: 0.062, lip: [1.08, 1.27], boxy: 2, fil: 0.032, crown: 0.028, cowl: 0.62, deck: -1.10, pins: 1.60, seat: -0.24, head: 1.09, plate: [0.52, 0.035], gutter: true,
    top: keys([-2.06, 0.850], [-1.75, 0.872], [-1.10, 0.888], [0.55, 0.872], [0.72, 0.862], [1.40, 0.822], [1.84, 0.778]), side: keys([0.22, 0.045], [0.34, 0.010], [0.52, 0], [0.70, 0.004], [0.725, 0.014], [0.88, 0.034]), front: keys([0.28, 0.02], [0.40, 0.006], [0.52, 0], [0.80, 0.018]), rear: keys([0.30, 0.04], [0.42, 0.01], [0.55, 0], [0.87, 0.022]),
    cabin: { line: [[0.62, 0.868], [0.13, 1.330], [-0.80, 1.318], [-1.16, 0.888]], top: 0.545, arch: 0.016, crown: 0.030, bow: [0.075, 0.05], front: [0.925, 0.07, 0.945], back: [0.90, 0.10, 0.92], windows: [[[0.485, 0.912], [0.125, 1.262], [-0.34, 1.276], [-0.34, 0.922]], [[-0.42, 0.924], [-0.42, 1.274], [-0.74, 1.262], [-0.96, 0.955]]] },
    seams: [[[0.56, 0.87], [0.60, 0.70], [0.58, 0.30], [-0.38, 0.30], [-0.42, 0.55], [-0.38, 0.90]]], handle: [-0.27, 0.80] };

  const lamp = (x, y, z, r, n = 30) => [rod(x, y, z, r * 1.12, r * 0.95, 0.05, 'z', n), new THREE.CircleGeometry(r, n).translate(x, y, z + 0.0265)];
  const pods = (car, k, list, y, z) => { const { add, blk, carbon } = k; add(box(0, y - 0.125, z - 0.02, 1.0, 0.03, 0.05), carbon, car.pod); for (const x of list) { const g = rod(x, y, z, 0.108, 0.075, 0.12, 'z', 30); add(g, blk, car.pod); add(new THREE.CircleGeometry(0.097, 30).translate(x, y, z + 0.0625), car.podM, car.pod, false); } };

  function buildB(car, k) {
    const { add, std, phy, shiny, mud, L, D, K, blk, carbon, met, paint, prim, accent, B } = k, C = B_, b = body(C, K), { put, inn } = fit(car, k, C, b), DS = THREE.DoubleSide, F = b.onFront, R = b.onRear;
    // front: grille, twin lamps, deep air dam with intakes, splitter and corner blades
    put([b.face(F, -0.735, 0.735, 0.505, 0.672, 0.004, 24), ...both(b.face(F, 0.16, 0.62, 0.262, 0.375, 0.064, 10))], blk, false); put(steps(0.525, 0.655, 5).map(y => sheet(20, 1, (i, j) => b.P(F(lerp(-0.36, 0.36, i / 20)), y + 0.009 * j, 0.012))), std({ color: 0x2a2d31, roughness: 0.5, side: DS }), false);
    put(both(merge([b.face(F, 0.40, 0.545, 0.525, 0.652, 0.010, 4), b.face(F, 0.565, 0.71, 0.525, 0.652, 0.010, 4)])), car.hl, false); put(both(tube([[0.39, 0.515], [0.72, 0.515], [0.72, 0.662], [0.39, 0.662]].map(([x, y]) => b.P(F(x), y, 0.012)), 0.006, true, 5)), met, false);
    const dam = b.strip(K.zf + C.arch + 0.005, 9, [[0.0, 0.468], [0.034, 0.455], [0.058, 0.41], [0.060, 0.25], [0.045, 0.232], [0.0, 0.225]]); put(dam, paint); put(both(sheet(1, 14, (j, i) => { const c = b.cols.filter(q => q.z > K.zf + C.arch + 0.01), q = c[Math.round((i / 14) * (c.length - 1))]; return b.P(q, 0.212, j ? 0.125 : -0.10); })), carbon); put(both(tube(b.cols.filter(q => q.z > K.zf + C.arch + 0.01).map(q => b.P(q, 0.212, 0.125)), 0.009)), blk);
    for (const s of [-1, 1]) add(new THREE.ExtrudeGeometry(new THREE.Shape([[0, 0], [0.30, 0.02], [0.30, 0.055], [0.03, 0.115]].map(q => new THREE.Vector2(...q))), { depth: 0.008, bevelEnabled: false }).rotateX(-PI / 2 + 0.16).rotateY(s > 0 ? PI / 2 : PI / 2).translate(s * 0.86, 0.43, 1.86), carbon);
    // bonnet: louvres on both sides of the bulge, a slot in front of the screen
    const lou = []; for (const z of steps(0.96, 1.34, 7)) lou.push(...both(box(0.43, b.lidY(0.43, z) + 0.004, z, 0.21, 0.014, 0.026, 0.32))); for (const z of steps(1.44, 1.54, 2)) lou.push(box(0, b.lidY(0, z) + 0.003, z, 0.30, 0.010, 0.022, 0.25)); lou.push(box(0, b.lidY(0, 0.70) + 0.012, 0.70, 0.8, 0.012, 0.05, 0.1)); put(lou, blk, false);
    // sides: skirts, scoops behind the quarter windows, box mirrors
    put(b.strip(K.zr + C.arch + 0.01, K.zf - C.arch - 0.01, [[0.0, 0.30], [0.030, 0.285], [0.034, 0.20], [-0.05, 0.185]]), carbon);
    for (const g of both(sheet(6, 8, (i, j) => { const z = lerp(-0.98, -1.16, i / 6), y = lerp(0.925, 1.07, j / 8), u = 0.055 * Math.sin((j / 8) * PI) ** 0.4 * (1 - i / 6); return [b.sideX(z, y) + 0.004 + u, y, z]; }))) add(g, paint); put(both(sheet(1, 8, (i, j) => { const y = lerp(0.93, 1.065, j / 8), u = 0.052 * Math.sin((j / 8) * PI) ** 0.4; return [b.sideX(-0.98, y) + (i ? u : -0.004), y, -0.981]; })), blk, false);
    put(both(merge([box(C.w + 0.078, 0.935, 0.42, 0.15, 0.092, 0.07, 0, 0.12), box(C.w - 0.02, 0.895, 0.43, 0.10, 0.03, 0.05)])), prim); put(both(box(C.w + 0.078, 0.935, 0.383, 0.13, 0.074, 0.004, 0, 0.12)), met, false);
    // tail: dark lamp panel, cooling grille, deep bumper, one fat exhaust
    put([b.face(R, -0.72, 0.72, 0.60, 0.80, 0.004, 20)], blk, false); put(both(merge([b.face(R, 0.40, 0.70, 0.695, 0.785, 0.010, 6), b.face(R, 0.53, 0.70, 0.615, 0.685, 0.010, 4)])), car.tl, false); put(both(b.face(R, 0.40, 0.515, 0.615, 0.685, 0.010, 4)), std({ color: 0xd8dadb, roughness: 0.3, side: DS }), false); put(steps(0.62, 0.77, 6).map(y => sheet(12, 1, (i, j) => b.P(R(lerp(-0.36, 0.36, i / 12)), y + 0.012 * j, 0.014 + 0.012 * j))), std({ color: 0x24272a, roughness: 0.5, side: DS }), false);
    put(b.strip(-9, K.zr - C.arch - 0.005, [[0.0, 0.565], [0.045, 0.55], [0.055, 0.50], [0.050, 0.34], [0.0, 0.315]]), paint); put([b.face(R, -0.55, 0.55, 0.335, 0.40, 0.058, 14)], blk, false);
    { const e = shiny(std({ color: 0x9d9488, metalness: 0.95, roughness: 0.28, side: DS })); put([rod(-0.50, 0.335, C.tail - 0.06, 0.058, 0.055, 0.20, 'z', 28, true), rod(-0.50, 0.335, C.tail - 0.06, 0.050, 0.048, 0.20, 'z', 28, true)], e); add(new THREE.CircleGeometry(0.05, 24).rotateY(PI).translate(-0.50, 0.335, C.tail - 0.10), inn, B, false); car.exh = new V3(-0.5, 0.335 - 0.62, C.tail - 0.16); }
    // the wing: deep end plates, two planes and a banner
    add(foil(-1.62, 1.135, 0.40, 0.032, 0.80, 0.16, 0), paint); add(foil(-1.96, 1.245, 0.17, 0.016, 0.80, 0.50, 0), accent); const ep = [[-1.56, 0.90], [-1.54, 1.12], [-1.70, 1.235], [-2.08, 1.375], [-2.13, 1.33], [-2.10, 1.02], [-1.98, 0.895]]; put([slab(ep, 0.805, 0.016), slab(ep, -0.805, 0.016)], paint); const wb = new Bld(); wb.quad([0.79, 1.02, -2.045], [-0.79, 1.02, -2.045], [-0.79, 1.13, -2.06], [0.79, 1.13, -2.06]); add(wb.geo(), shiny(std({ map: D.wing, roughness: 0.4 }))); add(box(0, 1.075, -2.0455, 1.58, 0.11, 0.008, -0.136), accent, B, false); put([-0.28, 0.28].map(x => slab([[-1.70, 0.90], [-1.68, 1.12], [-1.86, 1.15], [-1.90, 0.90]], x, 0.012)), carbon);
    // roof vent
    put([box(0, b.roofP(0, 0.22)[1] + 0.018, b.roofP(0, 0.22)[2], 0.34, 0.035, 0.24, 0.10), box(0, b.roofP(0, 0.1)[1] + 0.022, b.roofP(0, 0.22)[2] + 0.122, 0.30, 0.022, 0.004)], blk);
    pods(car, k, [-0.42, -0.14, 0.14, 0.42], 0.855, 1.80);
  }

  function build4(car, k) {
    const { add, std, phy, shiny, mud, L, D, K, blk, carbon, met, paint, prim, accent, B } = k, C = G4, b = body(C, K), { put, inn } = fit(car, k, C, b), DS = THREE.DoubleSide, F = b.onFront, R = b.onRear, dull = mud(std({ color: 0x101113, roughness: 0.7, side: DS }));
    // front: black grille, two big round lamps, quarter bumpers, chin spoiler
    put([b.face(F, -0.655, 0.655, 0.555, 0.735, 0.004, 24)], blk, false); put(steps(0.572, 0.718, 7).map(y => sheet(24, 1, (i, j) => b.P(F(lerp(-0.42, 0.42, i / 24)), y + 0.006 * j, 0.012))), std({ color: 0x5b6064, roughness: 0.35, metalness: 0.7, side: DS }), false); put([tube([[-0.665, 0.548], [0.665, 0.548], [0.665, 0.742], [-0.665, 0.742]].map(([x, y]) => b.P(F(x), y, 0.008)), 0.0065, true, 5)], met, false);
    for (const s of [-1, 1]) { const [x, y, z] = [s * 0.535, 0.645, b.P(F(0.535), 0.645, 0)[2] + 0.012], [ring, lens] = lamp(x, y, z, 0.086); add(ring, met, B, false); const dome = new THREE.SphereGeometry(0.17, 28, 8, 0, PI * 2, 0, 0.53); dome.rotateX(PI / 2); dome.translate(x, y, z + 0.026 - 0.147); add(dome, car.hl, B, false); }
    put(both(b.face(F, 0.47, 0.65, 0.475, 0.515, 0.008, 5)), std({ color: 0xff7a10, emissive: 0x401800, roughness: 0.3, side: DS }), false);
    const qb = [[0.0, 0.468], [0.036, 0.462], [0.044, 0.435], [0.036, 0.405], [0.0, 0.398]], end = b.cols.filter(c => c.x < 0.30 && c.z > 0)[0].z; put(b.strip(K.zf + C.arch + 0.05, end, qb), met); put(b.strip(-9, K.zr - C.arch - 0.05, [[0.0, 0.485], [0.036, 0.478], [0.044, 0.445], [0.036, 0.41], [0.0, 0.403]]), met);
    put(b.strip(K.zf + C.arch + 0.02, 9, [[0.002, 0.375], [0.018, 0.35], [0.052, 0.235], [0.040, 0.228], [-0.04, 0.24]]), dull); put([b.face(F, -0.34, 0.34, 0.272, 0.335, 0.052, 10)], inn, false);
    // bolts around the arches, sill strips, round mirrors, fuel cap
    const bolts = []; for (const zw of [K.zf, K.zr]) for (const a of steps(0.12, PI - 0.12, 9)) { const z = zw + Math.cos(a) * C.arch * 1.23, y = K.r + C.hubUp + Math.sin(a) * C.arch * 1.23, q = b.P(b.onSide(z), y, 0.002); bolts.push(rod(...q, 0.008, 0.008, 0.007, 'x', 8)); } put(bolts.flatMap(both), met, false);
    put(b.strip(K.zr + C.arch + 0.01, K.zf - C.arch - 0.01, [[0.0, 0.315], [0.014, 0.305], [0.014, 0.245], [-0.05, 0.232]]), dull);
    { const m = new THREE.SphereGeometry(0.062, 20, 14); m.scale(1, 0.92, 1.35); m.translate(C.w + 0.045, 0.965, 0.44); put(both(merge([m, rod(C.w + 0.0, 0.91, 0.44, 0.012, 0.018, 0.09)])), prim); put(both(new THREE.CircleGeometry(0.053, 20).rotateY(PI).translate(C.w + 0.045, 0.965, 0.366)), met, false); } { const q = b.P(b.onSide(-1.80), 0.79, 0.004); add(rod(...q, 0.045, 0.045, 0.014, 'x', 24), met, B, false); }
    // tail: wide flat lamps, lip on the boot lid, twin tips
    put(both(b.face(R, 0.36, 0.69, 0.615, 0.745, 0.006, 8)), blk, false); put(both(b.face(R, 0.555, 0.68, 0.628, 0.732, 0.012, 4)), car.tl, false); put(both(b.face(R, 0.465, 0.545, 0.628, 0.732, 0.012, 3)), std({ color: 0xff7a10, emissive: 0x401800, roughness: 0.3, side: DS }), false); put(both(b.face(R, 0.375, 0.455, 0.628, 0.732, 0.012, 3)), std({ color: 0xe0e2e2, roughness: 0.25, side: DS }), false);
    { const list = b.cols.filter(c => c.z < -1.93), n = list.length - 1, lip = sheet(n, 4, (i, j) => { const q = b.P(list[i], C.top(list[i].z), [-0.10, 0.0, 0.028, 0.020, 0.0][j]); q[1] = C.top(list[i].z) + [0.012, 0.055, 0.074, 0.050, -0.03][j]; return q; }); put(both(lip), dull); }
    { const e = shiny(std({ color: 0xa9a297, metalness: 0.95, roughness: 0.25, side: DS })); put([-0.42, -0.34].map(x => rod(x, 0.300, C.tail + 0.07, 0.030, 0.029, 0.26, 'z', 22, true)), e); put([-0.42, -0.34].map(x => new THREE.CircleGeometry(0.028, 18).rotateY(PI).translate(x, 0.300, C.tail - 0.02)), inn, false); car.exh = new V3(-0.38, 0.300 - 0.593, C.tail - 0.08); }
    // bonnet: two vents, roof flap
    const v = []; for (const z of steps(0.98, 1.16, 4)) v.push(...both(box(0.30, b.lidY(0.30, z) + 0.003, z, 0.22, 0.012, 0.024, 0.3))); put(v, blk, false); put([box(0, b.roofP(0, 0.16)[1] + 0.012, b.roofP(0, 0.16)[2], 0.26, 0.02, 0.16, 0.12)], blk);
    pods(car, k, [-0.42, -0.14, 0.14, 0.42], 0.725, 1.92);
  }

  // ---- wheels for a 0.345 m tyre, outside towards +x: [bright part, dark part]
  const lathe = p => { const g = new THREE.LatheGeometry(p.map(q => new THREE.Vector2(q[0], q[1])), 48); g.rotateZ(-PI / 2); return g; };
  const barrel = () => lathe([[0.204, 0.055], [0.200, -0.02], [0.206, -0.095]]);
  const nuts = (x, r, n, s = 0.011) => steps(0, 2 * PI, n).slice(1).map(a => rod(x, Math.sin(a) * r, Math.cos(a) * r, s, s, 0.018, 'x', 6));
  const disk = () => { // a plate with twelve slots in a deep rim
    const c = []; for (let i = 0; i < 12; i++) { const a = (i / 12) * 2 * PI, w = 0.105; c.push(round([[0.118, -w * 0.72], [0.186, -w], [0.186, w], [0.118, w * 0.72]].map(([r, d]) => [Math.cos(a + d) * r, Math.sin(a + d) * r]), 0.012, 3)); }
    const s = new THREE.Shape(steps(0, 2 * PI, 60).slice(1).map(a => new THREE.Vector2(Math.cos(a) * 0.207, Math.sin(a) * 0.207))); for (const h of c) s.holes.push(new THREE.Path(h.map(q => new THREE.Vector2(...q)))); const g = new THREE.ExtrudeGeometry(s, { depth: 0.016, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.004, bevelSegments: 2 }); g.rotateY(PI / 2); g.translate(0.052, 0, 0);
    return [merge([g, lathe([[0.204, 0.055], [0.212, 0.095], [0.224, 0.112], [0.236, 0.110], [0.238, 0.095]]), lathe([[0.0, 0.092], [0.045, 0.090], [0.058, 0.078], [0.062, 0.066]])]), merge([barrel(), ...nuts(0.078, 0.086, 5)])]; };
  const spokes = () => { // eight straight spokes
    const b = new Bld(); for (let i = 0; i < 8; i++) { const a = (i / 8) * 2 * PI, c = Math.cos(a), s = Math.sin(a), Q = (r, w, x) => [x, s * r + c * w, c * r - s * w], [r0, r1, w0, w1] = [0.045, 0.210, 0.030, 0.0205], A = [Q(r0, -w0, 0.084), Q(r0, w0, 0.084), Q(r1, w1, 0.074), Q(r1, -w1, 0.074)], Z = [Q(r0, -w0 * 1.15, 0.045), Q(r0, w0 * 1.15, 0.045), Q(r1, w1 * 1.3, 0.035), Q(r1, -w1 * 1.3, 0.035)]; b.quad(A[0], A[1], A[2], A[3]); for (let j = 0; j < 4; j++) { const n = (j + 1) & 3; b.quad(Z[j], Z[n], A[n], A[j]); } }
    const g = b.geo(); g.deleteAttribute('color'); return [merge([g, lathe([[0.196, 0.030], [0.206, 0.074], [0.214, 0.098], [0.226, 0.112], [0.237, 0.108], [0.238, 0.092]]), lathe([[0.030, 0.096], [0.052, 0.094], [0.062, 0.084], [0.066, 0.045]])]), merge([barrel(), ...nuts(0.094, 0.044, 4, 0.009), lathe([[0.0, 0.092], [0.031, 0.092]])])]; };

  CarLib.CLASSICS = {
    groupb: { look: PAINT.groupb, build: buildB, rim: { make: disk, wide: 0.98, color: L => (L.id === 'suopursu' ? 0x1b1d1f : L.id === 'kelo' ? 0xb8a06a : 0xf0f0ee) },
      decals: L => art(B_, L, (T, disc) => { disc(0.07, 0.655, 250, 150); T(L.num, 0.07, 0.648, 112, '#12151a', { w: 900 }); T('AHVENISTO', 0.07, 0.772, 20, '#12151a', { w: 700 }); T('KAHTOILA', -1.84, 1.16, 46, '#ffffff', { max: 210 }); T('RINKELI TYRES', 0.08, 0.35, 40, '#ffffff', { max: 420 }); T('HARJU', 1.71, 0.56, 30, L.ink, { max: 90 }); T('TELECOM', -1.80, 0.44, 22, '#ffffff', { max: 84 }); }, T => { T(L.num, -0.42, 0, 190, L.ink, { w: 900 }); T('KAHTOILA ENERGY', 1.10, 0, 44, '#ffffff', { rot: PI, max: 250 }); for (const s of [-1, 1]) T('PULLERI', 1.66, s * 0.55, 34, L.ink, { rot: PI, max: 150 }); }) },
    group4: { look: PAINT.group4, build: build4, rim: { make: spokes, wide: 0.80, color: L => (L.id === 'suopursu' ? 0xe9e6df : L.id === 'kelo' ? 0xb8a06a : 0xc9cdd0) },
      decals: L => art(G4, L, (T, disc, g, X, Y) => { g.fillStyle = '#fbfbf9'; g.beginPath(); g.arc(X(0.08), Y(0.60), 92, 0, 7); g.fill(); g.strokeStyle = '#12151a'; g.lineWidth = 4; g.stroke(); T(L.num, 0.08, 0.592, 112, '#12151a', { w: 900 }); T('RINKELI', -0.62, 0.555, 44, '#ffffff', { max: 150 }); T('KAHTOILA', 0.08, 0.80, 34, L.ink, { max: 220 }); T('HARJU', 0.08, 0.36, 30, L.ink, { max: 150 }); }, T => { T(L.num, -0.36, 0.0, 60, L.ink, { w: 900 }); T('RINKELI', 1.36, 0, 64, '#ffffff', { rot: PI, max: 420 }); }) } };
})();
