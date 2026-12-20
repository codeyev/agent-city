// Headless Chrome: the part shared by the reels video and the site screenshots
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

export async function openChrome({ size = [1080, 1920], args = [] } = {}) {
  if (!fs.existsSync(CHROME)) throw new Error('Google Chrome not found. Set the path: CHROME=/path/to/chrome');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'baku-chrome-'));
  const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--use-angle=metal', '--enable-gpu', '--hide-scrollbars', '--no-first-run', `--window-size=${size}`, ...args, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const close = async () => { if (proc.exitCode === null) { const gone = new Promise((r) => proc.once('exit', r)); proc.kill(); await gone; } fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); };
  const port = await new Promise((ok, no) => { let s = ''; proc.stderr.on('data', (d) => { s += d; const m = s.match(/ws:\/\/127\.0\.0\.1:(\d+)/); if (m) ok(m[1]); }); setTimeout(() => no(new Error('Chrome did not start')), 15000).unref(); }).catch(async (e) => { await close(); throw e; });

  async function page(url) {
    const tab = await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent('about:blank')}`, { method: 'PUT' }).then((r) => r.json());
    const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r, no) => { ws.onopen = r; ws.onerror = no; });
    let id = 0; const wait = new Map();
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } };
    const send = (method, params = {}) => new Promise((ok, no) => { const n = ++id; wait.set(n, (m) => (m.error ? no(new Error(m.error.message)) : ok(m.result))); ws.send(JSON.stringify({ id: n, method, params })); });
    const run = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'page error'); return r.result.value; };
    if (url) await send('Page.navigate', { url });
    return { send, run, close: async () => { await send('Page.close').catch(() => {}); ws.close(); } };
  }
  return { page, close };
}
