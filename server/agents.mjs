// Only reads the Claude Code and Codex logs. Conversation and command text never leaves this file.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';

const WORKING_MS = 3 * 60_000;
const BREAK_MS = 60 * 60_000;
const TAIL = 256 * 1024;
const FEED = 8;
const STRIP = 64;
// the kind of the latest steps as a single letter: for the timeline strip in the office
const CODE = { write: 'w', read: 'r', search: 's', web: 'n', command: 'c', delegate: 'd', browser: 'b', model3d: 'm', phone: 'p', design: 'g', task: 't', reply: 'y', think: 'h', other: 'o' };
const finish = (out) => { out.strip = out.feed.slice(-STRIP).map((e) => CODE[e.kind] ?? 'o').join(''); out.feed = out.feed.slice(-FEED); return out; };

// the browser gets a short code instead of the full folder path
export const projectId = (tool, cwd) => createHash('sha256').update(`${tool}:${cwd}`).digest('hex').slice(0, 12);

export function statusFor(lastAt, now) {
  if (!lastAt) return 'idle';
  const age = now - lastAt;
  return age < WORKING_MS ? 'working' : age < BREAK_MS ? 'break' : 'idle';
}

export function describeTool(name = '') {
  if (/^(Edit|Write|MultiEdit|NotebookEdit|apply_patch)$/.test(name)) return 'write';
  if (name === 'Read') return 'read';
  if (/^(Grep|Glob|ToolSearch)$/.test(name)) return 'search';
  if (/^(WebSearch|WebFetch|web_search)$/.test(name)) return 'web';
  if (/^(Bash|shell|exec_command|local_shell|BashOutput)$/.test(name)) return 'command';
  if (/^(Agent|Task|Workflow)$/.test(name)) return 'delegate';
  if (/browser|chrome/i.test(name)) return 'browser';
  if (/blender/i.test(name)) return 'model3d';
  if (/simulator/i.test(name)) return 'phone';
  if (/figma|canva|21st|affinity/i.test(name)) return 'design';
  return 'other';
}

const exists = (p) => fs.stat(p).then((s) => s, () => null);
const list = (p, o) => fs.readdir(p, { withFileTypes: true, ...o }).catch(() => []);

async function readPart(file, size, start, length) {
  const h = await fs.open(file, 'r');
  try {
    const b = Buffer.alloc(Math.min(length, Math.max(0, size - start)));
    await h.read(b, 0, b.length, start);
    return b.toString('utf8');
  } finally { await h.close(); }
}
function* parse(text) {
  for (const line of text.split('\n')) {
    if (line.length < 2 || line[0] !== '{') continue;
    try { yield JSON.parse(line); } catch { /* incomplete line */ }
  }
}
const baseName = (v) => (typeof v === 'string' && v ? path.basename(v).slice(0, 48) : undefined);

function claudeEvents(text) {
  const out = { lastAt: null, model: null, cwd: null, feed: [] };
  for (const d of parse(text)) {
    if (d.cwd) out.cwd = d.cwd;
    if (d.type !== 'assistant' && d.type !== 'user') continue;
    const at = Date.parse(d.timestamp);
    if (!at) continue;
    if (!out.lastAt || at > out.lastAt) out.lastAt = at;
    const c = d.message?.content;
    if (d.type === 'user') {
      const typed = typeof c === 'string' || (Array.isArray(c) && c.some((b) => b.type === 'text'));
      if (typed && !d.isMeta) out.feed.push({ at, kind: 'task' });
      continue;
    }
    if (d.message?.model && !d.message.model.startsWith('<')) out.model = d.message.model;
    for (const b of Array.isArray(c) ? c : []) {
      if (b.type === 'tool_use') {
        const e = { at, kind: describeTool(b.name) };
        const f = baseName(b.input?.file_path ?? b.input?.notebook_path);
        if (f) e.file = f;
        out.feed.push(e);
      } else if (b.type === 'text') out.feed.push({ at, kind: 'reply' });
      else if (b.type === 'thinking') out.feed.push({ at, kind: 'think' });
    }
  }
  return finish(out);
}
function codexEvents(text) {
  const out = { lastAt: null, model: null, cwd: null, feed: [] };
  for (const d of parse(text)) {
    if (d.payload?.cwd) out.cwd = d.payload.cwd;
    if (d.payload?.model) out.model = d.payload.model;
    const at = Date.parse(d.timestamp);
    if (!at) continue;
    if (!out.lastAt || at > out.lastAt) out.lastAt = at;
    const p = d.payload ?? {};
    if (p.type === 'function_call' || p.type === 'custom_tool_call') out.feed.push({ at, kind: describeTool(p.name) });
    else if (p.type === 'reasoning') out.feed.push({ at, kind: 'think' });
    else if (p.type === 'message' && p.role === 'assistant') out.feed.push({ at, kind: 'reply' });
  }
  return finish(out);
}

const rootOf = (cwd) => cwd.replace(/[\\/]\.claude[\\/]worktrees[\\/].*$/, '');

export function createScanner({ claudeDir, codexDir, coverDir, departments, now = Date.now }) {
  const cache = new Map(); // file -> { size, mtime, data }
  let folders = new Map(); // id -> folder, only for tools on this computer

  async function load(file, reader) {
    const st = await exists(file);
    if (!st || !st.isFile()) return null;
    const hit = cache.get(file);
    if (hit && hit.size === st.size && hit.mtime === st.mtimeMs) return hit.data;
    try {
      let data = reader(await readPart(file, st.size, Math.max(0, st.size - TAIL), TAIL));
      // if the end has a huge line, such as an image, look further back
      if (!data.lastAt && st.size > TAIL) data = reader(await readPart(file, st.size, Math.max(0, st.size - TAIL * 32), TAIL * 32));
      // in a long session the working folder is written at the start of the file; a folder that changes later must not change the project
      const head = hit?.data.home ?? reader(await readPart(file, st.size, 0, TAIL)).cwd;
      data.home = head ?? data.cwd;
      cache.set(file, { size: st.size, mtime: st.mtimeMs, data });
      return data;
    } catch { return hit?.data ?? null; }
  }

  async function claude() {
    const rows = [];
    await Promise.all((await list(claudeDir)).filter((d) => d.isDirectory()).map(async (d) => {
      const dir = path.join(claudeDir, d.name);
      const entries = await list(dir);
      const sessions = (await Promise.all(entries.filter((e) => e.isFile() && e.name.endsWith('.jsonl'))
        .map((e) => load(path.join(dir, e.name), claudeEvents)))).filter((s) => s?.lastAt);
      if (!sessions.length) return;
      let subagents = 0; const live = [];
      await Promise.all(entries.filter((e) => e.isDirectory()).map(async (e) => {
        for (const f of await list(path.join(dir, e.name, 'subagents'), { recursive: true })) {
          if (!f.isFile() || !/^agent-.*\.jsonl$/.test(f.name)) continue;
          subagents++;
          const p = path.join(f.parentPath, f.name);
          const st = await exists(p);
          if (st && now() - st.mtimeMs < BREAK_MS * 24) {
            const s = await load(p, claudeEvents);
            if (s?.lastAt) live.push(s);
          }
        }
      }));
      const newest = sessions.toSorted((a, b) => b.lastAt - a.lastAt)[0];
      rows.push({ tool: 'Claude Code', cwd: rootOf(newest.home ?? d.name), sessions, subagents, live });
    }));
    return rows;
  }

  async function codex() {
    const files = (await list(codexDir, { recursive: true })).filter((f) => f.isFile() && f.name.endsWith('.jsonl'));
    const rows = [];
    for (const f of files) {
      const s = await load(path.join(f.parentPath, f.name), codexEvents);
      if (s?.lastAt && s.home) rows.push({ tool: 'Codex', cwd: rootOf(s.home), sessions: [s], subagents: 0, live: [] });
    }
    return rows;
  }

  async function scan() {
    const t = now();
    const projects = new Map();
    const covers = new Map(coverDir ? await Promise.all((await list(coverDir)).filter((f) => /^[0-9a-f]{12}\.jpg$/.test(f.name)).map(async (f) => [f.name.slice(0, 12), Math.round((await exists(path.join(coverDir, f.name)))?.mtimeMs ?? 0)])) : []);
    for (const r of [...(await claude()), ...(await codex())]) {
      const id = projectId(r.tool, r.cwd);
      const p = projects.get(id) ?? { id, tool: r.tool, cwd: r.cwd, all: [], subagents: 0, live: [] };
      p.all.push(...r.sessions); p.subagents += r.subagents; p.live.push(...r.live);
      projects.set(id, p);
    }
    folders = new Map([...projects.values()].map((p) => [p.id, p.cwd]));
    const out = departments.departments.map(({ match, ...d }) => ({ ...d, projects: [] }));
    const fallback = out.find((d) => d.id === 'lab') ?? out.at(-1);
    const totals = { projects: 0, sessions: 0, subagents: 0, working: 0, workingAgents: 0 };
    for (const p of projects.values()) {
      const key = path.basename(p.cwd).trim().toLowerCase();
      const i = departments.departments.findIndex((d) => d.match.includes(key));
      const newest = p.all.toSorted((a, b) => b.lastAt - a.lastAt)[0];
      const liveSubs = p.live.filter((s) => statusFor(s.lastAt, t) === 'working');
      const liveMain = p.all.filter((s) => statusFor(s.lastAt, t) === 'working').length;
      const lastAt = Math.max(newest.lastAt, ...p.live.map((s) => s.lastAt));
      const status = statusFor(lastAt, t);
      totals.projects++; totals.sessions += p.all.length; totals.subagents += p.subagents;
      if (status === 'working') totals.working++;
      totals.workingAgents += liveMain + liveSubs.length;
      (i < 0 ? fallback : out[i]).projects.push({
        id: p.id, name: departments.names?.[key] ?? (path.basename(p.cwd).trim() || p.cwd), tool: p.tool, status, lastAt,
        sessions: p.all.length, subagents: p.subagents, liveSubagents: liveSubs.length,
        model: newest.model ?? p.all.find((s) => s.model)?.model ?? null,
        cover: covers.get(p.id) ?? 0, strip: newest.strip ?? '',
        feed: [newest, ...liveSubs].flatMap((s) => s.feed).toSorted((a, b) => a.at - b.at).slice(-FEED),
      });
    }
    for (const d of out) d.projects.sort((a, b) => b.lastAt - a.lastAt);
    return { at: t, totals, departments: out };
  }
  return { scan, folders: () => folders };
}
