// Renders the Reels video frame by frame: 1080x1920 MP4.
// Usage: node tools/render-reels.mjs [baku] [real|demo] [fps] [department]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openChrome } from './chrome.mjs';
import { CITIES } from '../public/js/cities.js';

const args = process.argv.slice(2), city = CITIES[args[0]] ? args.shift() : 'baku', [data = 'demo', fpsArg = '30', dept] = args, fps = Number(fpsArg), PORT = process.env.PORT ?? 4820;
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(ROOT, 'video', `${CITIES[city].file}-${data}.mp4`);
if (!(await fetch(`http://localhost:${PORT}/api/state`).catch(() => null))?.ok) { console.error('Start the server first: npm start'); process.exit(1); }
fs.mkdirSync(path.dirname(out), { recursive: true });
const chrome = await openChrome();
try {
  const { run } = await chrome.page(`http://localhost:${PORT}/?render=1&city=${city}&data=${data}${dept ? `&dept=${dept}` : ''}`);
  let len; for (let i = 0; i < 120 && !len; i++) { await new Promise((r) => setTimeout(r, 500)); len = await run('window.__ready').catch(() => null); }
  if (!len) throw new Error('Scene failed to load: ' + await run("document.querySelector('#loading')?.textContent"));
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(fps), '-i', '-', '-vf', 'scale=in_range=full:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const n = Math.round(len * fps), t0 = Date.now();
  try {
    for (let i = 0; i < n; i++) {
      const jpg = Buffer.from(await run(`__frame(${i / fps},${1 / fps})`), 'base64'); if (!ff.stdin.write(jpg)) await new Promise((r) => ff.stdin.once('drain', r));
      if (i % (fps * 5) === 0) console.log(`${Math.round(i / n * 100)}%  ${Math.round((Date.now() - t0) / 1000)} s`);
    }
  } finally { ff.stdin.end(); await new Promise((r) => ff.on('close', r)); }
  console.log('Done:', path.relative(process.cwd(), out));
} catch (e) { console.error('Error:', e.message); process.exitCode = 1; } finally { await chrome.close(); }
process.exit();
