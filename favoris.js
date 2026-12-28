/*
 * L'onglet Patrons : la file d'attente et les favoris de Ravelry, par catégorie. Pour l'instant on lit seulement : rien n'est modifié sur Ravelry.
 * app.js crée l'écran avec window.creerFavoris(outils) ; le réseau passe par ravelry.js ; la fiche d'un patron est celle de patrons.js.
 *
 * Tout est recopié sur le téléphone (localStorage « tricot-favoris ») pour s'ouvrir tout de suite et sans réseau :
 *   {user, t, favoris: [patron + {favori, cats}], cats: [{id, nom}], file: [{id, patron, nom, photo}], fiches: {id: patron}, sansFile, illisibles}
 *   fiches : ce que la liste des favoris ne dit pas (laine, type d'ouvrage…), demandé une seule fois par patron. false : patron retiré de Ravelry.
 * Cette copie se refait depuis Ravelry : elle n'est pas dans les sauvegardes.
 */
'use strict';
window.creerFavoris = ({fiche, types, disponible, visible, connecter, file: ouvrirFile}) => {
const S = window.Store, R = window.Ravelry, C = window.Composants, U = window.Unites, E = window.Epaisseurs, M = window.Mouvement;
const {$, esc, mot, toast, feuille, fermerFeuille} = C;
const CLE = 'tricot-favoris', FRAIS = 10 * 60000, PAS = 40;
const plat = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/’/g, '\'');
const nb = n => (+n).toLocaleString('fr-FR', {maximumFractionDigits: 0}), combien = n => `${nb(n)} ${mot(n, 'patron')}`;
const long = m => `${nb(U.metresAffiches(m))}\u00a0${U.pouces() ? 'yd' : 'm'}`;

/* ---------- La copie du téléphone ---------- */
let d = null;
function relire() {
  if (d && d.user === R.pseudo()) return;
  d = null;
  try { const x = JSON.parse(localStorage.getItem(CLE)); if (x && x.user === R.pseudo()) d = x; } catch (e) {}
}
/* Plus de place : l'écran marche quand même, il relira Ravelry la prochaine fois. */
function conserver() { try { localStorage.setItem(CLE, JSON.stringify(d)); } catch (e) {} }

/* ---------- Un patron et la laine du stash ---------- */
let laines = [];
const complet = p => { const f = d.fiches[p.id] || {}; return {...p, ...f, photo: f.photo || p.photo, favori: p.favori, cats: p.cats || []}; };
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
    const r = await R.favoris();
    if (R.pseudo() !== user) return;
    if (d && r.sansFile) Object.assign(r, {file: d.file});   // la file n'est pas venue cette fois : on montre la dernière connue
    d = {user, t: Date.now(), fiches: (d && d.fiches) || {}, ...r};
    conserver(); redessiner();
    const manque = [...new Set([...d.favoris.map(p => p.id), ...d.file.map(x => x.patron).filter(Boolean)])].filter(id => !(id in d.fiches));
    while (manque.length) {
      const ids = manque.splice(0, 40), f = await R.fichesPatrons(ids);
      if (R.pseudo() !== user) return;
      ids.forEach(id => { d.fiches[id] = f[id] || false; });
      conserver(); redessiner();
    }
    await apprendreStash();
  } catch (e) { echec = e; }
}

/* ---------- L'écran ---------- */
let cat = '', filtre = {type: new Set(), ep: new Set(), stash: false}, montres = PAS;
const redessiner = () => { if (visible()) { dessiner(); afficherFile(); } };
/* Photo conservée par sw.js, pour la revoir sans réseau. Celle qui n'arrive pas laisse la place à la pelote (patrons.js). */
const photo = src => src ? `<img src="${esc(src)}" alt="" loading="lazy" decoding="async">` : '<i class="ico yarn" aria-hidden="true"></i>';
const carte = p => `<li><button data-id="${p.id}"><span class="lphoto cliche">${photo(p.photo)}</span><strong>${esc(p.nom)}</strong><span class="li">${esc(p.de)}</span>${faisable(p) ? `<span class="li stash">Stash : ${esc(laineDe(p).nom)}</span>` : ''}${M.marque}</button></li>`;
const passe = (p, f) => (!f.type.size || f.type.has(typeDe(p))) && (!f.ep.size || f.ep.has(epaisseurDe(p))) && (!f.stash || faisable(p));
const actifs = f => f.type.size + f.ep.size + (f.stash ? 1 : 0);
const dansCat = (p, c) => !c || (c === ' ' ? !p.cats.length : p.cats.includes(c));   // « » : tous ; une espace : sans catégorie (un nom de catégorie n'est jamais vide)
const patrons = () => d.favoris.map(complet);
function source() {
  const mots = plat($('fCherche').value).split(/\s+/).filter(Boolean);
  return patrons().filter(p => dansCat(p, cat) && mots.every(x => plat(p.nom + ' ' + p.de).includes(x)));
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
  if (vide) {
    if (!R.connecte()) return message('Connecte-toi à Ravelry pour voir tes patrons', '', 'Se connecter à Ravelry', connecter);
    if (lecture && !d) { $('fMessage').innerHTML = '<p class="lvide" role="status">Lecture de tes favoris…</p>'; return; }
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
  $('fRien').hidden = v.length > 0; $('fRien').textContent = 'Aucun patron ne correspond.';
  C.poser($('fListe'), v.slice(0, montres).map(carte).join(''));
}
/* Un nouveau choix : la liste repart du début. */
function changer() { montres = PAS; dessiner(); return $('fListe').children; }
C.brancherFiltres($('fCats'), v => { cat = v; return changer(); });
$('fCherche').oninput = changer;
$('fTri').onchange = () => M.derouler(changer());
$('fFiltrer').onclick = filtrer;
$('fListe').onclick = e => { const b = e.target.closest('[data-id]'); if (b) ouvrir(+b.dataset.id); };
/* La suite de la liste s'ajoute un peu avant d'arriver en bas. */
new IntersectionObserver(L => {
  if (!L.some(x => x.isIntersecting) || !d || $('fPartie').hidden) return;
  const v = visibles(); if (montres >= v.length) return;
  $('fListe').insertAdjacentHTML('beforeend', v.slice(montres, montres += PAS).map(carte).join(''));
}, {rootMargin: '900px'}).observe($('fSuite'));

/* ---------- La fiche d'un patron ---------- */
function ouvrir(id) {
  const favori = d.favoris.find(x => x.id === id), p = favori ? complet(favori) : d.fiches[id]; if (!p) return;
  const l = laineDe(p), ep = epaisseurDe(p), noms = d.cats.filter(c => (p.cats || []).includes(c.id)).map(c => c.nom), i = d.file.findIndex(x => x.patron === id);
  fiche(p, l ? {laine: l.laine, metres: l.metres, nom: l.nom} : {laine: null, metres: 0, dire: ep ? `Pas de laine ${ep} dans ton stash.` : ''},
    [[noms.length > 1 ? 'Catégories' : 'Catégorie', noms.join(', ')], ['File d\'attente', i < 0 ? '' : `${i + 1} sur ${d.file.length}`], ['Épaisseur', p.epaisseur]]);
}

/* ---------- La file d'attente ---------- */
const ficheFile = x => d.fiches[x.patron] || null;
function dessinerApercu() {
  const faits = d.file.filter(x => { const p = ficheFile(x); return p && faisable(p); }).length;
  C.poser($('fApercu'), d.file.slice(0, 4).map(x => `<span class="lphoto cliche">${photo(x.photo || (ficheFile(x) || {}).photo)}</span>`).join(''));
  $('fDetail').textContent = combien(d.file.length) + (faits ? `, dont ${faits} avec la laine de ton stash` : '');
}
$('fMoment').onclick = () => ouvrirFile();
function afficherFile() {
  relire();
  if (!d || !d.file.length) { $('fileListe').innerHTML = '<li class="lvide">Aucun patron dans ta file d\'attente.</li>'; return; }
  C.poser($('fileListe'), d.file.map((x, i) => {
    const p = ficheFile(x), l = p && laineDe(p), ok = p && faisable(p), ep = p && epaisseurDe(p);
    const dire = ok ? 'Stash : ' + l.nom : !p || !p.min || !ep ? (p && p.de) || '' : l ? `Il manque ${long(p.min - l.metres)} de laine` : `Laine ${ep} à prévoir`;
    return `<li><button class="pcard${p ? ' ouvre' : ''}" data-id="${p ? p.id : ''}"${p ? '' : ' disabled'}><b class="numero">${i + 1}</b>${C.vignette(x.photo || (p && p.photo) ? photo(x.photo || p.photo) : C.PELOTE)}<span class="ct"><strong>${esc(x.nom)}</strong>${dire ? `<span${ok ? ' class="stash"' : ''}>${esc(dire)}</span>` : ''}</span></button></li>`;
  }).join(''));
}
$('fileListe').onclick = e => { const b = e.target.closest('[data-id]'); if (b && b.dataset.id) ouvrir(+b.dataset.id); };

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
  relire(); await lireStash();
  if (!R.connecte()) return dessiner();
  if (force || !d || Date.now() - d.t > FRAIS || Object.keys(d.fiches).length === 0) { const l = actualiser(); dessiner(); if (force) await l; } else dessiner();
}
function oublier() { d = null; cat = ''; try { localStorage.removeItem(CLE); } catch (e) {} }
/* La page de la file, ouverte depuis l'onglet ou au rechargement (la laine du stash n'est alors pas encore lue). */
function pageFile() { afficherFile(); if (!laines.length) lireStash().then(afficherFile); }
return {afficher, pageFile, actualiser, oublier};
};
