// Download the open source data for the Pinsiö track into work/ (about 145 MB, 220 MB on disk). Files that exist are kept.
const fs = require('fs'),
  { Readable } = require('stream'),
  { pipeline } = require('stream/promises');
const { work } = require('../lib/paths.js'),
  unzip = require('../lib/unzip.js');
const BASE = 'https://www.nic.funet.fi/index/geodata/';
const DEM = 'mml/dem2m/2008_latest/M4/M42/M4212B.tif',
  MAP = 'mml/maastotietokanta/2025/shp/M4/M42/M4212L.shp.zip',
  ORTHO = 'mml/orto/normal_color_3067/mara_v_25000_50/2020/M42/02m/1/M4212B.jp2',
  FOREST = 'luke/vmi/2023/';

async function get(url, name) {
  const to = work(name);
  if (fs.existsSync(to)) return console.log('have', name);
  const r = await fetch(BASE + url);
  if (!r.ok) throw new Error(`${r.status} ${BASE + url}`);
  await pipeline(Readable.fromWeb(r.body), fs.createWriteStream(to + '.part'));
  fs.renameSync(to + '.part', to);
  console.log('got', name, (fs.statSync(to).size / 1e6).toFixed(1), 'MB');
}

// the aerial photo at half size: 6000 x 6000 pixels of 1 m, raw RGB
async function decodeOrtho() {
  const to = work('ortho1.raw');
  if (fs.existsSync(to)) return console.log('have ortho1.raw');
  const codec = await require('@cornerstonejs/codec-openjpeg/wasmjs')({ print() {}, printErr() {} });
  const jp2 = fs.readFileSync(work('ortho.jp2')),
    d = new codec.J2KDecoder();
  d.getEncodedBuffer(jp2.length).set(jp2);
  d.readHeader();
  d.decodeSubResolution(1, 0);
  fs.writeFileSync(to, d.getDecodedBuffer());
  console.log('decoded ortho1.raw', (fs.statSync(to).size / 1e6).toFixed(0), 'MB');
}

// the forest maps cover all of Finland, so only the window around Pinsiö is read, with range requests
async function forest() {
  const to = work('forest.json');
  if (fs.existsSync(to)) return console.log('have forest.json');
  const { fromUrl } = await import('geotiff');
  const box = [309600, 6828400, 312500, 6832100],
    out = { bb: box };
  await Promise.all(
    ['keskipituus', 'manty', 'kuusi', 'koivu', 'muulp', 'latvuspeitto', 'kasvupaikka', 'ika', 'maaluokka'].map(async (k) => {
      const im = await (await fromUrl(`${BASE}${FOREST}${k}_vmi1x_1923.tif`)).getImage();
      const [ox, oy] = im.getOrigin(),
        [rx, ry] = im.getResolution();
      const w = [Math.floor((box[0] - ox) / rx), Math.floor((box[3] - oy) / ry), Math.ceil((box[2] - ox) / rx), Math.ceil((box[1] - oy) / ry)];
      const r = await im.readRasters({ window: w });
      out[k] = { x0: ox + w[0] * rx, y0: oy + w[1] * ry, r: rx, nx: r.width, ny: r.height, v: Array.from(r[0]) };
    }),
  );
  fs.writeFileSync(to, JSON.stringify(out));
  console.log('got forest.json');
}

(async () => {
  fs.mkdirSync(work(), { recursive: true });
  await Promise.all([
    get(DEM, 'dem.tif'),
    get(MAP, 'map.zip').then(() => console.log('map layers', unzip(work('map.zip'), work('map'), (n) => /\.(shp|dbf)$/.test(n)).length)),
    get(ORTHO, 'ortho.jp2').then(decodeOrtho),
    forest(),
  ]);
})().catch((e) => {
  console.error('Download failed:', e.message);
  process.exit(1);
});
