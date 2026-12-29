/*
 * « Que tricoter avec cette laine ? » : les patrons Ravelry faisables avec la longueur disponible.
 * app.js crée la page avec window.creerPatrons(outils) ; laines.js l'ouvre depuis la fiche d'une laine ; le réseau passe par ravelry.js.
 * Les filtres, leur feuille et la fiche d'un patron servent aussi à l'onglet Découvrir (decouvrir.js) et aux favoris (favoris.js).
 * La recherche part toujours de la longueur et de l'épaisseur de la laine. Le reste (type d'ouvrage, langue…) se choisit dans la feuille « Filtres », et l'ordre avec « Ranger par ».
 */
'use strict';
window.creerPatrons = ({montrer, visible, connecter, favori, favoris}) => {
const S = window.Store, R = window.Ravelry, C = window.Composants, U = window.Unites, E = window.Epaisseurs;
const {$, esc, mot, toast, feuille, fermerFeuille} = C;

/* ---------- Filtres ----------
 * cle : le critère de Ravelry ; choix : [mot affiché, valeur chez Ravelry]. Plusieurs mots d'un même groupe : l'un ou l'autre.
 * Deux groupes peuvent partager un critère (pa) : il faut alors les deux. */
const ORDRES = [['projects', 'popularité'], ['recently-popular', 'tendance'], ['date', 'nouveauté']];   // « projects » : le nombre de fois où le patron a été tricoté
const DEPART = ORDRES[0][0];
const FILTRES = [
  {nom: 'Type d\'ouvrage', tout: 'Tous', cle: 'pc', choix: [['Pull', 'pullover'], ['Gilet', 'cardigan'], ['Débardeur', 'vest'], ['Haut léger', 'tops'], ['Robe', 'dress'], ['Jupe', 'skirt'], ['Bonnet', 'hat'], ['Écharpe', 'scarf|cowl'], ['Châle', 'shawl-wrap'], ['Chaussettes', 'socks'], ['Gants et moufles', 'mittens|gloves|fingerless'], ['Couverture', 'blanket'], ['Sac', 'bag'], ['Peluche', 'softies']]},
  {nom: 'Pour qui', tout: 'Tout le monde', cle: 'fit', choix: [['Adulte', 'adult'], ['Ado', 'teen'], ['Enfant', 'child'], ['Bébé', 'baby']]},
  {nom: 'Motif', tout: 'Tous', cle: 'pa', choix: [['Rayures', 'stripes-colorwork'], ['Jacquard', 'stranded'], ['Torsades', 'cables'], ['Dentelle', 'lace'], ['Côtes', 'ribbed'], ['Côtes anglaises', 'brioche-tuck'], ['Points en relief', 'textured']]},
  {nom: 'Encolure', tout: 'Toutes', cle: 'pa', choix: [['Ras du cou', 'crew-neck'], ['En V', 'v-neck'], ['Dégagée', 'scoop-neck'], ['Col roulé', 'turtle-neck']]},
  {nom: 'Manches', tout: 'Toutes', cle: 'pa', choix: [['Longues', 'long-sleeve'], ['Courtes', 'short-sleeve'], ['Sans manches', 'sleeveless']]},
  {nom: 'Construction', tout: 'Toutes', cle: 'pa', choix: [['De haut en bas', 'top-down'], ['De bas en haut', 'bottom-up'], ['Sans couture', 'seamless'], ['En rond', 'in-the-round'], ['Raglan', 'raglan-sleeve'], ['Empiècement rond', 'circular-yoke'], ['Manches montées', 'set-in-sleeve']]},
  {nom: 'Explications', tout: 'Toutes', cle: 'pa', choix: [['Écrites', 'written-pattern'], ['Diagramme', 'chart'], ['Photos', 'phototutorial'], ['Vidéo', 'video-tutorial']]},
  {nom: 'Langue', tout: 'Toutes', cle: 'language', choix: [['Français', 'fr'], ['Anglais', 'en'], ['Allemand', 'de'], ['Espagnol', 'es'], ['Italien', 'it'], ['Néerlandais', 'nl'], ['Danois', 'da'], ['Norvégien', 'no'], ['Suédois', 'sv']]},
  {nom: 'Prix', tout: 'Tous', cle: 'availability', choix: [['Gratuit', 'free'], ['Payant', '-free']]},
];
/* choix : ensemble de « numéro du groupe:valeur ». Rien de coché ou tout coché dans un groupe : le critère ne trie pas. */
const coches = (choix, g, i) => { const L = g.choix.filter(x => choix.has(i + ':' + x[1])); return L.length === g.choix.length ? [] : L; };
const actifs = (choix, groupes = FILTRES) => groupes.reduce((n, g, i) => n + coches(choix, g, i).length, 0);
/* Les critères de Ravelry pour ce qui est coché. */
function criteresDe(choix, groupes = FILTRES) {
  const c = {};
  groupes.forEach((g, i) => { const v = coches(choix, g, i).map(x => x[1]).join('|'); if (v) c[g.cle] = c[g.cle] ? c[g.cle] + '+' + v : v; });
  return c;
}
/* L'épaisseur et la longueur de la laine sont toujours appliquées, sans filtre à l'écran (décision de Camille). Découvrir a ses propres règles. */
const criteres = (choix, ordre) => ({sort: ordre, weight: epaisseur.split(' / ').map(x => x.toLowerCase().replace(/\s+/g, '-')).join('|'), ...criteresDe(choix)});

/* ---------- La laine de départ ---------- */
let laine = null, metres = 0, epaisseur = '', choix = new Set(), ordre = DEPART;
const nb = n => (+n).toLocaleString('fr-FR', {maximumFractionDigits: 0});
const long = m => `${nb(U.metresAffiches(m))}\u00a0${U.pouces() ? 'yd' : 'm'}`;
const disponible = l => l.grammes && U.densite(l) ? l.grammes * U.densite(l) : l.pelotes && l.metrage ? l.pelotes * l.metrage : 0;
async function ouvrir(l) {
  laine = l; metres = disponible(l); epaisseur = l.epaisseur || ''; choix = new Set(); ordre = DEPART;
  favoris().preparer();   // pour savoir quels cœurs remplir
  $('patrons').innerHTML = ''; fermerFeuille(); montrer();
}
/* Longueur ou épaisseur inconnue : Ravelry la connaît peut-être, sinon on la demande. Ce qu'on apprend est conservé avec la laine. */
const conserver = async infos => { const l = Object.assign((await S.listLaines()).find(x => x.id === laine.id) || laine, infos); await S.saveLaine(l); laine = l; metres = disponible(l) || metres; epaisseur = l.epaisseur || ''; };
async function preparer(n) {
  if (laine.ravelry.yarn) {
    const y = await R.metrage(laine.ravelry.yarn).catch(e => { if (e.code !== 'http') throw e; return {}; });
    if (n !== tour) return;
    const su = {};
    if (!epaisseur && y.epaisseur) su.epaisseur = y.epaisseur;
    if (!metres && y.metrage) { su.metrage = laine.metrage || y.metrage; su.parPelote = laine.parPelote || y.parPelote; }
    if (Object.keys(su).length) await conserver(su);
  }
}
function demanderLongueur() {
  const une = laine.pelotes > 0, u = U.uniteMetrage();
  $('patrons').innerHTML = `<form id="pLongueur" class="box plongueur"><h2>Quelle longueur de laine as-tu ?</h2><label for="pMetres">${une ? 'Longueur d\'une pelote' : 'Longueur disponible'}, en ${u}</label>
    <input id="pMetres" type="number" inputmode="decimal" min="1" step="any" placeholder="${une ? 'Ex. 150' : 'Ex. 600'}"><p class="hint">Elle est écrite sur l'étiquette de la pelote, à côté du poids.</p><button class="big primary">Voir les patrons</button></form>`;
  $('pLongueur').onsubmit = async e => {
    e.preventDefault();
    const m = U.metresSaisis(parseFloat($('pMetres').value));
    if (!m) { $('pMetres').focus(); return toast('Indique une longueur pour continuer.'); }
    $('pMetres').blur();
    if (une) await conserver({metrage: m}); else metres = m;   // la longueur d'une pelote est une vraie information sur cette laine
    afficher();
  };
}
/* La plus probable d'après le poids et la longueur est déjà cochée. */
function demanderEpaisseur() {
  const d = 100 * (U.densite(laine) || (laine.grammes ? metres / laine.grammes : 0)), ici = epaisseur || (d ? E.LISTE.find(x => d >= x.de).ravelry : '');
  $('patrons').innerHTML = `<div class="box plongueur"><h2>Quelle est l'épaisseur de ta laine ?</h2><p class="hint">Compare avec le poids et la longueur écrits sur l'étiquette de la pelote.</p>${C.unSeul(E.LISTE.map(x => [x.ravelry, `${x.mot} (${x.nom})`, `${x.de && x.a ? 'Environ ' : ''}${E.longueur(x)} pour 100 g`]), ici, 'Épaisseur de la laine')}</div>`;
  C.brancherUnSeul($('patrons'), async v => { await conserver({epaisseur: v, epaisseurDite: true}); $('patrons').innerHTML = ''; window.scrollTo(0, 0); afficher(); }, true);
}

/* ---------- La page ---------- */
const PAR_PAGE = 20;
let tour = 0, liste = [], page = 0, total = 0, fini = false, enCours = false;   // `tour` : une réponse d'une recherche abandonnée est ignorée
const message = (titre, texte, bouton, action) => {
  $('patrons').innerHTML = `<div class="empty"><i class="ico ${bouton === 'Réessayer' ? 'oieseule' : 'aiguilles'}" aria-hidden="true"></i><h2>${esc(titre)}</h2>${texte ? `<p>${esc(texte)}</p>` : ''}<button class="big primary">${esc(bouton)}</button></div>`;
  $('patrons').querySelector('button').onclick = action;
};
function erreur(e) {
  if (!R.connecte()) return sansCompte();
  if (e.code === 'reseau') return message('Pas de connexion internet', 'Les patrons viennent de Ravelry. Réessaie quand ton téléphone sera connecté.', 'Réessayer', afficher);
  message('Ravelry n\'a pas répondu', '', 'Réessayer', afficher);
}
const sansCompte = () => message('Connecte-toi à Ravelry pour voir les patrons', 'Les patrons et leurs photos viennent de Ravelry. L\'inscription y est gratuite.', 'Se connecter à Ravelry', connecter);
async function afficher() {
  const n = ++tour;
  if (!laine) return;
  if (!R.connecte()) return sansCompte();
  if (navigator.onLine === false) return erreur({code: 'reseau'});
  /* Un filtre ou un ordre vient de changer : la barre reste en place, seule la liste se vide. */
  if ($('pListe')) { guetteur.disconnect(); $('pListe').innerHTML = ''; $('pSuite').innerHTML = C.attente(6, 'Recherche des patrons'); }
  else $('patrons').innerHTML = C.attente(6, 'Recherche des patrons');
  try {
    if (!metres || !epaisseur) await preparer(n);
    if (n !== tour) return;
    if (!metres) return demanderLongueur();
    if (!epaisseur) return demanderEpaisseur();
    liste = []; page = 0; fini = false;
    await suite(n);
  } catch (e) { if (n === tour) erreur(e); }
}
async function suite(n = tour) {
  if (enCours === n || fini) return;
  enCours = n;
  try {
    const r = await R.patrons(metres, criteres(choix, ordre), page + 1, PAR_PAGE);
    if (n !== tour) return;
    const deja = new Set(liste.map(p => p.id)), neufs = r.liste.filter(p => !deja.has(p.id) && !(p.min > metres));
    page++; total = r.total; fini = page >= r.pages || !r.recus; liste.push(...neufs);
    dessiner(neufs);
  } finally { if (enCours === n) enCours = false; }
}
/* Rien à signaler quand tout se tricote avec ta laine : la liste n'affiche que les réserves.
 * Ravelry donne la plus petite et la plus grande quantité du patron, parfois une seule, jamais une par taille. */
const reserve = p => !p.min ? '<span class="li">Quantité de laine inconnue</span>' : p.max > metres ? '<span class="li reserve">Petites tailles seulement</span>' : '';
/* Le « # » dit à sw.js de ne pas conserver ces photos : on en voit défiler beaucoup, on en choisit peu. */
const photo = (p, src = p.photo) => src ? `<img src="${esc(src)}#passage" alt="" loading="lazy" decoding="async">` : '<i class="ico yarn" aria-hidden="true"></i>';
const carte = p => `<li><button data-id="${p.id}"><span class="lphoto cliche">${photo(p)}</span><strong>${esc(p.nom)}</strong><span class="li">${esc(p.de)}</span>${reserve(p)}${window.Mouvement.marque}</button>${favoris().coeurPhoto(p)}</li>`;
function dessiner(neufs) {
  if (page === 1) {
    $('patrons').innerHTML = `<p class="pdepart" aria-live="polite"><strong>${nb(total)} ${mot(total, 'patron')}</strong> pour tes ${long(metres)} de ${esc(laine.nom)}, épaisseur ${laine.epaisseurDite ? `<button id="pEpais" class="link">${esc(epaisseur)}</button>` : esc(epaisseur)}</p>
      <div class="ranger collant pbarre"><button id="pFiltrer" class="big">Filtres${actifs(choix) ? ` (${actifs(choix)})` : ''}</button><label>Ranger par <select id="pOrdre">${ORDRES.map(([v, n]) => `<option value="${v}"${v === ordre ? ' selected' : ''}>${n}</option>`).join('')}</select></label></div>
      <ul id="pListe" class="lgrille ppatrons"></ul><div id="pSuite" role="status"></div>`;
    $('pOrdre').onchange = () => { ordre = $('pOrdre').value; window.scrollTo(0, 0); afficher(); };
    $('pFiltrer').onclick = filtrer;
    if ($('pEpais')) $('pEpais').onclick = () => { tour++; guetteur.disconnect(); demanderEpaisseur(); };   // une réponse donnée à la main se corrige
    $('pListe').onclick = e => {
      const c = e.target.closest('[data-coeur]'), b = e.target.closest('[data-id]'), de = id => liste.find(p => String(p.id) === id);
      if (c) favoris().basculerFavori(de(c.dataset.coeur), c.querySelector('.trace')); else if (b) fiche(de(b.dataset.id));
    };
    guetteur.disconnect(); guetteur.observe($('pSuite'));
  }
  $('pListe').insertAdjacentHTML('beforeend', neufs.map(carte).join(''));
  $('pSuite').innerHTML = !fini ? C.attente(2, 'La suite arrive') : liste.length ? '' : `<p class="lvide rien">${actifs(choix) ? 'Aucun patron ne correspond à ces filtres.' : 'Aucun patron trouvé pour cette laine.'}</p>`;
  if (!fini) { guetteur.unobserve($('pSuite')); guetteur.observe($('pSuite')); }   // encore visible : la page suivante part aussitôt
}
/* La suite se charge un peu avant d'arriver en bas. */
const guetteur = new IntersectionObserver(async L => {
  if (!L.some(x => x.isIntersecting) || !visible() || fini || !page) return;
  const n = tour;
  try { await suite(n); }
  catch (e) {
    if (n !== tour || !$('pSuite')) return;
    guetteur.disconnect();
    $('pSuite').innerHTML = '<p class="lvide"><button class="link">Afficher la suite</button></p>';
    $('pSuite').querySelector('button').onclick = () => { $('pSuite').innerHTML = C.attente(2, 'La suite arrive'); guetteur.observe($('pSuite')); };
  }
}, {rootMargin: '600px'});
/* Une photo qui n'arrive pas laisse la place à la pelote. */
document.addEventListener('error', e => { if (e.target.tagName === 'IMG' && e.target.closest('.cliche')) e.target.outerHTML = '<i class="ico yarn" aria-hidden="true"></i>'; }, true);

/* ---------- La fiche d'un patron ----------
 * D'abord la question qu'on se pose : est-ce que j'ai assez de laine ? Puis les informations du patron, celles que Ravelry connaît. */
const verdict = (p, metres) => !p.min ? 'Ravelry n\'indique pas la quantité de laine' : p.min > metres ? 'Il manque de la laine pour ce patron' : p.max > metres ? 'Assez pour les petites tailles' : p.max > p.min ? 'Assez pour toutes les tailles' : 'Assez de laine pour ce patron';
/* Une quantité en longueur, comme sur Ravelry, puis en grammes de ta laine : c'est ce que dit la balance. */
function quantite(m, {laine, metres}) {
  const d = U.densite(laine) || (laine.grammes ? metres / laine.grammes : 0);
  return long(m) + (d ? ` · ${nb(m / d)}\u00a0g` : '');
}
function prix(p) {
  if (p.gratuit) return 'Gratuit';
  if (!p.prix) return '';
  try { return p.prix.toLocaleString('fr-FR', {style: 'currency', currency: p.monnaie}); } catch (e) { return ''; }   // monnaie inconnue
}
/* `pour` : la laine à comparer {laine, metres} ; laine absente : on dit seulement combien il en faut. `plus` : d'autres lignes de détails. */
function fiche(p, pour = {laine, metres}, plus = []) {
  const {metres} = pour;
  const langue = x => { const l = FILTRES.find(g => g.cle === 'language').choix.find(c => c[1] === x.code); return l ? l[0] : x.nom; };
  /* Ce qu'il reste ou ce qu'il manque : la différence des deux longueurs affichées, pour que le compte tombe juste. */
  const bilan = (nom, m) => {
    const d = U.metresAffiches(metres) - U.metresAffiches(m);
    return {nom, detail: long(m), ok: d >= 0, dire: d ? `${d > 0 ? 'il reste' : 'il manque'} ${nb(Math.abs(d))}\u00a0${U.pouces() ? 'yd' : 'm'}` : 'juste assez'};
  };
  const tailles = p.max > p.min ? [bilan('Petite taille', p.min), bilan('Grande taille', p.max)] : p.min ? [bilan('Ce patron', p.min)] : [];
  const auCrochet = p.technique === 'crochet';
  const infos = [['Technique', {knitting: 'Tricot', crochet: 'Crochet', 'machine-knitting': 'Tricot à la machine', 'loom-knitting': 'Tricotin'}[p.technique] || ''], ...plus, ['Tailles', p.tailles], [auCrochet ? 'Taille du crochet' : 'Aiguilles', p.aiguilles.map(x => `${String(x).replace('.', ',')}\u00a0mm`).join(', ')],
    ['Échantillon', p.mailles ? `${p.mailles} mailles${p.rangs ? ` et ${p.rangs} rangs` : ''} pour 10\u00a0cm` : ''], [p.conseillees.length > 1 ? 'Laines conseillées' : 'Laine conseillée', p.conseillees.join(', ')],
    ['Langue', p.langues.map(langue).filter(Boolean).join(', ')], ['Prix', prix(p)], [auCrochet ? 'Déjà crocheté' : 'Déjà tricoté', p.tricote ? `${nb(p.tricote)} fois` : '']].filter(x => x[1]);
  /* Plusieurs photos : la suivante dépasse à droite, on la fait glisser. Chacune s'ouvre en plein écran (data-photos, composants.js). */
  const vues = p.photos.length > 1 ? `<div class="vues" data-photos role="group" aria-label="Photos du patron">${p.photos.map((x, i) => `<button class="lphoto cliche" aria-label="Voir la photo ${i + 1} en plein écran">${photo(p, x)}</button>`).join('')}</div>` : p.photo ? `<div data-photos><button class="lphoto cliche grand" aria-label="Voir la photo en plein écran">${photo(p)}</button></div>` : `<span class="lphoto cliche grand">${photo(p)}</span>`;
  /* Le cœur, la catégorie et la file d'attente sont tenus par favoris.js. */
  feuille(`${vues}<div class="ptitre"><div><h2>${esc(p.nom)}</h2>${p.de ? `<p class="pde">${esc(p.de)}</p>` : ''}</div><span id="pCoeur"></span></div><div class="prange"><div id="pCats"></div><div id="pAttente"></div></div>
    <div class="box plaine">${pour.laine ? `<strong>${verdict(p, metres)}</strong><p>Stash : ${pour.nom ? esc(pour.nom) + ', ' : ''}${quantite(metres, pour)}</p>${tailles.length ? C.bilans(tailles) : ''}`
      : `<strong>${p.min ? 'Laine à prévoir : ' + (p.max > p.min ? `${long(p.min)} à ${long(p.max)}` : long(p.min)) : verdict(p, 0)}</strong>${pour.dire ? `<p>${esc(pour.dire)}</p>` : ''}`}</div>
    ${infos.length ? `<h3>Détails du patron</h3><dl class="fichel">${infos.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : ''}
    <div class="btns pvoir"><a id="pSite" class="big primary" href="${esc(p.url)}" target="_blank" rel="noopener">Voir le patron sur Ravelry</a></div>`);
  favori(p, () => fiche(p, pour, plus));
  $('pSite').onclick = e => C.ouvrirSite(e, {lien: p.url, ico: 'yarn', retour: () => fiche(p, pour, plus)});
}

/* ---------- La feuille des filtres ----------
 * D'abord une ligne par critère avec ce qui est choisi, comme « Détails du patron » ; toucher une ligne ouvre ses choix.
 * Le bouton du bas est le même aux deux étapes : on voit le nombre changer, et on peut partir voir la liste à tout moment. */
const filtrer = () => feuilleFiltres({groupes: FILTRES, choix, total, compter: c => R.patrons(metres, criteres(c, ordre), 1, 1, true).then(r => r.total), appliquer(c) { choix = c; window.scrollTo(0, 0); afficher(); }});
/* `compter(choix)` promet le nombre de patrons ; `appliquer(choix)` reçoit les nouveaux choix. `stash` : propose aussi « Avec la laine de mon stash », noté « stash » dans les choix. */
function feuilleFiltres({groupes, choix, total, compter: demander, appliquer, stash}) {
  const c = new Set(choix); let essai = 0, minuteur, nombre = total;
  const pareil = () => c.size === choix.size && [...c].every(x => choix.has(x));
  const bouton = '<div class="btns pvoir"><button id="pVoir" class="big primary"><span></span></button></div>';
  function etat(n) {
    nombre = n; const b = $('pVoir'); if (!b) return;
    b.disabled = n === 0; b.firstElementChild.textContent = n === 0 ? 'Aucun patron' : n == null ? 'Voir les patrons' : n === 1 ? 'Voir le patron' : `Voir les ${nb(n)} patrons`;
  }
  /* Le nombre suit chaque choix. S'il ne vient pas, le bouton marche quand même. */
  function compter() {
    clearTimeout(minuteur); const n = ++essai;
    if (pareil()) return etat(total);
    etat(null);
    minuteur = setTimeout(() => demander(c).then(x => { if (n === essai) etat(x); }, () => {}), 350);
  }
  function voir() {
    const rien = pareil(); clearTimeout(minuteur); essai++;
    fermerFeuille(); if (rien) return;
    appliquer(c);
  }
  function criteresChoisis() {
    const ligne = (g, i) => { const v = coches(c, g, i).map(x => x[0]).join(', '); return `<button class="valeur ouvre" data-g="${i}"><span>${esc(g.nom)}</span><b${v ? '' : ' class="vide"'}>${esc(v || g.tout)}</b></button>`; };
    feuille(`<h2>Filtres</h2>${stash ? `<label class="lbascule"><span>Avec la laine de mon stash</span><input id="pStash" type="checkbox" role="switch"${c.has('stash') ? ' checked' : ''}></label>` : ''}<div class="box valeurs">${groupes.map(ligne).join('')}</div><button id="pZero" class="link"${c.size ? '' : ' hidden'}>Retirer les filtres</button>${bouton}`);
    document.querySelectorAll('#dlgBody [data-g]').forEach(b => { b.onclick = () => choisir(+b.dataset.g); });
    if (stash) $('pStash').onchange = e => { c[e.target.checked ? 'add' : 'delete']('stash'); $('pZero').hidden = !c.size; compter(); };
    $('pZero').onclick = () => { c.clear(); compter(); criteresChoisis(); };
    $('pVoir').onclick = voir; etat(nombre);
  }
  function choisir(i) {
    const g = groupes[i];
    feuille(`<button class="lretour" id="pRetour">‹ Filtres</button>${C.titreGroupe(g.nom, g.choix.length, 'id="pTout"')}${C.choix(g.choix.map(([n, v]) => C.ligneCase(`value="${esc(v)}"`, n, C.texteCarte(n), c.has(i + ':' + v))))}${bouton}`);
    const cases = [...document.querySelectorAll('#dlgBody .choix input')], tout = $('pTout');
    const lire = () => { cases.forEach(x => c[x.checked ? 'add' : 'delete'](i + ':' + x.value)); C.cocherTout(tout, cases); compter(); };
    cases.forEach(x => { x.onchange = lire; }); C.cocherTout(tout, cases);
    tout.onchange = () => { cases.forEach(x => { x.checked = tout.checked; }); lire(); };
    $('pRetour').onclick = criteresChoisis;
    $('pVoir').onclick = voir; etat(nombre);
  }
  criteresChoisis();
}
return {ouvrir, afficher, fiche, disponible, TYPES: FILTRES[0].choix, FILTRES, ORDRES, actifs, criteresDe, feuilleFiltres};
};
