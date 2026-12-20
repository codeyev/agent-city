import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createScanner, statusFor, describeTool, projectId } from '../server/agents.mjs';

const NOW = Date.parse('2026-12-16T10:00:00Z');
const ago = (min) => new Date(NOW - min * 60_000).toISOString();
const departments = {
  departments: [
    { id: 'shop', name: 'Store', tower: 0, color: '#fff', match: ['cakeshop'] },
    { id: 'lab', name: 'Lab', tower: 1, color: '#fff', match: [] },
  ],
  names: {},
};

async function setup(files) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'agents-'));
  const claudeDir = path.join(root, 'claude');
  const codexDir = path.join(root, 'codex');
  await fs.mkdir(claudeDir); await fs.mkdir(codexDir);
  for (const [rel, lines] of Object.entries(files)) {
    const p = path.join(root, rel);
    await fs.mkdir(path.dirname(p), { recursive: true });
    await fs.writeFile(p, lines.map((l) => (typeof l === 'string' ? l : JSON.stringify(l))).join('\n') + '\n');
  }
  return Object.assign(createScanner({ claudeDir, codexDir, coverDir: path.join(root, 'covers'), departments, now: () => NOW }), { root });
}
const use = (cwd, at, name, input) => ({
  type: 'assistant', cwd, timestamp: at,
  message: { model: 'claude-opus-5-5', content: [{ type: 'tool_use', name, input }] },
});
const find = (s, id) => s.departments.flatMap((d) => d.projects.map((p) => ({ ...p, dept: d.id }))).find((p) => p.id === id);

test('status thresholds', () => {
  assert.equal(statusFor(NOW - 60_000, NOW), 'working');
  assert.equal(statusFor(NOW - 10 * 60_000, NOW), 'break');
  assert.equal(statusFor(NOW - 3 * 3600_000, NOW), 'idle');
  assert.equal(statusFor(null, NOW), 'idle');
});

test('liveness comes from the time inside the log, not the file date', async () => {
  const s = await (await setup({ 'claude/-x-cakeshop/a.jsonl': [use('/x/cakeshop', ago(600), 'Edit', { file_path: '/x/cakeshop/src/page.tsx' })] })).scan();
  assert.equal(find(s, projectId('Claude Code', '/x/cakeshop')).status, 'idle');
});

test('a working project lands in its department, the file name is shortened', async () => {
  const s = await (await setup({ 'claude/-x-cakeshop/a.jsonl': [use('/x/cakeshop', ago(1), 'Edit', { file_path: '/x/cakeshop/src/page.tsx' })] })).scan();
  const p = find(s, projectId('Claude Code', '/x/cakeshop'));
  assert.equal(p.dept, 'shop'); assert.equal(p.status, 'working');
  assert.deepEqual(p.feed.at(-1), { at: Date.parse(ago(1)), kind: 'write', file: 'page.tsx' });
  assert.equal(s.totals.working, 1);
});

test('a worktree merges into its main project', async () => {
  const s = await (await setup({
    'claude/-x-cakeshop/a.jsonl': [use('/x/cakeshop', ago(90), 'Read', { file_path: '/x/cakeshop/a.md' })],
    'claude/-x-cakeshop--claude-worktrees-foo/b.jsonl': [use('/x/cakeshop/.claude/worktrees/foo', ago(2), 'Read', { file_path: '/x/b.md' })],
  })).scan();
  assert.equal(s.totals.projects, 1);
  assert.equal(find(s, projectId('Claude Code', '/x/cakeshop')).sessions, 2);
  assert.equal(find(s, projectId('Claude Code', '/x/cakeshop')).status, 'working');
});

test('an unknown project goes to the Lab', async () => {
  const s = await (await setup({ 'claude/-x-newthing/a.jsonl': [use('/x/newthing', ago(5), 'Read', { file_path: '/x/newthing/a' })] })).scan();
  assert.equal(find(s, projectId('Claude Code', '/x/newthing')).dept, 'lab');
});

test('chat text, command text and full paths never reach the browser', async () => {
  const s = await (await setup({ 'claude/-x-cakeshop/a.jsonl': [
    { type: 'user', cwd: '/x/cakeshop', timestamp: ago(3), message: { content: 'SECRET-PASSWORD customer phone' } },
    use('/x/cakeshop', ago(2), 'Bash', { command: 'curl -H SECRET-TOKEN', description: 'SECRET-NOTE' }),
    { type: 'assistant', cwd: '/x/cakeshop', timestamp: ago(1), message: { content: [{ type: 'text', text: 'SECRET-ANSWER' }] } },
  ] })).scan();
  const json = JSON.stringify(s);
  assert.ok(!json.includes('SECRET')); assert.ok(!json.includes('/x/'));
});

test('a broken line or an empty folder does not stop the scan', async () => {
  const s = await (await setup({
    'claude/-x-cakeshop/a.jsonl': ['{"unfinished', use('/x/cakeshop', ago(1), 'Read', {}), '{"type":"assis'],
    'claude/-x-empty/readme.txt': ['hello'],
  })).scan();
  assert.equal(s.totals.projects, 1);
  assert.equal(find(s, projectId('Claude Code', '/x/cakeshop')).status, 'working');
});

test('missing folders give an empty result', async () => {
  const s = await createScanner({ claudeDir: '/missing/a', codexDir: '/missing/b', departments, now: () => NOW }).scan();
  assert.equal(s.totals.projects, 0); assert.equal(s.departments.length, 2);
});

test('a live subagent is counted and makes the project working', async () => {
  const s = await (await setup({
    'claude/-x-cakeshop/a.jsonl': [use('/x/cakeshop', ago(20), 'Agent', { description: 'x' })],
    'claude/-x-cakeshop/a/subagents/agent-1.jsonl': [use('/x/cakeshop', ago(1), 'Grep', { pattern: 'x' })],
    'claude/-x-cakeshop/a/subagents/workflows/wf_1/agent-2.jsonl': [use('/x/cakeshop', ago(500), 'Grep', { pattern: 'x' })],
  })).scan();
  const p = find(s, projectId('Claude Code', '/x/cakeshop'));
  assert.equal(p.subagents, 2); assert.equal(p.liveSubagents, 1); assert.equal(p.status, 'working');
});

test('Codex sessions are read too', async () => {
  const s = await (await setup({ 'codex/2026/12/16/rollout-1.jsonl': [
    { timestamp: ago(2), type: 'session_meta', payload: { cwd: '/x/petstore-demo' } },
    { timestamp: ago(1), type: 'response_item', payload: { type: 'function_call', name: 'shell' } },
  ] })).scan();
  const p = find(s, projectId('Codex', '/x/petstore-demo'));
  assert.equal(p.tool, 'Codex'); assert.equal(p.status, 'working'); assert.equal(p.feed.at(-1).kind, 'command');
});

test('tool kinds', () => {
  assert.equal(describeTool('mcp__Claude_Browser__navigate'), 'browser');
  assert.equal(describeTool('mcp__Blender__execute_blender_code'), 'model3d');
  assert.equal(describeTool('WebSearch'), 'web');
  assert.equal(describeTool('SomethingNew'), 'other');
});

test('the strip of recent steps is one-letter codes', async () => {
  const s = await (await setup({ 'claude/-x-cakeshop/a.jsonl': [
    use('/x/cakeshop', ago(4), 'Read', { file_path: '/x/cakeshop/a.md' }),
    use('/x/cakeshop', ago(3), 'Edit', { file_path: '/x/cakeshop/b.md' }),
    use('/x/cakeshop', ago(2), 'Bash', { command: 'cat /x/secret.txt' }),
  ] })).scan();
  assert.equal(find(s, projectId('Claude Code', '/x/cakeshop')).strip, 'rwc');
});

test('a site picture is linked to its project, the folder path stays out of the state', async () => {
  const scanner = await setup({ 'claude/-x-cakeshop/a.jsonl': [use('/x/cakeshop', ago(1), 'Read', { file_path: '/x/cakeshop/a.md' })] }), id = projectId('Claude Code', '/x/cakeshop');
  assert.equal(find(await scanner.scan(), id).cover, 0);
  await fs.mkdir(path.join(scanner.root, 'covers')); await fs.writeFile(path.join(scanner.root, 'covers', `${id}.jpg`), 'x');
  const s = await scanner.scan(); assert.ok(find(s, id).cover > 0);
  assert.equal(scanner.folders().get(id), '/x/cakeshop'); assert.ok(!JSON.stringify(s).includes('/x/'));
});

test('every department has its own building in Baku, in real and sample mode', async () => {
  const { CITIES, ORDER } = await import('../public/js/cities.js'), { demoState, realView } = await import('../public/js/data.js');
  const departments = JSON.parse(await fs.readFile(new URL('../departments.json', import.meta.url), 'utf8')).departments.map((d) => ({ ...d, projects: [{ id: d.id, name: d.id, feed: [] }] }));
  assert.deepEqual(ORDER, ['baku']);
  const city = { id: 'baku', ...CITIES.baku }, real = realView({ at: NOW, totals: { sessions: 1, subagents: 1 }, departments }, false, city);
  for (const ds of [real.departments, demoState(0, NOW, city).departments]) {
    const ps = ds.map((d) => d.place); assert.equal(ds.length, 12); assert.equal(new Set(ps).size, 12); for (const p of ps) assert.ok(city.places[p], p);
    for (const d of ds) assert.equal(typeof d.name, 'string');
  }
});

test('everything on screen is in English', async () => {
  const { CITIES } = await import('../public/js/cities.js'), { demoState } = await import('../public/js/data.js'), { WORDS, num } = await import('../public/js/i18n.js');
  const text = JSON.stringify([CITIES, WORDS.en.ui, WORDS.en.kind, WORDS.en.status, demoState(60, NOW, { id: 'baku', ...CITIES.baku })]);
  assert.ok(!/[\u00c0-\u024f\u0400-\u04ff]/.test(text), 'no Azerbaijani or Russian letters');
  const w = WORDS.en; assert.deepEqual([1, 2, 5].map((n) => w.count(n, true)), ['1 agent', '2 agents', '5 agents']);
  assert.equal(w.count(1, false), '1 project'); assert.equal(num(4478), '4,478');
});
