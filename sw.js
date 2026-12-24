// Offline cache of the app's own files. Patient data never passes through here (it lives in IndexedDB).
// Bump VERSION on every upload so phones see "มีเวอร์ชันใหม่".
const VERSION = 'v3';
const CACHE = 'wardround-' + VERSION;
const FILES = [
  './',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'index.html',
  'js/app.js',
  'js/backup.js',
  'js/core.js',
  'js/crypto.js',
  'js/dates.js',
  'js/idb.js',
  'js/merge.js',
  'js/model.js',
  'js/pdf.js',
  'js/report.js',
  'js/summary.js',
  'js/ui/admission.js',
  'js/ui/list.js',
  'js/ui/lock.js',
  'js/ui/patient.js',
  'js/ui/sheets.js',
  'js/util.js',
  'js/vault.js',
  'manifest.webmanifest',
  'styles.css',
];

// cache: 'reload' skips the browser's HTTP cache (GitHub Pages keeps files 10 min), so a new VERSION never stores old files.
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('wardround-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const req = e.request.mode === 'navigate' ? './' : e.request;
  e.respondWith(caches.open(CACHE).then(c => c.match(req, { ignoreSearch: true })).then(hit => hit || fetch(e.request)));
});
