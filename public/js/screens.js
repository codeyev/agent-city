// Work shown on the office screens: the site's own image, filmstrip, chat, document, chart, code.
// In live mode only real data is drawn; the chat, doc, chart and code drawings are for demo mode.
import { CITY, LANG, T, FONT, TITLE, RTL } from './config.js';
import { model } from './i18n.js';
import { CHAT } from './demo.js';

const MONO = 'ui-monospace, Menlo, monospace';
const rnd = (n) => { const s = Math.sin(n * 91.7 + 3.1) * 43758.5; return s - Math.floor(s); };
const seedOf = (s) => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7);
const TRACKS = [[T.tracks[0], 'wgm', '#f2b33d'], [T.tracks[1], 'rsnbp', '#4da3ff'], [T.tracks[2], 'cdo', '#54d68a'], [T.tracks[3], 'hyt', '#b78cff']];
export const fit = (k, s, max, size, font, weight = 600) => { do { k.font = `${weight} ${size}px ${font}`; size -= 2; } while (k.measureText(s).width > max && size > 14); };
const cut = (k, s, max) => { if (k.measureText(s).width <= max) return s; while (s.length > 3 && k.measureText(s + '…').width > max) s = s.slice(0, -1); return s + '…'; };

const cap = (s) => s[0].toLocaleUpperCase() + s.slice(1);

export function createScreens(onLoad) {
  // ---------- images
  const shots = new Map(); let loading = 0;
  function shot(p) {
    if (!p.cover) return null; const key = `${p.id}:${p.cover}`; let s = shots.get(key);
    if (!s) { s = { img: new Image(), ok: false, veil: null }; shots.set(key, s); loading++; const end = () => { loading--; onLoad(p.id); }; s.img.onload = () => { s.ok = true; end(); }; s.img.onerror = end; s.img.src = `/api/cover/${p.id}.jpg?v=${p.cover}`; }
    if (!s.ok) return null; if (!p.veil) return { src: s.img, w: s.img.width, h: s.img.height };
    // if the name is hidden, the image is shrunk to 36 pixels wide: the colour stays, text and logo are unreadable
    if (!s.veil) { const c = document.createElement('canvas'); c.width = 36; c.height = Math.round(36 * s.img.height / s.img.width); const k = c.getContext('2d'); k.imageSmoothingQuality = 'high'; let a = s.img; for (let w = s.img.width / 2; w > 72; w /= 2) { const d = document.createElement('canvas'); d.width = w; d.height = w * s.img.height / s.img.width; d.getContext('2d').drawImage(a, 0, 0, d.width, d.height); a = d; } k.drawImage(a, 0, 0, c.width, c.height); s.veil = c; }
    return { src: s.veil, w: s.veil.width, h: s.veil.height };
  }
  function site(k, s, x, y, w, h, t) { const vh = s.w * h / w, far = Math.max(0, s.h - vh), u = t * 0.016 % 2, e = u < 1 ? u : 2 - u, o = far * (e * e * (3 - 2 * e)); k.imageSmoothingEnabled = true; k.imageSmoothingQuality = 'high'; k.drawImage(s.src, 0, Math.min(o, far), s.w, Math.min(vh, s.h), x, y, w, Math.min(h, s.h * w / s.w)); }

  // ---------- strip of the latest steps
  function tracks(k, p, x, y, w, h, t, dim = 1) {
    const st = p.strip || '', n = Math.max(24, st.length), rh = h / 4, lx = x + 150, lw = w - 150; k.textBaseline = 'middle';
    TRACKS.forEach(([name, codes, c], r) => {
      const yy = y + r * rh; k.globalAlpha = 0.5 * dim; k.fillStyle = 'rgba(255,255,255,.07)'; k.fillRect(lx, yy + 4, lw, rh - 8); k.globalAlpha = 0.8 * dim; k.fillStyle = '#aab6e6'; k.font = `500 ${Math.min(28, rh * 0.5)}px ${FONT}`; k.fillText(name, x, yy + rh / 2);
      k.globalAlpha = 0.92 * dim; k.fillStyle = c; for (let i = 0; i < st.length; i++) { if (!codes.includes(st[i])) continue; let j = i; while (j + 1 < st.length && codes.includes(st[j + 1])) j++; const a = lx + (n - st.length + i) * lw / n; k.beginPath(); k.roundRect(a + 1.5, yy + 6, (j - i + 1) * lw / n - 3, rh - 12, 6); k.fill(); i = j; }
    });
    k.globalAlpha = dim; const q = lx + lw * (p.status === 'working' ? (t * 0.07) % 1 : 1); k.fillStyle = '#fff'; k.fillRect(q - 2, y - 6, 4, h + 12); k.globalAlpha = 1; k.textBaseline = 'alphabetic';
  }
  const say = (e) => e.text ?? T.kind[e.kind] ?? T.kind.other;
  // in a narrow column (w < 600) the time is not written, leaving room for the action name
  function feed(k, p, x, y, w, rows, rh, ac, now, t) {
    const f = p.feed.slice(-rows); f.forEach((e, i) => { const yy = y + i * rh, last = i === f.length - 1, big = Math.min(36, rh * 0.5); k.globalAlpha = last ? 1 : 0.4 + i * 0.5 / rows; if (last) { k.fillStyle = 'rgba(255,255,255,.08)'; k.fillRect(x - 20, yy - rh * 0.62, w + 30, rh * 0.92); k.fillStyle = ac; k.fillRect(x - 20, yy - rh * 0.62, 7, rh * 0.92); }
      k.fillStyle = last ? '#fff' : '#c3cdf2'; k.font = `${last ? 600 : 500} ${big}px ${FONT}`; const a = w > 600 ? T.ago(e.at, now) : ''; k.font = `500 ${big * 0.72}px ${FONT}`; const aw = k.measureText(a).width; k.font = `${last ? 600 : 500} ${big}px ${FONT}`; const s = cut(k, say(e), w - aw - 20); k.fillText(s, x, yy);
      if (e.file) { const fx = x + k.measureText(s).width + 18; k.font = `500 ${big * 0.84}px ${MONO}`; k.fillStyle = ac; const room = x + w - aw - 20 - fx; if (room > 70) k.fillText(cut(k, e.file, room), fx, yy); }
      k.textAlign = 'right'; k.font = `500 ${big * 0.72}px ${FONT}`; k.fillStyle = '#8c98c8'; k.fillText(a, x + w, yy); k.textAlign = 'left'; k.globalAlpha = 1; });
  }

  // ---------- Demo drawings (1280×572 area)
  const ART = {
    chat(k, p, ac, t) { const sd = seedOf(p.id), n = Math.floor(t / 3.2 + sd) , part = (t / 3.2) % 1; k.fillStyle = '#0a0e20'; k.fillRect(0, 0, 1280, 572); k.fillStyle = '#0d1226'; k.fillRect(0, 0, 300, 572); for (let i = 0; i < 6; i++) { k.fillStyle = i === sd % 3 ? 'rgba(255,255,255,.1)' : 'rgba(255,255,255,.03)'; k.fillRect(12, 14 + i * 92, 276, 80); k.fillStyle = `hsl(${(sd * 3 + i * 67) % 360} 45% 55%)`; k.beginPath(); k.arc(54, 54 + i * 92, 24, 0, 7); k.fill(); k.fillStyle = 'rgba(255,255,255,.55)'; k.fillRect(92, 40 + i * 92, 90 + rnd(i + sd) * 80, 11); k.fillStyle = 'rgba(255,255,255,.2)'; k.fillRect(92, 62 + i * 92, 120 + rnd(i * 3 + sd) * 60, 9); }
      let y = 548; for (let i = 0; i < 5; i++) { const [me, s] = CHAT[LANG][((n - i) % 10 + 10) % 10], typing = i === 0 && part < 0.35 && me; k.font = `500 34px ${FONT}`; const txt = typing ? '●  ●  ●' : s, w = k.measureText(txt).width + 56, x = me ? 1250 - w : 336; y -= 92; k.fillStyle = me ? ac : '#202a4e'; k.globalAlpha = me ? 0.92 : 1; k.beginPath(); k.roundRect(x, y, w, 72, 22); k.fill(); k.globalAlpha = 1; k.fillStyle = me ? '#0a0e1c' : '#e8edff'; k.fillText(txt, x + 28, y + 48); y -= 10; } },
    doc(k, p, ac, t) { const sd = seedOf(p.id); k.fillStyle = '#10152b'; k.fillRect(0, 0, 1280, 572); k.fillStyle = '#f4f1ea'; k.fillRect(190, 24, 900, 548); k.fillStyle = '#1a1d2b'; fit(k, p.name, 760, 44, TITLE); k.fillText(p.name, 250, 98); k.fillStyle = ac; k.fillRect(250, 118, 120, 6); const line = Math.floor(t * 1.2 + sd) % 11, g = (t * 1.2) % 1; for (let i = 0; i < 11; i++) { const y = 158 + i * 37, head = i % 4 === 0, w = head ? 300 + rnd(i + sd) * 160 : 520 + rnd(i * 2 + sd) * 250; if (i === line) { k.fillStyle = ac; k.globalAlpha = 0.28; k.fillRect(240, y - 8, w * g + 20, 32); k.globalAlpha = 1; } k.fillStyle = head ? '#4a4f66' : '#b9b6ad'; k.fillRect(250, y, w, head ? 15 : 11); } },
    chart(k, p, ac, t) { const sd = seedOf(p.id); k.fillStyle = '#0b1024'; k.fillRect(0, 0, 1280, 572); const v = (i) => 0.3 + 0.5 * rnd(i + sd) + 0.14 * Math.sin(t * 0.8 + i); for (let i = 0; i < 3; i++) { k.fillStyle = 'rgba(255,255,255,.06)'; k.beginPath(); k.roundRect(40 + i * 410, 24, 380, 120, 14); k.fill(); k.fillStyle = i ? '#fff' : ac; k.font = `700 52px ${TITLE}`; k.fillText([`${Math.floor(40 + rnd(sd) * 900)}`, `+${Math.floor(4 + rnd(sd + 1) * 22)}%`, `${Math.floor(1 + rnd(sd + 2) * 9)}${LANG === 'ar' ? '.' : ','}${Math.floor(rnd(sd + 3) * 9)}`][i], 66 + i * 410, 86); k.fillStyle = '#93a0d2'; k.font = `500 27px ${FONT}`; k.fillText(T.stats[i], 68 + i * 410, 124); }
      for (let i = 0; i < 18; i++) { const h = 330 * v(i); k.fillStyle = i > 14 ? ac : 'rgba(110,135,230,.42)'; k.beginPath(); k.roundRect(52 + i * 66, 548 - h, 44, h, 6); k.fill(); } k.strokeStyle = '#fff'; k.lineWidth = 5; k.beginPath(); for (let i = 0; i < 18; i++) k[i ? 'lineTo' : 'moveTo'](74 + i * 66, 500 - 330 * (0.16 + 0.04 * i * rnd(sd + 5) + 0.12 * rnd(i * 3 + sd))); k.stroke(); },
    timeline(k, p, ac, t) { const sd = seedOf(p.id), hue = (sd * 7) % 360, u = (t * 0.05) % 1; k.fillStyle = '#080b17'; k.fillRect(0, 0, 1280, 572); const sc = Math.floor(u * 5), g = k.createLinearGradient(470, 14, 810, 300); g.addColorStop(0, `hsl(${hue + sc * 47} 70% 52%)`); g.addColorStop(1, `hsl(${hue + sc * 47 + 70} 75% 26%)`); k.fillStyle = g; k.fillRect(500, 14, 168, 296); k.fillStyle = 'rgba(255,255,255,.85)'; k.beginPath(); if (CITY.brand) { const y = 160 + Math.sin(t * 2) * 5; k.roundRect(534, y - 62, 100, 124, 16); k.fill(); k.fillStyle = 'rgba(8,11,23,.75)'; [[0, 66], [26, 66], [52, 40]].forEach(([o, w]) => k.fillRect(551, y - 34 + o, w, 12)); } else { k.arc(584, 130 + Math.sin(t * 2) * 5, 40, 0, 7); k.fill(); k.beginPath(); k.ellipse(584, 240, 66, 58, 0, Math.PI, 0); k.fill(); } // no faces or human silhouettes on the screens k.fillStyle = '#fff'; k.fillRect(520, 262, 128, 12); k.fillRect(540, 282, 88, 12);
      p.feed.slice(-4).forEach((e, i) => { k.globalAlpha = 0.45 + i * 0.18; k.fillStyle = '#dfe6ff'; k.font = `500 31px ${FONT}`; k.fillText(cut(k, say(e), 420), 44, 70 + i * 64); }); k.globalAlpha = 1; for (let i = 0; i < 4; i++) { k.fillStyle = `hsl(${hue + i * 47} 60% 40%)`; k.fillRect(720 + (i % 2) * 262, 20 + Math.floor(i / 2) * 148, 246, 134); }
      TRACKS.forEach(([, , c], r) => { const y = 336 + r * 57; k.fillStyle = 'rgba(255,255,255,.05)'; k.fillRect(40, y, 1200, 48); let x = 40, i = 0; while (x < 1236) { const w = 40 + rnd(sd + r * 13 + i++) * 150; k.fillStyle = c; k.globalAlpha = 0.9; k.beginPath(); k.roundRect(x + 2, y + 3, Math.min(w, 1240 - x) - 4, 42, 7); k.fill(); x += w + (rnd(sd + i + r) > 0.75 ? 40 : 0); } k.globalAlpha = 1; }); k.fillStyle = '#fff'; k.fillRect(40 + 1200 * u, 326, 4, 240); },
    code(k, p, ac, t) { const sd = seedOf(p.id), o = Math.floor(t * 1.5), C = ['#7aa2ff', '#c3cdf2', '#ffc66b', '#7be0a5', '#ff8fb8']; k.fillStyle = '#0a0e1f'; k.fillRect(0, 0, 1280, 572); for (let i = 0; i < 14; i++) { const ln = o + i + sd, y = 28 + i * 39, ind = Math.floor(rnd(ln) * 4) * 44; let x = 110 + ind; k.fillStyle = '#46507c'; k.font = `500 24px ${MONO}`; k.fillText(String(ln % 400 + 1), 34, y + 16); const last = i === 13, m = last ? Math.floor((t * 1.5 % 1) * 5) : 2 + Math.floor(rnd(ln + 9) * 4); for (let j = 0; j < m; j++) { const w = 40 + rnd(ln * 3 + j) * 150; k.fillStyle = C[Math.floor(rnd(ln * 5 + j) * 5)]; k.globalAlpha = 0.85; k.beginPath(); k.roundRect(x, y, w, 17, 6); k.fill(); x += w + 16; } k.globalAlpha = 1; if (last) { k.fillStyle = '#fff'; k.fillRect(x, y - 6, 4, 28); } } },
  };

  // middle of the screen: drawn at 1280×572 and fitted to any size
  function bodyOf(k, p, dept, x, y, w, t, now) {
    k.save(); k.beginPath(); k.rect(x, y, w, w * 572 / 1280); k.clip(); k.translate(x, y); k.scale(w / 1280, w / 1280); const ac = dept.color, s = shot(p), kind = p.screen ?? dept.screen;
    if (s) { k.fillStyle = '#0a0e20'; k.fillRect(0, 0, 1280, 572); site(k, s, 0, 0, 800, 572, p.status === 'working' ? t + seedOf(p.id) : seedOf(p.id) * 0.2); k.fillStyle = '#0c1126'; k.fillRect(800, 0, 480, 572); feed(k, p, 838, 66, 412, 4, 70, ac, now, t); tracks(k, p, 826, 340, 430, 208, t); } else if (ART[kind] && dept.demo) { if (RTL && kind === 'code') { k.translate(1280, 0); k.scale(-1, 1); } ART[kind](k, p, ac, t); } // code is always written left to right
    else { k.fillStyle = '#0a0e20'; k.fillRect(0, 0, 1280, 572); feed(k, p, 54, 66, 1180, 4, 76, ac, now, t); tracks(k, p, 40, 346, 1200, 206, t); }
    k.restore();
  }
  function idle(k, p, w, h, t, now) {
    k.fillStyle = '#05060b'; k.fillRect(0, 0, w, h); const s = shot(p); if (s) { site(k, s, 0, 0, w, h, seedOf(p.id) * 0.1); k.fillStyle = 'rgba(4,6,14,.5)'; k.fillRect(0, 0, w, h); } else if (p.strip) tracks(k, p, w * 0.06, h * 0.16, w * 0.88, h * 0.4, 0, 0.3);
    k.fillStyle = 'rgba(4,6,14,.78)'; k.fillRect(0, h * 0.74, w, h * 0.26); k.textAlign = 'left'; k.fillStyle = '#dfe5fb'; fit(k, p.name, w * 0.88, h * 0.088, TITLE); k.fillText(p.name, w * 0.05, h * 0.855); k.font = `500 ${h * 0.05}px ${FONT}`; k.fillStyle = '#9aa6d4'; k.fillText(cap(T.last(T.ago(p.lastAt, now))), w * 0.05, h * 0.94);
  }
  function monitor(k, p, dept, t, now) { // 1280×720
    k.textBaseline = 'alphabetic'; k.textAlign = 'left'; if (p.status === 'idle') return idle(k, p, 1280, 720, t, now);
    const w = p.status === 'working'; k.fillStyle = '#141b38'; k.fillRect(0, 0, 1280, 92); k.fillStyle = '#fff'; fit(k, p.name, 800, 44, TITLE); k.fillText(p.name, 36, 61); k.textAlign = 'right'; k.font = `600 32px ${FONT}`; k.fillStyle = w ? '#7dffb0' : '#ffcf6b'; k.fillText(T.status[p.status], 1244, 58); const sx = 1244 - k.measureText(T.status[p.status]).width - 24; k.beginPath(); k.arc(sx, 47, 9 + (w ? Math.sin(t * 5) * 2.5 : 0), 0, 7); k.fill(); k.textAlign = 'left';
    bodyOf(k, p, dept, 0, 96, 1280, t, now); k.fillStyle = dept.color; k.fillRect(0, 90, 1280, 6); k.fillStyle = '#0c1126'; k.fillRect(0, 668, 1280, 52); k.fillStyle = '#93a0d2'; k.font = `500 26px ${FONT}`; k.fillText([p.tool, model(p.model)].filter(Boolean).join('  ·  '), 36, 704);
  }
  function wall(k, p, dept, t, now) { // 1800×760: work on the left, what is shown on the right
    k.textBaseline = 'alphabetic'; k.textAlign = 'left'; k.fillStyle = '#080b18'; k.fillRect(0, 0, 1800, 760); const s = shot(p); if (s && p.status === 'idle') site(k, s, 0, 0, 1240, 760, t + seedOf(p.id)); else { bodyOf(k, p, dept, 0, 100, 1240, t, now); }
    k.fillStyle = '#10152b'; k.fillRect(1240, 0, 560, 760); k.fillStyle = dept.color; k.fillRect(1240, 0, 10, 760); k.font = `600 32px ${FONT}`; k.fillText(T.onScreen, 1290, 84); k.fillStyle = '#fff'; fit(k, p.name, 470, 58, TITLE); k.fillText(p.name, 1288, 164); k.font = `600 34px ${FONT}`; k.fillStyle = p.status === 'working' ? '#7dffb0' : p.status === 'break' ? '#ffcf6b' : '#8c98c8'; k.fillText(p.status === 'working' ? T.status.working : T.last(T.ago(p.lastAt, now)), 1290, 226);
    p.feed.slice(-4).forEach((e, i) => { k.globalAlpha = 0.5 + i * 0.16; k.fillStyle = '#dfe6ff'; k.font = `500 33px ${FONT}`; k.fillText(cut(k, say(e), 470), 1290, 340 + i * 64); }); k.globalAlpha = 1; k.fillStyle = '#93a0d2'; k.font = `500 30px ${FONT}`; k.fillText(`${p.sessions} ${T.sessions(p.sessions)}${T.comma ?? ', '}${p.subagents} ${T.subagents(p.subagents)}`, 1290, 700);
  }
  return { monitor, wall, preload: (ps) => ps.forEach(shot), get loading() { return loading; } };
}
