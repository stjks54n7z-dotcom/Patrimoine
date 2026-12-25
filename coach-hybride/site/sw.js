// Hors ligne : tous les fichiers sont copiés à l'installation, puis servis depuis cette copie.
// VERSION est remplacée automatiquement à chaque publication (voir le workflow GitHub).
const VERSION = 'dev';
const PREFIXE = 'coach-hybride-';
const CACHE = PREFIXE + VERSION;
const FICHIERS = [
  './', 'index.html', 'style.css', 'manifest.webmanifest',
  'icones/icone-180.png', 'icones/icone-192.png', 'icones/icone-512.png',
  'js/app.js', 'js/calculs.js', 'js/ecranImport.js', 'js/ecranProgramme.js', 'js/ecranReglages.js', 'js/ecranSeance.js', 'js/ecranSemaine.js',
  'js/ecranSuivi.js', 'js/graphiques.js', 'js/hevy.js', 'js/programme.js', 'js/sante.js', 'js/santeWorker.js', 'js/sauvegarde.js', 'js/stockage.js', 'js/suiviCalculs.js', 'js/ui.js',
];
self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache: 'reload' }))))));
// La nouvelle version attend le bouton « Mettre à jour ». Seules les copies de fichiers sont supprimées, jamais les données.
self.addEventListener('message', e => { if (e.data === 'activer') self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(l => Promise.all(l.filter(k => k.startsWith(PREFIXE) && k !== CACHE).map(k => caches.delete(k))))));
self.addEventListener('fetch', e => {
  const { request } = e;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(CACHE).then(async c =>
    await c.match(request.mode === 'navigate' ? 'index.html' : request, { ignoreSearch: true }) ?? fetch(request)));
});
