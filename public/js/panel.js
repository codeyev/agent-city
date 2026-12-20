// Screen panel: department list, day/night and settings
import { CITY, T } from './config.js';
const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s !== undefined) e.textContent = s; return e; };

export function createPanel({ ui, onTime, onData, onHide, onDept, onHover, onBack, onReel, onTowers }) {
  const $ = (s) => document.querySelector(s), list = $('#list'), menu = $('#menu'), more = $('#more'), rows = new Map(); let view = null, shape = '', night = null;
  const seg = (box, fn) => box.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) fn(b.dataset.v); }), press = (box, v) => { for (const b of $(box).children) b.setAttribute('aria-pressed', String(b.dataset.v === v)); };
  const open = (on) => { menu.hidden = !on; more.setAttribute('aria-expanded', String(on)); };
  seg($('#time'), onTime); seg($('#data'), onData); $('#auto').addEventListener('click', () => onTime(ui.time === 'auto' ? (night ? 'night' : 'day') : 'auto')); $('#hide').addEventListener('click', () => onHide(!ui.hide));
  $('#back').addEventListener('click', onBack); $('#towers').addEventListener('click', onTowers); $('#reel').addEventListener('click', () => { open(false); onReel(); }); more.addEventListener('click', () => open(menu.hidden));
  addEventListener('pointerdown', (e) => { if (!menu.hidden && !e.target.closest('#menu, #more')) open(false); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { e.stopImmediatePropagation(); open(false); more.focus(); } });
  const working = (d) => d.projects.filter((p) => p.status === 'working').length;

  function draw() {
    if (!view) return; const d = ui.mode === 'office' && view.departments.find((x) => x.id === ui.dept), t = view.totals;
    $('#title').textContent = d ? d.name : CITY.title;
    $('#sum').replaceChildren(...(d ? [CITY.places[d.place]?.name ?? T.count(d.projects.length, d.demo)] : [T.count(t.projects, view.demo), ...(t.working ? [T.comma ?? ', ', el('b', '', T.working(t.working))] : [])]));
    const key = JSON.stringify([d ? [d.id, d.projects.map((p) => [p.id, p.name])] : view.departments.map((x) => [x.id, x.name])]);
    if (key !== shape) {
      shape = key; rows.clear(); list.replaceChildren();
      for (const x of d ? d.projects : [...view.departments].sort((a, b) => a.tower - b.tower)) {
        const b = el(d ? 'div' : 'button', 'row'), a = el('span', 'dot'), s = el('span', 'meta'); b.append(a, el('span', 'name', x.name), s); list.append(b); rows.set(x.id, { b, a, s }); if (d) continue;
        a.style.background = x.color; b.addEventListener('click', () => onDept(x.id)); for (const [ev, id] of [['pointerenter', x.id], ['pointerleave', null], ['focus', x.id]]) b.addEventListener(ev, () => onHover(id));
      }
    }
    if (d) for (const p of d.projects) { const r = rows.get(p.id); r.a.dataset.s = p.status; r.s.textContent = p.status === 'working' ? '' : T.ago(p.lastAt, view.at); }
    else for (const x of view.departments) { const r = rows.get(x.id), w = working(x); r.s.textContent = w || ''; r.s.title = w ? T.working(w) : ''; }
  }
  function sync() { press('#data', ui.data); $('#auto').setAttribute('aria-checked', String(ui.time === 'auto')); $('#hide').setAttribute('aria-checked', String(ui.hide)); $('#hide').hidden = ui.data !== 'real'; $('#back').hidden = ui.mode !== 'office'; draw(); }
  return {
    update: (v) => { view = v; draw(); }, sync, hover: (id) => rows.forEach((r, k) => r.b.classList.toggle('hot', k === id)), online: (ok) => { $('#offline').hidden = ok; },
    night: (on) => { if (on !== night) { night = on; press('#time', on ? 'night' : 'day'); } }, towers: (on) => { if ($('#towers').ariaPressed !== String(on)) $('#towers').ariaPressed = String(on); },
  };
}
