/*
 * « Que tricoter avec cette laine ? » : les patrons Ravelry faisables avec la longueur disponible.
 * app.js crée la page avec window.creerPatrons(outils) ; laines.js l'ouvre depuis la fiche d'une laine ; le réseau passe par ravelry.js.
 * La recherche part de la longueur seule. Le reste (type d'ouvrage, langue, épaisseur…) se choisit dans la feuille « Filtres », et l'ordre avec « Ranger par ».
 */
'use strict';
window.creerPatrons = ({montrer, visible, connecter}) => {
const S = window.Store, R = window.Ravelry, C = window.Composants, U = window.Unites;
const {$, esc, mot, toast, feuille, fermerFeuille} = C;

/* ---------- Filtres ----------
 * cle : le critère de Ravelry ; choix : [mot affiché, valeur chez Ravelry]. Plusieurs mots d'un même groupe : l'un ou l'autre.
 * Deux groupes peuvent partager un critère (pa) : il faut alors les deux. */
const ORDRES = [['projects', 'popularité'], ['recently-popular', 'tendance'], ['date', 'nouveauté']];   // « projects » : le nombre de fois où le patron a été tricoté
const DEPART = ORDRES[0][0];
const FILTRES = [
  {nom: 'Type d\'ouvrage', cle: 'pc', choix: [['Pull', 'pullover'], ['Gilet', 'cardigan'], ['Débardeur', 'vest'], ['Haut léger', 'tops'], ['Bonnet', 'hat'], ['Écharpe', 'scarf|cowl'], ['Châle', 'shawl-wrap'], ['Chaussettes', 'socks'], ['Gants et moufles', 'mittens|gloves|fingerless'], ['Couverture', 'blanket']]},
  {nom: 'Pour qui', cle: 'fit', choix: [['Adulte', 'adult'], ['Enfant', 'child'], ['Bébé', 'baby']]},
  {nom: 'Motif', cle: 'pa', choix: [['Rayures', 'stripes-colorwork'], ['Jacquard', 'stranded'], ['Torsades', 'cables'], ['Dentelle', 'lace']]},
  {nom: 'Façon de tricoter', cle: 'pa', choix: [['Sans couture', 'seamless'], ['De haut en bas', 'top-down']]},
  {nom: 'Langue du patron', cle: 'language', choix: [['Français', 'fr'], ['Anglais', 'en']]},
  {nom: 'Prix', cle: 'availability', choix: [['Gratuit', 'free'], ['Payant', '-free']]},
];
/* L'épaisseur de la laine, quand Ravelry la connaît : proposée, jamais imposée. */
const groupes = () => [...FILTRES, ...(epaisseur ? [{nom: 'Épaisseur de la laine', cle: 'weight', choix: [[`Comme la mienne (${epaisseur})`, epaisseur.toLowerCase().replace(/\s+/g, '-')]]}] : [])];
/* choix : ensemble de « numéro du groupe:valeur ». */
function criteres(choix, ordre) {
  const c = {sort: ordre};
  groupes().forEach((g, i) => { const v = g.choix.filter(x => choix.has(i + ':' + x[1])).map(x => x[1]).join('|'); if (v) c[g.cle] = c[g.cle] ? c[g.cle] + '+' + v : v; });
  return c;
}

/* ---------- La laine de départ ---------- */
let laine = null, metres = 0, epaisseur = '', choix = new Set(), ordre = DEPART;
const nb = n => (+n).toLocaleString('fr-FR', {maximumFractionDigits: 0});
const long = m => `${nb(U.metresAffiches(m))}\u00a0${U.pouces() ? 'yd' : 'm'}`;
const disponible = l => l.grammes && U.densite(l) ? l.grammes * U.densite(l) : l.pelotes && l.metrage ? l.pelotes * l.metrage : 0;
async function ouvrir(l) {
  laine = l; metres = disponible(l); epaisseur = ''; choix = new Set(); ordre = DEPART;
  $('patrons').innerHTML = ''; fermerFeuille(); montrer();
}
/* Longueur inconnue : Ravelry la connaît peut-être, sinon on la demande. */
async function preparer(n) {
  if (laine.ravelry.yarn) {
    const y = await R.metrage(laine.ravelry.yarn).catch(e => { if (e.code !== 'http') throw e; return {}; });
    if (n !== tour) return;
    epaisseur = y.epaisseur || '';
    if (!metres && y.metrage) {
      const frais = (await S.listLaines()).find(x => x.id === laine.id) || laine;
      if (!frais.metrage) frais.metrage = y.metrage;
      frais.parPelote = frais.parPelote || y.parPelote; await S.saveLaine(frais);
      laine = frais; metres = disponible(frais);
    }
  }
}
function demanderLongueur() {
  const une = laine.pelotes > 0, u = U.uniteMetrage();
  $('patrons').innerHTML = `<form id="pLongueur" class="box plongueur"><h2>Quelle longueur de laine as-tu ?</h2><label for="pMetres">${une ? 'Longueur d\'une pelote' : 'Longueur disponible'}, en ${u}</label>
    <input id="pMetres" type="number" inputmode="decimal" min="1" step="any" placeholder="${une ? 'Ex. 150' : 'Ex. 600'}"><p class="hint">Elle est écrite sur l'étiquette de la pelote, à côté du poids.</p><button class="big primary">Voir les patrons</button></form>`;
  $('pLongueur').onsubmit = async e => {
    e.preventDefault();
    const m = U.metresSaisis(parseFloat($('pMetres').value));
    if (!m) { $('pMetres').focus(); return toast('Indique une longueur pour continuer.'); }
    $('pMetres').blur();
    if (une) {   // une vraie information sur cette laine : elle est conservée
      const frais = (await S.listLaines()).find(x => x.id === laine.id) || laine;
      frais.metrage = m; await S.saveLaine(frais); laine = frais; metres = disponible(frais);
    } else metres = m;
    afficher();
  };
}

/* ---------- La page ---------- */
const PAR_PAGE = 20;
let tour = 0, liste = [], page = 0, total = 0, fini = false, enCours = false;   // `tour` : une réponse d'une recherche abandonnée est ignorée
const message = (titre, texte, bouton, action) => {
  $('patrons').innerHTML = `<div class="empty"><i class="ico aiguilles" aria-hidden="true"></i><h2>${esc(titre)}</h2>${texte ? `<p>${esc(texte)}</p>` : ''}<button class="big primary">${esc(bouton)}</button></div>`;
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
  if ($('pListe')) { guetteur.disconnect(); $('pListe').innerHTML = ''; $('pSuite').textContent = 'Recherche des patrons…'; }
  else $('patrons').innerHTML = '<p class="lvide" role="status">Recherche des patrons…</p>';
  try {
    if (!metres || !epaisseur) await preparer(n);
    if (n !== tour) return;
    if (!metres) return demanderLongueur();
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
/* Ce que ta longueur permet. Ravelry ne donne que la plus petite et la plus grande quantité du patron, pas une par taille. */
const assez = p => !p.min ? '' : !p.max ? `${long(p.min)} de laine` : p.max > metres ? 'Petites tailles seulement' : p.max > p.min ? 'Toutes les tailles' : `Il en restera ${long(metres - p.max)}`;
/* Le « # » dit à sw.js de ne pas conserver ces photos : on en voit défiler beaucoup, on en choisit peu. */
const photo = p => p.photo ? `<img src="${esc(p.photo)}#passage" alt="" loading="lazy" decoding="async">` : '<i class="ico yarn" aria-hidden="true"></i>';
const carte = p => `<li><button data-id="${p.id}"><span class="lphoto cliche">${photo(p)}</span><strong>${esc(p.nom)}</strong><span class="li">${esc(p.de)}</span><span class="li assez">${assez(p)}</span>${window.Mouvement.marque}</button></li>`;
function dessiner(neufs) {
  if (page === 1) {
    $('patrons').innerHTML = `<p class="pdepart" aria-live="polite"><strong>${nb(total)} ${mot(total, 'patron')}</strong> avec tes ${long(metres)} de ${esc(laine.nom)}</p>
      <div class="ranger pbarre"><button id="pFiltrer" class="big">Filtres${choix.size ? ` (${choix.size})` : ''}</button><label>Ranger par <select id="pOrdre">${ORDRES.map(([v, n]) => `<option value="${v}"${v === ordre ? ' selected' : ''}>${n}</option>`).join('')}</select></label></div>
      <ul id="pListe" class="lgrille deux"></ul><p id="pSuite" class="lvide" role="status"></p>`;
    $('pOrdre').onchange = () => { ordre = $('pOrdre').value; afficher(); };
    $('pFiltrer').onclick = filtrer;
    $('pListe').onclick = e => { const b = e.target.closest('[data-id]'); if (b) fiche(liste.find(p => String(p.id) === b.dataset.id)); };
    guetteur.disconnect(); guetteur.observe($('pSuite'));
  }
  $('pListe').insertAdjacentHTML('beforeend', neufs.map(carte).join(''));
  $('pSuite').innerHTML = !fini ? 'La suite arrive…' : liste.length ? '' : choix.size ? 'Aucun patron ne correspond à ces filtres.' : 'Aucun patron trouvé pour cette longueur.';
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
    $('pSuite').innerHTML = '<button class="link">Afficher la suite</button>';
    $('pSuite').firstChild.onclick = () => { $('pSuite').textContent = 'La suite arrive…'; guetteur.observe($('pSuite')); };
  }
}, {rootMargin: '600px'});
/* Une photo qui n'arrive pas laisse la place à la pelote. */
document.addEventListener('error', e => { if (e.target.tagName === 'IMG' && e.target.closest('.cliche')) e.target.outerHTML = '<i class="ico yarn" aria-hidden="true"></i>'; }, true);

/* ---------- La feuille des filtres ---------- */
function filtrer() {
  const c = new Set(choix); let essai = 0, minuteur;
  const mots = (g, i) => `<h3>${esc(g.nom)}</h3><div class="mots" role="group" aria-label="${esc(g.nom)}">${g.choix.map(([n, v]) => `<button type="button" data-g="${i}" data-v="${esc(v)}">${esc(n)}</button>`).join('')}</div>`;
  feuille(`<h2>Filtres</h2>${groupes().map(mots).join('')}<div class="btns pvoir"><button id="pVoir" class="big primary"><span></span></button><button id="pZero" class="link">Retirer les filtres</button></div>`);
  const boutons = [...document.querySelectorAll('#dlgBody .mots button')];
  const etat = n => { $('pVoir').disabled = n === 0; $('pVoir').firstElementChild.textContent = n === 0 ? 'Aucun patron' : n == null ? 'Voir les patrons' : n === 1 ? 'Voir le patron' : `Voir les ${nb(n)} patrons`; };
  const pareil = () => c.size === choix.size && [...c].every(x => choix.has(x));
  function maj() {
    boutons.forEach(b => b.setAttribute('aria-pressed', c.has(b.dataset.g + ':' + b.dataset.v)));
    $('pZero').hidden = !c.size;
    clearTimeout(minuteur); const n = ++essai;
    if (pareil()) return etat(total);
    etat(null);
    /* Le nombre suit chaque choix. S'il ne vient pas, le bouton marche quand même. */
    minuteur = setTimeout(() => R.patrons(metres, criteres(c, ordre), 1, 1, true).then(r => { if (n === essai && $('pVoir')) etat(r.total); }, () => {}), 350);
  }
  boutons.forEach(b => { b.onclick = () => {
    const k = b.dataset.g + ':' + b.dataset.v;
    if (!c.delete(k)) c.add(k);
    maj();
  }; });
  $('pZero').onclick = () => { c.clear(); maj(); };
  $('pVoir').onclick = () => {
    const rien = pareil(); clearTimeout(minuteur); essai++;
    fermerFeuille(); if (rien) return;
    choix = c; window.scrollTo(0, 0); afficher();
  };
  maj();
}

/* ---------- La fiche d'un patron ---------- */
function fiche(p) {
  const infos = [['Laine nécessaire', p.min ? p.max > p.min ? `${nb(U.metresAffiches(p.min))} à ${long(p.max)}` : long(p.min) : ''], ['Avec ta laine', p.max ? assez(p) : ''], ['Épaisseur', p.epaisseur], ['Aiguilles', p.aiguilles], ['Langue', p.langues], ['Prix', p.gratuit == null ? '' : p.gratuit ? 'Gratuit' : 'Payant']].filter(x => x[1]);
  feuille(`<span class="lphoto cliche grand">${photo(p)}</span><h2>${esc(p.nom)}</h2>${p.de ? `<p class="pde">${esc(p.de)}</p>` : ''}<dl class="fichel">${infos.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
    <div class="btns"><a class="big primary" href="${esc(p.url)}" target="_blank" rel="noopener">Voir le patron sur Ravelry</a></div>`);
}
return {ouvrir, afficher};
};
