import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as IN from '../js/inbox.mjs';

const mem = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const KEY = 'github_pat_' + 'b'.repeat(40);
/** A fake GitHub contents API holding one file. */
function fakeGitHub({ status } = {}) {
  const g = { file: null, sha: 0, puts: 0, conflictOnce: false };
  g.fetch = async (url, opt = {}) => {
    const res = (s, body) => ({ status: s, ok: s >= 200 && s < 300, json: async () => body });
    if (status) return res(status, {});
    if (!opt.method) {
      if (!g.file) return res(404, {});
      return opt.headers.Accept.includes('raw') ? res(200, JSON.parse(g.file)) : res(200, { content: IN.toB64(g.file), sha: 's' + g.sha });
    }
    const b = JSON.parse(opt.body);
    if (g.conflictOnce) { g.conflictOnce = false; g.file = g.file; g.sha++; return res(409, {}); }
    if (g.file && b.sha !== 's' + g.sha) return res(409, {});
    g.file = IN.fromB64(b.content); g.sha++; g.puts++;
    return res(200, {});
  };
  return g;
}

test('phone adds items; first add creates the file', async () => {
  const g = fakeGitHub();
  const a = await IN.addToInbox(KEY, { kind: 'shopping', text: '  Milk 🥛 ' }, g.fetch);
  assert.ok(a.ok); assert.equal(a.item.text, 'Milk 🥛');
  const b = await IN.addToInbox(KEY, { kind: 'reminders', text: 'RSVP', due: '2026-12-20', who: 'Kid' }, g.fetch);
  assert.ok(b.ok);
  assert.deepEqual(JSON.parse(g.file).items.map(i => i.text), ['Milk 🥛', 'RSVP']);
});

test('phone retries once if the file changed at the same moment', async () => {
  const g = fakeGitHub(); await IN.addToInbox(KEY, { kind: 'notes', text: 'one' }, g.fetch);
  g.conflictOnce = true;
  assert.ok((await IN.addToInbox(KEY, { kind: 'notes', text: 'two' }, g.fetch)).ok);
});

test('bad input and bad keys are reported, not saved', async () => {
  const g = fakeGitHub();
  assert.equal((await IN.addToInbox(KEY, { kind: 'shopping', text: '   ' }, g.fetch)).error, 'empty');
  assert.equal((await IN.addToInbox(KEY, { kind: 'hack', text: 'x' }, g.fetch)).error, 'empty');
  assert.equal((await IN.addToInbox(KEY, { kind: 'shopping', text: 'x' }, fakeGitHub({ status: 401 }).fetch)).error, 'key');
  assert.equal(g.puts, 0);
});

test('iPad takes only new items, once', async () => {
  const g = fakeGitHub(), ls = mem();
  await IN.addToInbox(KEY, { kind: 'shopping', text: 'Milk' }, g.fetch);
  let r = await IN.fetchNew({ ls, token: KEY, fetchFn: g.fetch });
  assert.equal(r.status, 'ok'); assert.equal(r.items.length, 1);
  IN.markSeen(ls, r.items.map(i => i.id));
  assert.equal((await IN.fetchNew({ ls, token: KEY, fetchFn: g.fetch })).items.length, 0);
  await IN.addToInbox(KEY, { kind: 'tomorrow', text: 'Library bags' }, g.fetch);
  r = await IN.fetchNew({ ls, token: KEY, fetchFn: g.fetch });
  assert.deepEqual(r.items.map(i => i.text), ['Library bags']);
});

test('iPad without inbox access just skips it', async () => {
  const r = await IN.fetchNew({ ls: mem(), token: KEY, fetchFn: fakeGitHub({ status: 404 }).fetch });
  assert.equal(r.status, 'not shared'); assert.equal(r.items.length, 0);
});

test('old items are tidied away (30 days, max 300)', () => {
  const now = Date.parse('2026-12-14T00:00:00Z');
  const items = [{ id: 'p-old', at: '2026-10-01T00:00:00Z' }, { id: 'p-new', at: '2026-12-13T00:00:00Z' }];
  assert.deepEqual(IN.prune(items, now).map(i => i.id), ['p-new']);
  assert.equal(IN.prune(Array.from({ length: 400 }, (_, i) => ({ id: 'x' + i, at: '2026-12-13T00:00:00Z' })), now).length, 300);
});

test('inbox file contents are checked', () => {
  const items = IN.cleanInbox({ items: [{ id: 'p-abc123', kind: 'notes', text: '<b>hi</b>', at: 'x' }, { id: '../../x', kind: 'notes', text: 'bad id' }, { id: 'p-def456', kind: 'evil', text: 'x' }] });
  assert.equal(items.length, 1); assert.equal(items[0].text, '<b>hi</b>'); // shown escaped by the app
});
