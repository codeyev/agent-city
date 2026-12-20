// Website screenshots for the office monitors. Opens each project's built folder on this computer and captures it.
// The internet is blocked: no request goes to any site. The images stay in the covers/ folder. Usage: npm run covers
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createScanner } from '../server/agents.mjs';
import { openChrome } from './chrome.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = path.join(ROOT, 'covers');
const departments = JSON.parse(fs.readFileSync(path.join(ROOT, 'departments.json'), 'utf8'));
const scanner = createScanner({ claudeDir: process.env.CLAUDE_DIR ?? path.join(os.homedir(), '.claude', 'projects'), codexDir: process.env.CODEX_DIR ?? path.join(os.homedir(), '.codex', 'sessions'), departments });
await scanner.scan();
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.mp4': 'video/mp4', '.webm': 'video/webm', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const isFile = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };
const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };

// the project itself first, then its subfolders (frontend, landing, apps/web, etc.)
function findSite(dir) {
  const subs = (d) => { try { return fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory() && !/^(\.|node_modules|docs|tests?|e2e|admin|backend|api|android|ios)/.test(e.name)).map((e) => path.join(d, e.name)); } catch { return []; } };
  const rank = (p) => (/(^|\/)(web|frontend|landing|site)$/.test(p) ? 0 : 1);
  for (const d of [dir, ...[...subs(dir), ...subs(path.join(dir, 'apps'))].sort((a, b) => rank(a) - rank(b))]) { const s = siteIn(d); if (s) return s; }
  return null;
}
// find the home page in the folder: { roots: [...], page }
function siteIn(dir) {
  for (const d of ['dist', 'dist/client', 'dist-static', 'out', 'build', 'dist/public', '.']) {
    const r = path.join(dir, d);
    if (isFile(path.join(r, 'index.html'))) return { roots: [r], page: '/index.html' };
    for (const l of ['ru', 'az', 'kk', 'en']) if (d !== '.' && isFile(path.join(r, l, 'index.html'))) return { roots: [r], page: `/${l}/index.html` };
  }
  const app = path.join(dir, '.next', 'server', 'app');
  for (const f of ['index.html', 'ru.html', 'az.html', 'kk.html', 'en.html']) if (isFile(path.join(app, f))) return { roots: [app, path.join(dir, 'public')], next: path.join(dir, '.next', 'static'), page: `/${f}` };
  return null;
}
const serve = (site) => new Promise((ok) => {
  const s = http.createServer((req, res) => {
    let u; try { u = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
    const tries = site.next && u.startsWith('/_next/static/') ? [[site.next, u.slice(14)]] : site.next && u === '/_next/image' ? [[site.roots[1], new URL(req.url, 'http://x').searchParams.get('url') ?? '']] : site.roots.flatMap((r) => [[r, u], [r, path.join(u, 'index.html')]]);
    for (const [r, f] of tries) { const p = path.join(r, f); if ((p === r || p.startsWith(r + path.sep)) && isFile(p)) { res.writeHead(200, { 'content-type': TYPES[path.extname(p).toLowerCase()] ?? 'application/octet-stream' }); fs.createReadStream(p).pipe(res); return; } }
    res.writeHead(404).end();
  }).listen(0, '127.0.0.1', () => ok(s));
});

fs.mkdirSync(OUT, { recursive: true });
const chrome = await openChrome({ size: [1280, 800], args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--disable-background-networking', '--mute-audio'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const done = [], none = [];
try {
  for (const [id, cwd] of scanner.folders()) {
    const key = path.basename(cwd).trim().toLowerCase(), hint = departments.covers?.[key], name = departments.names?.[key] ?? path.basename(cwd).trim();
    const from = hint ? path.resolve(hint.replace(/^~/, os.homedir())) : cwd, image = isFile(from);
    const site = image ? { roots: [path.dirname(from)], page: null } : isDir(from) ? findSite(from) : null;
    if (!site) { none.push(name); continue; }
    const server = await serve(site), base = `http://127.0.0.1:${server.address().port}`;
    const page = await chrome.page();
    try {
      await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
      await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      await page.send('Page.enable');
      if (image) { await page.send('Page.navigate', { url: 'about:blank' }); await page.send('Page.navigate', { url: `${base}/${encodeURIComponent(path.basename(from))}` }); } else await page.send('Page.navigate', { url: base + site.page });
      await sleep(1800);
      // scroll through the whole page so blocks that appear on scroll are visible too
      await page.run('(async()=>{ const h=Math.min(document.documentElement.scrollHeight,5200); for(let y=0;y<h;y+=500){ scrollTo(0,y); await new Promise(r=>setTimeout(r,90)); } scrollTo(0,0); await new Promise(r=>setTimeout(r,500)); })()').catch(() => {});
      const h = await page.run('Math.min(Math.max(document.documentElement.scrollHeight,800),3400)'), text = await page.run('document.body?.innerText.trim().length ?? 0'), pics = await page.run('document.images.length');
      if (!image && text < 40 && !pics) { none.push(`${name} (empty page)`); continue; }
      const { data } = await page.send('Page.captureScreenshot', { format: 'jpeg', quality: 82, captureBeyondViewport: true, clip: { x: 0, y: 0, width: 1280, height: h, scale: 0.7 } });
      fs.writeFileSync(path.join(OUT, `${id}.jpg`), Buffer.from(data, 'base64')); done.push(`${name} ${h}px`);
    } catch (e) { none.push(`${name} (${e.message})`); } finally { await page.close(); server.closeAllConnections(); server.close(); }
  }
} finally { await chrome.close(); }
console.log(`Screenshots taken (${done.length}):`, done.join(', ')); console.log(`Site not found (${none.length}):`, none.join(', '));
process.exit(0);
