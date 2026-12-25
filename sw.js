// Bei jeder Änderung an der App die Nummer erhöhen (auch APP_VERSION in app.js), sonst zeigt das Gerät die alte Version.
const VERSION = 'rummi-uhr-10c';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'spielstand.js', 'anleitung.js', 'erkennung.js', 'steine.bin', 'rubik.woff2', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => e.waitUntil(
  caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('rummi-uhr-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
