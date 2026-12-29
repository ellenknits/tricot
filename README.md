# Mes tricots

Compteur de tricot pour iPhone : projets, compteur de rangs, sections, répétitions, notes, photos et chrono.
Fonctionne hors ligne une fois ajoutée à l'écran d'accueil. Les données restent sur le téléphone.

Lien : https://ellenknits.github.io/tricot/

## Organisation du code

- `store.js` : seule couche qui lit et écrit les données (aujourd'hui IndexedDB sur le téléphone).
  Pour brancher une base externe plus tard (ex. Supabase), on écrit un autre adaptateur avec les mêmes fonctions.
- `app.js` : interface (compteurs, chrono, notes, journal, photos, sauvegarde) et registres `ONGLETS` et `PAGES`.
- `ravelry.js` : bouton « Se connecter avec Ravelry » (OAuth 2.1 + PKCE) et import des projets.
  Les jetons de chacun restent dans son navigateur. Chaque projet a un champ `ravelry` (lien, id, modèle, laine, aiguilles…).
- `laines.js` : espace Laines (stash) : résumé, stats, recherche, import depuis Ravelry, ajout.
- `patrons.js` : « Que tricoter avec cette laine ? », la recherche de patrons Ravelry d'après la longueur disponible, et ses filtres.
- `unites.js` : les unités choisies dans Profil, grammes ou métrage, centimètres ou inches (les données restent en grammes, mètres et centimètres).
- `laine-projet.js` : la laine d'un projet, comparée entre le carnet et Ravelry.
- `details-projet.js` : modèle, taille et aiguilles d'un projet.
- `lien.js` : lien d'un projet avec Ravelry (importer, synchroniser, choisir entre deux versions, créer, supprimer).
  Trois versions sont comparées : le carnet, Ravelry, la dernière commune. Une suppression sur Ravelry demande toujours deux accords.
- `outils.js` : onglet Outils (menu, convertisseur inches / centimètres, lien vers YarnSub).
- `favoris.js` : onglet Patrons (favoris, catégories et file d'attente de Ravelry), la page « Mes catégories », et dans la fiche d'un patron : le cœur, la catégorie, la file d'attente. Visible seulement avec un compte connecté.
- `gouts.js` : « Ranger par goûts » dans Découvrir (goûts lus dans les favoris, recherches à faire, note, variété, un patron sur cinq qui surprend). Les réglages sont en haut du fichier.
- `decouvrir.js` : onglet Découvrir (patrons faisables avec le stash, tous les patrons, recherche). Visible seulement avec un compte connecté.
- `epaisseurs.js` : épaisseurs de laine (liste commune avec `patrons.js`, et sa page dans Outils).
- `techniques.js` : liste des techniques et de leurs abréviations.
- `mouvement.js` et `mouvement.css` : animations et petite sensation dans la main (interrupteur natif d'iOS). Rien ne bouge avec « Réduire les animations ».
  Le mini écran d'ouverture est en haut de `index.html`, son style à la fin de `mouvement.css`.
- `worker/ravelry-oauth.js` : Cloudflare Worker qui garde le secret client Ravelry et échange le code contre des jetons.
  Le secret est réglé dans Cloudflare, jamais dans ce dépôt. Son adresse va dans `WORKER` en haut de `ravelry.js`.
- `sw.js` : fonctionnement hors ligne. Changer `V` à chaque mise à jour.

## Design system

- `couleurs.css` : toutes les couleurs, nommées par leur rôle, en clair et en sombre. Aucune couleur ailleurs. Le choix clair, sombre ou automatique (Profil) est appliqué au début de `index.html` : écrire `:where(.nuit)`, jamais `prefers-color-scheme`.
  Une couleur, un rôle : rouge pour agir, jaune pour l'endroit où l'on est, jaune plus discret pour les titres au feutre et le scotch des photos, bleu et lilas pour les tissus.
  Après un changement : `node scripts/couleurs.js` les recopie dans les dessins, `index.html` et le manifeste ;
  `node scripts/couleurs.js --verif` signale un oubli.
- Traits : une seule épaisseur de bord, `--fin`, et quelques noms (`--bord`, `--couture`, `--filet`…) en haut de `composants.css`.
  `node scripts/traits.js` refuse toute épaisseur écrite à la main.
- GitHub lance ces deux vérifications sur chaque pull request (`.github/workflows/design-system.yml`).
- `composants.css` et `composants.js` : cartes, boutons, étiquettes, filtres, listes, feuilles, messages, chiffres.
  Une ligne qui ouvre sa fiche : classe `ouvre` (toute la ligne se touche, flèche à droite), pas de crayon. Des actions en glissant : `actions` (icône et mot).
  Les gestes (retour en glissant, feuille à tirer, carte qui glisse) viennent avec, par `Composants.gestes`.
- Une feuille, comme une page, ne défile que de haut en bas : `overflow:hidden auto`, jamais `overflow:auto`.
  Seule une rangée faite pour glisser (les photos d'un patron, les filtres) bouge de gauche à droite, avec son propre `overflow-x:auto`.
- Une photo qui se touche s'ouvre en plein écran : la mettre dans un `<button>`, sous un élément marqué `data-photos`. Les photos du même groupe se suivent en glissant.
- Une longue liste a une barre `.ranger.collant.pbarre` : la loupe à gauche, puis les filtres rapides (`.filtres`), ou « Filtres » et « Ranger par ». `Composants.brancherRecherche(vue, préfixe, {nom, ex}, change)` pose la loupe et son champ, et s'occupe du mouvement et du clavier. Tout est à la hauteur d'un filtre, 36 px, avec une zone à toucher qui déborde.
- `ecrans.css` : ce qui n'appartient qu'à un seul écran.
- `mouvement.css` : quatre réponses au toucher, pas une de plus : s'enfonce, se tasse, pâlit, se colore.
- Ajouter une page : un `<main id="…" class="page" hidden>` dans `index.html` et une ligne dans `PAGES` (`app.js`).
  Elle a alors l'ouverture animée, la flèche et le retour en glissant.
- Icônes : un SVG dans `icons/doodle/`, appelé `var(--d-son-nom)` dans le style, puis `node scripts/couleurs.js` qui l'écrit dans `dessins.css`.
  Jamais `url(icons/…)` : l'image serait redemandée à chaque écran et clignoterait. Pour réafficher une liste avec des photos : `Composants.poser`.
- Papier, tissus et trombone : des images dans `images/`, appelées seulement depuis « Papier, tissus et objets » (`composants.css`) et gardées prêtes par `html::before`. Classes `coin`, `vichy`, `trombone`, `carre`. Par petites touches : un seul tissu en haut d'un écran.
- Pendant un chargement : `Composants.attente(6, 'Recherche des patrons')` pose des cartes de patrons vides, traversées d'un reflet. Pour une autre forme, la classe `attend` sur le bloc qui attend. Jamais de phrase « … en cours ».
- Tout nouveau fichier s'ajoute à `FILES` dans `sw.js`.
