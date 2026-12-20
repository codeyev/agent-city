import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { createScanner } from './agents.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT ?? 4820);
const departments = JSON.parse(fs.readFileSync(path.join(ROOT, 'departments.json'), 'utf8'));
const scanner = createScanner({
  claudeDir: process.env.CLAUDE_DIR ?? path.join(os.homedir(), '.claude', 'projects'),
  codexDir: process.env.CODEX_DIR ?? path.join(os.homedir(), '.codex', 'sessions'),
  coverDir: path.join(ROOT, 'covers'),
  departments,
});

const MOUNTS = [
  ['/vendor/three/', path.join(ROOT, 'node_modules', 'three')],
  ['/vendor/onest/', path.join(ROOT, 'node_modules', '@fontsource-variable', 'onest')],
  ['/vendor/unbounded/', path.join(ROOT, 'node_modules', '@fontsource-variable', 'unbounded')],
  ['/', path.join(ROOT, 'public')],
];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp', '.jpg': 'image/jpeg' };

let state = null, body = '', busy = null;
const clients = new Set();
function refresh() {
  return (busy ??= scanner.scan().then((s) => {
    const key = JSON.stringify({ ...s, at: 0 });
    state = s;
    if (key !== body) { body = key; for (const c of clients) c.write(`data: ${JSON.stringify(s)}\n\n`); }
  }).catch((e) => console.error('Read error:', e.message)).finally(() => { busy = null; }));
}

const server = http.createServer(async (req, res) => {
  // this computer only: stops other websites from reading it through DNS rebinding
  const host = (req.headers.host ?? '').replace(/:\d+$/, '');
  if (!['localhost', '127.0.0.1', '[::1]'].includes(host)) { res.writeHead(403).end(); return; }
  if (req.method !== 'GET') { res.writeHead(405).end(); return; }
  let url;
  try { url = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); } catch { res.writeHead(400).end(); return; }

  if (url === '/api/state') {
    if (!state) await refresh();
    res.writeHead(state ? 200 : 503, { 'content-type': TYPES['.json'], 'cache-control': 'no-store' }).end(JSON.stringify(state));
    return;
  }
  if (url === '/api/events') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
    clients.add(res); req.on('close', () => clients.delete(res));
    if (!state) await refresh();
    if (state) res.write(`data: ${JSON.stringify(state)}\n\n`);
    return;
  }
  const cover = url.match(/^\/api\/cover\/([0-9a-f]{12}\.jpg)$/);
  const [prefix, dir] = cover ? ['/', path.join(ROOT, 'covers')] : MOUNTS.find(([p]) => url.startsWith(p));
  const file = path.join(dir, cover ? cover[1] : url.slice(prefix.length) || 'index.html');
  if (file !== dir && !file.startsWith(dir + path.sep)) { res.writeHead(403).end(); return; }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404).end('Not found'); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'content-length': st.size, 'cache-control': prefix === '/' ? 'no-cache' : 'max-age=86400' });
    fs.createReadStream(file).pipe(res);
  });
});
server.on('error', async (e) => {
  if (e.code !== 'EADDRINUSE') { console.error(e); process.exit(1); }
  // if the port is held by our own server, that is fine: the city is already running
  const ours = await fetch(`http://127.0.0.1:${PORT}/api/state`, { signal: AbortSignal.timeout(3000) }).then((r) => r.json()).then((s) => Array.isArray(s.departments) && !!s.totals).catch(() => false);
  if (ours) { console.log(`Agent City is already running: http://localhost:${PORT}`); process.exit(0); }
  console.error(`Port ${PORT} is used by another program. Start like this: PORT=${PORT + 1} npm start`); process.exit(1);
});
server.listen(PORT, '127.0.0.1', () => console.log(`Agent City: http://localhost:${PORT}`));
refresh();
setInterval(() => { if (clients.size) refresh(); }, 2500);
setInterval(() => { for (const c of clients) c.write(': alive\n\n'); }, 20_000);
