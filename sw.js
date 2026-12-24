// Réseau d'abord, copie locale sinon : l'app s'ouvre aussi hors connexion.
const CACHE = 'patrimoine-v4';
const FICHIERS = ['./', 'index.html', 'style.css', 'app.js', 'moteur.js', 'graphiques.js', 'parametres.json', 'manifest.webmanifest', 'icone-180.png', 'icone-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHIERS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('patrimoine-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copie = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copie))); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r ?? Response.error())));
});
