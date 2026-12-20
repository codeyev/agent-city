// Data source: real (Claude Code and Codex logs on this computer) or sample (a made-up company).
import { CITY, loc } from './config.js';
import { WORDS } from './i18n.js';
import { COMPANY } from './demo.js';

const h = (n) => { const s = Math.sin(n * 78.233 + 4.17) * 43758.5453; return s - Math.floor(s); };

// the same t (seconds) always gives the same result, so Reels frames can be rendered again
export function demoState(t, base, city = CITY) {
  const T = WORDS[city.lang]; let working = 0, agents = 0;
  const departments = COMPANY[city.company ?? city.lang].map(({ agents: names, jobs, screen, ...d }, di) => ({ ...d, demo: true, place: city.demo[d.id], projects: names.map((name, i) => {
    const s = di * 31 + i * 7.3, slot = Math.floor((t + h(s) * 60) / (40 + h(s + 1) * 50)), r = h(slot * 3.1 + s), status = i === 0 || (city.solo && d.id === city.reel.dept && i < 4) || r < 0.72 ? 'working' : r < 0.9 ? 'break' : 'idle';
    const step = 5 + h(s + 2) * 6, n = Math.floor(t / step + h(s + 3) * 50), late = status === 'working' ? 0 : status === 'break' ? 14 * 60 : 5 * 3600;
    const feed = [5, 4, 3, 2, 1, 0].map((k) => ({ at: base + t * 1000 - (k * step + (t % step) + late) * 1000, kind: 'other', text: jobs[((n - k) % jobs.length + jobs.length + i) % jobs.length] }));
    agents++; if (status === 'working') working++;
    return { id: `${d.id}-${i}`, name, screen: screen[i % screen.length], cover: 0, strip: '', tool: T.ui.demo, model: null, status, lastAt: feed.at(-1).at, sessions: 12 + Math.floor(h(s + 4) * 80), subagents: 40 + Math.floor(h(s + 5) * 600), liveSubagents: status === 'working' && h(s + slot) > 0.7 ? 1 : 0, feed };
  }) }));
  return { at: base + t * 1000, demo: true, departments, totals: { working, projects: agents }, hologram: T.holoDemo(agents) };
}

export function realView(s, hide, city = CITY) {
  const T = WORDS[city.lang], say = (v) => loc(v, city.lang);
  const order = new Map(s.departments.flatMap((d) => d.projects.map((p) => p.id)).sort().map((id, i) => [id, T.hidden(String(i + 1).padStart(2, '0'))]));
  const departments = s.departments.filter((d) => d.projects.length).map((d) => ({ ...d, name: say(d.name), place: typeof d.place === 'object' ? d.place[city.base ?? city.id] : city.id === 'baku' ? d.place : undefined, projects: d.projects.map((p) => (hide ? { ...p, veil: true, name: order.get(p.id), feed: p.feed.map(({ file, ...e }) => e) } : { ...p, name: say(p.name) })) }));
  return { ...s, departments, hologram: T.holoReal(s.totals.sessions + s.totals.subagents) };
}

export function connectReal(onState, onStatus) {
  const es = new EventSource('/api/events');
  es.onmessage = (e) => { onStatus(true); onState(JSON.parse(e.data)); };
  es.onerror = () => onStatus(false);
  return () => es.close();
}
