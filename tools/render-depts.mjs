// Background video for "12 AI departments": the Flame Towers, the 12 department names, departments lighting up with the voice. Silent MP4, 1080×1920, 30 fps.
// Usage: node tools/render-depts.mjs <cues.json> <out.mp4> <seconds>
// cues.json: { "twelve": 2.64, "cues": [[7.64, "websites"], …], "all": 24.77, "cta": 29.92 }, times in seconds of your voice-over (t = 0 is its start).
// twelve: when the voice says "12", cues: when it names each department, all: when all of them light up, cta: the closing call to action.
// Encoding matches render-reels.mjs (crf 16); setparams only writes the bt709 tags, pixels do not change.
// The server must be running (npm start). Department names come from departments.json, project names are never shown.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { openChrome } from './chrome.mjs';

const [cuesFile, out, secArg] = process.argv.slice(2), FPS = 30, PORT = process.env.PORT ?? 4820, sec = Number(secArg);
if (!cuesFile || !out || !(sec > 0)) { console.error('Usage: node tools/render-depts.mjs <cues.json> <out.mp4> <seconds>'); process.exit(1); }
const c = JSON.parse(fs.readFileSync(cuesFile, 'utf8'));
if (!Array.isArray(c.cues) || !(c.twelve >= 0) || !(c.all > 0)) { console.error('cues.json needs twelve, cues and all'); process.exit(1); }
if (!(await fetch(`http://localhost:${PORT}/api/state`).catch(() => null))?.ok) { console.error('Start the server first: npm start'); process.exit(1); }
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
const chrome = await openChrome();
try {
  const { run } = await chrome.page(`http://localhost:${PORT}/?render=1&city=baku&data=real&shot=depts`);
  let ok; for (let i = 0; i < 120 && !ok; i++) { await new Promise((r) => setTimeout(r, 500)); ok = await run('window.__ready').catch(() => null); }
  if (!ok) throw new Error('Scene failed to load: ' + await run("document.querySelector('#loading')?.textContent"));
  const T = await run(`(__shot.cues(${JSON.stringify({ twelve: c.twelve, cues: c.cues, all: c.all, cta: c.cta, len: sec })}), __shot.reset(), __shot.timeline)`);
  const names = await run('__shot.debug().chips.map((x) => x.name).join(", ")');
  console.log(`${sec} s, ${T.cues.length} departments: ${names}`);
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-', '-vf', 'scale=in_range=full:out_range=tv,format=yuv420p,setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709', '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const n = Math.round(sec * FPS), t0 = Date.now();
  try {
    for (let i = 0; i < n; i++) {
      const jpg = Buffer.from(await run(`__frame(${i / FPS},${1 / FPS})`), 'base64'); if (!ff.stdin.write(jpg)) await new Promise((r) => ff.stdin.once('drain', r));
      if (i % (FPS * 5) === 0) console.log(`${Math.round(i / n * 100)}%  ${Math.round((Date.now() - t0) / 1000)} s`);
    }
  } finally { ff.stdin.end(); await new Promise((r) => ff.on('close', r)); }
  console.log('Done:', out);
} catch (e) { console.error('Error:', e.message); process.exitCode = 1; } finally { await chrome.close(); }
process.exit();
