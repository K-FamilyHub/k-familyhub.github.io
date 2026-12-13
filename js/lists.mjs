// Family lists kept on this iPad: Ready for tomorrow, reminders, shopping, notes and dinners.
// Plain helpers so they can be tested without a browser.

export const LISTS_KEY = 'fh_lists_v1';
const EMPTY = () => ({ tomorrow: [], reminders: [], shopping: [], notes: [], dinners: {} });

export function load(ls) {
  try {
    const v = JSON.parse(ls.getItem(LISTS_KEY));
    if (!v || typeof v !== 'object') return EMPTY();
    const e = EMPTY();
    for (const k of ['tomorrow', 'reminders', 'shopping', 'notes']) e[k] = Array.isArray(v[k]) ? v[k] : [];
    e.dinners = v.dinners && typeof v.dinners === 'object' ? v.dinners : {};
    return e;
  } catch { return EMPTY(); }
}
export function save(ls, lists) { try { ls.setItem(LISTS_KEY, JSON.stringify(lists)); return true; } catch { return false; } }

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clean = (s, n = 120) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

/** Ready for tomorrow: things to do tonight so tomorrow goes smoothly. `day` = the day it's needed. */
export function addTomorrow(lists, text, who, today) {
  const t = clean(text); if (!t) return false;
  lists.tomorrow.push({ id: uid(), text: t, who: clean(who, 30), day: addDays(today, 1), done: false });
  return true;
}
/** Items for tomorrow, plus anything not done from before. Done items drop off once their day has passed. */
export function tomorrowFor(lists, today) {
  return lists.tomorrow.filter(i => i.day > today ? true : !i.done && i.day >= addDays(today, -7));
}

export function addReminder(lists, text, due, who) {
  const t = clean(text); if (!t) return false;
  lists.reminders.push({ id: uid(), text: t, due: /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : null, who: clean(who, 30), done: false });
  return true;
}
/** Overdue and today first, then by date, then undated. Done ones hidden after a day. */
export function remindersFor(lists, today) {
  return lists.reminders.filter(r => !r.done || (r.doneDay && r.doneDay >= today))
    .sort((a, b) => (a.done - b.done) || String(a.due || '9999').localeCompare(String(b.due || '9999')));
}

export function addShopping(lists, text) {
  const t = clean(text, 60); if (!t) return false;
  if (lists.shopping.some(s => !s.done && s.text.toLowerCase() === t.toLowerCase())) return true;
  lists.shopping.push({ id: uid(), text: t, done: false });
  return true;
}
export const shoppingOpen = lists => lists.shopping.filter(s => !s.done);

export function addNote(lists, text) {
  const t = clean(text, 200); if (!t) return false;
  lists.notes.push({ id: uid(), text: t });
  return true;
}

/** Tick something off (or back on). Returns the item. */
export function toggle(lists, kind, id, today) {
  const item = (lists[kind] || []).find(x => x.id === id);
  if (!item) return null;
  item.done = !item.done;
  item.doneDay = item.done ? today : undefined;
  return item;
}
export function remove(lists, kind, id) { lists[kind] = (lists[kind] || []).filter(x => x.id !== id); }
/** Shopping: clear the ticked ones. */
export function clearDone(lists, kind) { lists[kind] = lists[kind].filter(x => !x.done); }

/* Dinners are stored by date, so a week view is just 7 dates. */
export function setDinner(lists, iso, text) {
  const t = clean(text, 60);
  if (t) lists.dinners[iso] = t; else delete lists.dinners[iso];
}
export const dinnerOn = (lists, iso) => lists.dinners[iso] || '';
/** Old dinners (over 3 weeks ago) are tidied away. */
export function tidy(lists, today) {
  const cut = addDays(today, -21);
  for (const k of Object.keys(lists.dinners)) if (k < cut) delete lists.dinners[k];
  lists.tomorrow = lists.tomorrow.filter(i => i.day >= addDays(today, -7));
  lists.shopping = lists.shopping.slice(-200);
}
