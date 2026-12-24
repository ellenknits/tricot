# Mes tricots

Compteur de tricot pour iPhone : projets, compteur de rangs, compteur de motif, notes, photos et chrono.
Fonctionne hors ligne une fois ajoutée à l'écran d'accueil. Les données restent sur le téléphone.

Lien : https://ellenknits.github.io/tricot/

## Organisation du code

- `store.js` : seule couche qui lit et écrit les données (aujourd'hui IndexedDB sur le téléphone).
  Pour brancher une base externe plus tard (ex. Supabase), on écrit un autre adaptateur avec les mêmes fonctions.
- `app.js` : interface (compteurs, chrono, notes, journal, photos, sauvegarde).
- `ravelry.js` : bouton « Se connecter avec Ravelry » (OAuth 2.1 + PKCE) et import des projets.
  Les jetons de chacun restent dans son navigateur. Chaque projet a un champ `ravelry` (lien, id, modèle, laine, aiguilles…).
- `laines.js` et `laines.css` : espace Laines (stash) : résumé, stats, recherche, import depuis Ravelry, ajout.
- `outils.js` et `outils.css` : onglet Outils (menu, convertisseur inches / centimètres, lien vers YarnSub).
- `mouvement.js` et `mouvement.css` : animations et petite sensation dans la main (interrupteur natif d'iOS). Rien ne bouge avec « Réduire les animations ».
  Le mini écran d'ouverture est en haut de `index.html`, son style à la fin de `mouvement.css`.
- `worker/ravelry-oauth.js` : Cloudflare Worker qui garde le secret client Ravelry et échange le code contre des jetons.
  Le secret est réglé dans Cloudflare, jamais dans ce dépôt. Son adresse va dans `WORKER` en haut de `ravelry.js`.
- `sw.js` : fonctionnement hors ligne. Changer `V` à chaque mise à jour.
