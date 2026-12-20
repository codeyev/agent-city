// Which city is open: ?city= in the address, then the last choice, then Baku
import { CITIES } from './cities.js';
import { WORDS } from './i18n.js';
const web = typeof location !== 'undefined', saved = web ? JSON.parse(localStorage.getItem('agent-city') ?? '{}').city : null;
const asked = web ? new URLSearchParams(location.search).get('city') : null;
export const CITY = CITIES[asked] ?? CITIES[saved] ?? CITIES.baku;
// ?shot=depts: a separate Reels shot (public/js/depts.js, tools/render-depts.mjs). Without it nothing changes
export const SHOT = web ? new URLSearchParams(location.search).get('shot') : null;
export const LANG = CITY.lang, T = WORDS[LANG];
// fonts: a city can bring its own font (CITY.font), otherwise Onest and Unbounded
export const RTL = LANG === 'ar', FONT = CITY.font ? `${CITY.font}, sans-serif` : '"Onest Variable", sans-serif', TITLE = CITY.font ? FONT : '"Unbounded Variable", sans-serif';
const AR = /[\u0600-\u06ff]/;
// Canvas for right-to-left languages: everything is mirrored, text stays readable
export function rtl(k) {
  if (!RTL) return k; const draw = k.fillText.bind(k), flip = { left: 'right', right: 'left', center: 'center' };
  k.mirror = (w) => k.setTransform(-1, 0, 0, 1, w, 0);
  k.fillText = (s, x, y) => { const back = k.getTransform().a < 0; k.save(); k.direction = AR.test(s) ? 'rtl' : 'ltr'; if (back) { k.translate(x, y); k.scale(-1, 1); k.textAlign = flip[k.textAlign]; draw(s, 0, 0); } else draw(s, x, y); k.restore(); };
  return k;
}
// a name in departments.json can be plain text or one per language: { "en": "...", "de": "..." }
export const loc = (v, lang = LANG) => (v && typeof v === 'object' ? v[lang] ?? v.en ?? Object.values(v)[0] : v);
