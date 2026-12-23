// Loudness of each sound layer by speed, in dB(A), for every car. The ground and the wind together must stay below the engine.
const SR = 44100,
  N = 4096,
  LAYERS = ['gravel', 'snowS', 'road', 'wind'];
const weight = (f) => {
  const q = f * f;
  return (1.2589 * 12194 ** 2 * q * q) / ((q + 20.6 ** 2) * Math.sqrt((q + 107.7 ** 2) * (q + 737.9 ** 2)) * (q + 12194 ** 2));
};
// the gear with the highest engine speed below the shift point, and the engine speed in it
const revs = (K, v) => {
  const at = K.gears.slice(1).map((g) => ((v / K.r) * g * K.final * 30) / Math.PI);
  return at.find((r) => r < K.up) ?? at.at(-1);
};
const render = async (layer, kmh, kind, id) => {
  const c = new OfflineAudioContext(1, SR * 3, SR),
    a = new AudioLib.Audio2();
  a.c = c;
  a.tune(id);
  a.on = true;
  a.build(c);
  a.set = (p, v) => (p.value = v);
  const v = kmh / 3.6;
  a.pt = 0.8;
  a.tick(
    {
      rpm: revs(PhysLib.CARS[id], v),
      thr: 0.8,
      speed: v,
      shift: 0,
      boost: 0.6,
      on: true,
      hit: 0,
      wh: Array(4).fill({ on: true, kind, sl: 1, sa: 0 }),
    },
    { dt: 3, near: 0 },
  );
  a.tbg.gain.value = a.gwg.gain.value = 0;
  if (layer !== 'engine') a.eg.gain.value = 0;
  for (const k of ['gravel', 'snowS', 'road', 'wind']) if (k !== layer) a[k].a.gain.value = 0;
  // measured before the compressor
  a.out.disconnect();
  a.out.connect(c.destination);
  return (await c.startRendering()).getChannelData(0).slice(SR);
};
const spectrum = (x, o) => {
  const re = new Float64Array(N),
    im = new Float64Array(N);
  for (let i = 0, j = 0; i < N; i++) {
    re[j] = x[o + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
    let b = N >> 1;
    for (; j & b; b >>= 1) j ^= b;
    j ^= b;
  }
  for (let l = 2; l <= N; l <<= 1)
    for (let k = 0; k < l / 2; k++) {
      const c = Math.cos((2 * Math.PI * k) / l),
        s = -Math.sin((2 * Math.PI * k) / l);
      for (let u = k; u < N; u += l) {
        const w = u + l / 2,
          tr = re[w] * c - im[w] * s,
          ti = re[w] * s + im[w] * c;
        re[w] = re[u] - tr;
        im[w] = im[u] - ti;
        re[u] += tr;
        im[u] += ti;
      }
    }
  return [re, im];
};
const power = (x) => {
  let P = 0,
    n = 0;
  for (let o = 0; o + N <= x.length; o += N / 2, n++) {
    const [re, im] = spectrum(x, o);
    for (let i = 1; i < N / 2; i++) P += (re[i] ** 2 + im[i] ** 2) * weight((i * SR) / N) ** 2;
  }
  return (P / n / (N * N)) * 5.34;
};
const dB = (p) => (10 * Math.log10(p)).toFixed(1);
const speeds = [40, 80, 120, 160],
  engine = {};
for (const id in PhysLib.CARS) {
  engine[id] = await Promise.all(speeds.map(async (kmh) => power(await render('engine', kmh, 0, id))));
  console.log(`${id}: engine ` + speeds.map((kmh, i) => `${dB(engine[id][i])} at ${kmh} km/h`).join(', '));
}
for (const [name, kind] of Object.entries({ gravel: 1, asphalt: 0, snow: 2 }))
  for (const [i, kmh] of speeds.entries()) {
    const p = {};
    for (const k of LAYERS) p[k] = power(await render(k, kmh, kind, 'modern'));
    const rest = LAYERS.reduce((s, k) => s + p[k], 0);
    console.log(
      `${name} ${kmh} km/h: ` +
        LAYERS.filter((k) => p[k] > 1e-7)
          .map((k) => `${k} ${dB(p[k])}`)
          .join(', ') +
        `; ground and wind ${dB(rest)}`,
    );
    // the engine level wobbles by about 1 dB from run to run
    for (const id in engine) if (rest * 1.26 > engine[id][i]) await fail(`${id}, ${name} ${kmh} km/h: ground and wind are less than 1 dB below the engine`);
  }
