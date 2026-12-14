// Screensaver photos, kept on this iPad only (IndexedDB). Never uploaded anywhere.
const DB = 'fh_photos', STORE = 'photos', MAX = 80, EDGE = 1600;

function open() {
  return new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
}
async function tx(mode, fn) {
  const db = await open();
  return new Promise((ok, no) => {
    const t = db.transaction(STORE, mode), s = t.objectStore(STORE), out = fn(s);
    t.oncomplete = () => { db.close(); ok(out && 'result' in out ? out.result : undefined); };
    t.onerror = () => { db.close(); no(t.error); };
  });
}

/** Shrink to 1600px on the long side, JPEG, so 80 photos fit easily. */
async function shrink(file) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, EDGE / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.85));
}

export async function list() { return (await tx('readonly', s => s.getAll())) || []; }
export async function count() { return (await tx('readonly', s => s.count())) || 0; }
export async function add(files) {
  let have = await count(), added = 0;
  for (const f of files) {
    if (have >= MAX) break;
    if (!/^image\//.test(f.type)) continue;
    try { const blob = await shrink(f); await tx('readwrite', s => s.put({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), blob })); have++; added++; } catch {}
  }
  return { added, full: have >= MAX };
}
export async function removeAll() { await tx('readwrite', s => s.clear()); }
export const LIMIT = MAX;
