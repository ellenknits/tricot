/*
 * La laine d'un projet : la forme des données, et comment on compare le carnet et Ravelry. Rien à l'écran ici (voir laines.js), rien sur le réseau (voir ravelry.js).
 *
 * p.laines = [{pack, stash, laine, nom, couleur, pelotes, grammes, parPelote, ancien}]
 *   laine : id de la laine dans le carnet. stash : sa fiche dans le stash Ravelry. pack : ce qu'elle est dans le projet Ravelry (un « pack »).
 *   grammes : ce que le projet utilise, pas ce qu'il y a dans le stash ; null si ce n'est pas précisé. pelotes : la même chose en pelotes,
 *   et la seule quantité connue quand Ravelry ne donne pas de poids.
 *   ancien : lue avant cette version, sous forme de texte ; remplacée à la prochaine lecture de Ravelry.
 * Sans pack ni stash, une laine reste dans le carnet seulement.
 */
'use strict';
window.LaineProjet = (() => {
const CLES = ['pack', 'stash', 'nom', 'couleur', 'pelotes', 'grammes', 'parPelote'];
/* Ce qui se compare avec Ravelry, en un seul texte : vide quand il n'y a rien. */
const ecrire = L => { const t = L.filter(x => x.pack || x.stash).map(x => CLES.map(k => x[k] == null ? null : x[k])); return t.length ? JSON.stringify(t) : ''; };
const lire = t => t ? JSON.parse(t).map(x => Object.fromEntries(CLES.map((k, i) => [k, x[i]]))) : [];
/* Même quantité, aux arrondis de Ravelry près. */
const sans = x => !x.grammes && !x.pelotes;
const meme = (a, b) => sans(a) || sans(b) ? sans(a) && sans(b) : a.grammes && b.grammes ? Math.abs(a.grammes - b.grammes) <= 1 : Math.abs((a.pelotes || 0) - (b.pelotes || 0)) < .05;
/* Mètres par gramme des laines venues de Ravelry, par pack : hors de CLES, car ça ne sert qu'à l'affichage et ne doit pas compter comme un changement. */
const densites = {};
/* À l'écran, dans l'unité choisie (unites.js). Des pelotes seulement si le poids est inconnu. */
const quantite = (x, densite = densites[x.pack]) => x.grammes ? window.Unites.laine(densite).dire(x.grammes) : x.pelotes ? `${window.Unites.nb(x.pelotes, 2)} ${window.Composants.mot(x.pelotes, 'pelote')}` : '';
const texte = L => L.map(x => x.nom + ([x.couleur, quantite(x)].some(Boolean) ? ` (${[x.couleur, quantite(x)].filter(Boolean).join(', ')})` : '')).join('\n');

/* Une laine choisie ici et déjà arrivée là-bas (réponse perdue en route) : on la reconnaît au lieu de l'ajouter deux fois. */
function reconnaitre(L, la) {
  const pris = new Set(L.map(x => x.pack).filter(Boolean));
  return L.map(x => {
    const d = !x.pack && x.stash && la.find(y => y.stash === x.stash && !pris.has(y.pack));
    if (!d) return x;
    pris.add(d.pack); return {...x, pack: d.pack};
  });
}
/* Réunit les deux côtés, laine par laine. avant : dernière version commune ; la : Ravelry aujourd'hui (textes de `ecrire`).
 * conflit : la même laine a changé des deux côtés, c'est à la personne de choisir. */
function fusion(avant, ici, la) {
  const A = lire(avant), D = lire(la), I = reconnaitre(ici.filter(x => !x.ancien), D), par = (L, id) => L.find(x => x.pack === id), laines = [];
  let conflit = false;
  for (const d of D) {
    const i = par(I, d.pack), a = par(A, d.pack);
    if (!i) { if (!a || !meme(a, d)) laines.push(d); continue; }   // retirée ici, sauf si elle vient de changer là-bas
    const bougeIci = !meme(i, a || d), bougeLa = !!a && !meme(d, a);
    if (bougeIci && bougeLa && !meme(i, d)) conflit = true;
    laines.push({...d, laine: i.laine, ...(bougeIci ? {pelotes: i.pelotes, grammes: i.grammes} : {})});
  }
  for (const i of I) if (!i.pack || !par(D, i.pack)) {
    const a = i.pack && par(A, i.pack);
    if (a && meme(a, i)) continue;   // retirée là-bas
    if (a) conflit = true;
    laines.push({...i, pack: null});
  }
  return {laines, conflit};
}
/* La version de Ravelry remplace celle du carnet ; ce qui n'existe que dans le carnet y reste. */
const prendre = (ici, la) => [...lire(la).map(d => ({...d, laine: (ici.find(x => x.pack === d.pack || (d.stash && x.stash === d.stash)) || {}).laine})), ...ici.filter(x => !x.pack && !x.stash && !x.ancien)];
/* Ravelry a-t-il bien ce qu'on voulait ? Une laine sans fiche de stash, supprimée là-bas, ne peut pas y revenir. */
function conforme(voulu, la) {
  const D = lire(la), V = reconnaitre(lire(voulu), D).filter(x => x.stash || D.some(d => d.pack === x.pack));
  return V.length === D.length && V.every(x => D.some(d => d.pack === x.pack && meme(x, d)));
}
return {ecrire, lire, meme, densites, quantite, texte, reconnaitre, fusion, prendre, conforme};
})();
