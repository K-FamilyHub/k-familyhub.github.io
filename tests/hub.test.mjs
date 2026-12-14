import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../js/feed.mjs';
import * as L from '../js/lists.mjs';

const mem = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), m }; };
const KEY = 'github_pat_' + 'a'.repeat(40);
const res = (status, body) => ({ status, ok: status >= 200 && status < 300, json: async () => body });
const FEED = { updatedISO: '2026-12-14T00:00:00Z', events: [
  { date: '2026-12-14', start: '08:30', end: '09:00', title: 'Swim', calendar: 'Kid', busy: false },
  { date: '2026-12-14', start: '13:00', end: null, title: 'Dentist secret', location: 'x', calendar: 'Mum', busy: true, free: false },
  { date: 'bad', title: 'x' }], family: { people: [{ name: 'Kid', colour: 'green', calendars: ['Kid'], kid: true }, { name: 'Mum', colour: 'neon', calendars: ['Mum'] }], weather: { place: 'P', lat: -26, lon: 152 } } };

test('cleanFeed: private events only ever say Busy, bad rows dropped, colours checked', () => {
  const f = F.cleanFeed(FEED);
  assert.equal(f.events.length, 2);
  assert.equal(f.events[1].title, 'Busy'); assert.equal(f.events[1].location, '');
  assert.equal(f.family.people[1].colour, 'teal');
  assert.equal(F.personFor('Kid', f.family).name, 'Kid');
  assert.equal(F.personFor('Other', f.family), null);
});

test('refresh saves the calendar; 401 wipes it; 404 = sharing off wipes it', async () => {
  const ls = mem(); assert.ok(F.saveToken(ls, KEY));
  let s = await F.refresh({ ls, fetchFn: async url => url.includes('calendar') ? res(200, FEED) : res(404), nowMs: Date.parse('2026-12-14T00:00:00Z'), today: '2026-12-14' });
  assert.ok(s.ok); assert.equal(s.quests, 'not shared');
  assert.equal(F.calendar(ls, Date.parse('2026-12-14T01:00:00Z')).events.length, 2);
  s = await F.refresh({ ls, fetchFn: async () => res(401) });
  assert.equal(s.error, 'key'); assert.equal(F.calendar(ls).events.length, 0);
  await F.refresh({ ls, fetchFn: async () => res(200, FEED), nowMs: Date.parse('2026-12-14T00:00:00Z') });
  s = await F.refresh({ ls, fetchFn: async () => res(404) });
  assert.equal(s.error, 'off'); assert.equal(F.calendar(ls).events.length, 0);
});

test('offline keeps the last copy, but only for 48 hours', async () => {
  const ls = mem(); F.saveToken(ls, KEY); const t0 = Date.parse('2026-12-14T00:00:00Z');
  await F.refresh({ ls, fetchFn: async () => res(200, FEED), nowMs: t0 });
  const s = await F.refresh({ ls, fetchFn: async () => { throw new Error('net'); }, nowMs: t0 + 3600e3 });
  assert.equal(s.error, 'offline'); assert.equal(F.calendar(ls, t0 + 3600e3).events.length, 2);
  assert.equal(F.calendar(ls, t0 + 49 * 3600e3).events.length, 0);
});

test('lock this iPad removes key, calendar, quests and code', async () => {
  const ls = mem(); F.saveToken(ls, KEY); await F.setGrownupCode(ls, '123456');
  await F.refresh({ ls, fetchFn: async () => res(200, FEED), nowMs: Date.now() });
  F.forget(ls);
  assert.equal(ls.m.size, 0);
});

test('bad keys are refused', () => { const ls = mem(); assert.equal(F.saveToken(ls, 'hello'), false); assert.equal(F.on(ls), false); });

test('grown-up code is hashed, never stored plain', async () => {
  const ls = mem();
  assert.equal(await F.setGrownupCode(ls, '12'), false);
  assert.ok(await F.setGrownupCode(ls, '482915'));
  assert.ok(!ls.getItem(F.CODE_KEY).includes('482915'));
  assert.ok(await F.checkGrownupCode(ls, '482915'));
  assert.equal(await F.checkGrownupCode(ls, '482916'), false);
});

const QW = { users: [{ id: 'k1', role: 'Child', displayName: 'Kid', coins: 12, passwordHash: 'SECRET' }, { id: 'p', role: 'Parent', displayName: 'Boss' }],
  quests: [
    { id: 'a', title: 'Bag', icon: '🎒', active: true, assignedTo: ['k1'], recurrence: 'EveryDay', schedule: { startDate: '2026-01-01', time: '08:00', days: 'SchoolDays' } },
    { id: 'b', title: 'Beach', icon: '🏖️', active: true, assignedTo: ['k1'], recurrence: 'EveryDay', schedule: { startDate: '2026-01-01', time: null, days: 'SchoolHolidays' } },
    { id: 'c', title: 'Piano', icon: '🎹', active: true, assignedTo: ['k1'], recurrence: 'EveryDay', schedule: { startDate: '2026-01-01', days: ['PickDays', [0, 2]] } },
    { id: 'd', title: 'Teeth', icon: '🪥', active: true, assignedTo: ['k1'], recurrence: 'EveryDay' },
    { id: 'e', title: 'Old', icon: '⭐', active: false, assignedTo: ['k1'], recurrence: 'EveryDay' }],
  completions: [{ questId: 'd', userId: 'k1', periodKey: '2026-12-14', status: 'PendingApproval' }] };

test('quests: schedules (school holidays, picked days) and status; no passwords kept', () => {
  // Mon 14 Dec 2026 is in the QLD summer holidays
  const [k] = F.questSummary(QW, '2026-12-14');
  assert.deepEqual(k.quests.map(q => q.title), ['Beach', 'Piano', 'Teeth']);
  assert.equal(k.waiting, 1); assert.equal(k.coins, 12);
  assert.ok(!JSON.stringify(k).includes('SECRET'));
  // Tue 2 Feb 2027 is a school day: bag shows, beach doesn't, piano (Mon/Wed) doesn't
  const [k2] = F.questSummary(QW, '2027-02-02');
  assert.deepEqual(k2.quests.map(q => q.title), ['Bag', 'Teeth']);
  assert.equal(k2.quests[0].time, '08:00');
  assert.equal(F.questSummary(QW, '2026-12-14').length, 1);
});

test('quests: screen time for today only, deleted ones skipped, running counts to now', () => {
  const data = { ...QW, screenLimits: [{ userId: 'k1', minutes: 90 }], screen: [
    { userId: 'k1', start: '2026-12-14 15:05', stop: '2026-12-14 15:40', deleted: false },
    { userId: 'k1', start: '2026-12-14 17:00', stop: null, deleted: false },
    { userId: 'k1', start: '2026-12-14 08:00', stop: '2026-12-14 09:00', deleted: true },
    { userId: 'k1', start: '2026-12-13 10:00', stop: '2026-12-13 11:00', deleted: false }] };
  const [k] = F.questSummary(data, '2026-12-14');
  assert.equal(k.screenLimit, 90);
  assert.equal(k.screen.length, 2);
  assert.equal(F.screenMinutes(k.screen, '17:20'), 55);
  assert.equal(F.questSummary(QW, '2026-12-14')[0].screenLimit, 60);
});

test('lists: tomorrow items, reminders order, shopping de-dupes, dinners by date', () => {
  const l = L.load(mem());
  assert.ok(L.addTomorrow(l, '  Take   meat out ', 'Mum', '2026-12-14'));
  assert.equal(l.tomorrow[0].text, 'Take meat out'); assert.equal(l.tomorrow[0].day, '2026-12-15');
  assert.equal(L.tomorrowFor(l, '2026-12-14').length, 1);
  assert.equal(L.tomorrowFor(l, '2026-12-15').length, 1); // not done yet, still shows
  L.toggle(l, 'tomorrow', l.tomorrow[0].id, '2026-12-15');
  assert.equal(L.tomorrowFor(l, '2026-12-16').length, 0); // done and past
  assert.equal(L.addTomorrow(l, '   ', '', '2026-12-14'), false);
  L.addReminder(l, 'Later', '2026-12-20', ''); L.addReminder(l, 'Undated', '', ''); L.addReminder(l, 'Late', '2026-12-01', '');
  assert.deepEqual(L.remindersFor(l, '2026-12-14').map(r => r.text), ['Late', 'Later', 'Undated']);
  L.addShopping(l, 'Milk'); L.addShopping(l, 'milk');
  assert.equal(L.shoppingOpen(l).length, 1);
  L.setDinner(l, '2026-12-14', 'Tacos'); assert.equal(L.dinnerOn(l, '2026-12-14'), 'Tacos');
  L.setDinner(l, '2026-12-14', ''); assert.equal(L.dinnerOn(l, '2026-12-14'), '');
  L.setDinner(l, '2026-11-01', 'Old'); L.tidy(l, '2026-12-14'); assert.equal(L.dinnerOn(l, '2026-11-01'), '');
});

test('lists survive a broken saved copy', () => {
  const ls = mem(); ls.setItem(L.LISTS_KEY, '{oops'); assert.deepEqual(L.load(ls).shopping, []);
  ls.setItem(L.LISTS_KEY, JSON.stringify({ shopping: 'nope' })); assert.deepEqual(L.load(ls).shopping, []);
});

test('this public app holds no family names or real calendar names', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const files = ['index.html', 'sw.js', 'manifest.webmanifest', 'README.md', ...readdirSync('js').map(f => 'js/' + f), 'css/hub.css'];
  const text = files.map(f => readFileSync(f, 'utf8')).join('\n');
  for (const word of ['Thea', 'Levi', 'Matthew', 'Jaimi', 'Gympie']) assert.ok(!text.includes(word), word + ' found');
});
