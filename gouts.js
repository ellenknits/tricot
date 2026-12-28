/*
 * « Ranger par mes goûts » (window.Gouts) : quels patrons demander à Ravelry, et dans quel ordre les montrer. Rien n'est affiché d'ici, et rien ne part ailleurs : tout se calcule sur le téléphone.
 * decouvrir.js demande les patrons ; favoris.js donne ce qu'on aime (`connus`).
 *
 * 1. lire(connus) : les goûts, d'après les favoris, la file d'attente et les patrons déjà tricotés.
 * 2. sources(gouts, …) : les recherches à faire. Leurs réponses, légères, donnent environ 200 patrons ; prendre(…) choisit les plus prometteurs, et on ne demande que leurs fiches.
 * 3. noter(…) puis choisir(…) : les plus proches des goûts d'abord, en variant, avec un patron sur cinq qui surprend.
 *    La liste est conservée sur le téléphone (localStorage « tricot-gouts-liste ») : la fois d'après, elle s'affiche tout de suite et se renouvelle derrière.
 * 4. montre(id), ouvert(id) : un patron montré plusieurs jours sans être ouvert laisse sa place.
 *
 * localStorage « tricot-gouts » : {ordre, vus: {id: [jours où il a été montré, dernier jour]}}   0 jour : il a été ouvert, il n'est plus compté.
 */
'use strict';
window.Gouts = (() => {
const E = window.Epaisseurs, CLE = 'tricot-gouts';
/* Les réglages. Les poids de la note s'ajoutent. */
const FORT = 3;                       // file d'attente et patrons tricotés : trois fois un favori
const MOITIE = 100;                   // un favori compte moitié moins tous les 100 favoris plus récents…
const RESTE = .3;                     // … sans descendre sous 30 %
const POIDS = {type: .2, epaisseur: .1, couple: .2, auteur: .15, attributs: .35, avis: .15, stash: .06, vu: .1};
const SURPRISE = 5, PAR_PERSONNE = 2, LOT = 20;   // un sur cinq ; deux patrons au plus par personne dans un lot
const MAX_VUS = 1500, FICHES = 48, CLE_LISTE = 'tricot-gouts-liste', JOURNEE = 86400000;   // FICHES : combien on en demande à la fois

/* ---------- La mémoire ---------- */
let m = {ordre: '', vus: {}};
try { m = {...m, ...JSON.parse(localStorage.getItem(CLE))}; } catch (e) {}
const conserver = () => { try { localStorage.setItem(CLE, JSON.stringify(m)); } catch (e) {} };
const jour = () => Math.floor(Date.now() / 86400000);
function montre(ids) {
  const j = jour();
  ids.forEach(id => { const v = m.vus[id]; if (!v) m.vus[id] = [1, j]; else if (v[0] && v[1] !== j) m.vus[id] = [v[0] + 1, j]; });
  const L = Object.entries(m.vus);
  if (L.length > MAX_VUS) m.vus = Object.fromEntries(L.sort((a, b) => b[1][1] - a[1][1]).slice(0, MAX_VUS));
  conserver();
}
function ouvert(id) { m.vus[id] = [0, jour()]; conserver(); }
/* Le premier jour ne compte pas. */
const lasse = id => Math.min(5, Math.max(0, ((m.vus[id] || [0])[0]) - 1));

/* ---------- Les goûts ---------- */
const somme = (map, k, v) => { if (k) map.set(k, (map.get(k) || 0) + v); };
const typeDe = (p, types) => (types.find(([, v]) => v.split('|').some(x => (p.types || []).includes(x))) || [])[1] || '';
/* connus : {favoris: [patrons, le plus récent d'abord], forts: [patrons de la file ou tricotés]} ; types : [nom, valeur Ravelry]. */
function lire({favoris, forts}, types) {
  const g = {types, type: new Map(), epaisseur: new Map(), couple: new Map(), auteur: new Map(), attributs: new Map(), total: 0}, poids = new Map();
  favoris.forEach((p, i) => poids.set(p.id, [p, Math.max(RESTE, .5 ** (i / MOITIE))]));
  forts.forEach(p => poids.set(p.id, [p, FORT]));
  poids.forEach(([p, n]) => {
    const t = typeDe(p, types), e = E.ranger(p.epaisseur);
    if (!t && !e) return;   // fiche pas encore lue
    g.total += n;
    somme(g.type, t, n); somme(g.epaisseur, e, n); if (t && e) somme(g.couple, t + ' ' + e, n); somme(g.auteur, p.auteur, n);
    (p.attributs || []).forEach(a => somme(g.attributs, a, n));
  });
  return g;
}
const premiers = (map, n) => [...map].sort((a, b) => b[1] - a[1]).slice(0, n).map(x => x[0]);

/* ---------- Les recherches ----------
 * base : les critères déjà choisis (filtres, type de la page) ; stash : [{ep, metres}] pour n'avoir que le faisable, sinon null ; mots : on cherche un nom, seule la recherche large a un sens.
 * Rend [{metres, criteres, taille, large}] ; large : sans tenir compte des goûts, c'est de là que viennent les surprises. */
function sources(g, base, stash, mots) {
  const L = (stash || [{metres: null}]).map(s => ({metres: s.metres, taille: stash ? 20 : 30, large: true, criteres: {...base, ...(s.ep ? {weight: E.poids(s.ep)} : {}), sort: 'recently-popular'}}));
  if (mots) return L;
  const permis = (critere, valeur) => !base[critere] || valeur.split('|').some(v => base[critere].split('|').includes(v));
  const couples = [...g.couple].sort((a, b) => b[1] - a[1]).map(([k]) => { const i = k.indexOf(' '); return {type: k.slice(0, i), ep: k.slice(i + 1)}; })
    .filter(c => permis('pc', c.type) && permis('weight', E.poids(c.ep)) && (!stash || stash.some(s => s.ep === c.ep)));
  const couple = (c, sort, taille) => ({type: c.type, ep: c.ep, metres: stash ? stash.find(s => s.ep === c.ep).metres : null, taille, criteres: {...base, pc: c.type, weight: E.poids(c.ep), sort}});
  L.push(...couples.slice(0, 5).map(c => couple(c, 'recently-popular', 25)), ...couples.slice(0, 2).map(c => couple(c, 'date', 12)));
  if (!stash) L.push(...premiers(g.auteur, 2).map(a => ({metres: null, taille: 12, criteres: {...base, 'designer-link': a, sort: 'date'}})));
  return L;
}

/* ---------- Les plus prometteurs ----------
 * brut : [{p, large, type, ep, rang}], d'après les recherches seules. En retire et rend FICHES patrons : un sur quatre vient de la recherche large, pour les surprises. */
function prendre(brut, g) {
  const n = x => part(g.couple, x.type + ' ' + x.ep) + part(g.auteur, x.p.auteur) * .5 - x.rang * .02 - POIDS.vu * 2 * lasse(x.p.id);
  const large = brut.filter(x => x.large).sort((a, b) => (a.rang + 9 * lasse(a.p.id)) - (b.rang + 9 * lasse(b.p.id))).slice(0, FICHES / 4), reste = brut.filter(x => !large.includes(x)).sort((a, b) => n(b) - n(a));
  const L = [...large, ...reste.slice(0, FICHES - large.length)], pris = new Set(L);
  brut.splice(0, brut.length, ...brut.filter(x => !pris.has(x)));
  return L;
}

/* ---------- La liste conservée ----------
 * {user, t, premiers: les premiers montrés, reserve, brut}. t : le jour des recherches. Plus de place : on s'en passe. */
function retenirListe(l) { try { localStorage.setItem(CLE_LISTE, JSON.stringify(l)); } catch (e) { oublierListe(); } }
function oublierListe() { try { localStorage.removeItem(CLE_LISTE); } catch (e) {} }
function listeRetenue(user) {
  try { const l = JSON.parse(localStorage.getItem(CLE_LISTE)); if (l && l.user === user && l.premiers.length) return {...l, vieille: Date.now() - l.t > JOURNEE}; } catch (e) {}
  return null;
}

/* ---------- La note ---------- */
const part = (map, k) => { const max = Math.max(...map.values(), 0); return max ? (map.get(k) || 0) / max : 0; };
/* Peu d'avis : la note se rapproche de la moyenne, pour qu'un seul « 5 » ne passe pas devant cent « 4,8 ». */
const avis = p => { const n = p.avis || 0; return Math.min(1, Math.max(0, ((n * (p.note || 0) + 20 * 4.3) / (n + 20) - 3.8) / 1.1)); };
/* Ajoute à chaque patron de L : proche (0 à 1), n (sa note parmi les goûts), s (sa note parmi les surprises). faisable(p) : la laine est dans le stash. */
function noter(L, g, faisable) {
  /* Un détail présent partout (« explications écrites ») ne dit rien des goûts ; un détail rare compte plus. */
  const presents = new Map(); L.forEach(({p}) => (p.attributs || []).forEach(a => somme(presents, a, 1)));
  const rare = a => Math.max(0, Math.log((L.length + 1) / (presents.get(a) + .5)));
  const brut = L.map(({p}) => { const A = p.attributs || []; return A.reduce((n, a) => n + (g.total ? (g.attributs.get(a) || 0) / g.total : 0) * rare(a), 0) / Math.sqrt(A.length || 1); }), max = Math.max(...brut, 0) || 1;
  L.forEach((x, i) => {
    const p = x.p, t = typeDe(p, g.types), e = E.ranger(p.epaisseur);
    x.type = t;
    x.proche = POIDS.type * part(g.type, t) + POIDS.epaisseur * part(g.epaisseur, e) + POIDS.couple * part(g.couple, t + ' ' + e) + POIDS.auteur * part(g.auteur, p.auteur) + POIDS.attributs * brut[i] / max;
    const plus = (faisable(p) ? POIDS.stash : 0) - POIDS.vu * lasse(p.id);
    x.n = x.proche + POIDS.avis * avis(p) + plus;
    x.s = avis(p) + Math.min(1, Math.log10(1 + (p.tricote || 0)) / 4) - x.proche + plus;   // très aimé, mais loin des habitudes
  });
  return L;
}

/* ---------- L'ordre ----------
 * Prend jusqu'à LOT patrons dans la réserve (et les en retire). deja : ceux d'avant, pour ne pas mettre trois fois le même type à la suite.
 * Quand plus rien ne respecte une règle, on la laisse tomber plutôt que de s'arrêter. */
function choisir(reserve, deja) {
  const lot = [], pris = new Map(), nom = x => x.p.auteur || x.p.de;
  const personne = x => (pris.get(nom(x)) || 0) < PAR_PERSONNE;
  const varie = x => { const [a, b] = [...deja, ...lot].slice(-2); return !(a && b && x.type && a.type === x.type && b.type === x.type); };
  while (lot.length < LOT && reserve.length) {
    const surprend = (deja.length + lot.length + 1) % SURPRISE === 0, cle = surprend ? 's' : 'n';
    let L = surprend ? reserve.filter(x => x.large) : reserve;
    if (!L.length) L = reserve;
    for (const regle of [x => personne(x) && varie(x), personne, varie]) { const v = L.filter(regle); if (v.length) { L = v; break; } }
    const x = L.reduce((a, b) => b[cle] > a[cle] ? b : a);
    reserve.splice(reserve.indexOf(x), 1); lot.push(x); pris.set(nom(x), (pris.get(nom(x)) || 0) + 1);
  }
  return lot;
}
return {typeDe, lire, sources, prendre, retenirListe, listeRetenue, noter, choisir, montre, ouvert, LOT, ordre: () => m.ordre, retenirOrdre(o) { m.ordre = o; conserver(); }, oublier() { oublierListe(); m = {ordre: '', vus: {}}; try { localStorage.removeItem(CLE); } catch (e) {} }};
})();
