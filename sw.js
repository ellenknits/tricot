const V = 'tricot-v38';
const FILES = ['./', 'index.html', 'app.css', 'app.js', 'store.js', 'ravelry.js', 'laines.js', 'laines.css', 'outils.js', 'outils.css', 'techniques.js', 'techniques-dessins.js', 'techniques.css', 'mouvement.js', 'mouvement.css', 'manifest.webmanifest', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'fonts/playfair.woff2', 'fonts/playfair-italique.woff2', 'fonts/dmsans.woff2',
  'collage.css', 'fonts/fraunces.woff2', 'fonts/fraunces-italique.woff2', 'fonts/spacegrotesk.woff2',
  'icons/doodle/aiguilles-creme.svg', 'icons/doodle/aiguilles.svg', 'icons/doodle/bouton-creme.svg', 'icons/doodle/bouton.svg', 'icons/doodle/brin-creme.svg', 'icons/doodle/brin.svg', 'icons/doodle/carnet-creme.svg', 'icons/doodle/carnet.svg', 'icons/doodle/chrono-creme.svg', 'icons/doodle/chrono.svg', 'icons/doodle/ciseaux-creme.svg', 'icons/doodle/ciseaux.svg', 'icons/doodle/crayon-creme.svg', 'icons/doodle/crayon.svg', 'icons/doodle/marqueur-creme.svg', 'icons/doodle/marqueur.svg', 'icons/doodle/motif.svg', 'icons/doodle/carnet-trait.svg', 'icons/doodle/pelote-trait.svg', 'icons/doodle/profil-trait.svg', 'icons/doodle/grand-carnet.svg', 'icons/doodle/grand-carnet-creme.svg', 'icons/doodle/grand-pelotes.svg', 'icons/doodle/grand-pelotes-creme.svg', 'icons/doodle/grand-pull.svg', 'icons/doodle/grand-pull-creme.svg', 'icons/doodle/metre-creme.svg', 'icons/doodle/metre-trait.svg', 'icons/doodle/grand-metre.svg', 'icons/doodle/grand-metre-creme.svg', 'icons/doodle/metre.svg', 'icons/doodle/nuage-creme.svg', 'icons/doodle/nuage.svg', 'icons/doodle/pelote-bleu.svg', 'icons/doodle/pelote-creme.svg', 'icons/doodle/pelote.svg', 'icons/doodle/photo-creme.svg', 'icons/doodle/photo.svg', 'icons/doodle/plus-creme.svg', 'icons/doodle/plus.svg', 'icons/doodle/point-v-creme.svg', 'icons/doodle/point-v.svg', 'icons/doodle/profil-creme.svg', 'icons/doodle/profil.svg', 'icons/doodle/tasse-creme.svg', 'icons/doodle/tasse-vapeur-creme.svg', 'icons/doodle/tasse-vapeur.svg', 'icons/doodle/tasse.svg',
  'icons/pelote.png', 'icons/soulignement.png', 'icons/brin.png', 'icons/marqueur.png', 'icons/tasse.png', 'icons/tasse-vapeur.png', 'icons/aiguilles.png'];
const IMG = 'tricot-images';   // photos Ravelry (autre site) : gardées pour le hors ligne
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== IMG).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin && e.request.destination === 'image') {
    // Cache d'abord : la photo s'affiche tout de suite et même sans réseau
    e.respondWith(caches.open(IMG).then(c => c.match(e.request).then(r => r || fetch(e.request).then(n => {
      if (n.ok || n.type === 'opaque') c.put(e.request, n.clone());
      return n;
    }))));
    return;
  }
  // Réseau d'abord (pour recevoir les mises à jour), cache si hors ligne
  const net = Promise.race([fetch(e.request), new Promise((_, rej) => setTimeout(rej, 4000))]);
  e.respondWith(net.then(r => {
    if (r.ok && new URL(e.request.url).origin === location.origin) { const c = r.clone(); caches.open(V).then(ca => ca.put(e.request, c)); }
    return r;
  }).catch(() => caches.match(e.request, {ignoreSearch: true}).then(r => r || caches.match('index.html'))));
});
