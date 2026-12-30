const V = 'tricot-v131';
const FILES = ['./', 'index.html', 'couleurs.css', 'dessins.css', 'composants.css', 'ecrans.css', 'app.js', 'store.js', 'ravelry.js', 'unites.js', 'epaisseurs.js', 'laine-projet.js', 'laines.js', 'patrons.js', 'favoris.js', 'gouts.js', 'decouvrir.js', 'details-projet.js', 'lien.js', 'outils.js', 'techniques.js', 'composants.js', 'mouvement.js', 'mouvement.css', 'manifest.webmanifest', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png',
  'images/coin-rayures.webp', 'images/coin-pelotes.webp', 'images/rayures-fleurs.webp', 'images/outil-epaisseurs.webp', 'images/outil-regle.webp', 'images/outil-substituer.webp', 'images/outil-techniques.webp', 'images/papier-jour.webp', 'images/papier-nuit.webp', 'images/tissu-pelote.webp', 'images/trombone-nuit.webp', 'images/trombone.webp', 'images/vichy-bleu.webp', 'images/tartan-lilas.webp',
  'fonts/fraunces.woff2', 'fonts/fraunces-italique.woff2', 'fonts/spacegrotesk.woff2'];
const IMG = 'tricot-images';   // photos Ravelry (autre site) : gardées pour le hors ligne
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'reload'})))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== IMG).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin && e.request.destination === 'image') {
    if (url.hash === '#passage') return;   // photos de la recherche de patrons (patrons.js) : jamais conservées
    // Cache d'abord : la photo s'affiche tout de suite et même sans réseau
    e.respondWith(caches.open(IMG).then(c => c.match(e.request).then(r => r || fetch(e.request).then(n => {
      if (n.ok || n.type === 'opaque') c.put(e.request, n.clone());
      return n;
    }))));
    return;
  }
  // Les réponses de Ravelry passent sans nous : une réponse lente serait remplacée par la page du carnet au bout de quatre secondes.
  if (url.origin !== location.origin) return;
  // Papier et tissus : ceux de cette version sont déjà là. Les redemander au réseau à chaque écran les ferait clignoter.
  if (url.pathname.includes('/images/')) return e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
  // Réseau d'abord (pour recevoir les mises à jour), cache si hors ligne
  // `no-cache` : GitHub laisse Safari réutiliser un fichier pendant dix minutes, et l'ancien se mêlerait aux nouveaux.
  const net = Promise.race([fetch(e.request.url, {cache: 'no-cache'}), new Promise((_, rej) => setTimeout(rej, 4000))]);
  e.respondWith(net.then(r => {
    if (r.ok) { const c = r.clone(); caches.open(V).then(ca => ca.put(e.request, c)); }
    return r;
  }).catch(() => caches.match(e.request, {ignoreSearch: true}).then(r => r || caches.match('index.html'))));
});
