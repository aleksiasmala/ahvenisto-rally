// Rally car physics: rigid body on four sprung wheels with a combined-slip tyre model. Runs at 480 Hz.
(function (root) {
  const T = root.TrackLib || require('./track.js'); const { clamp, lerp } = T;
  // tyre behaviour by surface kind: 0 asphalt, 1 gravel, 2 snow (studs), 3 verge, 4 grass / forest floor, 5 deep snow
  const DRY = [{ mu: 1.46, pk: 0.13, fall: 0.90, rr: 0.014 }, { mu: 1.10, pk: 0.25, fall: 0.96, rr: 0.026 }, { mu: 0.92, pk: 0.24, fall: 0.95, rr: 0.028 }, { mu: 0.88, pk: 0.27, fall: 0.94, rr: 0.05 }, { mu: 0.6, pk: 0.28, fall: 0.93, rr: 0.075 }, { mu: 0.5, pk: 0.3, fall: 0.95, rr: 0.16 }];
  const WET = DRY.map((t, i) => (i === 0 ? { mu: 1.18, pk: 0.14, fall: 0.88, rr: 0.016 } : { ...t, mu: t.mu * 0.88 }));
  // the cars. m: metres, masses in kg with the crew on board, torque in Nm by engine speed / 1000
  const curve = (...p) => k => { let i = 1; while (i < p.length - 1 && k > p[i][0]) i++; const a = p[i - 1], b = p[i]; return lerp(a[1], b[1], clamp((k - a[0]) / (b[0] - a[0]), 0, 1)); };
  const CARS = {
    // four-wheel drive, anti-lag, downforce: does what it is told
    modern: {
      m: 1330, ix: 1750, iy: 1950, iz: 710, r: 0.345, x: 0.84, zf: 1.30, zr: -1.30, body: [0.88, 2.02, -2.02], // pitch, yaw and roll inertia; tyre radius, wheels, half width, nose and tail
      k: 52000, bump: 3900, reb: 5200, arb: [21000, 17000], lift: 0.2, low: 0.22, lean: { free: 0.1, k: 20, d: 5 }, // springs, dampers, anti-roll bars; lift, low and lean: see below
      torque: r => (r < 1 ? 160 : r < 3.2 ? lerp(210, 520, (r - 1) / 2.2) : r < 5.6 ? 520 : lerp(520, 330, clamp((r - 5.6) / 2.2, 0, 1))), base: 0.75, turbo: 0.25, spool: [2600, 3.2, 5], brk0: 46, // share of the torque without and with boost; boost builds above rpm, this fast, and falls this fast, with full boost only this much higher up; engine braking
      gears: [0, 3.15, 2.16, 1.63, 1.28, 1.04, 0.87], final: 4.35, up: 7250, hold: 5200, down: [5400, 4300], cut: 7600, shift: [0.09, 0.07, 0.08], launch: 3600, // automatic shift points under power and off it, rev limiter, shift times up, down and by hand
      front: 0.5, lsd: 95, centre: 70, spin: [4, 6.5], brake: [2700, 1650], hand: 5200, // drive to the front wheels, coupling side to side and front to rear, wheelspin that the assists allow
      mu: [1, 1, 1, 1, 1, 1], bias: [0.985, 1.03], drag: 0.62, df: 1.15, // grip by surface, front and rear
      turn: 1, geo: 0.255, gain: [11, 5], catch: [2.6, 1.0], drift: [0.24, 0.46, 0.46], hb: 0.55, power: 0, // how eagerly it turns, and how much it straightens itself with the assists on and off; slide angle that steering alone reaches; extra turn from the handbrake and from spinning rear wheels
      pace: [9.0, [6.6, 4.8, 3.9], 6.6, 58] }, // for the computer driver: cornering, acceleration by surface, braking, top speed
    // 1985: short, light and brutal. Four-wheel drive, but the turbo wakes up late and all at once
    groupb: {
      m: 1230, ix: 1450, iy: 1560, iz: 640, r: 0.325, x: 0.78, zf: 1.06, zr: -1.18, body: [0.90, 1.96, -2.04], roof: 0.74,
      k: 45000, bump: 3500, reb: 4600, arb: [17000, 15000], lift: 0.15, low: 0.18, lean: { free: 0.1, k: 17, d: 4.5 },
      torque: curve([0.8, 150], [2, 230], [3.5, 400], [5, 560], [6.8, 560], [8, 430]), base: 0.28, turbo: 0.72, spool: [2200, 1.5, 2.6, 2600], brk0: 40,
      gears: [0, 3.0, 2.08, 1.55, 1.22, 1.0, 0.84], final: 4.35, up: 7600, hold: 6300, down: [5600, 4300], cut: 8000, shift: [0.16, 0.12, 0.14], launch: 4200,
      front: 0.5, lsd: 85, centre: 60, spin: [4, 4], brake: [2250, 1400], hand: 4600,
      mu: [0.94, 0.97, 0.97, 0.97, 0.97, 0.97], bias: [0.975, 1.02], drag: 0.74, df: 1.9,
      turn: 0.95, geo: 0.30, gain: [9, 4], catch: [2.2, 0.8], drift: [0.28, 0.52, 0.52], hb: 0.7, power: 0.45,
      pace: [8.8, [7.2, 4.9, 3.9], 6.3, 60] },
    // 1978: rear-wheel drive, no turbo, 250 hp at 8500 rpm. Slow on paper, sideways everywhere
    group4: {
      m: 1080, ix: 1220, iy: 1380, iz: 530, r: 0.305, x: 0.70, zf: 1.15, zr: -1.25, body: [0.82, 1.87, -2.11], roof: 0.76,
      k: 37000, bump: 2700, reb: 3700, arb: [13000, 5000], lift: 0.1, low: 0.15, lean: { free: 0.12, k: 13, d: 3.5 },
      torque: curve([0.8, 90], [3, 140], [4.5, 185], [6.5, 240], [8, 236], [9.3, 175]), base: 1, turbo: 0, spool: [9e9, 3, 3], brk0: 34,
      gears: [0, 2.62, 1.86, 1.42, 1.17, 1.0], final: 5.3, up: 8800, hold: 7500, down: [6500, 5200], cut: 9200, shift: [0.18, 0.14, 0.15], launch: 5200,
      front: 0, lsd: 110, centre: 0, spin: [3.5, 3], brake: [1750, 1000], hand: 4200,
      mu: [0.89, 0.94, 0.95, 0.95, 0.95, 0.95], bias: [1.0, 1.0], drag: 0.52, df: 0.2,
      turn: 1.03, geo: 0.28, gain: [8, 5.5], catch: [1.9, 1.2], drift: [0.38, 0.68, 0.68], hb: 0.75, power: 0.25,
      pace: [8.7, [4.6, 3.0, 2.3], 6.2, 52] } };
  for (const id in CARS) { const K = CARS[id]; K.id = id; K.dry = DRY.map((t, i) => ({ ...t, mu: t.mu * K.mu[i] })); K.wet = WET.map((t, i) => ({ ...t, mu: t.mu * K.mu[i] })); }

  // staying on its wheels. Only the sideways lean is touched, never the pitch or the path through the air, so jumps stay as they are
  // lift, m: cornering forces lean the car as if its centre of mass were this much lower. lean: pull back upright and damping on the wheels, beyond a free angle in rad; FLY: the same in the air
  const FLY = { k: 2, d: 1 };
  const TRIP = 0.6; // s without that pull after a hard hit on a rail or a tree, so the hit can roll the car. low, m: how far below the centre of mass a tree catches the side of the car
  class Car {
    constructor(track, wet, id) {
      const K = (this.K = CARS[id] || CARS.modern); this.t = track; this.tab = wet ? K.wet : K.dry; this.m = K.m; this.ix = K.ix; this.iy = K.iy; this.iz = K.iz; this.r = K.r; this.k = K.k;
      this.p = { x: 0, y: 0, z: 0 }; this.v = { x: 0, y: 0, z: 0 }; this.q = { x: 0, y: 0, z: 0, w: 1 }; this.w = { x: 0, y: 0, z: 0 };
      this.wh = []; for (let i = 0; i < 4; i++) this.wh.push({ x: i & 1 ? K.x : -K.x, z: i < 2 ? K.zf : K.zr, y: -0.16, front: i < 2, om: 0, rot: 0, comp: 0, load: 0, steer: 0, slip: 0, sl: 0, sa: 0, kind: 0, on: false, hint: 0, o: {}, px: 0, py: 0, pz: 0 });
      this.steer = 0; this.si = 0; this.wd = 0; this.thr = 0; this.brk = 0; this.gear = 1; this.rpm = 1100; this.shift = 0; this.assist = 1; this.auto = true; this.s = 0; this.o = {}; this.hit = 0; this.air = 0; this.boost = 0; this.cut = 0; this.limiter = 0; this.trip = 0; this.trees = null; this.tq = null; this.tnx = 0; this.tnz = 0;
    }
    place(s, l = 0) {
      const p = this.t.pos(s, l), yaw = Math.atan2(p.tx, p.tz); this.p.x = p.x; this.p.z = p.z; this.p.y = p.y + 0.5; const g = this.t.at(this.t.gy, s);
      const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), pt = -Math.atan(g) / 2, cp = Math.cos(pt), sp = Math.sin(pt); this.q = { x: sp * cy, y: sy * cp, z: -sp * sy, w: cy * cp };
      this.v = { x: 0, y: 0, z: 0 }; this.w = { x: 0, y: 0, z: 0 }; this.s = s; for (const w of this.wh) { w.om = 0; w.hint = s; w.comp = 0; } this.gear = 1; this.rpm = 1100; this.steer = 0; this.si = 0; this.shift = 0; this.trip = 0; this.axes();
    }
    axes() { const { x, y, z, w } = this.q; this.R = this.R || {}; const r = this.R; // body axes in world space. car frame: +z forward, +y up, -x right-hand side
      r.xx = 1 - 2 * (y * y + z * z); r.xy = 2 * (x * y + w * z); r.xz = 2 * (x * z - w * y); r.yx = 2 * (x * y - w * z); r.yy = 1 - 2 * (x * x + z * z); r.yz = 2 * (y * z + w * x); r.zx = 2 * (x * z + w * y); r.zy = 2 * (y * z - w * x); r.zz = 1 - 2 * (x * x + y * y); }
    get speed() { return Math.hypot(this.v.x, this.v.y, this.v.z); }
    get fwd() { const r = this.R; return this.v.x * r.zx + this.v.y * r.zy + this.v.z * r.zz; }
    step(dt, inp) { const n = Math.max(1, Math.round(dt * 480)), h = dt / n; this.hit *= Math.exp(-dt * 8); for (let i = 0; i < n; i++) this.sub(h, inp); }
    sub(h, inp) {
      const K = this.K, R = K.r, r = this.R, v = this.v, w = this.w, t = this.t; const fwd = this.fwd, sideR = -(v.x * r.xx + v.y * r.xy + v.z * r.xz), av = Math.abs(fwd);
      // ---- controls. inp.steer: + right. inp.aid: analog steering that still gets the help meant for keys and buttons
      const S0 = this.tab[t.surf], sg = fwd < -0.5 ? -1 : 1, beta = av > 4 ? Math.atan2(sideR, Math.max(av, 1)) : 0; // + = sliding to the right
      const dig = !inp.analog, aid = dig || inp.aid, hbk = inp.hb ? 1 : 0; const rate = dig ? lerp(7.5, 4.2, clamp((av - 6) / 34, 0, 1)) : 12; const tgt = clamp(inp.steer, -1, 1); this.si += clamp(tgt - this.si, -rate * h * (Math.abs(tgt) < Math.abs(this.si) || tgt * this.si < 0 ? 1.9 : 1), rate * h * (Math.abs(tgt) < Math.abs(this.si) || tgt * this.si < 0 ? 1.9 : 1));
      const si = this.si, geo = av * K.geo, grip = (9.81 * S0.mu * 1.16) / Math.max(av, 2); const spin = clamp(((this.wh[2].om + this.wh[3].om) * 0.5 * R - fwd) / 6, 0, 1); let wt = Math.min(2.5, geo, grip) * K.turn * (1 + hbk * K.hb) * (1 + K.power * spin * this.thr); // the turn rate a full key press asks for
      this.wd = -si * wt * sg; if (sg > 0 && av > 5) { const lim = K.drift[t.surf] + hbk * 0.5, ab = Math.abs(beta); if (beta * si < 0) this.wd *= 1 - clamp((ab - lim) / 0.22, 0, 1); this.wd -= beta * K.catch[this.assist ? 0 : 1] * (1 - Math.min(1, Math.abs(si) * 1.4)) * (1 - hbk); }
      if (aid && this.assist && fwd > 8 && Math.abs(tgt) < 0.05 && this.d < 4) { const sa = this.s + 4 + fwd * 0.3, tx = t.at(t.tx, sa), tz = t.at(t.tz, sa), n = Math.hypot(r.zx, r.zz) || 1, e = (r.zz * -tx + r.zx * tz) / n; if (Math.abs(e) < 0.35) this.wd -= clamp(e * 1.4, -0.16, 0.16); } // hands off: drift gently back in line with the road
      let want = si * clamp((2.6 * wt) / Math.max(av, 4) + S0.pk * 0.8, 0.1, 0.66) * (av < 4 ? 1.1 : 1); if (fwd > 5) want += clamp(beta, -0.6, 0.6) * (this.assist ? 0.8 : 0.45);
      want = clamp(want, -0.68, 0.68); this.steer += clamp(want - this.steer, -7 * h, 7 * h);
      let thr = clamp(inp.thr, 0, 1), brk = clamp(inp.brk, 0, 1); const hb = hbk;
      if (this.assist && aid && !inp.rev && fwd > 9) { if (!this.vs) { const m = this.tab[t.surf].mu; this.vs = t.speeds(m * K.pace[0] / 9.81, K.pace[1][t.surf], m * K.pace[2], K.pace[3]); } const x = fwd / Math.min(t.at(this.vs, this.s + 2), t.at(this.vs, this.s + fwd * 0.2)); if (x > 1.05) thr *= clamp(1 - (x - 1.05) / 0.08, 0.15, 1); if (x > 1.16 && !hb) brk = Math.max(brk, clamp((x - 1.16) * 3, 0, 0.45)); } this.thr = thr; this.brk = brk;
      // ---- engine and gearbox
      const omF = (this.wh[0].om + this.wh[1].om) / 2, omR = (this.wh[2].om + this.wh[3].om) / 2, om = omF * K.front + omR * (1 - K.front); const rev = this.gear < 0; const ratio = (rev ? -3.2 : K.gears[this.gear] || 0) * K.final, top = K.gears.length - 1; let rpmW = Math.abs(om * ratio) * 9.549;
      if (this.shift > 0) this.shift -= h; else if (this.auto) {
        const slipG = Math.abs(om * R - fwd); const vr = Math.abs(fwd / R * ratio) * 9.549;
        if (!rev && rpmW > K.up && this.gear < top && (vr > K.hold || slipG < 3)) { this.gear++; this.shift = K.shift[0]; this.cut = 1; }
        else if (!rev && this.gear > 1 && Math.abs(fwd / R * K.gears[this.gear - 1] * K.final) * 9.549 < K.down[thr > 0.5 ? 0 : 1]) { this.gear--; this.shift = K.shift[1]; }
        if (inp.rev && fwd < 1.5 && !rev) { this.gear = -1; this.shift = 0.2; } else if (!inp.rev && rev && thr > 0) { this.gear = 1; this.shift = 0.2; }
      } else { if (inp.up && this.gear < top) { this.gear = this.gear < 0 ? 1 : this.gear + 1; this.shift = K.shift[2]; this.cut = 1; } if (inp.down && this.gear > -1) { if (this.gear > 1) this.gear--; else if (fwd < 2) this.gear = -1; this.shift = K.shift[2]; } inp.up = inp.down = false; }
      const clutch = Math.max(rpmW, thr > 0.02 ? 1200 + thr * K.launch * clamp(1 - rpmW / (1200 + K.launch), 0, 1) : 1100); this.rpm += (clutch - this.rpm) * Math.min(1, h * 22); this.limiter = this.rpm > K.cut ? 1 : 0;
      let te = 0; const drive = rev ? (inp.rev || 0) : thr; if (this.shift <= 0 && !this.limiter && drive > 0) te = K.torque(this.rpm / 1000) * drive * (K.base + K.turbo * this.boost); else if (this.shift <= 0 && drive < 0.05 && Math.abs(om) > 3) te = -K.brk0 * clamp(this.rpm / 5000, 0, 1.2) * Math.sign(om * ratio);
      this.boost += ((drive > 0.6 ? (K.spool[3] ? clamp((this.rpm - K.spool[0]) / K.spool[3], 0, 1) : this.rpm > K.spool[0] ? 1 : 0) : 0) - this.boost) * h * K.spool[drive > 0.6 ? 1 : 2]; let tw = te * ratio * 0.9 * (rev ? 0.5 : 1);
      if (this.assist && !rev && tw > 0) { let sl = 0; for (const a of this.wh) sl = Math.max(sl, a.om * R - fwd); const lim = K.spin[this.t.surf === 0 ? 0 : 1]; if (sl > lim) tw *= clamp(1 - (sl - lim) / 7, 0.3, 1); }
      // ---- forces
      let fx = 0, fy = -9.81 * this.m, fz = 0, mx = 0, my = 0, mz = 0; const add = (px, py, pz, x, y, z) => { fx += x; fy += y; fz += z; mx += py * z - pz * y; my += pz * x - px * z; mz += px * y - py * x; };
      const sp2 = v.x * v.x + v.y * v.y + v.z * v.z, sp = Math.sqrt(sp2); fx -= v.x * sp * K.drag; fy -= v.y * sp * 0.5; fz -= v.z * sp * K.drag; const df = K.df * fwd * av; fx -= r.yx * df; fy -= r.yy * df; fz -= r.yz * df;
      let on = 0, lean = 0, gnx = 0, gny = 0, gnz = 0;
      for (let i = 0; i < 4; i++) {
        const a = this.wh[i], share = (a.front ? K.front : 1 - K.front) / 2, hx = r.xx * a.x + r.yx * a.y + r.zx * a.z, hy = r.xy * a.x + r.yy * a.y + r.zy * a.z, hz = r.xz * a.x + r.yz * a.y + r.zz * a.z; // hub mount relative to CoM
        const o = t.query(this.p.x + hx, this.p.z + hz, a.hint, a.o); a.hint = o.s; const upn = r.yx * o.nx + r.yy * o.ny + r.yz * o.nz; if (upn < 0.25) { a.on = false; a.load = 0; a.comp *= 0.9; continue; }
        const FREE = 0.2, dist = ((this.p.y + hy - o.y) * o.ny) / upn; const comp = R + FREE - dist; const pc = a.comp; a.comp = clamp(comp, 0, 0.32); a.kind = o.kind; if (comp <= 0) { a.on = false; a.load = 0; a.om += (-a.om * 0.2) * h + ((tw * share) / 2.4) * h; a.om *= 1 - (brk > 0 ? h * 20 : 0); if (hb && !a.front) a.om = 0; a.rot += a.om * h; continue; }
        a.on = true; on++; const cx = hx - r.yx * dist, cy = hy - r.yy * dist, cz = hz - r.yz * dist; const k = K.k, vc = (a.comp - pc) / h; let N = k * a.comp + clamp(vc, -3, 3) * (vc > 0 ? K.bump : K.reb); if (comp > 0.27) N += (comp - 0.27) * 240000; // bump stop
        const pair = this.wh[i ^ 1]; N += (a.comp - pair.comp) * K.arb[a.front ? 0 : 1]; N = Math.max(0, N); a.load = N;
        // contact velocity
        const vx = v.x + w.y * cz - w.z * cy, vy = v.y + w.z * cx - w.x * cz, vz = v.z + w.x * cy - w.y * cx; const st = a.front ? this.steer : 0; a.steer = st; const c = Math.cos(st), s = Math.sin(st);
        let dx = r.zx * c - r.xx * s, dy = r.zy * c - r.xy * s, dz = r.zz * c - r.xz * s; const dn = dx * o.nx + dy * o.ny + dz * o.nz; dx -= dn * o.nx; dy -= dn * o.ny; dz -= dn * o.nz; const dl = 1 / Math.hypot(dx, dy, dz); dx *= dl; dy *= dl; dz *= dl; const lx = o.ny * dz - o.nz * dy, ly = o.nz * dx - o.nx * dz, lz = o.nx * dy - o.ny * dx; // left
        const vl = vx * dx + vy * dy + vz * dz, vs = vx * lx + vy * ly + vz * lz; const S = this.tab[a.kind], den = Math.max(Math.abs(vl), 2.6); const sr = (a.om * R - vl) / den, sa = -vs / den; const sm = Math.sqrt(sr * sr * 0.85 + sa * sa), u = sm / S.pk; const g = u < 1 ? u * (1.5 - 0.5 * u * u) : lerp(1, S.fall, clamp((u - 1) / 3, 0, 1));
        const lf = 1 - 0.055 * clamp(N / 3300 - 1, -1, 2), F = S.mu * N * g * lf, inv = sm > 1e-5 ? 1 / sm : 0; let FX = F * sr * inv, FY = F * sa * inv * K.bias[a.front ? 0 : 1]; a.slip = sm; a.sl = a.om * R - vl; a.sa = vs; a.px = this.p.x + cx; a.py = o.y; a.pz = this.p.z + cz;
        const rr = -S.rr * N * clamp(vl / 1.5, -1, 1) - (a.kind >= 4 ? vl * 18 : 0); add(cx, cy * 0.86, cz, o.nx * N + dx * (FX + rr) + lx * FY, o.ny * N + dy * (FX + rr) + ly * FY, o.nz * N + dz * (FX + rr) + lz * FY); lean -= K.lift * FY * (lx * r.xx + ly * r.xy + lz * r.xz); gnx += o.nx; gny += o.ny; gnz += o.nz;
        // wheel spin: engine share + limited-slip coupling + brakes
        let q = tw * share; const ax = this.wh[i ^ 1]; q += clamp((ax.om - a.om) * K.lsd, -900, 900); if (!hb) q += clamp(((a.front ? omR : omF) - a.om) * K.centre, -900, 900); const I = 1.35 + (this.shift > 0 ? 0 : 0.13 * ratio * ratio * 0.09 * share * 4);
        let om2 = a.om + ((q - FX * R) / I) * h; let bt = brk * K.brake[a.front ? 0 : 1]; if (this.assist && brk > 0 && sr < -0.16 && vl > 4) bt *= 0.32; if (hb && !a.front) bt += K.hand; if (thr < 0.02 && !inp.rev && av < 0.6) bt += 400; const db = (bt / I) * h; om2 = Math.abs(om2) <= db ? 0 : om2 - Math.sign(om2) * db; a.om = om2; a.rot += a.om * h;
      }
      this.on = on; this.air = on ? 0 : this.air + h; this.trip = Math.max(0, this.trip - h);
      // the body rotates at the rate the driver asks for, the tyres then have to follow
      if (on > 1 && av > 0.8) { const ty = clamp((this.wd - w.y) * this.iy * K.gain[this.assist ? 0 : 1], -15000, 15000) * clamp(av / 5, 0, 1) * (on / 4); my += ty; }
      // keep it on its wheels: lean is measured from the ground under the wheels, or from level in the air. Past about 70 degrees it is a real roll and nothing helps
      mx += lean * r.zx; my += lean * r.zy; mz += lean * r.zz;
      if (!this.trip) { const nx = on ? gnx : 0, ny = on ? gny : 1, nz = on ? gnz : 0, up = nx * r.yx + ny * r.yy + nz * r.yz; if (up > 0.3 * Math.hypot(nx, ny, nz)) { const a = Math.atan2(nx * r.xx + ny * r.xy + nz * r.xz, up), wr = w.x * r.zx + w.y * r.zy + w.z * r.zz, tq = -this.iz * (on ? K.lean.k * Math.sign(a) * Math.max(0, Math.abs(a) - K.lean.free) + K.lean.d * wr : FLY.k * a + FLY.d * wr); mx += tq * r.zx; my += tq * r.zy; mz += tq * r.zz; } }
      // ---- body against ground, rails and trees
      const C = K.corners; for (let i = 0; i < C.length; i++) { const a = C[i], hx = r.xx * a[0] + r.yx * a[1] + r.zx * a[2], hy = r.xy * a[0] + r.yy * a[1] + r.zy * a[2], hz = r.xz * a[0] + r.yz * a[1] + r.zz * a[2], X = this.p.x + hx, Y = this.p.y + hy, Z = this.p.z + hz; const o = t.level(X, Z, this.s, this.o); const vx = v.x + w.y * hz - w.z * hy, vy = v.y + w.z * hx - w.x * hz, vz = v.z + w.x * hy - w.y * hx;
        const dep = o.y - Y; if (dep > 0) { t.slope(X, Z, o); const vn = vx * o.nx + vy * o.ny + vz * o.nz, N = Math.max(0, dep * 90000 - vn * 5200); const tx = vx - vn * o.nx, ty = vy - vn * o.ny, tz = vz - vn * o.nz, tl = Math.hypot(tx, ty, tz) + 0.5, f = 0.45 * N / tl; add(hx, hy, hz, o.nx * N - tx * f, o.ny * N - ty * f, o.nz * N - tz * f); if (vn < -1.5) this.hit = Math.max(this.hit, clamp(-vn / 7, 0, 1)); }
        if (i < 6) { const L = o.l < 0, b = L ? t.at(t.bl, o.s) : t.at(t.br, o.s); if (b > 0.5 && Y < o.y + 1.4) { const over = o.d - b; if (over > 0 && over < 1.9) { const tx = lerp(t.tx[o.i], t.tx[o.j], o.f), tz = lerp(t.tz[o.i], t.tz[o.j], o.f), g = L ? 1 : -1, nx = -tz * g, nz = tx * g; this.wall(hx, hy, hz, vx, vz, nx, nz, over, add); } } }
      }
      if (this.trees) { const list = this.trees(this.p.x, this.p.z); if (list) for (const q of list) { const dx = this.p.x - q.x, dz = this.p.z - q.z; if (dx * dx + dz * dz > 9) continue; const lx = -dx * r.xx - dz * r.xz, lz = -dx * r.zx - dz * r.zz, cx = clamp(lx, -K.body[0], K.body[0]), cz = clamp(lz, K.body[2], K.body[1]), ex = lx - cx, ez = lz - cz; let D = Math.hypot(ex, ez), dep = q.r - D; if (dep <= 0) continue; if (D >= 0.01) { this.tq = q; this.tnx = -ex / D; this.tnz = -ez / D; } else { dep = q.r + 0.2; if (this.tq !== q) { this.tq = q; this.tnx = 0; this.tnz = -Math.sign(lz) || 1; } } const nlx = this.tnx, nlz = this.tnz; /* a trunk already inside the body keeps pushing from the side it came in */ const nx = r.xx * nlx + r.zx * nlz, nz = r.xz * nlx + r.zz * nlz, hx = r.xx * cx + r.zx * cz, low = 0.1 + (K.low - 0.1) * Math.abs(nlx), hy = r.xy * cx - r.yy * low + r.zy * cz, hz = r.xz * cx + r.zz * cz; this.wall(hx, hy, hz, v.x + w.y * hz, v.z - w.y * hx, nx, nz, dep, add); } }
      // ---- integrate
      v.x += fx / this.m * h; v.y += fy / this.m * h; v.z += fz / this.m * h; this.p.x += v.x * h; this.p.y += v.y * h; this.p.z += v.z * h;
      let bx = mx * r.xx + my * r.xy + mz * r.xz, by = mx * r.yx + my * r.yy + mz * r.yz, bz = mx * r.zx + my * r.zy + mz * r.zz; let wx = w.x * r.xx + w.y * r.xy + w.z * r.xz, wy = w.x * r.yx + w.y * r.yy + w.z * r.yz, wz = w.x * r.zx + w.y * r.zy + w.z * r.zz;
      const gx = wy * this.iz * wz - wz * this.iy * wy, gy = wz * this.ix * wx - wx * this.iz * wz, gz = wx * this.iy * wy - wy * this.ix * wx; wx += (bx - gx) / this.ix * h; wy += (by - gy) / this.iy * h; wz += (bz - gz) / this.iz * h; const dmp = 1 - h * (on ? 0.35 : 0.12); wx *= dmp; wy *= dmp; wz *= dmp;
      w.x = r.xx * wx + r.yx * wy + r.zx * wz; w.y = r.xy * wx + r.yy * wy + r.zy * wz; w.z = r.xz * wx + r.yz * wy + r.zz * wz;
      const q = this.q, hx2 = w.x * h * 0.5, hy2 = w.y * h * 0.5, hz2 = w.z * h * 0.5, ax = q.x, ay = q.y, az = q.z, aw = q.w; q.x += hx2 * aw + hy2 * az - hz2 * ay; q.y += hy2 * aw + hz2 * ax - hx2 * az; q.z += hz2 * aw + hx2 * ay - hy2 * ax; q.w += -hx2 * ax - hy2 * ay - hz2 * az; const n = 1 / Math.hypot(q.x, q.y, q.z, q.w); q.x *= n; q.y *= n; q.z *= n; q.w *= n; this.axes();
      const o = t.project(this.p.x, this.p.z, this.s, this.o); this.s = o.s; this.l = o.l; this.d = Math.abs(o.l) - o.hw; this.beta = beta;
      if (!(Math.abs(this.p.x) < 5000)) this.place(this.s || 0);
    }
    // rails and trees push below the centre of mass, so a hard sideways hit can trip the car over
    wall(hx, hy, hz, vx, vz, nx, nz, dep, add) { const vn = vx * nx + vz * nz, N = Math.max(0, Math.min(dep, 0.35) * 160000 - vn * (vn < 0 ? 5200 : 900)), tx = vx - vn * nx, tz = vz - vn * nz, tl = Math.hypot(tx, tz) + 0.6, f = 0.28 * N / tl; add(hx * 0.8, Math.min(0, hy), hz * 0.8, nx * N - tx * f, 0, nz * N - tz * f); if (vn < -3) this.trip = TRIP; if (vn < -1) this.hit = Math.max(this.hit, clamp(-vn / 9, 0, 1)); }
  }
  // points of the body that can touch the ground: along the sills, and the roof
  for (const id in CARS) { const K = CARS[id], [w, f, b] = K.body, x = w + 0.02; K.corners = id === 'modern' ? [[-0.9, -0.12, 1.98], [0.9, -0.12, 1.98], [-0.9, -0.1, -1.95], [0.9, -0.1, -1.95], [-0.92, -0.1, 0], [0.92, -0.1, 0], [-0.55, 0.92, 0.2], [0.55, 0.92, 0.2], [-0.55, 0.92, -1.0], [0.55, 0.92, -1.0]] : [[-x, -0.12, f - 0.04], [x, -0.12, f - 0.04], [-x, -0.1, b + 0.07], [x, -0.1, b + 0.07], [-x - 0.02, -0.1, 0], [x + 0.02, -0.1, 0], [-0.52, K.roof, 0.1], [0.52, K.roof, 0.1], [-0.52, K.roof, -0.85], [0.52, K.roof, -0.85]]; }

  // computer driver: follows the racing line at grip-limited speed
  class Driver {
    constructor(track, wet, skill, id) { const K = CARS[id] || CARS.modern, [side, acc, stop, top] = K.pace; this.t = track; const mu = (wet ? K.wet : K.dry)[track.surf].mu; this.v = track.speeds(mu * side / 9.81 * skill, acc[track.surf], mu * stop * skill, top); this.i = { steer: 0, thr: 0, brk: 0, hb: 0, rev: 0, analog: true }; this.stuck = 0; this.wob = 0; }
    think(c, dt) {
      const t = this.t, f = c.fwd, s = c.s, L = 6 + Math.max(0, f) * 0.42, p = t.pos(s + L, t.at(t.line, s + L)), r = c.R; const dx = p.x - c.p.x, dz = p.z - c.p.z, right = -(dx * r.xx + dz * r.xz), fw = dx * r.zx + dz * r.zz, ang = Math.atan2(right, Math.max(fw, 1)); const i = this.i;
      const dl = c.l - t.at(t.line, s); i.steer = clamp(ang * 3.4 - dl * 0.02, -1, 1); const vt = Math.min(t.at(this.v, s + 2), t.at(this.v, s + f * 0.22)) * (Math.abs(c.beta || 0) > 0.35 ? 0.9 : 1); const e = vt - f; i.thr = clamp(e * 0.55 + 0.25, 0, 1); i.brk = e < -0.8 ? clamp(-e * 0.28, 0, 1) : 0; if (i.brk > 0) i.thr = 0;
      this.stuck = f < 1.5 ? this.stuck + dt : 0; if (this.stuck > 3) { c.place(s, 0); this.stuck = 0; this.resets = (this.resets || 0) + 1; } return i;
    }
  }
  root.PhysLib = { Car, Driver, CARS };
  if (typeof module !== 'undefined') module.exports = root.PhysLib;
})(typeof window !== 'undefined' ? window : globalThis);
