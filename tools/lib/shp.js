// Minimal shapefile reader: read(base, bbox) -> [{t, pts:[[ [x,y],.. ],..], a:{...}}]
const fs = require('fs');
exports.read = (base, bb) => {
  const s = fs.readFileSync(base + '.shp'),
    d = fs.readFileSync(base + '.dbf');
  const n = d.readUInt32LE(4),
    hl = d.readUInt16LE(8),
    rl = d.readUInt16LE(10);
  const F = [];
  for (let o = 32; d[o] !== 13; o += 32)
    F.push([
      d
        .subarray(o, o + 11)
        .toString('latin1')
        .split('\0')[0],
      d[o + 16],
    ]);
  const out = [];
  let p = 100,
    i = 0;
  while (p < s.length) {
    const len = s.readInt32BE(p + 4) * 2,
      q = p + 8,
      t = s.readInt32LE(q);
    const r = { t, pts: [] };
    let ok = true;
    const b = t % 10;
    if (b === 1) {
      const x = s.readDoubleLE(q + 4),
        y = s.readDoubleLE(q + 12);
      r.pts = [[[x, y]]];
      ok = !bb || (x > bb[0] && x < bb[2] && y > bb[1] && y < bb[3]);
    } else if (b === 3 || b === 5) {
      const x0 = s.readDoubleLE(q + 4),
        y0 = s.readDoubleLE(q + 12),
        x1 = s.readDoubleLE(q + 20),
        y1 = s.readDoubleLE(q + 28);
      ok = !bb || (x1 > bb[0] && x0 < bb[2] && y1 > bb[1] && y0 < bb[3]);
      if (ok) {
        const np = s.readInt32LE(q + 36),
          nn = s.readInt32LE(q + 40),
          P = [];
        for (let k = 0; k < np; k++) P.push(s.readInt32LE(q + 44 + k * 4));
        P.push(nn);
        const o = q + 44 + np * 4,
          zo = o + nn * 16 + 16;
        for (let k = 0; k < np; k++) {
          const l = [];
          for (let j = P[k]; j < P[k + 1]; j++)
            l.push([
              s.readDoubleLE(o + j * 16),
              s.readDoubleLE(o + j * 16 + 8),
              ...(t > 10 && t < 20 && zo + j * 8 + 8 <= p + 8 + len ? [s.readDoubleLE(zo + j * 8)] : []),
            ]);
          r.pts.push(l);
        }
      }
    }
    if (ok) {
      let o = hl + i * rl + 1;
      const a = {};
      for (const [k, w] of F) {
        const v = d
          .subarray(o, o + w)
          .toString('utf8')
          .trim();
        if (v) a[k] = v;
        o += w;
      }
      r.a = a;
      out.push(r);
    }
    p += 8 + len;
    i++;
  }
  return out;
};
