// "Add to Family Hub" for a grown-up's phone. Uses the phone's own key, which can only
// write to the private family-hub-inbox repo. The kitchen iPad picks items up within 2 minutes.
import * as IN from './inbox.mjs';

const ls = localStorage, $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let tt; const toast = m => { const t = $('toast'); t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => t.hidden = true, 2600); };
const KIND = { shopping: ['🛒', 'Shopping', 'e.g. Milk'], reminders: ['⏰', 'Reminder', 'e.g. RSVP to the party'], tomorrow: ['🌙', 'For tomorrow', 'e.g. Take mince out'], notes: ['📌', 'Note', 'e.g. Bin night tonight'] };
let kind = 'shopping', recent = [];
const ERR = { key: "GitHub didn't accept the phone key. Check it can write to family-hub-inbox.", norepo: "Can't find the family-hub-inbox repo, or the key can't see it.", offline: "Couldn't reach GitHub. Check your internet and try again.", busy: 'GitHub was busy. Try again.', empty: 'Type something first.' };

function setupHtml() {
  return `<div class="card"><div class="logo" aria-hidden="true"><span>FH</span></div><h2 style="font-family:var(--round);font-size:28px;text-transform:none;letter-spacing:0;color:var(--ink)">Add to Family Hub</h2>
    <p>Paste this phone's key once. It can only add things to the Family Hub inbox.</p>
    <input class="field" id="key" type="password" autocomplete="off" spellcheck="false" placeholder="github_pat_…">
    <p class="err" id="err"></p><button class="btn go big" id="save">Save</button></div>`;
}
function mainHtml() {
  const [, , ph] = KIND[kind];
  return `<header class="head"><div><small>Family Hub</small><h1 style="font-size:32px">Add something</h1></div></header>
    <div class="kinds" role="group" aria-label="What is it">${Object.entries(KIND).map(([k, [ic, n]]) => `<button data-kind="${k}" aria-pressed="${k === kind}"><span>${ic}</span>${n}</button>`).join('')}</div>
    <div class="card" style="gap:10px">
      <input class="field big" id="text" placeholder="${ph}" maxlength="${kind === 'notes' ? 200 : 120}" enterkeyhint="send" autocomplete="off">
      ${kind === 'reminders' ? '<label for="due"><b>When</b> (optional)</label><input class="field" id="due" type="date">' : ''}
      ${kind === 'reminders' || kind === 'tomorrow' ? '<label for="who"><b>For</b> (optional, type a name)</label><input class="field" id="who" maxlength="30" autocomplete="off">' : ''}
      <button class="btn go big" id="add">Add to the Hub</button>
      <p class="err" id="err"></p>
    </div>
    <div class="recent"><h2 class="hint" style="font-weight:800">Added recently</h2>${recent.slice(-8).reverse().map(i => `<p>${KIND[i.kind][0]} ${esc(i.text)}<small>${esc(when(i.at))}</small></p>`).join('') || '<p class="hint">Nothing yet.</p>'}</div>
    <p class="hint">It shows on the kitchen iPad within about 2 minutes. <button class="lnk" id="forget">Remove this phone's key</button></p>`;
}
const when = at => { try { return new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Brisbane', weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(at)).replace(' ', ' ').toLowerCase(); } catch { return ''; } };

function render() {
  $('app').innerHTML = ls.getItem(IN.PHONE_KEY) ? mainHtml() : setupHtml();
  const t = $('text'); if (t) t.focus();
}
async function loadRecent() {
  const token = ls.getItem(IN.PHONE_KEY); if (!token) return;
  try { recent = (await IN.readInbox(token, (...x) => fetch(...x))).items; render(); } catch {}
}

document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.kind) { kind = b.dataset.kind; render(); return; }
  if (b.id === 'save') {
    const v = $('key').value.trim();
    if (!/^(github_pat_|ghp_)[A-Za-z0-9_]{20,250}$/.test(v)) { $('err').textContent = "That doesn't look like a GitHub key."; return; }
    $('err').textContent = 'Checking…';
    try { await IN.readInbox(v, (...x) => fetch(...x)); } catch (er) { $('err').textContent = er.message === 'key' ? ERR.key : ERR.offline; return; }
    ls.setItem(IN.PHONE_KEY, v); render(); loadRecent(); toast('Saved ✓');
  }
  if (b.id === 'add') {
    const text = $('text').value; if (!text.trim()) { $('err').textContent = ERR.empty; return; }
    b.disabled = true; b.textContent = 'Adding…';
    const r = await IN.addToInbox(ls.getItem(IN.PHONE_KEY), { kind, text, due: $('due')?.value, who: $('who')?.value }, (...x) => fetch(...x));
    if (r.ok) { recent = r.items; render(); toast(`${KIND[kind][0]} Added ✓`); }
    else { b.disabled = false; b.textContent = 'Add to the Hub'; $('err').textContent = ERR[r.error] || ERR.offline; }
  }
  if (b.id === 'forget') { ls.removeItem(IN.PHONE_KEY); recent = []; render(); }
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'text') { e.preventDefault(); $('add')?.click(); } });
render(); loadRecent();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('../sw.js').catch(() => {});
