// node tools/sheet.mjs <out.png> [--only a,b] [--export dir]   (run from kit root)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { createRequire } from 'node:module';
const req = createRequire(path.join(process.cwd(), 'x.js'));
let pw; try { pw = req('playwright'); } catch { pw = (await import('playwright')).default; }
const args = process.argv.slice(2); const outPng = args[0];
const opt = (n) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : null; };
const ROOT = path.resolve('film');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.otf': 'font/otf', '.png': 'image/png' };
const srv = http.createServer((q, r) => { const p = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r); });
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const b = await pw.chromium.launch(); const pg = await b.newPage({ viewport: { width: 800, height: 600 } });
pg.on('pageerror', (e) => console.error('[page]', e.message));
await pg.goto(`http://127.0.0.1:${srv.address().port}/sheet.html${opt('only') ? '?only=' + opt('only') : ''}`);
await pg.waitForFunction(() => window.ready === true);
await pg.locator('#c').screenshot({ path: outPng });
if (opt('export')) { const d = opt('export'); fs.mkdirSync(d, { recursive: true }); const all = await pg.evaluate(() => window.EXPORT());
  for (const [k, v] of Object.entries(all)) { fs.mkdirSync(path.dirname(path.join(d, k)), { recursive: true }); fs.writeFileSync(path.join(d, k + '.png'), Buffer.from(v.split(',')[1], 'base64')); } console.log(Object.keys(all).length, 'PNG ->', d); }
await b.close(); srv.close(); console.log('->', outPng);
