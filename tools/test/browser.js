// Open the game in a real, headless Chrome with an empty profile and run a page script in it.
// usage: node test/browser.js <script.js> ['{"json":"arguments"}'] [--size 1600x900] [--timeout 90] [--out work/shots] [--blank]
//
// The page script is the body of an async function. It can use
//   args            the JSON arguments
//   boot(options)   set the game options, wait until the game is ready and return it
//   save(name, x)   save a canvas (as JPEG) or a Blob to the --out folder
//   fail(text)      report a failed check; the exit code becomes 1
// and everything it writes to the console appears here. --blank opens an empty page with three.js instead of the game.
//
// Chrome is found automatically; set CHROME to use another one. Inside WSL the Chrome of Windows is used, because it has the real GPU.
const http = require('http'),
  fs = require('fs'),
  os = require('os'),
  path = require('path'),
  vm = require('vm'),
  { spawn, execFileSync } = require('child_process');
const { game, work } = require('../lib/paths.js');

const flags = { size: '1600x900', timeout: '90', out: work('shots'), blank: false },
  rest = [];
for (let a = process.argv.slice(2), i = 0; i < a.length; i++) {
  const k = a[i].slice(2);
  if (!a[i].startsWith('--')) rest.push(a[i]);
  else if (k === 'blank') flags.blank = true;
  else if (k in flags) flags[k] = a[++i];
  else throw new Error('unknown option ' + a[i]);
}
const [script, args = '{}'] = rest;
if (!script) {
  console.error("usage: node test/browser.js <script.js> ['{...}'] [--size WxH] [--timeout seconds] [--out folder] [--blank]");
  process.exit(1);
}
JSON.parse(args);
// a typing mistake should show here at once, not as a time-out
const source = `(async()=>{const args=${args};try{await(async()=>{${fs.readFileSync(script, 'utf8')}\n})()}catch(e){await fail(e.stack||String(e))}await wait(150);fetch('/__done',{method:'POST'})})()`;
new vm.Script(source, { filename: script });
fs.mkdirSync(flags.out, { recursive: true });

// ---- Chrome
const PS = '/mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe',
  id = 'ahv-test-' + process.pid;
const chrome =
  process.env.CHROME ||
  [
    ...(process.env.WSL_DISTRO_NAME ? ['/mnt/c/Program Files/Google/Chrome/Application/chrome.exe'] : []),
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].find((f) => fs.existsSync(f));
if (!chrome) {
  console.error('Chrome was not found. Set CHROME to its path.');
  process.exit(1);
}
const windows = chrome.startsWith('/mnt/');
let child = null,
  profile = null,
  over = false,
  failed = 0;

function open(url) {
  if (windows) {
    const temp = execFileSync('/mnt/c/Windows/System32/cmd.exe', ['/c', 'echo %TEMP%'], { cwd: '/mnt/c', stdio: ['ignore', 'pipe', 'ignore'] });
    profile = temp.toString().trim() + '\\' + id;
  } else profile = fs.mkdtempSync(path.join(os.tmpdir(), id + '-'));
  const o = ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions'];
  o.push('--enable-gpu', '--ignore-gpu-blocklist', '--force-device-scale-factor=1', '--autoplay-policy=no-user-gesture-required');
  o.push('--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--window-size=' + flags.size.replace('x', ','));
  o.push(windows ? '--use-angle=d3d11' : '--enable-unsafe-swiftshader'); // the second draws in software when there is no GPU
  child = spawn(chrome, [...o, url], { stdio: 'ignore' });
  child.on('error', (e) => (console.error('Chrome did not start:', e.message), end(1)));
}

// stop only the Chrome that this run started, found by its own profile name, and remove that profile
function end(code) {
  if (over) return;
  over = true;
  try {
    if (child) child.kill();
    if (windows)
      execFileSync(
        PS,
        [
          '-NoProfile',
          '-Command',
          `Get-CimInstance Win32_Process -Filter "name='chrome.exe'" | Where-Object { $_.CommandLine -like '*${id}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }; Start-Sleep -Milliseconds 500; Remove-Item -Recurse -Force "$env:TEMP\\${id}" -ErrorAction SilentlyContinue`,
        ],
        { stdio: 'ignore', timeout: 20000 },
      );
    else if (profile) fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  } catch (e) {
    console.error('clean-up:', e.message.split('\n')[0]);
  }
  process.exit(code);
}
process.on('SIGTERM', () => end(1));
process.on('SIGINT', () => end(1));

// ---- what the page gets before its own scripts: logs come back here, and the game does not start its own frame loop
const prelude = () => {
  window.__manual = true;
  const send = (t) => navigator.sendBeacon('/__log', t.slice(0, 4000));
  addEventListener('error', (e) => send('ERROR ' + e.message + ' ' + e.filename + ':' + e.lineno));
  const text = (x) => (x instanceof Error ? x.stack : typeof x === 'object' ? JSON.stringify(x) : String(x));
  for (const k of ['log', 'warn', 'error']) {
    const o = console[k];
    console[k] = (...a) => (o(...a), send((k === 'log' ? '' : k.toUpperCase() + ' ') + a.map(text).join(' ')));
  }
  window.wait = (ms) => new Promise((r) => setTimeout(r, ms));
  window.fail = (t) => fetch('/__fail', { method: 'POST', body: t });
  window.save = async (n, x) => {
    const b = x instanceof Blob ? x : await new Promise((r) => x.toBlob(r, /png$/.test(n) ? 'image/png' : 'image/jpeg', 0.9));
    await fetch('/__save?n=' + encodeURIComponent(n), { method: 'POST', body: b });
  };
  window.boot = async (o = {}) => {
    localStorage.setItem('ahv.opt', JSON.stringify({ lang: 'en', track: 1, cond: 0, quality: 2, laps: 1, livery: 0, cam: 0, vol: 0, ...o }));
    while (!window.ready && !window.failed) await wait(50);
    if (window.failed) throw new Error('the game did not start: ' + window.failed);
    return window.game;
  };
};
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', webp: 'image/webp', txt: 'text/plain' };
const inject = `<script>(${prelude})()</script>`,
  runner = '<script src="/__script.js"></script>';

const server = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x'),
    p = decodeURIComponent(u.pathname);
  if (q.method === 'POST') {
    const parts = [];
    q.on('data', (d) => parts.push(d));
    q.on('end', () => {
      const body = Buffer.concat(parts);
      r.end('ok');
      if (p === '/__log') {
        const m = body.toString();
        // harmless notes from the Direct3D shader compiler and from three.js r150+
        if (!/X3595|deprecated with r150/.test(m)) console.log(m);
      } else if (p === '/__fail') {
        failed = 1;
        console.log('FAILED ' + body);
      } else if (p === '/__save') fs.writeFileSync(path.join(flags.out, path.basename(u.searchParams.get('n'))), body);
      else if (p === '/__done') setTimeout(() => end(failed), 200);
    });
    return;
  }
  const send = (type, d) => {
    r.setHeader('content-type', type);
    r.setHeader('cache-control', 'no-store');
    r.end(d);
  };
  if (p === '/__script.js') return send(TYPES.js, source);
  if (p === '/__blank') return send(TYPES.html, `<!DOCTYPE html><meta charset="utf-8"><body>${inject}<script src="/__three.js"></script>${runner}`);
  const file = p === '/__three.js' ? path.join(__dirname, '../node_modules/three/build/three.min.js') : game(p === '/' ? 'index.html' : p);
  if (!file.startsWith(p === '/__three.js' ? __dirname.slice(0, -4) : game()) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    r.statusCode = 404;
    if (!/favicon/.test(p)) console.log('404 ' + p);
    return r.end();
  }
  let d = fs.readFileSync(file);
  if (file.endsWith('index.html'))
    d = d
      .toString()
      .replace('<head>', '<head>' + inject)
      .replace('</body>', runner + '</body>');
  send(TYPES[file.split('.').pop()] || 'application/octet-stream', d);
});
server.listen(0, '127.0.0.1', () => {
  open(`http://localhost:${server.address().port}${flags.blank ? '/__blank' : '/index.html'}`);
  setTimeout(() => (console.log('FAILED no answer in ' + flags.timeout + ' s'), end(1)), flags.timeout * 1000);
});
