// Graphics settings: the ready-made levels, every single setting behind them, and the panel where they are changed.
(function () {
  const tr = LangLib.tr, CUSTOM = 5; // the number of the player's own level
  // the value of each setting on the levels, lowest first
  const LEVELS = {
    res: [80, 90, 100, 100, 100], // resolution, percent of the screen's own (of its first dpr times as many pixels)
    dpr: [1, 1, 1.5, 2, 2],
    hold: [1, 1, 1, 1, 0], // lower the resolution when the frame rate drops
    msaa: [0, 0, 0, 0, 4], taa: [0, 1, 1, 1, 1], shp: [100, 160, 160, 180, 200], blur: [100, 100, 100, 100, 100], dof: [1, 1, 1, 1, 1],
    far: [380, 1200, 2400, 4000, 4000], mid: [0, 0, 0, 0, 480], near: [0, 26, 48, 72, 120], gr: [16, 26, 100, 115, 130], // metres: all trees, simple 3D trees, full 3D trees, grass
    dens: [38, 70, 100, 125, 150], rel: [0, 1, 1, 1, 2], fine: [0, 1, 1, 1, 1],
    shd: [420, 420, 420, 1460, 1460], shr: [2048, 2048, 2048, 2048, 4096], soft: [0, 0, 1, 1, 2], con: [0, 0, 0, 1, 1], shu: [0, 0, 0, 0, 1], // shadows: reach in metres, map size, soft edges, contact shadows, frequent updates
    ao: [0, 1, 1, 2, 3], can: [0, 0, 0, 1, 1], vol: [0, 2, 2, 2, 2], air: [0, 1, 1, 1, 1], env: [0, 0, 1, 1, 1],
  };
  const level = i => { const o = {}; for (const k in LEVELS) o[k] = LEVELS[k][i]; return o; };
  // the settings as they stand in the panel, and as they are used: a second ring that would end before the first one does nothing
  const raw = opt => (opt.quality === CUSTOM ? { ...level(3), ...clean(opt.look) } : level(LEVELS.res[opt.quality] ? opt.quality : 2));
  const pick = opt => { const o = raw(opt); if (o.mid < o.near + 40) o.mid = 0; return o; };
  const lite = Q => !Q.near && !Q.mid; // no 3D trees: they and the larger ground textures are left unloaded
  const plants = Q => [Q.dens, Q.rel, Q.gr > 60 ? Q.gr : 0, Q.can].join(); // what the scenery is built from
  const shaders = Q => [Q.msaa > 0, Q.taa, Q.shd > 517, Q.soft, Q.con, Q.ao, Q.can, Q.vol, Q.air, Q.rel, Q.mid > 0].join(); // what decides which shaders are needed

  // ---- the panel. r: smallest, largest and step of a slider; o: choices; heavy: values that ask a lot of the graphics card
  const SW = [[0, 'Off'], [1, 'On']], REACH = [[0, 'Off'], [1, 'Near'], [2, 'Far']];
  const GROUPS = [
    ['Picture', [
      { k: 'res', n: 'Resolution', t: '', r: [50, 200, 10], u: '%', heavy: v => v > 100 },
      { k: 'hold', n: 'Adaptive resolution', t: 'Lowers the resolution when the frame rate drops', o: SW },
      { k: 'msaa', n: 'Edge smoothing (MSAA)', o: [[0, 'Off'], [2, '2×'], [4, '4×']], heavy: v => v > 0 },
      { k: 'taa', n: 'Smoothing over time (TAA)', t: 'Edges and leaves stay steady in motion', o: SW },
      { k: 'shp', n: 'Sharpening', r: [0, 200, 10], u: '%' },
      { k: 'blur', n: 'Motion blur', r: [0, 150, 10], u: '%' },
      { k: 'dof', n: 'Depth of field', t: 'In the menu and in replays', o: SW }]],
    ['View distance', [
      { k: 'far', n: 'Trees', r: [300, 4000, 100], u: 'm' },
      { k: 'mid', n: 'Simple 3D trees', t: 'Beyond these, trees are flat pictures', r: [0, 800, 20], u: 'm', heavy: v => v > 0 },
      { k: 'near', n: 'Full 3D trees', r: [0, 200, 4], u: 'm', heavy: v => v > 100 },
      { k: 'gr', n: 'Grass and crops', r: [10, 160, 5], u: 'm', heavy: v => v > 90 },
      { k: 'dens', n: 'Plant density', r: [30, 150, 5], u: '%' }]],
    ['Shadows', [
      { k: 'shd', n: 'Shadow distance', r: [100, 1500, 20], u: 'm' },
      { k: 'shr', n: 'Shadow resolution', o: [[1024, '1024'], [2048, '2048'], [4096, '4096']] },
      { k: 'soft', n: 'Soft edges', t: 'The edge widens with the distance from what casts it', o: [[0, 'Off'], [1, 'Good'], [2, 'Best']], heavy: v => v > 1 },
      { k: 'con', n: 'Contact shadows', t: 'Small things cast a shadow too', o: SW },
      { k: 'shu', n: 'Shadow updates', o: [[0, 'Sparse'], [1, 'Frequent']] }]],
    ['Light', [
      { k: 'ao', n: 'Ambient occlusion', t: 'Good and Best also let light bounce', o: [[0, 'Off'], [1, 'Basic'], [2, 'Good'], [3, 'Best']], heavy: v => v > 2 },
      { k: 'can', n: 'Shade under trees', o: SW },
      { k: 'vol', n: 'Sun rays', o: REACH },
      { k: 'air', n: 'Clear air', t: 'Far hills turn blue instead of fading into haze', o: SW },
      { k: 'env', n: 'Reflections on the car', o: SW }]],
    ['Surfaces', [
      { k: 'rel', n: 'Ground relief', o: REACH },
      { k: 'fine', n: 'Detailed leaves', o: SW }]],
  ];
  const ALL = GROUPS.flatMap(g => g[1]), LIVE = ['far', 'mid', 'near', 'gr', 'shp', 'blur']; // these follow the slider while it moves
  // only values the panel could have made: the saved ones may come from an older version of the game
  const clean = look => { const o = {}; for (const { k, r, o: c } of ALL) { const v = look && look[k]; if (typeof v !== 'number' || isNaN(v)) continue; if (r) o[k] = Math.min(r[1], Math.max(r[0], v)); else if (c.some(x => x[0] === v)) o[k] = v; } return o; };
  const $ = id => document.getElementById(id);
  class Panel {
    constructor(game) {
      this.g = game; const el = (this.el = $('look')); $('lk-close').addEventListener('click', () => this.close()); for (const b of document.querySelectorAll('.adv')) b.addEventListener('click', () => this.show(b));
      for (const t of ['input', 'change']) el.addEventListener(t, e => { if (e.target.type === 'range') this.set(e.target.dataset.set, +e.target.value, t === 'change'); });
      el.addEventListener('click', e => { const b = e.target.closest('button[data-set]'); if (b) this.set(b.dataset.set, +b.dataset.v, true); });
    }
    get open() { return !this.el.hidden; }
    show(from) { this.from = from; this.build(); this.g.show('look'); this.g.menu(); this.el.firstElementChild.scrollTop = 0; this.aim(); $('lk-close').focus({ preventScroll: true }); }
    close() { this.g.show(this.g.state === 'pause' ? 'pause' : 'menu'); this.aim(); if (this.from) this.from.focus({ preventScroll: true }); }
    // centre the picture on the part of the screen that the panel leaves free
    aim() { const g = this.g, c = g.gfx.cam, W = innerWidth, H = innerHeight, r = this.el.firstElementChild.getBoundingClientRect(), side = r.width < W * 0.9; if (this.open) c.setViewOffset(W, H, side ? -r.right / 2 : 0, side ? 0 : (H - r.top) / 2, W, H); else c.clearViewOffset(); g.camInit = g.gfx.cut = true; }
    build() {
      if (this.lang === LangLib.id) return; this.lang = LangLib.id;
      $('lk-list').innerHTML = GROUPS.map(([h, L]) => `<h3>${tr(h)}</h3>` + L.map(s => { const name = `${tr(s.n)} <em hidden>${tr('heavy')}</em>${s.t == null ? '' : `<small>${s.t && tr(s.t)}</small>`}`; return s.r ? `<div class="set sl"><label for="lk-${s.k}">${name}</label><input type="range" id="lk-${s.k}" data-set="${s.k}" min="${s.r[0]}" max="${s.r[1]}" step="${s.r[2]}"><output for="lk-${s.k}"></output></div>` : `<div class="set"><span id="ln-${s.k}">${name}</span><div class="seg" role="group" aria-labelledby="ln-${s.k}">${s.o.map(([v, t]) => `<button data-set="${s.k}" data-v="${v}">${tr(t)}</button>`).join('')}</div></div>`; }).join('')).join('');
    }
    set(k, v, done) {
      const g = this.g, o = { ...raw(g.opt), [k]: v }; if (!this.drag) this.drag = raw(g.opt);
      if (done) { if (o.mid && o.mid < o.near + 40) o.mid = k === 'mid' && v < this.drag.mid ? 0 : Math.ceil((o.near + 40) / 20) * 20; this.drag = null; } // the simple trees start where the full ones end
      g.opt.look = o; g.opt.quality = CUSTOM; if (done) { g.save(); g.relook(); g.menu(); } else { if (LIVE.includes(k)) g.live(); this.sync(); }
    }
    size() { $('lk-res').parentNode.querySelector('small').textContent = this.g.gfx.w + ' × ' + this.g.gfx.h; } // the pixels really drawn
    // show the settings in use
    sync() { this.size();
      const o = raw(this.g.opt); for (const s of ALL) { const v = o[s.k], row = $((s.r ? 'lk-' : 'ln-') + s.k).closest('.set'); row.querySelector('em').hidden = !(s.heavy && s.heavy(v));
        if (s.r) { const i = row.querySelector('input'); i.value = v; i.style.setProperty('--p', ((v - s.r[0]) / (s.r[1] - s.r[0])) * 100 + '%'); row.querySelector('output').textContent = v ? `${v} ${s.u}` : tr('Off'); i.setAttribute('aria-valuetext', row.querySelector('output').textContent); } else for (const b of row.querySelectorAll('button')) b.setAttribute('aria-pressed', +b.dataset.v === v); }
    }
  }
  window.LookLib = { Panel, CUSTOM, GROUPS, level, raw, pick, lite, plants, shaders };
})();
