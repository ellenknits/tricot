const V = 'tricot-v7';
const FILES = ['./', 'index.html', 'app.css', 'app.js', 'store.js', 'ravelry.js', 'manifest.webmanifest', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'fonts/playfair.woff2', 'fonts/playfair-italique.woff2', 'fonts/dmsans.woff2',
  'icons/pelote.png', 'icons/soulignement.png', 'icons/brin.png', 'icons/marqueur.png', 'icons/tasse.png', 'icons/tasse-vapeur.png', 'icons/aiguilles.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  // Réseau d'abord (pour recevoir les mises à jour), cache si hors ligne
  const net = Promise.race([fetch(e.request), new Promise((_, rej) => setTimeout(rej, 4000))]);
  e.respondWith(net.then(r => {
    if (r.ok && new URL(e.request.url).origin === location.origin) { const c = r.clone(); caches.open(V).then(ca => ca.put(e.request, c)); }
    return r;
  }).catch(() => caches.match(e.request, {ignoreSearch: true}).then(r => r || caches.match('index.html'))));
});
