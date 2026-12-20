// Small tooltip next to the mouse: what the agent is doing now
import { T } from './config.js';
export function createTip() {
  const box = document.querySelector('#tip'), el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; e.textContent = s; return e; };
  return {
    show(e, d) {
      const rows = [el('b', '', d.title)];
      if (d.status === 'working') rows.push(el('span', 'on', d.step ? d.step.text ?? T.kind[d.step.kind] ?? T.kind.other : T.status.working)); else if (d.status) rows.push(el('span', '', T.last(T.ago(d.lastAt, d.at))));
      if (d.sub) rows.push(el('span', '', d.sub));
      box.replaceChildren(...rows); box.style.visibility = 'visible'; const r = box.getBoundingClientRect(); box.style.transform = `translate(${Math.min(innerWidth - r.width - 10, e.clientX + 16)}px, ${Math.max(8, e.clientY + r.height + 26 > innerHeight ? e.clientY - r.height - 12 : e.clientY + 18)}px)`;
    },
    hide() { box.style.visibility = 'hidden'; },
  };
}
