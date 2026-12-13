// Family Hub data for the kitchen iPad.
// Reads the private family-hub-data repo (calendar + names) and questworld-sync (kids' quests)
// with ONE fine-grained key that lives on this iPad only: those two repos, Contents read-only.
// This site is its own web address, so it cannot see Life Hub's storage, keys or Finance.
// Delete the key on GitHub and this iPad loses everything at the next check.

export const TOKEN_KEY = 'fh_token_v1';
export const CAL_KEY = 'fh_cal_v1';
export const STATE_KEY = 'fh_state_v1';
export const QW_KEY = 'fh_quests_v1';
export const CODE_KEY = 'fh_grownup_v1';
export const CAL_URL = 'https://api.github.com/repos/jaimk8365/family-hub-data/contents/calendar.json?ref=live';
export const QW_URL = 'https://api.github.com/repos/jaimk8365/questworld-sync/contents/data.json';
export const QW_APP = 'https://jaimk8365.github.io/questworld/';
export const MAX_AGE_MS = 48 * 3600e3;

const get = (ls, k) => { try { return JSON.parse(ls.getItem(k)); } catch { return null; } };
const put = (ls, k, v) => { try { ls.setItem(k, JSON.stringify(v)); } catch {} };
const wipeData = ls => { ls.removeItem(CAL_KEY); ls.removeItem(QW_KEY); };

export const on = ls => !!ls.getItem(TOKEN_KEY);

export function saveToken(ls, value) {
  const token = String(value || '').trim();
  if (!/^(github_pat_|ghp_)[A-Za-z0-9_]{20,250}$/.test(token)) return false;
  ls.setItem(TOKEN_KEY, token);
  wipeData(ls); ls.removeItem(STATE_KEY);
  return true;
}

/** Lock this iPad: key, calendar, quests and the grown-up code all go. Lists and photos stay. */
export function forget(ls) { ls.removeItem(TOKEN_KEY); wipeData(ls); ls.removeItem(STATE_KEY); ls.removeItem(CODE_KEY); }

const DATE = /^\d{4}-\d{2}-\d{2}$/, TIME = /^\d{2}:\d{2}$/;
const COLOURS = ['orange', 'blue', 'purple', 'green', 'yellow', 'pink', 'teal', 'red'];
const txt = (v, n) => String(v ?? '').slice(0, n);

function cleanFamily(f) {
  if (!f || typeof f !== 'object') return { people: [], weather: null };
  const people = (Array.isArray(f.people) ? f.people : []).slice(0, 12).map(p => ({
    name: txt(p?.name, 30), colour: COLOURS.includes(p?.colour) ? p.colour : 'teal', kid: p?.kid === true,
    calendars: (Array.isArray(p?.calendars) ? p.calendars : []).map(c => txt(c, 40))
  })).filter(p => p.name);
  const w = f.weather;
  const weather = w && Number.isFinite(w.lat) && Number.isFinite(w.lon) && Math.abs(w.lat) <= 90 && Math.abs(w.lon) <= 180 ? { place: txt(w.place, 40), lat: w.lat, lon: w.lon } : null;
  return { people, weather };
}

/** Keep only well-formed events, as plain text. Private calendars only ever say Busy or Free. */
export function cleanFeed(feed) {
  if (!feed || typeof feed !== 'object' || !Array.isArray(feed.events) || typeof feed.updatedISO !== 'string') return null;
  const events = feed.events.filter(e => e && DATE.test(e.date) && (e.start == null || TIME.test(e.start)) && (e.end == null || TIME.test(e.end))).map(e => ({
    date: e.date, start: e.start ?? null, end: e.end ?? null,
    title: e.busy ? (e.free ? 'Free' : 'Busy') : txt(e.title, 120), location: e.busy ? '' : txt(e.location, 120),
    calendar: txt(e.calendar, 40), busy: !!e.busy, free: !!e.free
  }));
  return { updatedISO: feed.updatedISO, events, family: cleanFamily(feed.family) };
}

/** The calendar to show. Older than 48 hours = removed from this iPad. */
export function calendar(ls, nowMs = Date.now()) {
  const c = get(ls, CAL_KEY);
  if (!c || !Array.isArray(c.events)) return { events: [], family: { people: [], weather: null } };
  if (!(nowMs - Date.parse(c.fetchedISO) <= MAX_AGE_MS)) { ls.removeItem(CAL_KEY); return { events: [], family: { people: [], weather: null }, stale: true }; }
  return { events: c.events, family: c.family || { people: [], weather: null }, updatedISO: c.updatedISO, fetchedISO: c.fetchedISO };
}

export function state(ls) { return get(ls, STATE_KEY) || {}; }

async function fetchJson(url, token, fetchFn) {
  return fetchFn(url, { headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github.raw+json' }, cache: 'no-store' });
}

/** Fetch calendar (and quests). Never throws. 401/403 = key no good → wipe. 404 = sharing off → wipe. */
export async function refresh({ ls, fetchFn, nowMs = Date.now(), today }) {
  const token = ls.getItem(TOKEN_KEY);
  if (!token) return { none: true };
  let s;
  try {
    const r = await fetchJson(CAL_URL, token, fetchFn);
    if (r.status === 401 || r.status === 403) { wipeData(ls); s = { error: 'key' }; }
    else if (r.status === 404) { wipeData(ls); s = { error: 'off' }; }
    else if (!r.ok) s = { error: 'offline' };
    else {
      const feed = cleanFeed(await r.json());
      if (!feed) s = { error: 'bad' };
      else { put(ls, CAL_KEY, { ...feed, fetchedISO: new Date(nowMs).toISOString() }); s = { ok: true }; }
    }
  } catch { s = { error: 'offline' }; }
  if (s.ok && today) s.quests = await refreshQuests({ ls, fetchFn, token, today, nowMs });
  s.at = new Date(nowMs).toISOString();
  put(ls, STATE_KEY, s);
  return s;
}

export function statusText(s, tz = 'Australia/Brisbane') {
  if (!s || !s.at) return 'Not updated yet';
  if (s.error === 'key') return '⚠️ The iPad key stopped working. A grown-up needs to add a new one.';
  if (s.error === 'off') return '⚠️ Sharing is turned off.';
  if (s.error === 'offline') return 'Offline · showing the last update';
  if (s.error) return '⚠️ The calendar file looked wrong.';
  return '✓ Updated ' + new Intl.DateTimeFormat('en-AU', { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(new Date(s.at)).replace(' ', '').toLowerCase();
}

/* ---------------- people ---------------- */
export function personFor(calendarName, family) {
  return (family?.people || []).find(p => p.calendars.includes(calendarName)) || null;
}

/* ---------------- QuestWorld (read-only) ---------------- */
// QLD state school holidays — the same list QuestWorld uses for "school holidays" quests.
export const SCHOOL_HOLIDAYS = [
  ['2025-12-13', '2026-01-26'], ['2026-04-03', '2026-04-19'], ['2026-06-27', '2026-07-12'], ['2026-09-19', '2026-10-05'],
  ['2026-12-12', '2027-01-26'], ['2027-03-26', '2027-04-11'], ['2027-06-26', '2027-07-11'], ['2027-09-18', '2027-10-04'],
  ['2027-12-11', '2028-01-23'], ['2028-04-01', '2028-04-17'], ['2028-06-24', '2028-07-09'], ['2028-09-16', '2028-10-02']
];
export const isSchoolHoliday = iso => SCHOOL_HOLIDAYS.some(([a, b]) => iso >= a && iso <= b);
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const weekday = iso => (new Date(iso + 'T12:00:00Z').getUTCDay() + 6) % 7; // 0 = Monday
export const weekKey = iso => addDays(iso, -weekday(iso));

/** Union values from QuestWorld's save file: "AllDays" or ["PickDays",[0,2]] (older saves may use {Case,Fields}). */
function unionCase(v) {
  if (typeof v === 'string') return [v, null];
  if (Array.isArray(v)) return [v[0], v[1]];
  if (v && typeof v === 'object' && v.Case) return [v.Case, (v.Fields || [])[0]];
  return [null, null];
}
export function scheduledOn(quest, today) {
  const s = quest.schedule;
  if (!s) return true;
  if (s.startDate && today < s.startDate) return false;
  const [rule, days] = unionCase(s.days), wd = weekday(today), hol = isSchoolHoliday(today);
  if (rule === 'SchoolDays') return wd < 5 && !hol;
  if (rule === 'Weekends') return wd >= 5;
  if (rule === 'SchoolHolidays') return hol;
  if (rule === 'PickDays') return Array.isArray(days) && days.includes(wd);
  return true;
}
const recurrence = q => unionCase(q.recurrence)[0];
export function periodKey(quest, today) {
  const r = recurrence(quest);
  return r === 'EveryDay' ? today : r === 'EveryWeek' ? weekKey(today) : 'once';
}

/** Children only, today's quests and status. No passwords or other fields kept. */
export function questSummary(data, today) {
  const users = Array.isArray(data?.users) ? data.users : [];
  const quests = Array.isArray(data?.quests) ? data.quests : [];
  const done = Array.isArray(data?.completions) ? data.completions : [];
  return users.filter(u => u && unionCase(u.role)[0] === 'Child').map(u => {
    const list = quests.filter(q => q && q.active && (q.assignedTo || []).includes(u.id) && scheduledOn(q, today)).map(q => {
      const c = done.find(x => x.questId === q.id && x.userId === u.id && x.periodKey === periodKey(q, today));
      const st = c ? unionCase(c.status)[0] : null;
      const status = st && st !== 'Rejected' ? st : 'Available';
      return { title: txt(q.title, 80), icon: txt(q.icon || '⭐', 8), status, time: q.schedule?.time ? txt(q.schedule.time, 5) : null, once: recurrence(q) === 'OnceOff' };
    }).filter(q => !(q.once && q.status === 'Completed'));
    const lim = (Array.isArray(data?.screenLimits) ? data.screenLimits : []).find(l => l && l.userId === u.id);
    const screen = (Array.isArray(data?.screen) ? data.screen : [])
      .filter(x => x && x.userId === u.id && !x.deleted && typeof x.start === 'string' && x.start.slice(0, 10) === today)
      .map(x => ({ start: x.start.slice(11, 16), stop: typeof x.stop === 'string' ? x.stop.slice(11, 16) : null }))
      .filter(x => TIME.test(x.start) && (x.stop == null || TIME.test(x.stop)));
    return { name: txt(u.displayName || u.username || 'Child', 30), coins: Number(u.coins) || 0, quests: list,
      screen, screenLimit: lim && Number.isFinite(lim.minutes) ? lim.minutes : 60,
      waiting: list.filter(q => q.status === 'PendingApproval').length, done: list.filter(q => q.status === 'Completed').length };
  });
}

/** Minutes of screen time today, counting a running timer up to `nowHHMM` (capped at 4 hours each). */
export function screenMinutes(screen, nowHHMM) {
  const m = t => +t.slice(0, 2) * 60 + +t.slice(3, 5);
  return (screen || []).reduce((n, x) => n + Math.max(0, Math.min(240, m(x.stop || nowHHMM) - m(x.start))), 0);
}

async function refreshQuests({ ls, fetchFn, token, today, nowMs }) {
  try {
    const r = await fetchJson(QW_URL, token, fetchFn);
    if (r.status === 401 || r.status === 403 || r.status === 404) { ls.removeItem(QW_KEY); return 'not shared'; }
    if (!r.ok) return 'offline';
    put(ls, QW_KEY, { day: today, at: new Date(nowMs).toISOString(), kids: questSummary(await r.json(), today) });
    return 'ok';
  } catch { return 'offline'; }
}
export function quests(ls, today) {
  const q = get(ls, QW_KEY);
  return q && q.day === today && Array.isArray(q.kids) ? q.kids : null;
}

/* ---------------- grown-up code ---------------- */
const b64 = u8 => btoa(String.fromCharCode(...u8));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function hashCode(code, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 210000 }, key, 256));
}
export const hasGrownupCode = ls => !!get(ls, CODE_KEY)?.hash;
export async function setGrownupCode(ls, code) {
  if (!/^\d{6,12}$/.test(String(code))) return false;
  const salt = crypto.getRandomValues(new Uint8Array(16));
  put(ls, CODE_KEY, { salt: b64(salt), hash: b64(await hashCode(String(code), salt)) });
  return true;
}
export async function checkGrownupCode(ls, code) {
  const c = get(ls, CODE_KEY);
  if (!c?.hash || !/^\d{6,12}$/.test(String(code))) return false;
  return b64(await hashCode(String(code), unb64(c.salt))) === c.hash;
}
