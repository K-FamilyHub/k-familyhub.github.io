import * as F from './feed.mjs';
import * as L from './lists.mjs';
import * as P from './photos.mjs';
import * as IN from './inbox.mjs';

const ls = localStorage, $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let tt; const toast = m => { const t = $('toast'); t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => t.hidden = true, 2600); };

/* ---------- Brisbane dates ---------- */
const TZ = 'Australia/Brisbane', DAY = 864e5;
const D = (y, m, d) => new Date(Date.UTC(y, m, d, 12)), iso = d => d.toISOString().slice(0, 10), add = (d, n) => new Date(d.getTime() + n * DAY);
const fromIso = s => { const [y, m, d] = s.split('-').map(Number); return D(y, m - 1, d); };
const MN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], WDL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const wdi = d => (d.getUTCDay() + 6) % 7, monday = d => add(d, -wdi(d));
function todayD() { const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date()).split('-').map(Number); return D(y, m - 1, d); }
const todayISO = () => iso(todayD());
const nowMins = () => { const p = new Intl.DateTimeFormat('en-AU', { timeZone: TZ, hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date()); return +p.find(x => x.type === 'hour').value * 60 + +p.find(x => x.type === 'minute').value; };
const to12 = t => { if (!t) return 'All day'; const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''}${h < 12 ? 'am' : 'pm'}`; };
const clockText = () => new Intl.DateTimeFormat('en-AU', { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date()).replace(' ', '').toLowerCase();
const shortDate = s => { const d = fromIso(s); return `${WD[wdi(d)]} ${d.getUTCDate()} ${MN[d.getUTCMonth()].slice(0, 3)}`; };

/* ---------- people & colours ---------- */
const cal = () => F.calendar(ls);
const people = () => cal().family.people;
const col = c => `var(--${c})`, colS = c => `var(--${c}-s)`;
const person = name => people().find(p => p.name === name);
const evPerson = e => F.personFor(e.calendar, cal().family);
const avatar = p => `<span class="av" style="background:${col(p.colour)}" aria-hidden="true">${esc(p.name[0])}</span>`;

const UI = { tab: 'home', who: 'all', view: 'week', at: null };
const matchesWho = e => UI.who === 'all' || evPerson(e)?.name === UI.who;
const itemWho = i => UI.who === 'all' || !i.who || i.who === UI.who || i.who === 'Everyone';
function eventsOn(k) {
  return (cal().events || []).filter(e => e.date === k && matchesWho(e))
    .sort((a, b) => (a.start ? 1 : 0) - (b.start ? 1 : 0) || String(a.start || '').localeCompare(String(b.start || '')));
}

/* ---------- side bar ---------- */
const ICON = {
  home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  lists: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
  meals: '<path d="M4 3v8a3 3 0 0 0 6 0V3M7 3v18M17 21V3c-2 1-3 4-3 7h3"/>',
  quests: '<path d="M12 2l3 6 6 .9-4.5 4.3 1 6.3L12 16.6 6.5 19.5l1-6.3L3 8.9 9 8z"/>',
  photos: '<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 8"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'
};
const svg = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;
const TABS = [['home', 'Home'], ['cal', 'Calendar'], ['lists', 'Lists'], ['meals', 'Meals'], ['quests', 'Quests'], ['photos', 'Photos']];
function sideHtml() {
  return `<div class="logo" aria-hidden="true"><span>FH</span></div>` +
    TABS.map(([k, n]) => `<button data-tab="${k}"${UI.tab === k ? ' aria-current="page"' : ''}>${svg(k)}${n}</button>`).join('') +
    `<div class="grow"></div><button data-act="lock">${svg('lock')}Grown-ups</button>`;
}

/* ---------- header ---------- */
const WX_KEY = 'fh_wx_v1';
const WX = { 0: ['☀️', 'Sunny'], 1: ['🌤️', 'Mostly sunny'], 2: ['⛅', 'Partly cloudy'], 3: ['☁️', 'Cloudy'], 45: ['🌫️', 'Foggy'], 48: ['🌫️', 'Foggy'], 51: ['🌦️', 'Drizzle'], 53: ['🌦️', 'Drizzle'], 55: ['🌦️', 'Drizzle'], 61: ['🌧️', 'Rain'], 63: ['🌧️', 'Rain'], 65: ['🌧️', 'Heavy rain'], 80: ['🌦️', 'Showers'], 81: ['🌧️', 'Showers'], 82: ['⛈️', 'Heavy showers'], 95: ['⛈️', 'Storms'], 96: ['⛈️', 'Storms'], 99: ['⛈️', 'Storms'] };
function wxHtml() {
  let w; try { w = JSON.parse(ls.getItem(WX_KEY)); } catch {}
  if (!w || w.day !== todayISO()) return '';
  const [ic, word] = WX[w.code] || ['🌡️', ''];
  return `<div class="pill"><span class="wx" aria-hidden="true">${ic}</span><div><b>${Math.round(w.temp)}°</b><br>${esc(word)} · top ${Math.round(w.max)}°${w.rain >= 40 ? ` · ${w.rain}% rain` : ''}</div></div>`;
}
async function refreshWeather() {
  const w = cal().family.weather; if (!w) return;
  try {
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${w.lat}&longitude=${w.lon}&current=temperature_2m,weather_code&daily=temperature_2m_max,precipitation_probability_max&timezone=Australia%2FBrisbane&forecast_days=1`;
    const r = await fetch(u, { cache: 'no-store', referrerPolicy: 'no-referrer' }); if (!r.ok) return;
    const j = await r.json();
    ls.setItem(WX_KEY, JSON.stringify({ day: todayISO(), temp: j.current.temperature_2m, code: j.current.weather_code, max: j.daily.temperature_2m_max[0], rain: j.daily.precipitation_probability_max[0] }));
    if (UI.tab === 'home') render();
  } catch {}
}
function header() {
  const t = todayD(), st = F.state(ls), cls = st.error ? (st.error === 'offline' ? 'warn' : 'bad') : '';
  return `<header class="head"><div class="when"><div><small id="hdDay" data-iso="${iso(t)}">${WDL[wdi(t)]}</small><h1>${t.getUTCDate()} ${MN[t.getUTCMonth()]}</h1></div><p class="clock" id="clock">${clockText()}</p></div>
    <div class="pills">${wxHtml()}<div class="pill"><span class="dot ${cls}"></span><span id="status">${esc(F.statusText(st))}</span></div></div></header>
    ${people().length ? `<div class="who" role="group" aria-label="Show whose things"><button class="all" aria-pressed="${UI.who === 'all'}" data-who="all">Everyone</button>${people().map(p => `<button aria-pressed="${UI.who === p.name}" data-who="${esc(p.name)}" style="background:${colS(p.colour)}">${avatar(p)}${esc(p.name)}</button>`).join('')}</div>` : ''}`;
}

/* ---------- pieces ---------- */
function evRow(e) {
  const p = evPerson(e), c = p ? p.colour : 'busy';
  const sub = [e.busy ? '' : p ? p.name : e.calendar, e.end && e.start ? 'until ' + to12(e.end) : '', e.location].filter(Boolean).join(' · ');
  return `<div class="ev${e.busy ? ' busy' : ''}${e.free ? ' free' : ''}"><span class="t">${esc(to12(e.start))}</span><span class="bar" style="background:${e.busy ? 'var(--busy)' : col(c)}"></span><div><b>${esc(e.busy ? (p ? p.name + ' · ' : '') + e.title : e.title)}</b><span class="s">${esc(sub)}</span></div></div>`;
}
const chip = e => { const p = evPerson(e), c = p ? p.colour : 'teal';
  return `<div class="chip${e.busy ? ' busy' : ''}${e.free ? ' free' : ''}" style="border-color:${e.busy ? 'var(--busy)' : col(c)};background:${e.busy ? 'var(--bg)' : colS(c)}">${e.start ? `<small>${esc(to12(e.start))}</small>` : ''}${esc(e.busy ? (p ? p.name + ' ' : '') + e.title.toLowerCase() : e.title)}</div>`; };
const lists = () => L.load(ls);
function tickRow(kind, i, extra = '') {
  return `<button class="tick" aria-pressed="${!!i.done}" data-tick="${kind}:${esc(i.id)}"><i>${i.done ? '✓' : ''}</i><span class="tx">${esc(i.text)}</span>${extra}${i.who ? `<small>${esc(i.who)}</small>` : ''}</button>`;
}
function tomorrowCard(limit) {
  const items = L.tomorrowFor(lists(), todayISO()).filter(itemWho), list = limit ? items.slice(0, limit) : items;
  return `<div class="card"><h2>Ready for tomorrow <button class="addbtn" data-act="add:tomorrow">+ Add</button></h2>
    ${list.map(i => tickRow('tomorrow', i, i.day <= todayISO() && !i.done ? '<small class="due late">from before</small>' : '')).join('') || '<p class="empty">Nothing yet. Add things like "take meat out of the freezer".</p>'}
    ${limit && items.length > limit ? `<button class="lnk" data-tab="lists">+${items.length - limit} more ›</button>` : ''}</div>`;
}
function remindersCard(limit) {
  const today = todayISO(), items = L.remindersFor(lists(), today).filter(itemWho), list = limit ? items.slice(0, limit) : items;
  const due = r => r.due ? `<small class="due${r.due < today && !r.done ? ' late' : ''}">${r.due === today ? 'today' : r.due < today ? 'late · ' + shortDate(r.due) : shortDate(r.due)}</small>` : '';
  return `<div class="card"><h2>Reminders <button class="addbtn" data-act="add:reminders">+ Add</button></h2>
    ${list.map(r => tickRow('reminders', r, due(r))).join('') || '<p class="empty">No reminders.</p>'}
    ${limit && items.length > limit ? `<button class="lnk" data-tab="lists">+${items.length - limit} more ›</button>` : ''}</div>`;
}
function shoppingCard(limit) {
  const all = lists().shopping, open = all.filter(s => !s.done), list = limit ? open.slice(0, limit) : all;
  return `<div class="card"><h2>Shopping <button class="addbtn" data-act="add:shopping">+ Add</button></h2>
    ${list.map(s => tickRow('shopping', s)).join('') || '<p class="empty">The list is empty.</p>'}
    ${limit && open.length > limit ? `<button class="lnk" data-tab="lists">+${open.length - limit} more on the list ›</button>` : ''}
    ${!limit && all.some(s => s.done) ? '<button class="btn soft" data-act="clear:shopping">Clear ticked items</button>' : ''}</div>`;
}
function notesCard() {
  const n = lists().notes, tints = ['yellow', 'purple', 'green', 'orange', 'blue', 'pink'];
  return `<div class="card"><h2>Notice board <button class="addbtn" data-act="add:notes">+ Note</button></h2>
    <div class="notes">${n.map((x, k) => `<div class="sticky" style="background:${colS(tints[k % tints.length])}"><span>${esc(x.text)}</span><button data-del="notes:${esc(x.id)}">✕ Done</button></div>`).join('') || '<p class="empty">No notes pinned.</p>'}</div></div>`;
}
function sleepsHtml() {
  const t = todayD(), y = t.getUTCFullYear();
  let xmas = D(y, 11, 25); if (t > xmas) xmas = D(y + 1, 11, 25);
  const n = Math.round((xmas - t) / DAY), cards = [];
  cards.push(n === 0 ? `<div style="background:var(--yellow-s)"><p>🎄 Christmas</p><b>Today!</b></div>` : `<div style="background:var(--yellow-s)"><p>🎄 Christmas</p><b>${n} <small>sleep${n === 1 ? '' : 's'}</small></b></div>`);
  const bday = (cal().events || []).find(e => e.date >= iso(t) && !e.busy && (/birthday/i.test(e.calendar) || /birthday/i.test(e.title)));
  if (bday) { const k = Math.round((fromIso(bday.date) - t) / DAY); cards.push(`<div style="background:var(--purple-s)"><p>🎂 Next birthday</p><b class="nm">${esc(bday.title)}</b><p>${k === 0 ? 'Today!' : k === 1 ? 'Tomorrow' : `${k} sleeps · ${shortDate(bday.date)}`}</p></div>`); }
  else {
    const hol = F.SCHOOL_HOLIDAYS.find(([a, b]) => b >= iso(t));
    if (hol) { const inHol = iso(t) >= hol[0], k = Math.round((fromIso(inHol ? iso(add(fromIso(hol[1]), 1)) : hol[0]) - t) / DAY); cards.push(`<div style="background:var(--green-s)"><p>${inHol ? '🎒 Back to school' : '🏖️ School holidays'}</p><b>${k} <small>sleeps</small></b></div>`); }
  }
  return `<div class="sleeps">${cards.join('')}</div>`;
}
function kidsCard(full) {
  const kids = F.quests(ls, todayISO()), st = F.state(ls);
  if (!kids) return `<div class="card"><h2>QuestWorld today</h2><p class="empty">${st.quests === 'not shared' ? 'Quests aren\'t shared with this iPad yet. A grown-up can add questworld-sync to the iPad key.' : 'Loading quests…'}</p></div>`;
  const shown = kids.filter(k => UI.who === 'all' || k.name === UI.who);
  return shown.map(k => {
    const p = person(k.name) || { colour: 'teal', name: k.name }, total = k.quests.length, pct = total ? Math.round(k.done / total * 100) : 0;
    const next = k.quests.find(q => q.status === 'Available');
    return `<div class="card kid"><div class="top">${avatar(p)}<p>${esc(k.name)}</p><b>${k.done} of ${total}</b></div>
      <div class="prog" style="background:${colS(p.colour)}"><div style="width:${pct}%;background-color:${col(p.colour)}"></div></div>
      <p class="nx">${total && k.done === total ? '🎉 All done today!' : next ? `Next: <b>${esc(next.icon)} ${esc(next.title)}</b>${next.time ? ' · by ' + esc(to12(next.time)) : ''}` : 'No quests today.'}</p>
      <p class="nx"><span class="coin" aria-hidden="true"></span>${k.coins} coins${k.waiting ? ` · ⏳ ${k.waiting} waiting for a grown-up` : ''}</p>
      ${screenLine(k)}
      ${full ? `<div class="qchips">${k.quests.map(q => `<span class="qchip ${q.status === 'Completed' ? 'done' : q.status === 'PendingApproval' ? 'wait' : ''}">${q.status === 'Completed' ? '✅' : q.status === 'PendingApproval' ? '⏳' : esc(q.icon)} ${esc(q.title)}</span>`).join('')}</div>` : ''}</div>`;
  }).join('') + `<a class="btn go" href="${F.QW_APP}" target="_blank" rel="noopener">🐉 Open QuestWorld</a>`;
}
const mins = m => m >= 60 ? `${Math.floor(m / 60)} hr${m % 60 ? ' ' + (m % 60) + ' min' : ''}` : `${m} min`;
function screenLine(k) {
  const p = new Intl.DateTimeFormat('en-AU', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
  const now = `${p.find(x => x.type === 'hour').value}:${p.find(x => x.type === 'minute').value}`;
  const used = F.screenMinutes(k.screen, now), lim = k.screenLimit, on = (k.screen || []).find(x => !x.stop);
  const over = lim > 0 && used > lim;
  return `<p class="nx" style="${over ? 'color:var(--red);font-weight:800' : ''}">📺 ${mins(used)}${lim > 0 ? ' of ' + mins(lim) : ''} screen time${on ? ` · <b>on now since ${esc(to12(on.start))}</b>` : ''}${over ? ' · over' : ''}</p>`;
}
function dinnerCard() {
  const d = L.dinnerOn(lists(), todayISO());
  return `<button class="dinner" data-tab="meals" style="border:0;text-align:left;width:100%"><h2>Dinner tonight</h2><b>${d ? esc(d) : 'Not planned yet'}</b>${d ? '' : '<p>Tap to plan the week</p>'}</button>`;
}

/* ---------- screens ---------- */
function homeHtml() {
  const t = iso(todayD()), ev = eventsOn(t);
  const tm = eventsOn(iso(add(todayD(), 1)));
  return `<div class="grid">
    <section class="col"><div class="card"><h2>Today <button class="lnk" data-tab="cal">Week ›</button></h2>${ev.map(evRow).join('') || '<p class="empty">Nothing on the calendar today.</p>'}</div>
      ${tomorrowCard(5)}${sleepsHtml()}</section>
    <section class="col">${kidsCard(false)}${tm.length ? `<div class="card"><h2>Tomorrow</h2>${tm.slice(0, 4).map(evRow).join('')}</div>` : ''}${remindersCard(4)}</section>
    <section class="col">${dinnerCard()}${shoppingCard(5)}${notesCard()}</section></div>`;
}
function calLabel() {
  const a = UI.at;
  if (UI.view === 'week') { const m = monday(a), e = add(m, 6); return `${m.getUTCDate()} ${MN[m.getUTCMonth()].slice(0, 3)} – ${e.getUTCDate()} ${MN[e.getUTCMonth()].slice(0, 3)}`; }
  if (UI.view === 'agenda') return 'Next 4 weeks';
  return `${MN[a.getUTCMonth()]} ${a.getUTCFullYear()}`;
}
function calHtml() {
  const t = todayD(); UI.at = UI.at || t;
  let h = `<div class="calbar"><div class="calnav"><button class="arr" data-cal="prev" aria-label="Back">‹</button><span class="lbl">${calLabel()}</span><button class="arr" data-cal="next" aria-label="Forward">›</button><button class="addbtn" data-cal="today">Today</button></div>
    <div class="seg" role="group" aria-label="Calendar view">${[['week', 'Week'], ['month', 'Month'], ['agenda', 'List']].map(([v, n]) => `<button aria-pressed="${UI.view === v}" data-cal="v:${v}">${n}</button>`).join('')}</div></div>`;
  if (UI.view === 'week') {
    const m = monday(UI.at);
    h += '<div class="week">' + [...Array(7)].map((_, i) => { const d = add(m, i), e = eventsOn(iso(d)), today = iso(d) === iso(t);
      return `<div class="day${today ? ' today' : ''}"><p class="dh">${WD[i]} ${d.getUTCDate()}<span>${today ? 'Today' : ''}</span></p>${e.map(chip).join('') || '<p class="empty">Free</p>'}${L.dinnerOn(lists(), iso(d)) ? `<p class="empty">🍽️ ${esc(L.dinnerOn(lists(), iso(d)))}</p>` : ''}</div>`; }).join('') + '</div>';
  } else if (UI.view === 'month') {
    const y = UI.at.getUTCFullYear(), mo = UI.at.getUTCMonth(), first = D(y, mo, 1), start = monday(first), last = D(y, mo + 1, 0), cells = Math.ceil((wdi(first) + last.getUTCDate()) / 7) * 7;
    h += '<div class="month">' + WD.map(w => `<span class="wdh">${w}</span>`).join('');
    for (let i = 0; i < cells; i++) { const d = add(start, i), e = eventsOn(iso(d));
      h += `<button class="mc${d.getUTCMonth() !== mo ? ' out' : ''}${iso(d) === iso(t) ? ' today' : ''}" data-cal="d:${iso(d)}" aria-label="${d.getUTCDate()} ${MN[d.getUTCMonth()]}: ${e.length} things"><span class="n">${d.getUTCDate()}</span>${e.slice(0, 3).map(chip).join('')}${e.length > 3 ? `<span class="more">+${e.length - 3} more</span>` : ''}</button>`; }
    h += '</div>';
  } else {
    let any = '';
    for (let i = 0; i < 28; i++) { const d = add(t, i), e = eventsOn(iso(d)); if (e.length) any += `<div class="card"><h3>${i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : WDL[wdi(d)] + ' ' + d.getUTCDate() + ' ' + MN[d.getUTCMonth()]}</h3>${e.map(evRow).join('')}</div>`; }
    h += `<div class="agenda">${any || '<p class="empty">Nothing in the next 4 weeks.</p>'}</div>`;
  }
  return h + `<p class="hint">New events: add them in Apple Calendar on any phone. The iPad picks them up within the hour. <a href="calshow://">Open Apple Calendar</a></p>`;
}
function calGo(a) {
  const d = UI.at || todayD();
  if (a === 'today') UI.at = todayD();
  else if (a === 'prev' || a === 'next') { const f = a === 'next' ? 1 : -1; UI.at = UI.view === 'month' ? D(d.getUTCFullYear(), d.getUTCMonth() + f, 1) : add(d, 7 * f); }
  else if (a.startsWith('v:')) UI.view = a.slice(2);
  else if (a.startsWith('d:')) { UI.at = fromIso(a.slice(2)); UI.view = 'week'; }
  render();
}
const listsHtml = () => `<div class="grid"><section class="col">${tomorrowCard(0)}${remindersCard(0)}</section><section class="col">${shoppingCard(0)}</section><section class="col">${notesCard()}</section></div>`;
function mealsHtml() {
  const m = monday(todayD()), weeks = [m, add(m, 7)];
  return `<div class="grid" style="grid-template-columns:1fr 1fr">${weeks.map((w, k) => `<div class="card"><h2>${k ? 'Next week' : 'This week'}'s dinners</h2>
    ${[...Array(7)].map((_, i) => { const d = add(w, i), v = L.dinnerOn(lists(), iso(d)); return `<button class="tick" data-dinner="${iso(d)}"><i style="background:${iso(d) === todayISO() ? 'var(--accent)' : 'transparent'};border-color:${iso(d) === todayISO() ? 'var(--accent)' : 'var(--busy)'}">${iso(d) === todayISO() ? '★' : ''}</i><span class="tx"><b>${WD[i]} ${d.getUTCDate()}</b> · ${v ? esc(v) : '<span style="color:var(--faint)">tap to add</span>'}</span></button>`; }).join('')}</div>`).join('')}</div>`;
}
const questsHtml = () => `<div class="grid" style="grid-template-columns:1fr 1fr"><section class="col">${kidsCard(true)}</section></div>`;
async function photosHtml() {
  const n = await P.count().catch(() => 0);
  return `<div class="card setup" style="margin:0"><h2>Photo screensaver</h2>
    <p>${n ? `${n} photo${n === 1 ? '' : 's'} on this iPad.` : 'No photos yet: the screensaver shows a big clock instead.'} The screensaver starts by itself when nobody has touched the iPad for a while. Photos stay on this iPad only.</p>
    <div class="btns"><button class="btn go" data-act="idle-now">▶ Start the screensaver</button></div>
    <p class="hint">A grown-up can add or remove photos in 🔒 Grown-ups.</p></div>`;
}

let rendering = 0;
async function render() {
  const my = ++rendering;
  if (!F.on(ls)) { $('side').hidden = true; $('app').innerHTML = setupHtml(); return; }
  $('side').hidden = false; $('side').innerHTML = sideHtml();
  const body = UI.tab === 'cal' ? calHtml() : UI.tab === 'lists' ? listsHtml() : UI.tab === 'meals' ? mealsHtml() : UI.tab === 'quests' ? questsHtml() : UI.tab === 'photos' ? await photosHtml() : homeHtml();
  if (my !== rendering) return;
  $('app').innerHTML = header() + body;
}

/* ---------- sheets ---------- */
function openSheet(html) { $('sheet').innerHTML = `<div class="sheet-bg" data-act="close-bg"><div class="sheet" role="dialog" aria-modal="true">${html}</div></div>`; const f = $('sheet').querySelector('input,textarea'); if (f) f.focus(); }
const closeSheet = () => { $('sheet').innerHTML = ''; };
const whoPicker = () => `<div class="pickwho" role="group" aria-label="Who is it for">${['Everyone', ...people().map(p => p.name)].map((n, i) => `<button type="button" data-pick="${esc(n)}" aria-pressed="${i === 0}">${esc(n)}</button>`).join('')}</div>`;
const pickedWho = () => { const b = $('sheet').querySelector('[data-pick][aria-pressed="true"]'); return b && b.dataset.pick !== 'Everyone' ? b.dataset.pick : ''; };
const ADD = {
  tomorrow: ['Ready for tomorrow', 'e.g. Take mince out of the freezer', true, false],
  reminders: ['Reminder', 'e.g. RSVP to the party', true, true],
  shopping: ['Shopping', 'e.g. Milk', false, false],
  notes: ['Note for the board', 'e.g. Bin night tonight', false, false]
};
function addSheet(kind) {
  const [title, ph, who, due] = ADD[kind];
  openSheet(`<h2>＋ ${title}</h2><input class="field" id="aText" placeholder="${ph}" maxlength="${kind === 'notes' ? 200 : 120}" enterkeyhint="done">
    ${due ? `<label for="aDue">When (optional)</label><input class="field" id="aDue" type="date" min="${todayISO()}">` : ''}${who ? `<label>For</label>${whoPicker()}` : ''}
    <div class="btns"><button class="btn soft" data-act="close">Cancel</button><button class="btn go" data-act="save:${kind}">Add</button></div>`);
}
function saveAdd(kind) {
  const l = lists(), text = $('aText').value, today = todayISO();
  const ok = kind === 'tomorrow' ? L.addTomorrow(l, text, pickedWho(), today) : kind === 'reminders' ? L.addReminder(l, text, $('aDue')?.value, pickedWho()) : kind === 'shopping' ? L.addShopping(l, text) : L.addNote(l, text);
  if (!ok) return toast('Type something first');
  L.save(ls, l); closeSheet(); toast('Added ✓'); render();
}
function dinnerSheet(day) {
  openSheet(`<h2>🍽️ Dinner · ${shortDate(day)}</h2><input class="field" id="dText" maxlength="60" placeholder="e.g. Taco night" value="${esc(L.dinnerOn(lists(), day))}" enterkeyhint="done">
    <div class="btns"><button class="btn soft" data-act="close">Cancel</button><button class="btn go" data-act="dinner:${day}">Save</button></div>`);
}

/* grown-ups */
function setupHtml() {
  return `<div class="card setup"><div class="logo" aria-hidden="true"><span>FH</span></div><h2 style="font-family:var(--round);font-size:32px;text-transform:none;letter-spacing:0;color:var(--ink)">Family Hub</h2>
    <p>A grown-up sets this up once on this iPad.</p>
    <label for="sTok"><b>iPad key</b></label><input class="field" id="sTok" type="password" autocomplete="off" spellcheck="false" placeholder="github_pat_…">
    <details class="hint"><summary>How to make the key</summary><ol><li>github.com → Settings → Developer settings → Fine-grained tokens → Generate new token.</li><li>Name: "Kitchen iPad". Repository access: <b>Only select repositories → family-hub-data and questworld-sync</b>.</li><li>Permissions: Contents → <b>Read-only</b>. Nothing else.</li><li>Paste it here. It stays on this iPad. Delete it on GitHub any time to cut this iPad off.</li></ol></details>
    <label for="sCode"><b>Grown-up code</b> (6–12 numbers, opens settings)</label><input class="field" id="sCode" type="password" inputmode="numeric" autocomplete="off">
    <p class="err" id="sErr"></p><button class="btn go" data-act="connect">Start the Family Hub</button></div>`;
}
function lockSheet() {
  openSheet(`<h2>🔒 Grown-ups only</h2><label for="lCode">Grown-up code</label><input class="field" id="lCode" type="password" inputmode="numeric" autocomplete="off"><p class="err" id="lErr"></p>
    <div class="btns"><button class="btn soft" data-act="close">Cancel</button><button class="btn go" data-act="unlock">Open settings</button></div>`);
}
const IDLE_KEY = 'fh_idle_min_v1', idleMin = () => { const v = +ls.getItem(IDLE_KEY); return Number.isFinite(v) && ls.getItem(IDLE_KEY) != null ? v : 5; };
async function settingsSheet() {
  const n = await P.count().catch(() => 0), st = F.state(ls);
  openSheet(`<h2>Settings</h2>
    <p class="hint">${esc(F.statusText(st))}${st.quests ? ' · quests: ' + esc(st.quests) : ''} · phone inbox: ${esc(ls.getItem(INBOX_STATE) === 'ok' ? 'connected' : ls.getItem(INBOX_STATE) || 'not checked yet')}</p>
    <div class="btns"><button class="btn soft" data-act="refresh">↻ Update now</button></div>
    <label>📷 Screensaver photos (${n} of ${P.LIMIT})</label>
    <input class="field" id="pFiles" type="file" accept="image/*" multiple>
    <div class="btns"><button class="btn go" data-act="photos-add">Add photos</button>${n ? '<button class="btn warn" data-act="photos-clear">Remove all photos</button>' : ''}</div>
    <label for="iMin">Screensaver after</label><select class="field" id="iMin">${[[0, 'Never'], [2, '2 minutes'], [5, '5 minutes'], [10, '10 minutes'], [20, '20 minutes']].map(([v, t]) => `<option value="${v}"${idleMin() === v ? ' selected' : ''}>${t}</option>`).join('')}</select>
    <label for="nTok">Swap the iPad key</label><input class="field" id="nTok" type="password" autocomplete="off" spellcheck="false" placeholder="github_pat_…">
    <div class="btns"><button class="btn soft" data-act="swap-key">Save new key</button></div>
    <button class="btn warn" data-act="forget">Lock this iPad (removes the key, calendar and code)</button>
    <button class="btn go" data-act="close">Done</button>`);
}

/* ---------- screensaver ---------- */
let lastTouch = Date.now(), idleTimer = null, slide = 0, urls = [];
function nextEventText() {
  const t = todayISO(), m = nowMins();
  const e = (cal().events || []).filter(x => !x.busy && (x.date > t || (x.date === t && x.start && +x.start.slice(0, 2) * 60 + +x.start.slice(3) >= m))).sort((a, b) => a.date.localeCompare(b.date) || String(a.start || '').localeCompare(String(b.start || '')))[0];
  return e ? `Next: ${e.title} · ${e.date === t ? to12(e.start) : shortDate(e.date) + (e.start ? ' ' + to12(e.start) : '')}` : '';
}
async function showIdle() {
  const el = $('idle'); if (!el.hidden) return;
  const photos = await P.list().catch(() => []);
  urls.forEach(u => URL.revokeObjectURL(u)); urls = photos.sort(() => Math.random() - .5).slice(0, 30).map(p => URL.createObjectURL(p.blob));
  el.className = 'idle' + (urls.length ? '' : ' plain') + (document.documentElement.dataset.theme === 'night' ? ' dim' : '');
  el.innerHTML = urls.map((u, i) => `<img src="${u}" alt=""${i === 0 ? ' class="on"' : ''}>`).join('') + `<div class="over"><div><p class="big" id="iClock">${clockText()}</p><p class="sub">${WDL[wdi(todayD())]} ${todayD().getUTCDate()} ${MN[todayD().getUTCMonth()]}</p></div><p class="next">${esc(nextEventText())}</p></div>`;
  el.hidden = false; slide = 0; closeSheet();
  clearInterval(idleTimer);
  idleTimer = setInterval(() => {
    const c = $('iClock'); if (c) c.textContent = clockText();
    const imgs = el.querySelectorAll('img'); if (imgs.length > 1) { imgs[slide].classList.remove('on'); slide = (slide + 1) % imgs.length; imgs[slide].classList.add('on'); }
  }, 12000);
}
function wake() { const el = $('idle'); if (el.hidden) return; el.hidden = true; el.innerHTML = ''; clearInterval(idleTimer); urls.forEach(u => URL.revokeObjectURL(u)); urls = []; UI.tab = 'home'; render(); }
['pointerdown', 'keydown'].forEach(t => document.addEventListener(t, () => { lastTouch = Date.now(); }, { capture: true }));
$('idle').addEventListener('click', wake);

/* ---------- clicks ---------- */
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-tab],[data-who],[data-cal],[data-tick],[data-del],[data-dinner],[data-pick],[data-act]'); if (!t) return;
  if (t.dataset.tab) { UI.tab = t.dataset.tab; render(); window.scrollTo(0, 0); return; }
  if (t.dataset.who) { UI.who = t.dataset.who; render(); return; }
  if (t.dataset.cal) { calGo(t.dataset.cal); return; }
  if (t.dataset.pick) { t.parentElement.querySelectorAll('[data-pick]').forEach(b => b.setAttribute('aria-pressed', b === t)); return; }
  if (t.dataset.tick) { const [k, id] = t.dataset.tick.split(':'), l = lists(), it = L.toggle(l, k, id, todayISO()); L.save(ls, l); if (it?.done) toast(k === 'shopping' ? `Got it: ${it.text} ✓` : 'Done ✓'); render(); return; }
  if (t.dataset.del) { const [k, id] = t.dataset.del.split(':'), l = lists(); L.remove(l, k, id); L.save(ls, l); render(); return; }
  if (t.dataset.dinner) { dinnerSheet(t.dataset.dinner); return; }
  const a = t.dataset.act;
  if (a === 'close' || (a === 'close-bg' && e.target === t)) closeSheet();
  else if (a.startsWith('add:')) addSheet(a.slice(4));
  else if (a.startsWith('save:')) saveAdd(a.slice(5));
  else if (a.startsWith('clear:')) { const l = lists(); L.clearDone(l, a.slice(6)); L.save(ls, l); render(); }
  else if (a.startsWith('dinner:')) { const l = lists(); L.setDinner(l, a.slice(7), $('dText').value); L.save(ls, l); closeSheet(); toast('Saved ✓'); render(); }
  else if (a === 'idle-now') showIdle();
  else if (a === 'lock') lockSheet();
  else if (a === 'unlock') { if (await F.checkGrownupCode(ls, $('lCode').value)) settingsSheet(); else $('lErr').textContent = "That's not the grown-up code."; }
  else if (a === 'connect') {
    const err = $('sErr'); err.textContent = 'Checking…';
    if (!F.saveToken(ls, $('sTok').value)) { err.textContent = "That doesn't look like a GitHub key."; return; }
    if (!(await F.setGrownupCode(ls, $('sCode').value))) { F.forget(ls); err.textContent = 'The grown-up code needs 6 to 12 numbers.'; return; }
    const s = await F.refresh({ ls, fetchFn: (...x) => fetch(...x), today: todayISO() });
    if (s.error === 'key' || s.error === 'off') { F.forget(ls); err.textContent = "GitHub didn't accept that key. Check it can read family-hub-data."; return; }
    render(); refreshWeather(); toast('The Family Hub is ready ✓');
  }
  else if (a === 'refresh') { closeSheet(); await refreshAll(); toast(F.statusText(F.state(ls))); }
  else if (a === 'swap-key') { if (F.saveToken(ls, $('nTok').value)) { closeSheet(); await refreshAll(); toast('New key saved ✓'); } else toast("That doesn't look like a key."); }
  else if (a === 'forget') { F.forget(ls); ls.removeItem(WX_KEY); ls.removeItem(INBOX_STATE); closeSheet(); render(); }
  else if (a === 'photos-add') { const f = $('pFiles').files; if (!f.length) return toast('Choose some photos first'); toast('Adding photos…'); const r = await P.add([...f]); toast(`${r.added} added${r.full ? ' · photo limit reached' : ''} ✓`); settingsSheet(); }
  else if (a === 'photos-clear') { await P.removeAll(); toast('Photos removed'); settingsSheet(); }
});
document.addEventListener('change', e => { if (e.target.id === 'iMin') { ls.setItem(IDLE_KEY, e.target.value); toast('Saved ✓'); } });
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !$('sheet').innerHTML) return;
  const go = $('sheet').querySelector('.btn.go[data-act^="save:"],.btn.go[data-act^="dinner:"],.btn.go[data-act="unlock"]'); if (go) { e.preventDefault(); go.click(); }
});

/* ---------- timers ---------- */
const INBOX_STATE = 'fh_inbox_state_v1';
/** Copy anything new from the phone inbox into this iPad's lists. */
async function importInbox() {
  const token = ls.getItem(F.TOKEN_KEY); if (!token) return;
  const r = await IN.fetchNew({ ls, token, fetchFn: (...x) => fetch(...x) });
  ls.setItem(INBOX_STATE, r.status);
  if (!r.items.length) return;
  const l = lists(), names = people().map(p => p.name);
  const whoOf = w => names.find(n => n.toLowerCase() === String(w || '').toLowerCase()) || '';
  const dayOf = at => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(at)); } catch { return todayISO(); } };
  for (const i of r.items) {
    if (i.kind === 'shopping') L.addShopping(l, i.text);
    else if (i.kind === 'reminders') L.addReminder(l, i.text, i.due, whoOf(i.who));
    else if (i.kind === 'tomorrow') L.addTomorrow(l, i.text, whoOf(i.who), dayOf(i.at));
    else if (i.kind === 'notes') L.addNote(l, i.text);
  }
  L.save(ls, l); IN.markSeen(ls, r.items.map(i => i.id));
  toast(`📱 ${r.items.length} new from your phone`);
}
async function refreshAll() { if (!F.on(ls)) return; await F.refresh({ ls, fetchFn: (...x) => fetch(...x), today: todayISO() }); await importInbox(); render(); }
function tick() {
  const m = nowMins(), night = m < 360 || m >= 1110;
  document.documentElement.dataset.theme = night ? 'night' : 'day';
  document.querySelector('meta[name=theme-color]').content = night ? '#1A2238' : '#FFF7E3';
  const c = $('clock'); if (c) c.textContent = clockText();
  const hd = $('hdDay'); if (hd && hd.dataset.iso !== todayISO()) { const l = lists(); L.tidy(l, todayISO()); L.save(ls, l); render(); }
  const mins = idleMin();
  if (F.on(ls) && mins > 0 && Date.now() - lastTouch > mins * 60000 && $('idle').hidden && !$('sheet').innerHTML) showIdle();
}
render(); tick();
setInterval(tick, 15000);
if (F.on(ls)) { refreshAll(); refreshWeather(); }
setInterval(refreshAll, 2 * 60000);
setInterval(refreshWeather, 30 * 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshAll(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
