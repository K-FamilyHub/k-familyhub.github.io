// Offline copy of the app itself only. Family data (api.github.com) is never cached here.
const V = 'fh-v2';
const SHELL = ['./', 'index.html', 'add/index.html', 'css/hub.css', 'js/app.mjs', 'js/feed.mjs', 'js/lists.mjs', 'js/photos.mjs', 'js/inbox.mjs', 'js/add.mjs', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-180.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // Network first so updates arrive; the cached copy keeps the iPad working offline.
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
