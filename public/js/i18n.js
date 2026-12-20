// Every word shown on screen. The city is in English; to add a language, copy en, translate it and set lang in cities.js.
export const num = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
export const model = (m) => (m ? m.replace(/^claude-/, '').replace(/-(\d+)-(\d+)$/, ' $1.$2').replace(/-(\d+)$/, ' $1').replace(/-\d{8}$/, '').replace(/^./, (c) => c.toUpperCase()) : '');
const span = (at, now) => { const m = Math.max(0, Math.round((now - at) / 60000)); if (m < 60) return ['m', m]; const h = Math.round(m / 60); if (h < 24) return ['h', h]; const d = Math.round(h / 24); return d < 60 ? ['d', d] : ['mo', Math.round(d / 30)]; };
const s = (n, word) => (n === 1 ? word : `${word}s`);

const en = {
  kind: { write: 'Writing code', read: 'Reading a file', search: 'Searching the code', web: 'Researching online', command: 'Working in the terminal', delegate: 'Starting a subagent', browser: 'Checking in the browser', model3d: 'Building in Blender', phone: 'Testing in the simulator', design: 'Designing', task: 'Got a new task', reply: 'Writing a reply', think: 'Thinking', other: 'Using a tool' },
  status: { working: 'working', break: 'on a break', idle: 'waiting' },
  ago(at, now = Date.now()) { const [u, n] = span(at, now); return u === 'm' && n < 1 ? 'just now' : `${n} ${{ m: 'min', h: 'h', d: s(n, 'day'), mo: s(n, 'month') }[u]} ago`; },
  count: (n, demo) => `${n} ${s(n, demo ? 'agent' : 'project')}`, working: (n) => `${n} working`, sessions: (n) => s(n, 'session'), subagents: (n) => s(n, 'subagent'),
  last: (t) => `last active: ${t}`, hidden: (n) => `Project ${n}`, tracks: ['Writing', 'Reading', 'Terminal', 'Thinking'], onScreen: 'On screen now', stats: ['this week', 'growth', 'hours to reply'],
  holoReal: (runs) => [num(runs), runs === 1 ? 'agent launched' : 'agents launched'], holoDemo: (n) => [num(n), 'AI agents in one company'],
  ui: { cities: 'City', time: 'Time of day', data: 'Data', day: 'Day', night: 'Night', more: 'Settings', real: 'My projects', demo: 'Sample', hide: 'Hide names', reel: 'Start the Reels camera', back: 'Back to the city', map: 'Map', offline: 'Lost connection to the server. Is npm start still running in the terminal?', noGl: 'WebGL does not work in this browser. Open the page in Chrome or Safari.', fail: 'Could not open: ', noMap: 'Map file not found. Run this first: npm run city' },
};
export const WORDS = { en };
