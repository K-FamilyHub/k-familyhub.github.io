// Phone → Family Hub inbox.
// The phone adds shopping, reminders, "ready for tomorrow" items and notes to ONE file in a
// separate private repo (family-hub-inbox). The phone's key can only touch that repo, so it can
// never change the calendar setup. The kitchen iPad reads the inbox and copies new items into its lists.

export const PHONE_KEY = 'fh_phone_v1';
export const SEEN_KEY = 'fh_inbox_seen_v1';
export const INBOX_URL = 'https://api.github.com/repos/jaimk8365/family-hub-inbox/contents/inbox.json';
export const KINDS = ['shopping', 'reminders', 'tomorrow', 'notes'];
const KEEP_DAYS = 30, KEEP_MAX = 300;

const txt = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** One inbox item, checked. Returns null when it isn't usable. */
export function cleanItem(i) {
  if (!i || !KINDS.includes(i.kind)) return null;
  const text = txt(i.text, i.kind === 'notes' ? 200 : 120);
  if (!text || typeof i.id !== 'string' || !/^[a-z0-9-]{6,40}$/.test(i.id)) return null;
  return { id: i.id, kind: i.kind, text, who: txt(i.who, 30), due: DATE.test(i.due) ? i.due : null, at: typeof i.at === 'string' ? i.at.slice(0, 25) : '' };
}
export function cleanInbox(raw) {
  const items = Array.isArray(raw?.items) ? raw.items : [];
  return items.map(cleanItem).filter(Boolean);
}

/** Drop items older than 30 days and keep at most 300. */
export function prune(items, nowMs = Date.now()) {
  const cut = new Date(nowMs - KEEP_DAYS * 864e5).toISOString();
  return items.filter(i => !i.at || i.at >= cut).slice(-KEEP_MAX);
}

export const newId = () => 'p-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);

/* UTF-8 safe base64 (emoji in shopping items) */
export const toB64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
export const fromB64 = b => new TextDecoder().decode(Uint8Array.from(atob(String(b).replace(/\s/g, '')), c => c.charCodeAt(0)));

const hdr = (token, raw) => ({ Authorization: 'Bearer ' + token, Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' });

/** Phone: read the inbox file (with its sha for saving). */
export async function readInbox(token, fetchFn) {
  const r = await fetchFn(INBOX_URL, { headers: hdr(token, false), cache: 'no-store' });
  if (r.status === 404) return { items: [], sha: null, missing: true };
  if (r.status === 401 || r.status === 403) throw new Error('key');
  if (!r.ok) throw new Error('offline');
  const j = await r.json();
  let raw; try { raw = JSON.parse(fromB64(j.content)); } catch { raw = {}; }
  return { items: cleanInbox(raw), sha: j.sha };
}

/** Phone: add one item. Tries again once if the file changed at the same moment. */
export async function addToInbox(token, item, fetchFn, nowMs = Date.now()) {
  const it = cleanItem({ ...item, id: item.id || newId(), at: new Date(nowMs).toISOString() });
  if (!it) return { error: 'empty' };
  for (let attempt = 0; attempt < 2; attempt++) {
    let cur;
    try { cur = await readInbox(token, fetchFn); } catch (e) { return { error: e.message === 'key' ? 'key' : 'offline' }; }
    const items = prune([...cur.items.filter(x => x.id !== it.id), it], nowMs);
    const body = { message: 'Add from phone', content: toB64(JSON.stringify({ items }, null, 1)) };
    if (cur.sha) body.sha = cur.sha;
    let r;
    try { r = await fetchFn(INBOX_URL, { method: 'PUT', headers: { ...hdr(token, false), 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }
    catch { return { error: 'offline' }; }
    if (r.ok) return { ok: true, item: it, items };
    if (r.status === 401 || r.status === 403) return { error: 'key' };
    if (r.status === 404) return { error: 'norepo' };
    if (r.status !== 409 && r.status !== 422) return { error: 'offline' };
  }
  return { error: 'busy' };
}

/** iPad: new items it hasn't copied yet. 404 = the iPad key can't see the inbox (fine, just skip). */
export async function fetchNew({ ls, token, fetchFn }) {
  let r;
  try { r = await fetchFn(INBOX_URL, { headers: hdr(token, true), cache: 'no-store' }); } catch { return { status: 'offline', items: [] }; }
  if (r.status === 404 || r.status === 403 || r.status === 401) return { status: 'not shared', items: [] };
  if (!r.ok) return { status: 'offline', items: [] };
  let raw; try { raw = await r.json(); } catch { raw = {}; }
  const seen = new Set(JSON.parse(ls.getItem(SEEN_KEY) || '[]'));
  const fresh = cleanInbox(raw).filter(i => !seen.has(i.id));
  return { status: 'ok', items: fresh };
}
export function markSeen(ls, ids) {
  const seen = [...JSON.parse(ls.getItem(SEEN_KEY) || '[]'), ...ids];
  ls.setItem(SEEN_KEY, JSON.stringify(seen.slice(-600)));
}
