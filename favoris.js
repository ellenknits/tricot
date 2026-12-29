/*
 * L'onglet Patrons : la file d'attente et les favoris de Ravelry, par catégorie. « Choisir » en range plusieurs à la fois ; un appui long déplace un patron dans la file. Depuis la fiche d'un patron, on l'ajoute aux favoris ou à la file, on le retire, on change ses catégories.
 * app.js crée l'écran avec window.creerFavoris(outils) ; le réseau passe par ravelry.js ; la fiche d'un patron est celle de patrons.js.
 *
 * Tout est recopié sur le téléphone (localStorage « tricot-favoris ») pour s'ouvrir tout de suite et sans réseau :
 *   {forme, user, t, arelire, favoris: [patron + {favori, cats, mots, commentaire}], cats: [{id, nom, groupe, flou, autres}], ordre: [id des catégories], file: [{id, patron, nom, photo, infos}], fiches: {id: patron}, sansFile, illisibles}
 *   arelire : le carnet a été fermé avant la fin d'un envoi, Ravelry est relu à l'ouverture.
 *   fiches : ce que la liste des favoris ne dit pas (laine, type d'ouvrage…), demandé une seule fois par patron. false : patron retiré de Ravelry.
 * Cette copie se refait depuis Ravelry : elle n'est pas dans les sauvegardes.
 */
'use strict';
window.creerFavoris = ({fiche, types, disponible, visible, connecter, page, fermerCarte, change}) => {
const S = window.Store, R = window.Ravelry, C = window.Composants, U = window.Unites, E = window.Epaisseurs, M = window.Mouvement;
const {$, esc, mot, toast, feuille, fermerFeuille} = C;
const CLE = 'tricot-favoris', FORME = 3, FRAIS = 10 * 60000, PAS = 40;
const plat = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/’/g, '\'');
const nb = n => (+n).toLocaleString('fr-FR', {maximumFractionDigits: 0}), combien = n => `${nb(n)} ${mot(n, 'patron')}`;
const long = m => `${nb(U.metresAffiches(m))}\u00a0${U.pouces() ? 'yd' : 'm'}`;

/* ---------- La copie du téléphone ---------- */
const ancienne = f => !!f && f.attributs === undefined;   // fiche lue avant qu'on demande les caractéristiques
let d = null, envois = Promise.resolve(), ecritures = 0, enAttente = 0;   // envois : les changements qui partent vers Ravelry, un par un
function relire() {
  if (d && d.user === R.pseudo()) return;
  d = null;
  try { const x = JSON.parse(localStorage.getItem(CLE)); if (x && x.user === R.pseudo() && x.forme === FORME) { d = x; if (Object.values(d.fiches).some(ancienne)) d.arelire = true; } } catch (e) {}
}
/* Plus de place : l'écran marche quand même, il relira Ravelry la prochaine fois. */
function conserver() { try { localStorage.setItem(CLE, JSON.stringify({...d, arelire: enAttente > 0})); } catch (e) {} }

/* ---------- Un patron et la laine du stash ---------- */
let laines = [];
/* La photo de la liste d'abord : celle de la fiche a parfois une autre adresse, et l'image changerait sous les yeux. */
const complet = p => { const f = d.fiches[p.id] || {}; return {...p, ...f, photo: p.photo || f.photo, favori: p.favori, cats: p.cats || []}; };
const epaisseurDe = p => E.ranger(p.epaisseur);
/* La laine à comparer : la même épaisseur, et la plus grande longueur disponible. */
const laineDe = p => { const e = epaisseurDe(p); return e ? laines.filter(l => l.ep === e).sort((a, b) => b.metres - a.metres)[0] : undefined; };
const faisable = p => { const l = laineDe(p); return !!l && p.min > 0 && l.metres >= p.min; };
const typeDe = p => { const t = types.find(([, v]) => v.split('|').some(x => (p.types || []).includes(x))); return t ? t[0] : p.types && p.types.length ? 'Autre' : ''; };
async function lireStash() { laines = (await S.listLaines()).map(l => ({laine: l, nom: l.nom, ep: E.ranger(l.epaisseur), metres: disponible(l)})).filter(l => l.ep && l.metres > 0); }
/* Ravelry connaît souvent l'épaisseur et la longueur d'une laine qui n'ont pas encore été cherchées. Ce qu'on apprend est conservé avec la laine. */
let cherchees = false;
async function apprendreStash() {
  if (cherchees) return;
  cherchees = true;
  let neuf = false;
  for (const l of await S.listLaines()) {
    if (!l.ravelry.yarn || (l.epaisseur && disponible(l))) continue;
    const y = await R.metrage(l.ravelry.yarn).catch(e => { if (e.code !== 'http') throw e; return {}; }), x = (await S.listLaines()).find(k => k.id === l.id), su = {};   // relue : elle a pu changer entre-temps
    if (!x) continue;
    if (!x.epaisseur && y.epaisseur) su.epaisseur = y.epaisseur;
    if (!disponible(x) && y.metrage) { su.metrage = x.metrage || y.metrage; su.parPelote = x.parPelote || y.parPelote; }
    if (Object.keys(su).length) { await S.saveLaine(Object.assign(x, su)); neuf = true; }
  }
  if (neuf) { await lireStash(); redessiner(); }
}

/* ---------- Lire Ravelry ----------
 * Une seule lecture à la fois. D'abord les listes, affichées aussitôt ; puis les fiches qui manquent, par paquets. */
let lecture = null, echec = null;
const actualiser = () => lecture || (lecture = lireRavelry().finally(() => { lecture = null; if (echec || !d || !d.favoris.length) redessiner(); }));
async function lireRavelry() {
  const user = R.pseudo();
  echec = null;
  try {
    let r, n;
    do { await envois; n = ecritures; r = await R.favoris(); } while (n !== ecritures);   // un changement est parti pendant la lecture : elle ne le montre peut-être pas
    if (R.pseudo() !== user) return;
    if (d && r.sansFile) Object.assign(r, {file: d.file});   // la file n'est pas venue cette fois : on montre la dernière connue
    d = {forme: FORME, user, t: Date.now(), fiches: (d && d.fiches) || {}, ordre: (d && d.ordre) || [], ...r};
    trierCats();
    conserver(); redessiner();
    const manque = [...new Set([...d.favoris.map(p => p.id), ...d.file.map(x => x.patron).filter(Boolean), ...await tricotes()])].filter(id => !(id in d.fiches) || ancienne(d.fiches[id]));
    while (manque.length) {
      const ids = manque.splice(0, 40), f = await R.fichesPatrons(ids);
      if (R.pseudo() !== user) return;
      ids.forEach(id => { d.fiches[id] = f[id] || false; });
      conserver(); redessiner();
    }
    await apprendreStash();
  } catch (e) { echec = e; }
}

/* Ravelry n'a pas d'ordre pour les catégories : celui choisi ici reste sur le téléphone. Les nouvelles vont à la fin. */
function trierCats() {
  const o = d.ordre || [], rang = c => { const i = o.indexOf(c.id); return i < 0 ? o.length : i; };
  d.cats.sort((a, b) => rang(a) - rang(b));
}

/* ---------- L'écran ---------- */
let cat = '', filtre = {type: new Set(), ep: new Set(), stash: false}, montres = PAS;
const redessiner = () => { if (visible()) { dessiner(); afficherFile(); afficherCats(); } majFiche(); majCoeurs(); change(); };
/* Photo conservée par sw.js, pour la revoir sans réseau. Celle qui n'arrive pas laisse la place à la pelote (patrons.js). */
const photo = src => src ? `<img src="${esc(src)}" alt="" loading="lazy">` : '<i class="ico yarn" aria-hidden="true"></i>';
const carte = p => `<li><button data-id="${p.id}"${lot ? ` aria-pressed="${lot.has(p.id)}"` : ''}><span class="lphoto cliche">${photo(p.photo)}</span><strong>${esc(p.nom)}</strong><span class="li">${esc(p.de)}</span>${faisable(p) ? `<span class="li stash">Stash : ${esc(laineDe(p).nom)}</span>` : ''}${M.marque}</button>${coeurPhoto(p)}</li>`;
const passe = (p, f) => (!f.type.size || f.type.has(typeDe(p))) && (!f.ep.size || f.ep.has(epaisseurDe(p))) && (!f.stash || faisable(p));
/* Les patrons choisis avec « Choisir », par leur numéro. null : on ne choisit pas. */
let lot = null;
const actifs = f => f.type.size + f.ep.size + (f.stash ? 1 : 0);
const dansCat = (p, c) => !c || (c === ' ' ? !p.cats.length : p.cats.includes(c));   // « » : tous ; une espace : sans catégorie (un nom de catégorie n'est jamais vide)
const patrons = () => d.favoris.map(complet);
/* Un patron retiré avec son cœur, dans la liste, y reste à sa place jusqu'à ce qu'on quitte l'onglet : retoucher le cœur le remet. {id: place} */
const laisses = new Map();
function patronsEtLaisses() {
  const L = patrons().filter(p => !laisses.has(p.id));
  [...laisses].sort((a, b) => a[1] - b[1]).forEach(([id, i]) => { const x = leFavori(id) || retires.get(id); if (x) L.splice(i, 0, complet(x)); });
  return L;
}
function source() {
  const mots = plat(recherche.texte()).split(/\s+/).filter(Boolean);
  return patronsEtLaisses().filter(p => dansCat(p, recherche.texte() ? '' : cat) && mots.every(x => plat(p.nom + ' ' + p.de).includes(x)));
}
function visibles() {
  const v = source().filter(p => passe(p, filtre)), t = $('fTri').value;
  return t === 'recent' ? v : v.sort((a, b) => a[t].localeCompare(b[t], 'fr') || a.nom.localeCompare(b.nom, 'fr'));
}
function message(titre, texte, bouton, action) {
  $('fMessage').innerHTML = `<div class="empty"><i class="ico aiguilles" aria-hidden="true"></i><h2>${esc(titre)}</h2>${texte ? `<p>${esc(texte)}</p>` : ''}${bouton ? `<button class="big primary">${esc(bouton)}</button>` : ''}</div>`;
  if (bouton) $('fMessage').querySelector('button').onclick = action;
}
const reessayer = () => { actualiser(); dessiner(); };
function dessiner() {
  const vide = !d || !d.favoris.length;
  $('fPartie').hidden = vide; $('fMoment').hidden = !d || !d.file.length;
  $('fMessage').innerHTML = '';
  if (d) dessinerApercu();
  majLot();
  if (vide) {
    if (!R.connecte()) return message('Connecte-toi à Ravelry pour voir tes patrons', '', 'Se connecter à Ravelry', connecter);
    if (lecture && !d) { $('fMessage').innerHTML = C.attente(6, 'Lecture de tes favoris'); return; }
    if (echec) return message(echec.code === 'reseau' ? 'Pas de connexion internet' : 'Ravelry n\'a pas répondu', echec.code === 'reseau' ? 'Tes favoris s\'afficheront ici, puis resteront disponibles sans réseau.' : echec.statut ? 'Erreur ' + echec.statut : '', 'Réessayer', reessayer);
    return message('Pas encore de favori', 'Ajoute un patron à tes favoris sur Ravelry : il apparaîtra ici.');
  }
  const P = patrons(), n = c => P.filter(p => dansCat(p, c)).length, sans = n(' ');
  const L = d.cats.map(c => ({v: c.id, nom: c.nom, n: n(c.id)})).filter(c => c.n);
  if (!(cat === ' ' ? sans && L.length : !cat || L.some(c => c.v === cat))) cat = '';
  $('fCats').hidden = !L.length;
  $('fCats').innerHTML = C.filtres([{v: '', nom: 'Tous', n: P.length}, ...(sans ? [{v: ' ', nom: 'Sans catégorie', n: sans}] : []), ...L], cat);
  const avis = [d.illisibles ? `${d.illisibles} ${mot(d.illisibles, 'catégorie')} de Ravelry ${d.illisibles > 1 ? 'n\'ont pas pu être lues' : 'n\'a pas pu être lue'}.` : '', echec ? (echec.code === 'reseau' ? 'Sans connexion : voici tes favoris du ' : 'Ravelry n\'a pas répondu : voici tes favoris du ') + new Date(d.t).toLocaleDateString('fr-FR', {day: 'numeric', month: 'long'}) + '.' : ''].filter(Boolean).join(' ');
  $('fAvis').hidden = !avis; $('fAvis').textContent = avis;
  const v = visibles(), a = actifs(filtre);
  $('fFiltrer').textContent = 'Filtres' + (a ? ` (${a})` : '');
  $('fCompte').textContent = combien(v.length);
  $('fCompte').hidden = !v.length || !(a || recherche.texte());   // sinon le nombre est déjà sur la catégorie
  $('fRien').hidden = v.length > 0; $('fRien').textContent = 'Aucun patron ne correspond.';
  C.poser($('fListe'), v.slice(0, montres).map(carte).join(''));
}
/* Un nouveau choix : la liste repart du début. */
function changer() { montres = PAS; dessiner(); return $('fListe').children; }
C.brancherFiltres($('fCats'), v => { cat = v; return changer(); });
$('fGerer').onclick = () => page('categories');
/* La recherche regarde dans tous les favoris, quelle que soit la catégorie. */
const recherche = C.brancherRecherche($('favoris-view'), 'f', {nom: 'Chercher dans tous mes favoris', ex: 'Patron ou créateur'}, changer);
$('fTri').onchange = () => M.derouler(changer());
$('fFiltrer').onclick = filtrer;
$('fListe').onclick = e => {
  const c = e.target.closest('[data-coeur]'), b = e.target.closest('[data-id]');
  if (lot) { if (b) { const id = +b.dataset.id; lot[lot.has(id) ? 'delete' : 'add'](id); majLot(); } return; }
  if (b) return ouvrir(+b.dataset.id);
  if (!c) return;
  const id = +c.dataset.coeur, L = patronsEtLaisses();
  if (!laisses.has(id)) laisses.set(id, L.findIndex(p => p.id === id));
  basculerFavori(L.find(p => p.id === id), c.querySelector('.trace'));
};
/* La suite de la liste s'ajoute un peu avant d'arriver en bas. */
new IntersectionObserver(L => {
  if (!L.some(x => x.isIntersecting) || !d || $('fPartie').hidden) return;
  const v = visibles(); if (montres >= v.length) return;
  $('fListe').insertAdjacentHTML('beforeend', v.slice(montres, montres += PAS).map(carte).join(''));
}, {rootMargin: '900px'}).observe($('fSuite'));

/* ---------- Choisir plusieurs patrons ----------
 * Une barre remplace celle du bas. Les patrons choisis le restent quand on change de catégorie, de filtre ou de recherche. */
function majLot() {
  if (lot) lot.forEach(id => { if (!leFavori(id)) lot.delete(id); });
  if (lot && $('fPartie').hidden) lot = null;
  $('favoris-view').classList.toggle('enlot', !!lot); $('lot').hidden = !lot; $('fActions').hidden = !!lot;
  if (visible() && !$('favoris-view').hidden) $('tabbar').hidden = !!lot;
  $('fListe').querySelectorAll('[data-id]').forEach(b => { if (lot) b.setAttribute('aria-pressed', lot.has(+b.dataset.id)); else b.removeAttribute('aria-pressed'); });
  if (!lot) return;
  $('lotNombre').textContent = lot.size ? `${combien(lot.size)} ${mot(lot.size, 'choisi')}` : 'Touche les patrons à ranger';
  ['lotRanger', 'lotFile', 'lotRetirer'].forEach(x => { $(x).disabled = !lot.size; });
}
const finLot = () => { lot = null; majLot(); };
$('fChoisir').onclick = () => { if (laisses.size) { laisses.clear(); dessiner(); } lot = new Set(); majLot(); };
$('lotFini').onclick = finLot;
$('lotRanger').onclick = () => choisirCats([...lot], {fini: finLot});
$('lotFile').onclick = () => {
  const L = [...lot].filter(id => !d.file.some(x => x.patron === id)).map(id => complet(leFavori(id)));
  finLot();
  if (L.length) attendre(L); else toast('Déjà dans la file d\'attente', true);
};
$('lotRetirer').onclick = async () => {
  const ids = [...lot], c = !recherche.texte() && d.cats.find(x => x.id === cat && !x.flou), n = c ? ids.filter(id => leFavori(id).cats.includes(c.id)).length : 0;
  const r = await C.ask({title: `Retirer ${combien(ids.length)} ?`, buttons: [...(n ? [{label: `Retirer de « ${c.nom} »`, value: 'cat', cls: 'primary'}] : []), {label: 'Supprimer de mes favoris', value: 'favoris', cls: 'danger'}, C.cancelBtn]});
  if (!r) return;
  finLot();
  if (r === 'cat') ranger(ids, new Map([[c.id, 0]]), [], `${combien(n)} ${mot(n, 'retiré')} de « ${c.nom} »`); else supprimerFavoris(ids);
};
/* Un envoi par patron. Au premier échec on s'arrête : ce qui est passé reste, et le message dit combien. */
async function chacun(L, faire, fait) {
  if (L.length > 3) toast(`Envoi de ${combien(L.length)} à Ravelry…`, false, true);
  let n = 0;
  try { for (const x of L) { await faire(x); n++; } } catch (e) {
    if (!n || e.code === 'cle') throw e;
    throw Object.assign(new Error(`${n} ${mot(n, 'patron')} sur ${L.length} ${mot(n, fait)} : réessaie pour les autres`), {code: 'partie'});
  }
}
function supprimerFavoris(ids) {
  const L = ids.map(leFavori).filter(Boolean), avant = [...d.favoris];
  d.favoris = d.favoris.filter(x => !L.includes(x)); L.forEach(x => retires.set(x.id, x));
  envoyer(() => chacun(L, async x => { if (x.favori) await R.retirerFavori(x.favori); x.favori = null; }, 'supprimé'),
    () => { const reste = L.filter(x => x.favori && !leFavori(x.id)); d.favoris = [...d.favoris.filter(x => !avant.includes(x)), ...avant.filter(x => reste.includes(x) || d.favoris.includes(x))]; },
    `${combien(L.length)} ${mot(L.length, 'supprimé')} de tes favoris`);
}

/* ---------- La fiche d'un patron ---------- */
function ouvrir(id) {
  const favori = leFavori(id) || (laisses.has(id) && retires.get(id)), p = favori ? complet(favori) : d.fiches[id];
  if (p) montrerPatron(p);
}
/* La fiche, avec la laine du stash qui convient le mieux. */
function montrerPatron(p) {
  const l = laineDe(p), ep = epaisseurDe(p);
  fiche(p, l ? {laine: l.laine, metres: l.metres, nom: l.nom} : {laine: null, metres: 0, dire: ep ? `Pas de laine ${ep} dans ton stash.` : ''},
    [['Épaisseur', p.epaisseur]]);
}

/* ---------- Le cœur et les catégories, dans la fiche ----------
 * L'écran change tout de suite, Ravelry suit. Les envois partent un par un, dans l'ordre ; si l'un échoue, l'écran revient à ce que Ravelry a conservé. */
let ouverte = null;
const retires = new Map();   // favoris retirés pendant cette visite : retoucher le cœur leur rend leurs catégories
const surRavelry = new WeakMap();   // catégories d'un favori telles que Ravelry les a, quand l'écran est en avance
const leFavori = id => d && d.favoris.find(x => x.id === id);
function envoyer(action, defaire, dire, suite) {   // suite : {nom, faire}, proposé dans le message quand c'est enregistré
  const ici = d;
  ecritures++; enAttente++;
  envois = envois.then(async () => {
    let echoue = null;
    try { if (d === ici) await action(); } catch (e) { echoue = e; }
    enAttente--;
    if (d !== ici) return;   // déconnexion entre-temps
    if (echoue) defaire();
    conserver(); redessiner();
    toast(!echoue ? dire : echoue.code === 'reseau' ? (navigator.onLine === false ? 'Pas de connexion internet : réessaie plus tard' : 'Ravelry n\'a pas répondu : réessaie dans un instant') : ['cle', 'partie'].includes(echoue.code) ? echoue.message : 'Ravelry n\'a pas enregistré ce changement', !echoue, false, echoue ? null : suite);
  });
  conserver(); redessiner();
}
/* Appelé par la fiche (patrons.js) à chaque affichage ; `revenir` la réaffiche. */
function brancher(p, revenir) {
  ouverte = {p, revenir, coeur: $('pCoeur')};
  relire();
  if (!d && R.connecte()) actualiser();   // fiche ouverte avant l'onglet Patrons : on ne sait pas encore si c'est un favori
  majFiche();
}
function majFiche() {
  if (!ouverte || !ouverte.coeur.isConnected) return;
  const {p, coeur} = ouverte, x = leFavori(p.id), noms = x ? d.cats.filter(c => x.cats.includes(c.id)).map(c => c.nom) : [];
  if (!d) return;
  majAttente(p);
  if (!coeur.firstChild) {
    coeur.innerHTML = `<button class="coeur" aria-label="Dans mes favoris"><i class="trace i-coeur" aria-hidden="true"></i>${M.marque}</button>`;
    coeur.firstChild.onclick = basculer;
  }
  coeur.firstChild.setAttribute('aria-pressed', !!x);
  $('pCats').innerHTML = x ? `<button class="valeur ouvre"><span>${noms.length > 1 ? 'Catégories' : 'Catégorie'}</span><b${noms.length ? '' : ' class="vide"'}>${esc(noms.join(', ') || 'À choisir')}</b></button>` : '';
  if (x) $('pCats').firstChild.onclick = () => choisirCats([p.id], {revenir: ouverte.revenir});
}
/* « Ajouter à la file d'attente », puis « Ajouté » : l'interrupteur reste le même élément, pour que le doigt le voie glisser. */
function majAttente(p) {
  const el = $('pAttente'), i = d.file.findIndex(x => x.patron === p.id);
  if (d.sansFile && !d.file.length) return;   // file illisible : on ne sait pas si le patron y est
  if (!el.firstChild) {
    el.innerHTML = '<label class="lbascule"><span></span><small></small><input type="checkbox" role="switch"></label>';
    el.querySelector('input').onchange = e => { if (e.target.checked) attendre([p]); else plusAttendre(p); };
  }
  el.querySelector('input').checked = i >= 0;
  el.querySelector('span').textContent = i < 0 ? 'Ajouter à la file d\'attente' : 'Ajouté à la file d\'attente';
  el.querySelector('small').textContent = i < 0 ? '' : `${i + 1} sur ${d.file.length}`;
}
function attendre(P) {
  const L = P.map(p => ({id: null, patron: p.id, nom: p.nom, photo: p.photo || '', rang: 0, infos: false}));
  d.file.push(...L);
  P.forEach(p => { if (!d.fiches[p.id]) d.fiches[p.id] = p; });
  envoyer(() => chacun(L, async x => { x.id = await R.ajouterFile(x.patron); }, 'ajouté'), () => { d.file = d.file.filter(k => !L.includes(k) || k.id); },
    L.length > 1 ? `${combien(L.length)} ajoutés à la file d'attente` : 'Ajouté à la file d\'attente');
}
async function plusAttendre(p) {
  const {revenir} = ouverte, L = d.file.filter(x => x.patron === p.id);
  if (L.some(x => x.infos)) {   // ce qui est noté dans la file ne se retrouve pas
    const oui = await C.ask({title: 'Retirer de la file d\'attente ?', text: 'Les informations notées dans la file sur Ravelry pour ce patron (laine, notes, dates) seront supprimées.', buttons: [{label: 'Retirer', value: true, cls: 'danger'}, C.cancelBtn]});
    if (!oui) return revenir();
  }
  const avant = [...d.file];
  d.file = d.file.filter(x => !L.includes(x));
  envoyer(async () => { for (const x of L) if (x.id) { await R.retirerFile(x.id); x.id = null; } },
    () => { const reste = L.filter(x => x.id); d.file = [...avant.filter(x => reste.includes(x) || d.file.includes(x)), ...d.file.filter(x => !avant.includes(x))]; }, 'Retiré de la file d\'attente');
  if (L.some(x => x.infos)) revenir();
}
const basculer = () => basculerFavori(ouverte.p, ouverte.coeur.querySelector('.trace'));
/* Le cœur posé sur la photo, le même dans toutes les listes de patrons. Toujours là : vide tant que les favoris ne sont pas lus. */
function coeurPhoto(p) {
  const oui = estFavori(p.id);
  return `<button class="vite" data-coeur="${p.id}" aria-pressed="${!!oui}" aria-label="${esc(p.nom)}, dans mes favoris"><i class="trace i-coeur" aria-hidden="true"></i>${M.marque}</button>`;
}
/* Les favoris ont changé : les cœurs suivent, sans redessiner les listes. */
function majCoeurs() {
  document.querySelectorAll('.vite[data-coeur]').forEach(b => { const oui = estFavori(+b.dataset.coeur); b.setAttribute('aria-pressed', !!oui); });
}
/* `trace` : le cœur touché, dans la fiche ou sur une photo. */
function basculerFavori(p, trace) {
  /* Touché avant la fin de la lecture : on l'attend, et un patron déjà en favori le reste. */
  if (!d) return actualiser().then(() => !d ? toast('Tes favoris n\'ont pas pu être lus. Réessaie dans un instant.') : leFavori(p.id) ? majCoeurs() : basculerFavori(p, trace));
  const x = leFavori(p.id);
  if (x) {
    const i = d.favoris.indexOf(x);
    d.favoris.splice(i, 1); retires.set(p.id, x);
    return envoyer(async () => { if (x.favori) await R.retirerFavori(x.favori); x.favori = null; }, () => { if (!leFavori(p.id)) d.favoris.splice(i, 0, x); }, 'Retiré de tes favoris');
  }
  const y = retires.get(p.id) || {...p, favori: null, cats: [], mots: [], commentaire: ''}, voulues = d.cats.filter(c => y.cats.includes(c.id));
  y.cats = voulues.map(c => c.id);
  d.favoris.unshift(y);
  if (!d.fiches[p.id]) d.fiches[p.id] = p;
  envoyer(async () => {
    if (y.favori) return;   // le retrait d'avant a échoué : il y est encore
    y.favori = await R.ajouterFavori(p.id, y.commentaire);
    const mots = y.mots; y.mots = []; surRavelry.set(y, []);
    await classer(y, voulues, mots);
  }, () => { if (y.favori) y.cats = surRavelry.get(y); else d.favoris = d.favoris.filter(k => k !== y); }, 'Ajouté à tes favoris',
    /* Depuis une photo, le message propose de le ranger tout de suite. Dans la fiche, la ligne « Catégorie » est déjà sous le cœur. */
    trace.closest('.vite') && !y.cats.length ? {nom: 'Choisir une catégorie', faire: () => { if (leFavori(p.id)) choisirCats([p.id], {revenir: fermerFeuille}); }} : null);
  const vu = trace.isConnected ? trace : [...document.querySelectorAll(`.vite[data-coeur="${p.id}"] .trace`)].find(x => x.offsetParent);   // la liste vient d'être redessinée
  if (vu) M.anime(vu, [{transform: 'scale(.8)'}, {transform: 'scale(1.15)', offset: .5}, {transform: 'none'}], 300);
}
/* Amène un favori aux catégories voulues sur Ravelry : un groupe s'il existe, sinon une étiquette. `mots` : les étiquettes à remettre d'abord. */
async function classer(x, voulues, mots = x.mots) {
  const la = new Set(surRavelry.get(x)), cle = m => m.toLowerCase();
  const etiqueter = async L => { await R.etiqueterFavori(x.favori, L); x.mots = L; };
  try {
    if (mots !== x.mots && mots.length) { await etiqueter(mots); mots.forEach(m => la.add(cle(m))); }
    for (const c of d.cats) {
      const dedans = voulues.includes(c);
      if (c.flou || dedans === la.has(c.id)) continue;
      if (c.neuve) { c.groupe = await R.creerGroupe(c.nom); delete c.neuve; }
      if (!dedans && x.mots.some(m => cle(m) === c.id)) await etiqueter(x.mots.filter(m => cle(m) !== c.id));
      if (c.groupe) await R.rangerFavori(c.groupe, x, dedans);
      else if (dedans) await etiqueter([...x.mots, c.nom]);
      la[dedans ? 'add' : 'delete'](c.id);
    }
  } finally { surRavelry.set(x, [...la]); }
}
/* Une ou plusieurs catégories, comme sur Ravelry, pour un patron (`revenir` : sa fiche) ou pour ceux qu'on a choisis (`fini`).
 * etats : {catégorie: 1 tous y sont, .5 une partie, 0 aucun}. Une nouvelle n'est créée là-bas qu'avec le bouton rouge. */
function choisirCats(ids, {revenir, fini}, etats, neuves = []) {
  const P = ids.map(leFavori).filter(Boolean);
  if (!etats) etats = new Map(d.cats.map(c => { const n = P.filter(x => x.cats.includes(c.id)).length; return [c.id, !n ? 0 : n === P.length ? 1 : .5]; }));
  const L = [...d.cats.filter(c => !c.flou), ...neuves];
  feuille(`${revenir ? '<button class="lretour" id="cRetour">‹ Retour</button><h2>Catégories</h2>' : `<h2>Ranger ${combien(P.length)}</h2>`}${L.length ? C.choix(L.map(c => C.ligneCase(`value="${esc(c.id)}"`, c.nom, C.texteCarte(c.nom), etats.get(c.id) === 1))) : ''}
    <button id="cNeuve" class="link">Nouvelle catégorie</button><div class="btns pvoir"><button id="cOk" class="big primary">${revenir ? 'Enregistrer' : 'Ranger'}</button></div>`);
  document.querySelectorAll('#dlgBody .choix input').forEach(b => { b.indeterminate = etats.get(b.value) === .5; b.onchange = () => { etats.set(b.value, b.checked ? 1 : 0); }; });
  if (revenir) $('cRetour').onclick = revenir;
  $('cNeuve').onclick = async () => {
    const r = await C.ask({title: 'Nouvelle catégorie', fields: [{label: 'Nom de la catégorie', placeholder: 'Ex. Cadeaux'}], buttons: [{label: 'Ajouter', value: true, cls: 'primary'}, C.cancelBtn]}), nom = r && r[0].trim();
    if (nom) { const k = nom.toLowerCase(); if (!L.some(c => c.id === k)) neuves.push({id: k, nom, neuve: true}); etats.set(k, 1); }
    choisirCats(ids, {revenir, fini}, etats, neuves);
  };
  $('cOk').onclick = () => { if (fini) { fermerFeuille(); fini(); } ranger(ids, etats, neuves, fini && `${combien(P.length)} ${mot(P.length, 'rangé')}`); if (revenir) revenir(); };
}
/* Une catégorie absente de `etats`, ou à .5, ne change pas. */
function ranger(ids, etats, neuves, dire) {
  neuves.forEach(c => { if (etats.get(c.id) === 1 && !d.cats.some(k => k.id === c.id)) d.cats.push(c); });
  const L = ids.map(leFavori).filter(Boolean).map(x => ({x, voulues: d.cats.filter(c => { const e = c.flou ? .5 : etats.get(c.id); return e === 1 || (e !== 0 && x.cats.includes(c.id)); })}))
    .filter(({x, voulues}) => x.cats.length !== voulues.length || !voulues.every(c => x.cats.includes(c.id)));
  if (!L.length) return;
  L.forEach(({x, voulues}) => { if (!surRavelry.has(x)) surRavelry.set(x, x.cats); x.cats = voulues.map(c => c.id); });
  envoyer(() => chacun(L, async ({x, voulues}) => { if (!x.favori) return; await classer(x, voulues); x.cats = voulues.map(c => c.id); }, 'rangé'),
    () => { L.forEach(({x}) => { x.cats = surRavelry.get(x); }); d.cats = d.cats.filter(c => !c.neuve); }, dire || (L[0].voulues.length > 1 ? 'Catégories enregistrées' : 'Catégorie enregistrée'));
}

/* ---------- La page « Mes catégories » ---------- */
const memeNom = (nom, sauf) => d.cats.some(c => c !== sauf && c.id === nom.toLowerCase());
const patronsDe = c => d.favoris.filter(x => x.cats.includes(c.id));
function afficherCats() {
  relire();
  const L = d ? d.cats : [];
  $('catAide').hidden = L.length < 2;
  C.poser($('catListe'), L.map(c => {
    const P = patronsDe(c), p = P.map(complet).find(x => x.photo);
    return `<li class="swipe">${C.actions([{nom: 'Supprimer', ico: 'supprimer', attrs: `data-sup="${esc(c.id)}"`}])}<button class="pcard ouvre" data-cat="${esc(c.id)}">${C.vignette(p ? photo(p.photo) : C.PELOTE)}${C.texteCarte(c.nom, c.flou ? 'Contenu illisible' : combien(P.length))}</button></li>`;
  }).join(''));
}
$('catListe').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.sup) { fermerCarte(); return supprimerCat(d.cats.find(c => c.id === b.dataset.sup)); }
  if (!fermerCarte()) modifierCat(d.cats.find(c => c.id === b.dataset.cat));   // un toucher referme d'abord la ligne ouverte
};
C.reordonner($('catListe'), (de, a) => { d.cats.splice(a, 0, ...d.cats.splice(de, 1)); d.ordre = d.cats.map(c => c.id); conserver(); redessiner(); });
$('catNeuve').onclick = async () => {
  const r = await C.ask({title: 'Nouvelle catégorie', fields: [{label: 'Nom de la catégorie', placeholder: 'Ex. Cadeaux'}], buttons: [{label: 'Ajouter', value: true, cls: 'primary'}, C.cancelBtn]}), nom = r && r[0].trim();
  if (!nom || !d) return;
  if (memeNom(nom)) return toast('Tu as déjà une catégorie avec ce nom');
  const c = {id: nom.toLowerCase(), nom, neuve: true};
  d.cats.push(c);
  envoyer(async () => { c.groupe = await R.creerGroupe(c.nom); delete c.neuve; }, () => { d.cats = d.cats.filter(k => k !== c); }, 'Catégorie ajoutée');
};
async function modifierCat(c) {
  const r = await C.ask({title: 'Modifier la catégorie', fields: [{label: 'Nom de la catégorie', value: c.nom}],
    buttons: [{label: 'Enregistrer', value: true, cls: 'primary'}, {label: 'Supprimer la catégorie', cls: 'danger', act: () => supprimerCat(c)}, C.cancelBtn]}), nom = r && r[0].trim();
  if (!nom || nom === c.nom) return;
  if (memeNom(nom, c)) return toast('Tu as déjà une catégorie avec ce nom');
  if (!c.groupe && /[\s,]/.test(nom)) return toast('Sur Ravelry, cette catégorie est une étiquette : choisis un seul mot');
  changerCat(c, nom);
}
async function supprimerCat(c) {
  const n = patronsDe(c).length, texte = [n || c.flou ? 'Tes patrons restent dans tes favoris.' : '', c.autres ? `Sur Ravelry, elle contient aussi ${c.autres} ${mot(c.autres, 'favori')} qui ne ${c.autres > 1 ? 'sont' : 'est'} pas ${c.autres > 1 ? 'des patrons' : 'un patron'}.` : ''].filter(Boolean).join(' ');
  if (await C.ask({title: `Supprimer « ${c.nom} » ?`, text: texte, buttons: [{label: 'Supprimer', value: true, cls: 'danger'}, C.cancelBtn]})) changerCat(c, null);
}
/* Renomme une catégorie, ou la supprime (nom : null) : son groupe, et l'étiquette de chaque favori qui la porte.
 * En cas d'échec au milieu, on remet l'écran comme avant et on relit Ravelry pour montrer ce qui est vraiment passé. */
function changerCat(c, nom) {
  const vieux = c.id, ancien = c.nom, neuf = nom && nom.toLowerCase(), ici = [...d.cats], ordre = d.ordre;
  const passer = (de, a) => { const f = L => L.flatMap(k => k !== de ? [k] : a ? [a] : []); [...new Set([...d.favoris, ...retires.values()])].forEach(x => { x.cats = f(x.cats); if (surRavelry.has(x)) surRavelry.set(x, f(surRavelry.get(x))); }); if (d.ordre) d.ordre = f(d.ordre); if (cat === de) cat = a || ''; };
  const membres = patronsDe(c);
  if (nom) Object.assign(c, {id: neuf, nom}); else d.cats = d.cats.filter(k => k !== c);
  if (neuf !== vieux) passer(vieux, neuf);
  envoyer(async () => {
    for (const x of d.favoris.filter(x => x.favori && x.mots.some(m => m.toLowerCase() === vieux))) {
      const mots = x.mots.flatMap(m => m.toLowerCase() !== vieux ? [m] : nom && !/[\s,]/.test(nom) ? [nom] : []);   // un nom en plusieurs mots ne peut être que celui du groupe
      if (c.groupe && nom && /[\s,]/.test(nom)) await R.rangerFavori(c.groupe, x, true);
      await R.etiqueterFavori(x.favori, mots); x.mots = mots;
    }
    if (c.groupe) await (nom ? R.renommerGroupe(c.groupe, nom) : R.supprimerGroupe(c.groupe));
  }, () => {
    if (nom) { if (neuf !== vieux) passer(neuf, vieux); Object.assign(c, {id: vieux, nom: ancien}); }
    else { d.cats = ici; membres.forEach(x => { if (!x.cats.includes(vieux)) x.cats = [...x.cats, vieux]; if (surRavelry.has(x)) surRavelry.set(x, x.cats); }); }
    d.ordre = ordre;
    actualiser();
  }, nom ? 'Catégorie renommée' : 'Catégorie supprimée');
}

/* ---------- La file d'attente ---------- */
const ficheFile = x => d.fiches[x.patron] || null;
function dessinerApercu() {
  C.poser($('fApercu'), d.file.slice(0, 4).map(x => `<span class="lphoto cliche">${photo(x.photo || (ficheFile(x) || {}).photo)}</span>`).join(''));
}
$('fMoment').onclick = () => { if (!lot) page('file'); };
function afficherFile() {
  relire();
  $('fileAide').hidden = !d || d.file.length < 2;
  if (!d || !d.file.length) { $('fileListe').innerHTML = '<li class="lvide">Aucun patron dans la file d\'attente.</li>'; return; }
  C.poser($('fileListe'), d.file.map((x, i) => {
    const p = ficheFile(x), l = p && laineDe(p), ok = p && faisable(p), ep = p && epaisseurDe(p);
    const dire = ok ? 'Stash : ' + l.nom : !p || !p.min || !ep ? (p && p.de) || '' : l ? `Il manque ${long(p.min - l.metres)} de laine` : `Laine ${ep} à prévoir`;
    return `<li><button class="pcard${p ? ' ouvre' : ''}" data-id="${p ? p.id : ''}"${p ? '' : ' aria-disabled="true"'}><b class="numero">${i + 1}</b>${C.vignette(x.photo || (p && p.photo) ? photo(x.photo || p.photo) : C.PELOTE)}<span class="ct"><strong>${esc(x.nom)}</strong>${dire ? `<span${ok ? ' class="stash"' : ''}>${esc(dire)}</span>` : ''}</span></button></li>`;
  }).join(''));
}
$('fileListe').onclick = e => { const b = e.target.closest('[data-id]'); if (b && b.dataset.id) ouvrir(+b.dataset.id); };
/* Le même geste que pour les catégories, mais Ravelry a un ordre pour la file : il est changé là-bas aussi. */
C.reordonner($('fileListe'), (de, a) => {
  const avant = [...d.file], [x] = d.file.splice(de, 1); d.file.splice(a, 0, x);
  envoyer(() => R.deplacerFile(x.id, a + 1), () => { const rang = k => { const i = avant.indexOf(k); return i < 0 ? avant.length : i; }; d.file.sort((k, l) => rang(k) - rang(l)); }, 'Ordre enregistré');
});

/* ---------- La feuille des filtres ----------
 * Comme dans « Que tricoter ? » : une ligne par critère, puis ses choix. Ici tout est déjà sur le téléphone, le nombre suit aussitôt. */
function filtrer() {
  const f = {type: new Set(filtre.type), ep: new Set(filtre.ep), stash: filtre.stash}, base = source();
  const GROUPES = [['type', 'Type d\'ouvrage', 'Tous', [...types.map(t => t[0]), 'Autre'], typeDe], ['ep', 'Épaisseur', 'Toutes', E.LISTE.map(e => e.ravelry), epaisseurDe]];
  const bouton = '<div class="btns pvoir"><button id="pVoir" class="big primary"><span></span></button></div>';
  const etat = () => { const n = base.filter(p => passe(p, f)).length, b = $('pVoir'); b.disabled = !n; b.firstElementChild.textContent = !n ? 'Aucun patron' : n === 1 ? 'Voir le patron' : `Voir les ${combien(n)}`; };
  const pret = () => { $('pVoir').onclick = () => { filtre = f; fermerFeuille(); M.derouler(changer()); }; etat(); };
  function criteres() {
    feuille(`<h2>Filtres</h2><label class="lbascule"><span>Avec la laine de mon stash</span><input id="fStash" type="checkbox" role="switch"${f.stash ? ' checked' : ''}></label>
      <div class="box valeurs">${GROUPES.map(([k, nom, tous, L], i) => { const v = L.filter(x => f[k].has(x)).join(', '); return `<button class="valeur ouvre" data-g="${i}"><span>${esc(nom)}</span><b${v ? '' : ' class="vide"'}>${esc(v || tous)}</b></button>`; }).join('')}</div>
      <button id="pZero" class="link"${actifs(f) ? '' : ' hidden'}>Retirer les filtres</button>${bouton}`);
    $('fStash').onchange = e => { f.stash = e.target.checked; $('pZero').hidden = !actifs(f); etat(); };
    document.querySelectorAll('#dlgBody [data-g]').forEach(b => { b.onclick = () => choisir(...GROUPES[+b.dataset.g]); });
    $('pZero').onclick = () => { f.type.clear(); f.ep.clear(); f.stash = false; criteres(); };
    pret();
  }
  /* Seulement ce qui existe dans la liste affichée, avec le nombre de patrons. Tout coché revient à ne pas trier. */
  function choisir(k, nom, tous, L, de) {
    const n = x => base.filter(p => de(p) === x).length, ici = L.filter(n);
    if (!ici.length) return toast('Ravelry n\'a pas encore donné ces informations');
    feuille(`<button class="lretour" id="pRetour">‹ Filtres</button>${C.titreGroupe(nom, ici.length, 'id="pTout"')}${C.choix(ici.map(x => C.ligneCase(`value="${esc(x)}"`, x, C.texteCarte(x, combien(n(x))), f[k].has(x))))}${bouton}`);
    const cases = [...document.querySelectorAll('#dlgBody .choix input')], tout = $('pTout');
    const lire = () => { f[k] = new Set(cases.filter(x => x.checked).map(x => x.value)); if (f[k].size === ici.length && ici.length > 1) f[k].clear(); if (tout) C.cocherTout(tout, cases); etat(); };
    cases.forEach(x => { x.onchange = lire; });
    if (tout) { C.cocherTout(tout, cases); tout.onchange = () => { cases.forEach(x => { x.checked = tout.checked; }); lire(); }; }
    $('pRetour').onclick = criteres;
    pret();
  }
  criteres();
}

/* ---------- Ouvrir l'onglet ----------
 * La copie du téléphone s'affiche tout de suite ; Ravelry est relu si elle date, ou si on tire pour rafraîchir. */
async function afficher(force) {
  laisses.clear();
  relire(); await lireStash();
  if (!R.connecte()) return dessiner();
  if (force || !d || d.arelire || Date.now() - d.t > FRAIS || Object.keys(d.fiches).length === 0) { const l = actualiser(); dessiner(); if (force) await l; } else dessiner();
}
function oublier() { d = null; retires.clear(); laisses.clear(); cat = ''; lot = null; recherche.fermer(); try { localStorage.removeItem(CLE); } catch (e) {} }
/* La page de la file, ouverte depuis l'onglet ou au rechargement (la laine du stash n'est alors pas encore lue). */
function pageFile() { afficherFile(); if (!laines.length) lireStash().then(afficherFile); }
/* La page des catégories, ouverte depuis l'onglet ou au rechargement. */
function pageCategories() { afficherCats(); if (!d) actualiser(); }
/* ---------- Pour les autres listes de patrons (Découvrir, « Que tricoter ? ») ---------- */
/* Lit le stash et les favoris s'ils ne sont pas encore connus. `change` est appelé quand ils arrivent. */
async function preparer() {
  relire(); await lireStash();
  if (!d || d.arelire) actualiser(); else apprendreStash().catch(() => {});
}
/* La plus grande longueur disponible dans chaque épaisseur : [{ep, metres}]. */
const stashParEpaisseur = () => [...laines.reduce((m, l) => m.set(l.ep, Math.max(m.get(l.ep) || 0, l.metres)), new Map())].map(([ep, metres]) => ({ep, metres}));
/* Les patrons des projets du carnet, par leur numéro chez Ravelry. */
const tricotes = async () => (await S.listProjets()).map(p => +(p.patron || {}).id).filter(Boolean);
/* Ce qu'on aime, pour gouts.js : les favoris, le plus récent d'abord, et les patrons de la file ou déjà tricotés. deja : tous leurs numéros. */
/* attendre : false quand on a déjà de quoi montrer. */
async function connus(attendre = true) {
  relire();
  if (!d) await actualiser();
  if (!d) { if (echec && echec.code !== 'http') throw echec; return {favoris: [], forts: [], deja: new Set()}; }
  const ids = [...new Set([...d.file.map(x => x.patron).filter(Boolean), ...await tricotes()])];
  if (attendre && lecture && [...d.favoris.map(p => p.id), ...ids].some(id => !(id in d.fiches) || ancienne(d.fiches[id]))) await lecture;   // sans les fiches, on ne connaît ni les types ni les caractéristiques
  return {favoris: patrons(), forts: ids.map(id => d.fiches[id]).filter(Boolean), deja: new Set([...d.favoris.map(p => p.id), ...ids])};
}
const estFavori = id => d ? !!leFavori(id) : null;   // null : on ne sait pas encore
return {coeurPhoto, preparer, connus, stashParEpaisseur, estFavori, basculerFavori, montrerPatron, laineFaisable: p => faisable(p) ? laineDe(p).nom : '', afficher, pageFile, pageCategories, actualiser, oublier, brancher};
};
