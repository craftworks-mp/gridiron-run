// Offline cache. Serves the cached copy right away and refreshes it in the background.
// A new version takes over right away (code is network-first, so nothing stale can mix in); the
// page also stamps each code file (?v=) and reloads once if they don't match. Bump VERSION when the file list changes.
const VERSION = 'gr-v56';
const FONTS = ['barlow-condensed-latin-600-normal', 'barlow-condensed-latin-700-normal', 'barlow-condensed-latin-800-normal',
  'barlow-condensed-latin-700-italic', 'barlow-condensed-latin-800-italic', 'barlow-latin-500-normal', 'barlow-latin-600-normal', 'barlow-latin-700-normal']
  .map(f => 'fonts/' + f + '.woff2');
const CLEAN = ['acts', 'air', 'bake-worker', 'dims', 'field', 'geo-utils', 'guys', 'motion', 'three.core.min', 'three.module.min', 'view'].map(f => 'clean/' + f + '.js');
const SHELL = ['./', 'index.html', 'sim.js', 'engine.js', 'meta.js', 'hooks.js', 'econ.js', 'rig.js', 'data.json', 'coaches.json', 'lines.json', 'film.json', 'highlights.json', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', ...CLEAN, ...FONTS];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' }))))); });
self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // game code and data are network-first (a stale copy once served the pre-Build C draft, 12/07);
  // fonts and icons stay cache-first; offline falls back to the cache
  const u = new URL(e.request.url), code = e.request.mode === 'navigate' || /\.(html|js|json|webmanifest)$/.test(u.pathname) || u.pathname.endsWith('/');
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request, code ? { cache: 'no-cache' } : {}).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (code) return net.catch(() => hit || Response.error());
    return hit || net.catch(() => Response.error());
  }));
});
