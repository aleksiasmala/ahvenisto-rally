// Touch controls: on-screen buttons, a stick for one thumb, or turning the phone like a steering wheel.
(function () {
  const { clamp } = TrackLib, RAD = Math.PI / 180, MODES = ['buttons', 'stick', 'tilt'];
  const REACH = 52, LOCK = 28; // pixels from the centre to a full stick, degrees of tilt to full steering
  const axis = (v, dead, full) => Math.sign(v) * clamp((Math.abs(v) - dead) / (full - dead), 0, 1), soften = v => Math.sign(v) * Math.pow(Math.abs(v), 1.35);
  // degrees the right edge of the picture is below the left one; works with the phone upright or lying flat, so there is no centre to set
  const lean = (beta, gamma, turned) => { const b = beta * RAD, g = gamma * RAD, a = turned * RAD; return Math.asin(clamp(Math.cos(b) * Math.sin(g) * Math.cos(a) + Math.sin(b) * Math.sin(a), -1, 1)) / RAD; };
  const screenTurn = () => (screen.orientation ? screen.orientation.angle : window.orientation || 0);

  class Touch {
    constructor() {
      this.l = this.r = this.g = this.b = this.h = 0; this.x = this.y = 0; this.wheel = 0; this.sensed = false;
      for (const e of document.querySelectorAll('[data-t]')) { const set = v => ev => { ev.preventDefault(); this[e.dataset.t] = v; }; e.addEventListener('pointerdown', set(1)); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) e.addEventListener(n, set(0)); }
      this.stick(document.getElementById('stick')); if (matchMedia('(pointer:coarse)').matches) document.body.classList.add('touch');
      const c = window.claude; if (c && c.use) c.use('permissions').then(p => { this.perms = p; }, () => { });
    }
    get active() { return document.body.classList.contains('touch'); }
    get tilting() { return this.active && this.mode === 'tilt'; }
    setMode(m) { this.mode = MODES.includes(m) ? m : MODES[0]; document.body.dataset.ctl = this.mode; }
    stick(el) {
      const knob = el.querySelector('i'); let id = null, ox = 0, oy = 0;
      const move = (x, y) => { this.x = x / REACH; this.y = y / REACH; const k = Math.min(1, REACH / (Math.hypot(x, y) || 1)); knob.style.transform = `translate(${(x * k).toFixed(1)}px,${(y * k).toFixed(1)}px)`; };
      el.addEventListener('pointerdown', e => { e.preventDefault(); if (id != null) return; id = e.pointerId; try { el.setPointerCapture(id); } catch (err) { } const r = el.getBoundingClientRect(), near = (v, c) => c + clamp(v - c, -20, 20); ox = near(e.clientX, r.x + r.width / 2); oy = near(e.clientY, r.y + r.height / 2); move(e.clientX - ox, e.clientY - oy); });
      el.addEventListener('pointermove', e => { if (e.pointerId === id) move(e.clientX - ox, e.clientY - oy); });
      for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, e => { if (e.pointerId === id) { id = null; move(0, 0); } });
    }
    // Ask for the sensor and wait for its first reading. Call from a click: iOS shows its question only then.
    async sense() {
      if (this.sensed) return true;
      try {
        if (this.perms) await this.perms.request(['motion']); const E = window.DeviceOrientationEvent; if (!E) return false; if (E.requestPermission && (await E.requestPermission()) !== 'granted') return false;
        if (!this.listening) { this.listening = true; addEventListener('deviceorientation', e => { if (e.beta == null || e.gamma == null) return; this.sensed = true; this.wheel = lean(e.beta, e.gamma, screenTurn()); }); }
        for (let i = 0; i < 20 && !this.sensed; i++) await new Promise(r => setTimeout(r, 60));
      } catch (e) { console.info('tilt', e); } return this.sensed;
    }
    // without this the picture would flip to upright in a hard turn; phones allow the lock only in full screen
    async holdLandscape() { try { if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); this.full = true; await screen.orientation.lock('landscape'); } catch (e) { /* iPhones have neither */ } }
    letGo() { if (this.full && document.fullscreenElement) document.exitFullscreen().catch(() => { }); this.full = false; }
    // analog steering and pedals of the chosen mode, null when the buttons are in use
    read() {
      if (!this.active || this.mode === 'buttons') return null; if (this.mode === 'tilt') return { steer: soften(axis(this.wheel, 1.5, LOCK)), thr: 0, brk: 0 };
      const p = axis(this.y, 0.15, 0.8); return { steer: soften(axis(this.x, 0.12, 1)), thr: Math.max(0, -p), brk: Math.max(0, p) };
    }
  }
  window.TouchLib = { Touch, lean };
})();
