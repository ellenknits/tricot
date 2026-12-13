# Mes tricots

Compteur de tricot pour iPhone : projets, compteur de rangs, compteur de motif, notes, photos et chrono.
Fonctionne hors ligne une fois ajoutée à l'écran d'accueil. Les données restent sur le téléphone.

Lien : https://ellenknits.github.io/tricot/

## Organisation du code

- `store.js` : seule couche qui lit et écrit les données (aujourd'hui IndexedDB sur le téléphone).
  Pour brancher une base externe plus tard (ex. Supabase), on écrit un autre adaptateur avec les mêmes fonctions.
- `app.js` : interface (compteurs, chrono, notes, journal, photos, sauvegarde).
- Chaque projet a un champ `ravelry` (`url`, `user`, `permalink`, `id` réservé à l'API Ravelry, pas encore utilisée).
- `sw.js` : fonctionnement hors ligne. Changer `V` à chaque mise à jour.
