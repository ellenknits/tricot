{
'use strict';
const C = window.Composants;   // feuilles, cartes, listes, gestes : composants.js
const {$, esc, mot, toast, ask, cancelBtn, feuille, fermerFeuille} = C;
/* Un chiffre et son étiquette accordée : <b id="…">3</b><small>rangs en tout</small> */
const chiffre = (id, n, m, suite = '') => { $(id).textContent = n; $(id).nextElementSibling.textContent = mot(n, m) + suite; };
const M = window.Mouvement;   // animations et petite sensation dans la main
const S = window.Store;   // toute la lecture/écriture passe par store.js
const U = window.Unites;   // cm ou inches, grammes ou métrage

/* ---------- Mise en forme ---------- */
const fmtTime = ms => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const fmtDur = ms => { const m = Math.round(ms / 60000), h = Math.floor(m / 60); return h ? `${h} h ${String(m % 60).padStart(2, '0')}` : `${m} min`; };
const fmtDate = t => new Date(t).toLocaleString('fr-FR', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'});
const fmtJour = t => new Date(t).toLocaleDateString('fr-FR', {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'});
const fmtHeure = t => new Date(t).toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'});

function copyText(txt) {
  const fallback = () => {
    const ta = document.createElement('textarea'); ta.value = txt; ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;opacity:0;top:0'; document.body.append(ta);
    ta.select(); ta.setSelectionRange(0, txt.length);
    let ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
    ta.remove(); toast(ok ? 'Copié !' : 'Copie impossible, sélectionne le texte à la main');
  };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(() => toast('Copié !', true), fallback);
  else fallback();
}

/* ---------- Garder l'écran allumé (Profil, Préférences) ----------
 * iOS relâche le verrou dès qu'on quitte le carnet, parfois sans prévenir ou en prévenant après le retour.
 * On ne se fie donc jamais à un ancien verrou : on en reprend un à chaque retour, et au toucher s'il a plus d'une minute.
 * iOS peut refuser une demande faite sans toucher : le prochain toucher la refait. */
const Ecran = (() => {
  const CLE = 'tricot-ecran', possible = 'wakeLock' in navigator;
  let lock = null, depuis = 0, enCours = false, refaire = false, actif = true;
  try { actif = localStorage.getItem(CLE) !== 'non'; } catch (e) {}
  const voulu = () => possible && actif && document.visibilityState === 'visible';
  const relacher = l => { if (l && !l.released) l.release().catch(() => {}); };
  function lacher() { const l = lock; lock = null; relacher(l); }
  async function tenir(neuf) {
    if (!voulu() || (!neuf && lock && !lock.released)) return;
    if (enCours) { refaire = refaire || !!neuf; return; }
    enCours = true;
    try {
      const l = await navigator.wakeLock.request('screen');
      if (voulu()) { const ancien = lock; lock = l; depuis = Date.now(); relacher(ancien); } else relacher(l);   // le nouveau d'abord : l'écran ne reste jamais sans verrou
    } catch (e) {}
    enCours = false;
    if (refaire) { refaire = false; tenir(true); }
  }
  const toucher = () => tenir(Date.now() - depuis > 60000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tenir(true); else lacher(); });
  addEventListener('pageshow', e => { if (e.persisted) tenir(true); });
  document.addEventListener('touchend', toucher, {passive: true});
  document.addEventListener('click', toucher);
  setInterval(() => tenir(), 10000);   // relâché pendant qu'on tricote : repris avant que l'iPhone s'éteigne (30 s au plus court)
  tenir();
  return {
    possible, actif: () => actif,
    choisir(oui) { actif = oui; try { if (oui) localStorage.removeItem(CLE); else localStorage.setItem(CLE, 'non'); } catch (e) {} if (oui) tenir(true); else lacher(); },
  };
})();
document.addEventListener('visibilitychange', () => renderTime());

/* ---------- État ---------- */
let cur = null;      // projet ouvert
let urls = [];       // URLs d'images à libérer
let photoList = [];
const vignettes = new Map();   // photo de couverture déjà montrée : id de projet -> {cle, url}, pour réafficher la liste sans clignoter
const PELOTE = C.PELOTE;
let ravCherche = new Set();   // projets Ravelry déjà interrogés pour leur photo pendant cette visite
async function fillThumbs(projets) {
  for (const p of projets) {
    try {
      /* Un projet peut être là deux fois : dans « En ce moment » et dans la liste. */
      const els = [...document.querySelectorAll(`[data-ph="${CSS.escape(p.id)}"]`)], el = els[0];
      if (!el || cur) continue;
      const ph = (await S.listPhotos(p.id)).sort((a, b) => a.t - b.t)[0];
      const deja = vignettes.get(p.id);
      if (ph && deja && deja.cle === ph.id) continue;
      let u = '';
      if (ph) u = URL.createObjectURL(await shrink(ph.blob, false, 360));   // en petit : une grande photo met un instant à s'afficher
      else {
        /* Projet relié à Ravelry sans photo connue : on va la chercher une fois (si connecté et en ligne). */
        if (!p.ravelry.photo && p.ravelry.id && R.pret && R.connecte() && navigator.onLine !== false && !ravCherche.has(p.id)) {
          ravCherche.add(p.id);
          const info = await R.projet(p.ravelry.id).catch(() => null);
          if (info && info.photo) { const frais = await S.getProjet(p.id); if (frais) { frais.ravelry.photo = info.photo; await S.saveProjet(frais); } p.ravelry.photo = info.photo; }
        }
        u = p.ravelry.photo;   // photo Ravelry (gardée en cache par sw.js pour le hors ligne)
      }
      if (deja && deja.url === u) continue;
      const garder = v => { if (deja && deja.url.startsWith('blob:')) URL.revokeObjectURL(deja.url); if (v) vignettes.set(p.id, v); else vignettes.delete(p.id); };
      const pelote = () => els.forEach(e => { const i = e.querySelector('img'); if (i) i.outerHTML = PELOTE; });
      if (!u) { garder(null); pelote(); continue; }
      if (cur || !el.isConnected) { if (ph) URL.revokeObjectURL(u); continue; }
      const img = new Image();
      img.alt = ''; img.decoding = 'sync';
      /* Photo du téléphone illisible : on essaie la photo Ravelry, sinon la pelote. */
      img.onerror = () => { if (ph && p.ravelry.photo && img.src !== p.ravelry.photo) img.src = p.ravelry.photo; else { garder(null); pelote(); } };
      img.onload = () => { garder({cle: ph ? ph.id : u, url: img.src}); els.forEach((e, i) => { const a = e.querySelector('img,.def'); if (a && a !== img) a.replaceWith(i ? img.cloneNode() : img); }); };
      img.src = u;
    } catch (e) {}
  }
}
const save = () => { const p = cur; return S.saveProjet(p).then(() => lien.change(p)); };   // lien.js : une nouveauté pour Ravelry part toute seule si le projet est synchronisé

/* ---------- Liste des projets ---------- */
/* ---------- Navigation : onglets du bas (Projets / Patrons / Découvrir / Laines / Outils) et vue projet ---------- */
let vue = '';   // rien d'affiché tant que le carnet s'ouvre
/* Projet affiché en ce moment, et hauteur de la page. iOS ferme souvent l'application en arrière-plan (une vidéo suffit)
 * et la relance à son adresse de départ : on s'en sert pour revenir au même endroit. Vide sur les autres écrans. */
const OUVERT = 'tricot-ouvert';
const lireOuvert = () => { try { return JSON.parse(localStorage.getItem(OUVERT)) || {}; } catch (e) { return {}; } };
function retenirOuvert() {
  try { if (vue === 'projet' && cur) localStorage.setItem(OUVERT, JSON.stringify({id: cur.id, y: C.hauteurPage()})); else localStorage.removeItem(OUVERT); } catch (e) {}
}
document.addEventListener('visibilitychange', () => { if (vue && document.visibilityState === 'hidden') retenirOuvert(); });
addEventListener('pagehide', () => { if (vue) retenirOuvert(); });
/* Les écrans. Un onglet a son bouton en bas ; une page s'ouvre par-dessus un onglet, avec une flèche, et repart en glissant vers la droite.
 * Pour ajouter une page : un <main id="…" class="page" hidden> dans index.html, une ligne dans PAGES, et c'est tout :
 * l'entrée, le retour, la hauteur retrouvée et le rafraîchissement suivent. On l'ouvre avec ouvrirPage('son nom').
 *   de : l'onglet d'où elle vient ; barre : la barre du bas reste affichée ; afficher : la remplit ; adresse : pour y revenir au rechargement. */
const ONGLETS = {
  liste: {ecran: 'list-view', bouton: 'navProjets', ouvrir: y => showList(y)},
  favoris: {ecran: 'favoris-view', bouton: 'navFavoris', titre: 'Patrons', adresse: '#patrons', ouvrir: (y, force) => showFavoris(y, force)},   // seulement avec un compte Ravelry
  decouvrir: {ecran: 'decouvrir-view', bouton: 'navDecouvrir', titre: 'Découvrir', adresse: '#decouvrir', ouvrir: (y, force) => showDecouvrir(y, force)},   // avec un compte Ravelry, comme Patrons
  laines: {ecran: 'laines-view', bouton: 'navLaines', titre: 'Laines', adresse: '#laines', ouvrir: (y, force) => showLaines(y, force)},
  boite: {ecran: 'boite-view', bouton: 'navOutils', titre: 'Outils', adresse: '#outils', ouvrir: y => showOutils(y)},   // « boite » : la classe « outils » est celle des barres de recherche
};
const PAGES = {
  projet: {ecran: 'proj-view', de: 'liste', retour: 'Retour aux projets', ouvrir: () => open(cur.id)},
  profil: {ecran: 'profil-view', de: 'liste', retour: 'Retour aux projets', barre: true, titre: 'Mon profil', adresse: '#profil', afficher: () => remplirProfil(), ouvrir: () => showProfil()},   // s'ouvre par l'icône en haut des projets
  selection: {ecran: 'selection-view', de: 'decouvrir', retour: 'Retour à Découvrir', barre: true, libre: true, titre: '', adresse: '#decouvrir', afficher: () => ecranDecouvrir.afficherSelection(), ouvrir: () => ouvrirPage('selection')},   // son titre est le type d'ouvrage choisi ; un rechargement revient à Découvrir
  file: {ecran: 'file-view', de: 'favoris', retour: 'Retour aux patrons', barre: true, titre: 'File d\'attente', adresse: '#file', afficher: () => ecranFavoris.pageFile(), ouvrir: async (y, force) => { if (!R.connecte()) return showList(); ouvrirPage('file'); if (force) await ecranFavoris.actualiser(); }},
  categories: {ecran: 'categories-view', de: 'favoris', retour: 'Retour aux patrons', barre: true, titre: 'Mes catégories', adresse: '#categories', afficher: () => ecranFavoris.pageCategories(), ouvrir: async (y, force) => { if (!R.connecte()) return showList(); ouvrirPage('categories'); if (force) await ecranFavoris.actualiser(); }},
  guide: {ecran: 'guide-view', de: 'boite', retour: 'Retour aux outils', barre: true, titre: 'Liste des techniques', adresse: '#abreviations', afficher: () => ecranGuide.afficher(), ouvrir: () => ouvrirPage('guide')},
  epaisseurs: {ecran: 'epaisseurs-view', de: 'boite', retour: 'Retour aux outils', barre: true, titre: 'Épaisseurs de laine', adresse: '#epaisseurs', afficher: () => ecranEpaisseurs.afficher(), ouvrir: () => ouvrirPage('epaisseurs')},
  patrons: {ecran: 'patrons-view', de: 'laines', retour: 'Retour aux laines', barre: true, libre: true, titre: 'Que tricoter ?', adresse: '#laines', afficher: () => ecranPatrons.afficher(), ouvrir: () => ouvrirPage('patrons')},   // libre : le titre défile avec la page, seuls les filtres restent en haut ; sans la laine choisie, un rechargement revient aux laines
};
const ECRANS = {...ONGLETS, ...PAGES};
const ongletsRavelry = () => { $('navFavoris').hidden = $('navDecouvrir').hidden = !(R.pret && R.connecte()); };
const hauteurs = {};   // hauteur de chaque onglet au moment d'ouvrir une page, pour la retrouver au retour
function montrer(v) {
  const avant = vue, page = PAGES[v], onglet = page ? page.de : v; vue = v; retenirOuvert();
  for (const [x, e] of Object.entries(ECRANS)) $(e.ecran).hidden = x !== v;
  $('tabbar').hidden = !!page && !page.barre;
  ongletsRavelry();
  for (const [x, {bouton}] of Object.entries(ONGLETS)) {
    $(bouton).classList.toggle('on', x === onglet);
    if (x === onglet) $(bouton).setAttribute('aria-current', 'page'); else $(bouton).removeAttribute('aria-current');
  }
  $('back').hidden = !page; $('menu').hidden = v !== 'projet';
  if (page) { $('back').setAttribute('aria-label', page.retour); masquerRappel(); }
  $('top').className = page ? 'top' + (page.libre ? ' libre' : '') : 'home ' + v;
  if (avant !== v && ONGLETS[avant] && ONGLETS[v]) {   // d'un onglet à l'autre : l'étiquette glisse, l'écran arrive du même côté
    const ordre = Object.keys(ONGLETS), sens = Math.sign(ordre.indexOf(v) - ordre.indexOf(avant)), b = $(ONGLETS[v].bouton);
    M.etiquette($(ONGLETS[avant].bouton), b);
    M.anime(b.querySelector('.ico'), [{scale: .8}, {scale: 1.08, offset: .5}, {scale: 1}], 340);
    M.arrive($(ONGLETS[v].ecran), sens * 18);
    M.arrive($('top').querySelector('.wrap'), sens * 8);
  }
}
/* Le début commun à tous les écrans, sauf la liste et le projet qui ont leur propre titre. */
function entete(v) {
  cur = null; stopTick(); G.fermerCarte(); masquerRappel();
  montrer(v);
  $('title').textContent = ECRANS[v].titre; $('sub').textContent = '';
  history.replaceState(null, '', ECRANS[v].adresse);
}
/* Fait entrer la page qu'on vient de montrer. Depuis son onglet : par la droite, par-dessus. Depuis ailleurs : elle monte un peu. */
function animerPage(v, avant) {
  if (avant === PAGES[v].de) G.entrer(); else if (avant && avant !== v) M.arrive($(PAGES[v].ecran), 0, 12, 340);
}
function ouvrirPage(v) {
  const avant = vue, y = window.scrollY;
  if (avant !== v) hauteurs[PAGES[v].de] = avant === PAGES[v].de ? y : 0;
  entete(v); PAGES[v].afficher();
  window.scrollTo(0, 0); animerPage(v, avant);
}
for (const [v, o] of Object.entries(ONGLETS)) $(o.bouton).onclick = () => { if (vue === v) window.scrollTo({top: 0, behavior: 'smooth'}); else o.ouvrir(0); };

/* Statuts d'un projet, dans l'ordre des filtres. */
const STATUTS = {encours: 'En cours', pause: 'En pause', fini: 'Terminé', detricote: 'Détricoté'};
const PLURIEL = {encours: 'En cours', pause: 'En pause', fini: 'Terminés', detricote: 'Détricotés'};
let projetsVus = [], pFiltre = 'encours', pDemande = '';
const plat = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/* `t` : le vrai bandeau, ou sa copie pendant le geste de retour. */
function bandeauListe(t) {
  t.querySelector('#title').textContent = 'Carnet de tricot';
  t.querySelector('#sub').textContent = projetsVus.length ? '' : 'Compte tes rangs, note tes avancées';
}
/* Ce qu'une carte dit d'un projet : une ligne de détail, et sa photo ou une pelote (point rouge si le chrono tourne). */
function infosProjet(p) {
  const s = sectionDe(p), m = motifDe(p), t = elapsed(p), encours = p.statut === 'encours';
  return [encours ? '' : STATUTS[p.statut], encours && s && (s.nom || s.type !== 'rangs') ? court(titreSection(s)) + (aCompteur(s) ? ', rang ' + s.rangs : '') : encours || p.rangs ? 'Rang ' + (encours && s || p).rangs : '', encours && aMotif(m) ? 'répétition ' + (m.total ? `${Math.min(m.rep, m.total)}/${m.total}` : m.rep) : '', encours || t ? fmtDur(t) : '', p.temps.depuis ? 'chrono en marche' : '', p.ravelry.id ? (lien.synchro(p) ? 'Synchronisé' : 'Importé') : ''].filter(Boolean).join(' · ');
}
const vignetteProjet = p => C.vignette((vignettes.has(p.id) ? `<img src="${esc(vignettes.get(p.id).url)}" alt="" decoding="sync">` : PELOTE) + (p.temps.depuis ? '<i class="live"></i>' : ''), `data-ph="${esc(p.id)}"`);
/* « En ce moment » : le projet dont le chrono tourne, sinon le dernier touché parmi ceux en cours. */
const enCeMoment = () => projetsVus.filter(p => p.statut === 'encours').sort((a, b) => !!b.temps.depuis - !!a.temps.depuis || (b.maj || 0) - (a.maj || 0))[0];
function montrerMoment() {
  const p = enCeMoment();
  $('moment').hidden = !p;
  if (p) C.poser($('momentProjet'), vignetteProjet(p) + C.texteCarte(p.nom, `${p.rangs} ${mot(p.rangs, 'rang')} · ${fmtDur(elapsed(p))}`));   // les totaux du projet, sections réunies
}
function remplirListe() {
  const n = projetsVus.length;
  $('empty').hidden = $('newBox').hidden = n > 0;
  $('bilan').hidden = $('mesProjets').hidden = !n;
  $('tricotStats').innerHTML = totaux(projetsVus);
  montrerMoment();
  $('ravImport').hidden = !(R.pret && R.connecte());
  listerProjets();
}
async function showList(y = 0) {
  cur = null; stopTick(); G.fermerCarte();
  projetsVus = await S.listProjets();
  montrer('liste');
  bandeauListe($('top'));
  remplirListe();
  if (location.hash) history.replaceState(null, '', location.pathname);
  window.scrollTo(0, y);
}
function listerProjets() {
  G.fermerCarte();
  const nb = k => projetsVus.filter(p => p.statut === k).length;
  if (pFiltre && pFiltre !== 'encours' && !nb(pFiltre)) pFiltre = 'encours';
  if (pFiltre === 'encours' && !nb('encours')) pFiltre = '';   // rien en cours : on montre tout plutôt qu'une page vide
  const choix = Object.keys(STATUTS).filter(k => k === 'encours' || nb(k));
  $('pFiltres').innerHTML = C.filtres([...choix.map(k => ({v: k, nom: PLURIEL[k], n: nb(k)})), {v: '', nom: 'Tous', n: projetsVus.length}], pFiltre);
  const mots = plat(pDemande).split(/\s+/).filter(Boolean), tri = $('pTri').value;
  /* Une recherche regarde dans tous les projets, quel que soit le filtre. */
  const v = projetsVus.filter(p => mots.length ? mots.every(x => plat([p.nom, p.patron.nom, ...p.laines.flatMap(l => [l.nom, l.couleur || ''])].join(' ')).includes(x)) : !pFiltre || p.statut === pFiltre);
  v.sort(tri === 'nom' ? (a, b) => a.nom.localeCompare(b.nom, 'fr') : tri === 'temps' ? (a, b) => elapsed(b) - elapsed(a) : (a, b) => (b.maj || 0) - (a.maj || 0));
  $('pCompte').textContent = v.length + ' ' + mot(v.length, 'projet');
  $('pVide').hidden = v.length > 0 || !projetsVus.length; $('pVide').textContent = 'Aucun projet ne correspond.';
  C.poser($('projects'), v.map(p => C.carteGlissante({id: p.id, titre: p.nom, texte: infosProjet(p), vignette: vignetteProjet(p), fin: p.ravelry.id ? C.pastille(p.ravelry.mode) : ''})).join(''));
  const p = enCeMoment();
  fillThumbs(p && !v.includes(p) ? [p, ...v] : v);
}
C.brancherFiltres($('pFiltres'), v => { pFiltre = v; pDemande = $('pCherche').value = ''; listerProjets(); return $('projects').children; });
$('pCherche').oninput = e => { pDemande = e.target.value; listerProjets(); };
$('pTri').onchange = listerProjets;
$('pAjouter').onclick = async () => {
  if (!R.pret) return $('new').onclick();
  const c = await ask({title: 'Ajouter un projet', buttons: [{label: 'Nouveau projet', value: 'neuf', cls: 'primary'}, {label: R.connecte() ? 'Importer de Ravelry' : 'Me connecter à Ravelry', value: 'rav'}]});
  if (c === 'neuf') $('new').onclick(); else if (c === 'rav') { if (R.connecte()) ravImporter(); else ravConnecter(); }
};
$('moment').onclick = () => { if (!G.fermerCarte()) open(enCeMoment().id); };
$('projects').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.ren) { G.fermerCarte(); return renommer(b.dataset.ren); }
  if (b.dataset.dup) { G.fermerCarte(); return dupliquer(b.dataset.dup); }
  if (b.dataset.del) { G.fermerCarte(); return supprimer(b.dataset.del); }
  if (G.fermerCarte()) return;   // un toucher referme la carte ouverte
  open(b.dataset.id);
};
async function renommer(id) {
  const p = await S.getProjet(id); if (!p) return;
  const r = await ask({title: 'Renommer', fields: [{label: 'Nom du projet', value: p.nom}], buttons: [{label: 'Enregistrer', value: true, cls: 'primary'}, cancelBtn]});
  if (r && r[0].trim()) { p.nom = r[0].trim(); await S.saveProjet(p); lien.change(p); showList(); }
}
/* Le même projet, à tricoter une deuxième fois : modèle, laines, description et sections, mais ni rangs, ni temps, ni notes, ni photos.
 * La copie n'est pas reliée à Ravelry. */
async function dupliquer(id) {
  const p = await S.getProjet(id); if (!p) return;
  const base = p.nom.replace(/ \d{1,2}$/, ''), numero = x => x.nom === base ? 1 : x.nom.startsWith(base + ' ') && /^\d{1,2}$/.test(x.nom.slice(base.length + 1)) ? +x.nom.slice(base.length + 1) : 0;
  const q = S.nouveauProjet(`${base} ${Math.max(1, ...(await S.listProjets()).map(numero)) + 1}`), r = p.ravelry;
  const motif = m => ({total: m.total, parMotif: m.parMotif});
  q.desc = p.desc; q.motif = Object.assign(q.motif, motif(p.motif));
  q.sections = p.sections.map(s => S.nouvelleSection({type: s.type, nom: s.nom, but: s.but, cible: s.cible, mot: s.mot, motif: motif(s.motif)}));
  q.section = q.sections.length ? q.sections[0].id : null;
  Object.assign(q.ravelry, {modele: r.modele, aiguilles: r.aiguilles, taille: r.taille}); Object.assign(q, {patron: {...p.patron}, taille: p.taille, aiguilles: p.aiguilles});
  q.laines = p.laines.map(({pack, ancien, ...l}) => l);
  /* Juste sous l'original : le projet « En ce moment » reste le même. */
  if (p.statut === 'encours') q.maj = p.maj - 1;
  await S.saveProjet(q, true); localStorage.setItem(MODIF, Date.now());
  if (pFiltre) pFiltre = 'encours';
  await showList(window.scrollY); toast('Projet dupliqué', true);
}
async function supprimer(id) {
  const p = await S.getProjet(id); if (!p) return;
  await supprimerProjet(p);
}
/* Un projet qui est aussi sur Ravelry peut y rester : c'est la personne qui choisit. */
async function supprimerProjet(p) {
  const la = !!p.ravelry.id, relie = la && R.connecte();
  const c = await ask({title: 'Supprimer « ' + p.nom + ' » ?', text: 'Ses rangs, ses notes et ses photos seront définitivement supprimés de ton carnet.' + (relie ? ' Ce projet existe aussi sur Ravelry : tu peux l\'y conserver.' : la ? ' Le projet est conservé sur Ravelry.' : ''),
    buttons: [{label: la ? 'Supprimer de mon carnet seulement' : 'Supprimer', value: 'ici', cls: 'danger'}, ...(relie ? [{label: 'Supprimer aussi sur Ravelry', value: 'partout', cls: 'danger'}] : []), cancelBtn]});
  if (!c || (c === 'partout' && !await lien.supprimerPartout(p))) return;
  await S.deleteProjet(p.id); localStorage.setItem(MODIF, Date.now()); await showList();
  toast(c === 'partout' ? 'Projet supprimé du carnet et de Ravelry' : la ? 'Supprimé de ton carnet, conservé sur Ravelry' : 'Projet supprimé', true);
}

/* ---------- Gestes (composants.js) ---------- */
/* Dans Safari, tirer pour rafraîchir existe déjà ; on l'ajoute pour l'appli posée sur l'écran d'accueil. */
const AUTONOME = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches || /[?&]autonome/.test(location.search);
/* Sur l'écran d'accueil, iOS se trompe parfois de hauteur d'écran (après un rechargement ou le clavier) :
 * tout ce qui est collé en bas remonte. On garde la plus grande hauteur vue pour cette largeur d'écran ;
 * s'il en manque, réafficher la page oblige iOS à la remesurer. */
function recaler() {
  const k = 'tricot-hauteur-' + innerWidth, max = +localStorage.getItem(k) || 0, b = document.body;
  if ($('ouverture') && !$('ouverture').classList.contains('fini')) return;   // réafficher la page relancerait l'animation d'ouverture : leverRideau s'en charge
  if (innerHeight >= max) { if (innerHeight > max) localStorage.setItem(k, innerHeight); return; }
  if (max - innerHeight <= 4 || !$('dlg').hidden || /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
  const y = window.scrollY;
  b.style.display = 'none'; void b.offsetHeight; b.style.display = '';
  window.scrollTo(0, y);
}
if (AUTONOME) {
  addEventListener('resize', recaler);
  addEventListener('pageshow', () => setTimeout(recaler, 300));
  document.addEventListener('focusout', () => setTimeout(recaler, 300));
}
/* Une nouvelle version vient d'être installée pendant que la page était ouverte. */
let nouvelle = false;
if ('serviceWorker' in navigator && navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', () => { nouvelle = true; });
/* De retour dans le carnet après une mise à jour : on repart sur la nouvelle version, sauf si une feuille est ouverte ou qu'on écrit. */
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !('serviceWorker' in navigator)) return;
  const libre = () => document.visibilityState === 'visible' && $('dlg').hidden && $('viewer').hidden && !(brouillon && brouillon.texte) && !document.activeElement.matches('input,textarea,select');
  if (nouvelle) { if (libre()) location.reload(); return; }
  const r = await navigator.serviceWorker.getRegistration().catch(() => null);
  if (r) r.update().catch(() => {});   // prête pour la prochaine fois
});
/* Tirer pour rafraîchir. La page entière n'est rechargée que s'il y a une nouvelle version (c'est le rechargement qui fait remonter la barre du bas). */
async function rafraichir() {
  try {
    const r = await navigator.serviceWorker.getRegistration();
    if (r) await Promise.race([r.update(), new Promise(z => setTimeout(z, 1500))]);
    if (nouvelle || !r || r.installing || r.waiting) { location.reload(); return false; }
  } catch (e) {}   // hors ligne : on réaffiche ce qui est sur le téléphone
  await ECRANS[vue].ouvrir(0, true);
}
/* Copie de l'onglet d'où vient une page (bandeau, contenu, barre du bas), posée dessous pendant qu'elle glisse. */
function copierOnglet(v, page) {
  const o = ONGLETS[v], t = $('top').cloneNode(true), l = $(o.ecran).cloneNode(true), b = $('tabbar').cloneNode(true);
  M.figerPhotos($(o.ecran), l);
  t.className = 'home ' + v; t.removeAttribute('style');
  t.querySelector('#back').hidden = t.querySelector('#menu').hidden = true;
  if (v === 'liste') bandeauListe(t); else { t.querySelector('#title').textContent = o.titre; t.querySelector('#sub').textContent = ''; }
  l.hidden = b.hidden = false;
  if (page.barre) b.style.visibility = 'hidden';   // la vraie barre reste affichée par-dessus
  b.querySelectorAll('button').forEach(x => x.classList.toggle('on', x.id === o.bouton));
  l.querySelectorAll('input,select').forEach(x => { x.value = $(x.id).value; });
  M.copier([t, l], b, hauteurs[v] || 0);
}
const G = C.gestes({
  rafraichir: AUTONOME ? rafraichir : null,
  page() {
    const p = PAGES[vue]; if (!p) return null;
    return {ecran: p.ecran, revenir: () => ONGLETS[p.de].ouvrir(hauteurs[p.de] || 0), dessous() {
      if (vue === 'projet') {   // la liste montre déjà les derniers rangs
        const i = projetsVus.findIndex(x => x.id === cur.id);
        if (i < 0) projetsVus.push(cur); else projetsVus[i] = cur;
        remplirListe();
      }
      copierOnglet(p.de, p);
    }};
  }});
$('ravImport').onclick = () => ravImporter();
$('new').onclick = async () => {
  const on = R.pret && R.connecte();
  if (!on) {
    const r = await ask({title: 'Nouveau projet', fields: [{label: 'Nom du projet', placeholder: 'ex. Pull torsadé'}], buttons: [{label: 'Créer', value: true, cls: 'primary'}, cancelBtn]});
    if (r) creerProjet(r[0]);
    return;
  }
  feuille(`<h2>Nouveau projet</h2><form id="neufForm"><label for="neufNom">Nom du projet</label><input id="neufNom" type="text" placeholder="ex. Pull torsadé" autocomplete="off">
    <h3>Où souhaites-tu le créer ?</h3>${C.unSeul([['ici', 'Dans mon carnet seulement', 'Tu pourras l\'ajouter à Ravelry plus tard.'], ['deux', 'Dans mon carnet et sur Ravelry', 'Tu pourras relire les informations avant de les envoyer.']], 'ici', 'Où créer le projet')}
    <div class="btns"><button class="big primary">Créer le projet</button></div></form>`);
  let ou = 'ici'; C.brancherUnSeul($('dlgBody'), v => { ou = v; });
  setTimeout(() => { const n = $('neufNom'); if (n) n.focus(); }, 340);
  $('neufForm').onsubmit = async e => { e.preventDefault(); const nom = $('neufNom').value; fermerFeuille(); await creerProjet(nom); if (ou === 'deux') lien.publier(cur); };
};
async function creerProjet(nom) {
  const p = S.nouveauProjet(nom.trim() || 'Projet sans nom');
  pFiltre = 'encours'; pDemande = $('pCherche').value = '';
  await S.saveProjet(p); S.persist(); await open(p.id);
}

/* ---------- Vue projet ---------- */
/* `y` : hauteur à retrouver quand le projet se rouvre tout seul au démarrage. */
async function open(id, y = 0) {
  const p = await S.getProjet(id);
  if (!p) return showList();
  const avant = vue;
  if (avant !== 'projet') hauteurs.liste = avant === 'liste' ? window.scrollY : 0;
  if (!projetsVus.length) projetsVus = await S.listProjets();   // ouvert directement : la liste doit être prête pour le retour
  cur = p;
  $('title').textContent = p.nom; $('statut').textContent = STATUTS[p.statut];
  montrer('projet');
  $('sub').textContent = '';
  history.replaceState(null, '', '#p-' + id);
  render(); renderInfos(); renderDesc(); renderNotes(); tab('infos'); startTick();
  window.scrollTo(0, y);
  animerPage('projet', avant);
  await loadPhotos();
  if (cur === p) lien.ouvrir(p);
}
$('back').onclick = G.retour;

/* ---------- Compteur : la section en cours, ou le projet entier s'il n'a pas de sections ---------- */
const nombre = v => Math.max(0, parseInt(v, 10) || 0);
const sectionDe = p => p.sections.find(s => s.id === p.section) || null;
const motifDe = p => (sectionDe(p) || p).motif;
const aMotif = m => !!(m.parMotif || m.total || m.rep > 1);
const aCompteur = s => s.type !== 'texte';
/* Ce qui compte les rangs en ce moment : la section, le projet, ou rien (null) pour un texte à lire. */
const compteurDe = p => { const s = sectionDe(p); return !s ? p : aCompteur(s) ? s : null; };
const dire = n => n == null ? '' : String(n).replace('.', ',');
/* L'objectif d'une section ; il sert aussi de titre quand elle n'a pas de nom. */
function objectif(s) {
  const m = s.motif;
  return s.type === 'motif' ? (m.parMotif && m.total ? `${m.parMotif} ${mot(m.parMotif, 'rang')}, ${m.total} fois` : m.parMotif ? `${m.parMotif} ${mot(m.parMotif, 'rang')} à répéter` : m.total ? `${m.total} ${mot(m.total, 'répétition')}` : 'Répétition')
    : s.type === 'mesure' ? `Jusqu'à ${U.longueur(s.cible)}` : s.type === 'mailles' ? `Jusqu'à ${s.cible} ${mot(s.cible, 'maille')}`
    : s.type === 'texte' ? s.mot.split('\n')[0] : s.but ? `${s.but} ${mot(s.but, 'rang')}` : 'Rangs';
}
const titreSection = s => s.nom || objectif(s);
const court = t => t.length > 28 ? t.slice(0, 28).replace(/\s+\S*$/, '') + '…' : t;   // coupé entre deux mots
/* Où on en est dans une répétition. */
function avancement(m) {
  const rep = (`épétition ${m.rep}` + (m.total ? ' sur ' + m.total : '')).replace(/ /g, '\u00a0');   // jamais coupé en deux lignes
  return m.total && m.rep > m.total ? `${m.total} ${mot(m.total, 'répétition')} sur ${m.total}, c'est fini` : m.parMotif ? `Rang ${m.ligne} sur ${m.parMotif}, r${rep}` : 'R' + rep;
}
/* Dans la liste, sous le nom : où en est la répétition commencée, sinon l'objectif (sauf pour des rangs, écrits à droite). */
const sousLigne = (s, ici) => s.type === 'motif' && !s.fait && (ici || s.rangs > 0) && aMotif(s.motif) ? avancement(s.motif) : sousTitre(s);
/* Rangs prévus : ceux qu'on a écrits, sinon rangs à répéter × nombre de fois. 0 sans fin connue, ou si une répétition a déjà
 * plus de rangs que prévu (ceux comptés avant de découper le projet, par exemple) : « 72 / 32 » n'apprendrait rien. */
const rangsPrevus = s => { const t = s.type === 'motif' ? s.motif.parMotif * s.motif.total : 0; return s.but || (s.rangs <= t ? t : 0); };
/* L'objectif, quand le nom ne le dit pas. */
const sousTitre = s => s.nom && s.type !== 'rangs' ? objectif(s) : '';
const titreMotif = m => aMotif(m) ? 'Régler la répétition' : 'Ajouter une répétition';
const corrigerRangs = (s, n) => { cur.rangs = Math.max(0, cur.rangs + n - s.rangs); s.rangs = n; };

function render() {
  const s = sectionDe(cur), c = compteurDe(cur), n = c ? c.rangs : 0;
  document.querySelector('.counter').classList.toggle('lecture', !c);
  $('rows').textContent = n;
  $('rowsLbl').textContent = mot(n, 'rang') + (s && rangsPrevus(s) ? ' sur ' + rangsPrevus(s) : '');
  renderMotif(motifDe(cur)); renderSections(s); renderAvancement();
  renderTime();
}
/* L'étiquette sous le compteur, pour un projet sans sections (sinon c'est écrit dans la liste). Rien tant qu'il n'y a pas de motif. Sans « rangs par motif », les répétitions avancent à la main. */
function renderMotif(m) {
  $('motifLigne').hidden = !!sectionDe(cur) || !aMotif(m); $('motifMinus').hidden = $('motifPlus').hidden = !!m.parMotif;
  $('motifTxt').textContent = avancement(m);
}

$('rowPlus').onclick = () => {
  const p = cur, s = sectionDe(p), m = motifDe(p); if (!compteurDe(p)) return; p.rangs++;
  if (s) { s.rangs++; s.fait = false; }
  let fini = !!s && !m.total && !!s.but && s.rangs === s.but;   // au moment où le but est atteint : une section qui l'a déjà dépassé ne saute pas
  if (m.parMotif) {
    m.ligne++;
    if (m.ligne > m.parMotif) {
      m.ligne = 1; m.rep++;
      if (!m.total || m.rep <= m.total) toast('Tu passes à la répétition ' + m.rep, true);
      else if (m.rep === m.total + 1) { if (s) fini = true; else toast('Toutes les répétitions sont faites !', true); }
    }
  }
  noterRang(); compter('r', 1);
  if (fini) return finirSection(s);
  render(); save(); M.roule($('rows'), 1);
};
$('rowMinus').onclick = () => {
  const p = cur, {passage} = p;
  let s = sectionDe(p); if (!compteurDe(p)) return;
  /* Juste après un passage automatique, −1 ramène à la section d'avant et lui retire son dernier rang. */
  const avant = s && passage && passage.a === s.id && passage.rangs === s.rangs && p.sections.find(x => x.id === passage.de);
  if (avant) { s = avant; p.section = s.id; s.fait = false; p.passage = null; }
  const m = motifDe(p); if ((s || p).rangs <= 0) return;
  p.rangs = Math.max(0, p.rangs - 1); if (s) s.rangs--;
  compter('r', -1);
  if (m.parMotif) { m.ligne--; if (m.ligne < 1) { if (m.rep > 1) { m.rep--; m.ligne = m.parMotif; } else m.ligne = 1; } }
  noterRang(); render(); save(); M.roule($('rows'), -1);
  if (avant) toast('Retour à : ' + court(titreSection(s)));
};
function avancerRepetition(n) {
  const m = motifDe(cur); if (m.rep + n < 1) return;
  m.rep += n; m.ligne = 1; noterRang();
  if (sectionDe(cur) && n > 0 && m.total && m.rep === m.total + 1) { finirSection(sectionDe(cur)); cur.passage = null; return save(); }   // aucun rang ajouté : −1 n'a rien à reprendre
  render(); save();
  M.roule(sectionDe(cur) ? $('secListe').querySelector('.on b span') || $('motifTxt') : $('motifTxt'), n);
}
$('motifPlus').onclick = () => avancerRepetition(1);
$('motifMinus').onclick = () => avancerRepetition(-1);
M.sensible($('rowPlus'), $('rowMinus'), $('motifPlus'), $('motifMinus'), $('timeBtn'),
  $('navProjets'), $('navFavoris'), $('navDecouvrir'), $('navLaines'), $('navOutils'), $('versProfil'), $('pAjouter'), $('new'), $('ravImport'), $('lAjouter'), ...document.querySelectorAll('.moment,.bilan,:is(.moment,.bilan) .link'));
$('motif').onclick = () => reglerMotif(motifDe(cur));
async function reglerMotif(m) {
  const r = await ask({title: 'Rangs à répéter',
    text: 'Avec un nombre de rangs, les répétitions avancent toutes seules avec le compteur. À 0, tu les avances à la main.',
    fields: [{label: 'Rangs à répéter', type: 'number', value: m.parMotif},
      {label: 'Nombre de fois (0 = sans limite)', type: 'number', value: m.total},
      {label: 'Répétition en cours', type: 'number', value: m.rep}],
    buttons: [{label: 'Enregistrer', value: true, cls: 'primary'}, cancelBtn]});
  if (!r) return;
  const pm = nombre(r[0]); if (pm !== m.parMotif) m.ligne = 1;
  m.parMotif = pm; m.total = nombre(r[1]); m.rep = Math.max(1, nombre(r[2]));
  if (m.ligne > m.parMotif) m.ligne = 1;
  render(); save();
}

/* ---------- Sections : un seul niveau, dans l'ordre où on les tricote ---------- */
const compte = s => rangsPrevus(s) ? s.rangs + ' / ' + rangsPrevus(s) : s.rangs ? s.rangs + ' ' + mot(s.rangs, 'rang') : '';
/* Trois zones par ligne : le rond coche, le milieu passe à cette section, les rangs et la flèche ouvrent sa fiche. Appui long : on la déplace. */
function renderSections(s) {
  $('secIci').hidden = $('sections').hidden = !s; $('decouper').hidden = !!s;
  if (!s) return;
  G.fermerCarte();
  $('secNom').textContent = s.nom || (s.type === 'rangs' || s.type === 'texte' ? '' : objectif(s)); $('secMot').textContent = s.mot;
  $('secTotal').textContent = `${cur.rangs} ${mot(cur.rangs, 'rang')} en tout`;
  $('secListe').innerHTML = cur.sections.map(x => {
    const id = esc(x.id), ici = x === s, etat = (x.fait ? 'fait ' : '') + (ici ? 'on' : '');
    return `<li class="swipe ${etat}">${C.actions([{nom: 'Modifier', ico: 'modifier', attrs: `data-mod="${id}"`}, {nom: 'Dupliquer', ico: 'dupliquer', attrs: `data-dup="${id}"`}, {nom: 'Supprimer', ico: 'supprimer', attrs: `data-sup="${id}"`}])}
      <div class="sligne"><button class="cocher" data-coche="${id}" role="checkbox" aria-checked="${!!x.fait}" aria-label="${esc(titreSection(x))}, terminée"><i class="rond" aria-hidden="true"></i></button><button class="aller" data-aller="${id}"${ici ? ' aria-current="step"' : ''}><b>${esc(aCompteur(x) ? titreSection(x) : court(titreSection(x)))}${sousLigne(x, ici) ? `<span>${esc(sousLigne(x, ici))}</span>` : ''}</b></button><button class="sfiche ouvre" data-mod="${id}" aria-label="${esc(`Modifier ${titreSection(x)}${compte(x) && ', ' + compte(x)}`)}"><small>${compte(x)}</small></button>
      ${ici && x.type === 'motif' && aMotif(x.motif) && !x.motif.parMotif ? '<div class="alamain"><button class="big" data-rep="-1">−1 répétition</button><button class="big" data-rep="1">+1 répétition</button></div>' : ''}</div></li>`;
  }).join('');
}
/* Le dernier rang prévu est tricoté : la section est cochée et la suivante s'ouvre toute seule. */
function finirSection(s) {
  const L = cur.sections, suite = L.slice(L.indexOf(s) + 1).find(x => !x.fait), nom = court(titreSection(s));
  s.fait = true;
  if (!suite) { render(); save(); return toast(L.every(x => x.fait) ? 'Toutes les sections sont faites !' : nom + ', c\'est fait', true); }
  suite.fait = false; cur.section = suite.id; cur.passage = {de: s.id, a: suite.id, rangs: suite.rangs};
  render(); save(); M.roule($('rows'), 1);
  toast(`${nom}, c'est fait. Place à : ${court(titreSection(suite))}`, true);
}
/* Toucher le milieu d'une ligne choisit la section, et rien d'autre : seul le rond change son statut. */
function allerSection(s) {
  const L = cur.sections, sens = L.indexOf(s) < L.indexOf(sectionDe(cur)) ? -1 : 1;
  cur.section = s.id; cur.passage = null; render(); save(); M.roule($('rows'), sens);
}
/* Cochée à la main : la suivante s'ouvre, −1 n'a rien à reprendre. */
function finirAlaMain(s) { finirSection(s); cur.passage = null; save(); }
/* Toucher le rond coche ou décoche, sans ouvrir la section ; seule celle en cours laisse sa place une fois cochée. */
function cocherSection(s) {
  if (!s.fait && s === sectionDe(cur)) return finirAlaMain(s);
  s.fait = !s.fait; render(); save();
}
$('secListe').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.rep) { if (!G.fermerCarte()) avancerRepetition(+b.dataset.rep); return; }   // à la main, sans « rangs à répéter »
  const {aller, coche, mod, dup, sup} = b.dataset, s = cur.sections.find(x => x.id === (aller || coche || mod || dup || sup));
  if (G.fermerCarte() && !b.closest('.actions')) return;   // un toucher referme la ligne ouverte
  if (mod) feuilleSection(s); else if (dup) dupliquerSection(s); else if (sup) supprimerSection(s); else if (coche) cocherSection(s);
  else if (s !== sectionDe(cur)) allerSection(s);
};

C.reordonner($('secListe'), (de, a) => { const L = cur.sections; L.splice(a, 0, ...L.splice(de, 1)); render(); save(); });

/* Un nom déjà pris est numéroté : « Manche », puis « Manche 1 » et « Manche 2 ». Sans nom, rien à numéroter. */
function nomSection(nom) {
  if (!nom) return '';
  const base = nom.replace(/ \d+$/, ''), numero = x => x.nom === base ? 1 : x.nom.startsWith(base + ' ') && /^\d+$/.test(x.nom.slice(base.length + 1)) ? +x.nom.slice(base.length + 1) : 0;
  const seule = cur.sections.find(x => x.nom === base); if (seule) seule.nom = base + ' 1';
  return `${base} ${Math.max(0, ...cur.sections.map(numero)) + 1}`;
}

/* Les types de section. On choisit d'abord un type, puis on ne voit que ses réglages. */
const TYPES = {
  rangs: {nom: 'Rangs', dit: 'Un nombre de rangs à tricoter', ico: 'aiguilles'},
  motif: {nom: 'Répétition', dit: 'Des rangs à répéter plusieurs fois', ico: 'motifico'},
  mesure: {nom: 'Mesure', dit: 'Tricoter jusqu\'à une longueur', ico: 'metre'},
  mailles: {nom: 'Nombre de mailles', dit: 'Tricoter jusqu\'à avoir ce nombre', ico: 'marqueur'},
  texte: {nom: 'Texte', dit: 'Une consigne à lire, sans compteur', ico: 'carnetico'},
};
function choisirType() {
  C.feuille(`<h2>Ajouter une section</h2>${C.choix(Object.entries(TYPES).map(([k, t]) => C.ligneChoix(`data-type="${k}"`, C.vignette(`<i class="ico ${t.ico} def" aria-hidden="true"></i>`) + C.texteCarte(t.nom, t.dit))), 'id="secTypes"')}`);
  $('secTypes').onclick = e => { const b = e.target.closest('[data-type]'); if (b) feuilleSection(null, b.dataset.type); };
}
/* Les réglages d'une section, pour l'ajouter (`type`) ou la modifier (`s`). */
function feuilleSection(s, type = s.type) {
  /* La première section qui compte reprend les rangs déjà tricotés ; le motif du projet va avec si c'en est un. */
  const reprend = !s && type !== 'texte' && !cur.sections.some(aCompteur) && cur.rangs > 0, avecMotif = reprend && type === 'motif' && aMotif(cur.motif);
  const x = s || S.nouvelleSection({type, ...(reprend ? {rangs: cur.rangs} : {}), ...(avecMotif ? {motif: cur.motif} : {})}), m = x.motif;
  const champ = (id, nom, v, plus = 'type="text"') => `<div><label for="${id}">${nom}</label><input id="${id}" value="${esc(v ?? '')}" autocomplete="off" ${plus}></div>`;
  const chiffre = (id, nom, v, ex = '') => champ(id, nom, v || '', `type="number" inputmode="numeric" min="0" placeholder="${ex}"`);
  const rangsAFaire = () => chiffre('secBut', 'Rangs à faire (facultatif)', x.but, 'ex. 24');
  const reglages = {
    rangs: rangsAFaire,
    motif: () => `<div class="duo">${chiffre('secPar', 'Rangs à répéter', m.parMotif, 'ex. 8')}${chiffre('secFois', 'Nombre de fois', m.total, 'ex. 10')}</div><p id="secCalcul" class="hint" aria-live="polite"></p>${x.but ? rangsAFaire() : ''}${s ? champ('secRep', 'Répétition en cours', m.rep, 'type="number" inputmode="numeric" min="1"') : ''}`,
    mesure: () => champ('secCible', `Jusqu'à combien ${U.pouces() ? 'd\'inches' : 'de centimètres'} ?`, U.nbLongueur(x.cible), `type="text" ${U.pouces() ? '' : 'inputmode="decimal"'} placeholder="ex. ${U.pouces() ? '15 3/4' : '38'}"`),
    mailles: () => chiffre('secCible', 'Jusqu\'à combien de mailles ?', x.cible, 'ex. 96'),
    texte: () => `<label for="secRetenir">Consigne</label><textarea id="secRetenir" rows="4" placeholder="ex. Mettre les mailles des manches en attente">${esc(x.mot)}</textarea>`,
  }[type]();
  const reprise = !reprend ? '' : `Elle reprend ${cur.rangs > 1 ? `tes ${cur.rangs} rangs` : 'ton premier rang'}${avecMotif ? ' et ta répétition en cours' : ''}.${aMotif(cur.motif) && !avecMotif ? ' Pour continuer aussi ta répétition, choisis plutôt « Répétition ».' : ''}`;
  C.feuille(`${s ? '' : '<button type="button" id="secRetour" class="lretour">‹ Retour</button>'}<h2>${s ? 'Modifier la section' : TYPES[type].nom}</h2>${reprise ? `<p>${reprise}</p>` : ''}
    <form id="secForm" novalidate>
      ${champ('secChamp', 'Nom (facultatif)', x.nom, 'type="text" placeholder="ex. Manche gauche"')}
      ${reglages}
      ${type === 'texte' ? '' : champ('secRetenir', 'À retenir (facultatif)', x.mot, 'type="text" placeholder="ex. changer d\'aiguilles"')}
      ${s ? `<label class="lbascule"><span>Section terminée</span><input id="secFait" type="checkbox" role="switch" ${s.fait ? 'checked' : ''}></label>` : ''}
      <button class="big primary">${s ? 'Enregistrer' : 'Ajouter la section'}</button>
      ${s ? '<button type="button" id="secSuppr" class="link">Supprimer la section</button>' : ''}
    </form>`);
  const lire = id => $(id) ? $(id).value.trim() : '';
  if (!s) $('secRetour').onclick = choisirType; else $('secSuppr').onclick = () => { C.fermer(); supprimerSection(s); };
  if (type === 'motif') {
    const calcul = () => {
      const par = nombre(lire('secPar')), fois = nombre(lire('secFois'));
      $('secCalcul').textContent = par && fois ? `${fois} fois ${par} ${mot(par, 'rang')}, soit ${par * fois} ${mot(par * fois, 'rang')}.` : par ? 'Sans nombre de fois, les rangs se répètent jusqu\'à la section suivante.' : fois ? 'Sans nombre de rangs, tu avances les répétitions à la main.' : '';
    };
    $('secForm').oninput = calcul; calcul();
  }
  $('secForm').onsubmit = e => {
    e.preventDefault();
    const manque = (id, texte) => { $(id).focus(); toast(texte); };
    /* Longueur non retouchée : on garde la valeur exacte, sans l'arrondi de l'affichage. */
    const cible = type === 'mesure' ? (x.cible && lire('secCible') === U.nbLongueur(x.cible) ? x.cible : U.enCm(lire('secCible')) || 0) : nombre(lire('secCible'));
    const par = nombre(lire('secPar')), total = nombre(lire('secFois'));
    if (type === 'motif' && !s && !par && !total) return manque('secPar', 'Indique les rangs à répéter');
    if (type === 'mesure' && !(cible > 0)) return manque('secCible', 'Indique une longueur');
    if (type === 'mailles' && !cible) return manque('secCible', 'Indique un nombre de mailles');
    if (type === 'texte' && !lire('secRetenir')) return manque('secRetenir', 'Écris ta consigne');
    x.nom = lire('secChamp'); x.mot = lire('secRetenir');
    if ($('secBut')) x.but = nombre(lire('secBut'));
    if ($('secCible')) x.cible = cible;
    if (type === 'motif') { if (par !== m.parMotif) m.ligne = 1; m.parMotif = par; m.total = total; if (s) { const rep = Math.max(1, nombre(lire('secRep'))); if (rep !== m.rep) { m.rep = rep; m.ligne = 1; } } }
    const terminee = s && $('secFait').checked, vientDeFinir = terminee && !s.fait;
    if (s) s.fait = terminee;
    if (!s) { cur.sections.push(x); if (cur.sections.length === 1) cur.section = x.id; }
    C.fermer();
    if (vientDeFinir && s === sectionDe(cur)) return finirAlaMain(s);
    render(); save();
    if (!s) toast('Section ajoutée', true);
  };
}
$('decouper').onclick = $('secAjouter').onclick = choisirType;
function dupliquerSection(s) {
  const L = cur.sections;
  L.splice(L.indexOf(s) + 1, 0, S.nouvelleSection({type: s.type, nom: nomSection(s.nom), but: s.but, cible: s.cible, mot: s.mot, motif: {total: s.motif.total, parMotif: s.motif.parMotif}}));
  render(); save(); toast('Section dupliquée', true);
}
async function supprimerSection(s) {
  const L = cur.sections, i = L.indexOf(s), derniere = L.length === 1;
  if (!await ask({title: 'Supprimer « ' + court(titreSection(s)) + ' » ?', text: derniere ? 'Le projet retrouve son compteur simple, avec tous ses rangs.' : 'Ses rangs restent comptés dans le total du projet.', buttons: [{label: 'Supprimer', value: true, cls: 'danger'}, cancelBtn]})) return;
  L.splice(i, 1);
  if (derniere) { if (s.type === 'motif') cur.motif = s.motif; cur.section = null; }
  else if (cur.section === s.id) cur.section = (L.slice(i).find(x => !x.fait) || L.find(x => !x.fait) || L[Math.min(i, L.length - 1)]).id;
  render(); save();
}

/* ---------- Chrono ---------- */
let tick = null;
const elapsed = p => p.temps.total + (p.temps.depuis ? Date.now() - p.temps.depuis : 0);
function renderTime() {
  if (!cur) return;
  $('time').textContent = fmtTime(elapsed(cur));
  const on = !!cur.temps.depuis;
  $('timeBtn').firstElementChild.textContent = on ? 'Pause' : (cur.temps.total ? 'Reprendre' : 'Démarrer');
  $('timeBtn').classList.toggle('on', on);
}
function startTick() { stopTick(); tick = setInterval(renderTime, 1000); }
function stopTick() { clearInterval(tick); tick = null; }
const nouvelId = () => crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);
const recalcTemps = t => { t.total = Math.max(0, t.journal.reduce((a, e) => a + e.ms, 0)); };
$('timeBtn').onclick = () => {
  const t = cur.temps;
  if (oublie(t)) return verifierOublis(cur, true);
  if (t.depuis) finirSeance(t, Date.now() - t.depuis);
  else { t.depuis = Date.now(); t.dernier = null; }
  renderTime(); save();
};
function finirSeance(t, ms) {
  if (ms >= 1000) t.journal.push({id: nouvelId(), debut: t.depuis, fin: t.depuis + ms, ms});
  t.depuis = t.dernier = null; recalcTemps(t);
}

/* ---------- Chrono oublié : il tourne, mais rien n'a été compté depuis 45 min ----------
 * iOS ne laisse pas la page prévenir quand elle est fermée : on pose la question au retour
 * (ouverture, retour au premier plan), ou au prochain toucher sur le compteur ou sur Pause. */
const OUBLI = 45 * 60000;
const oublie = t => !!t.depuis && Date.now() - Math.max(t.depuis, t.dernier || 0) >= OUBLI;
function noterRang() {
  const t = cur.temps;
  if (!t.depuis) return;
  if (oublie(t)) verifierOublis(cur); else t.dernier = Date.now();
}
function quand(t) {
  const hier = new Date(); hier.setDate(hier.getDate() - 1);
  const jour = new Date(t).toDateString();
  return (jour === new Date().toDateString() ? '' : jour === hier.toDateString() ? 'hier ' : 'le ' + new Date(t).toLocaleDateString('fr-FR', {day: 'numeric', month: 'short'}) + ' ') + 'à ' + fmtHeure(t);
}
const champsDuree = ms => { const m = Math.round(ms / 60000); return [{label: 'Heures', type: 'number', value: Math.floor(m / 60)}, {label: 'Minutes', type: 'number', value: m % 60}]; };
const lireDuree = r => (Math.max(0, parseInt(r[0], 10) || 0) * 60 + Math.max(0, parseInt(r[1], 10) || 0)) * 60000;
/* Pose la question pour un projet. Renvoie false si la feuille est fermée sans choix : le chrono continue, on redemandera. */
async function demanderOubli(p, pause) {
  const t = p.temps, tout = Date.now() - t.depuis, rang = t.dernier ? t.dernier - t.depuis : 0;
  const choix = await ask({title: 'Chrono oublié ?',
    text: `Le chrono de « ${p.nom} » tourne depuis ${fmtDur(tout)}. ` + (rang ? `Ton dernier rang compté : ${quand(t.dernier)}.` : `Il a démarré ${quand(t.depuis)}, et aucun rang n'a été compté depuis.`),
    buttons: [...(rang ? [{label: `M'arrêter au dernier rang (${fmtDur(rang)})`, value: 'rang', cls: 'primary'}] : []),
      {label: 'Choisir la durée', value: 'choisir', cls: rang ? '' : 'primary'},
      {label: `Tout garder (${fmtDur(tout)})`, value: 'tout'}]});
  if (!choix) return false;
  let ms = choix === 'rang' ? rang : Date.now() - t.depuis;
  if (choix === 'choisir') {
    const r = await ask({title: 'Combien de temps as-tu tricoté ?', text: 'Mets 0 pour ne rien compter.', fields: champsDuree(rang), buttons: [{label: 'Enregistrer', value: true, cls: 'primary'}, cancelBtn]});
    if (!r) return false;
    ms = Math.min(lireDuree(r), ms);   // jamais plus que ce que le chrono a compté
  }
  finirSeance(t, ms);
  /* Tout garder au retour : le tricot continue, dans une nouvelle séance. */
  const continuer = choix === 'tout' && !pause;
  if (continuer) t.depuis = Date.now();
  await S.saveProjet(p);
  toast(continuer ? 'Tout est gardé, le chrono continue' : ms ? 'Chrono arrêté, séance de ' + fmtDur(ms) : 'Chrono arrêté, rien n\'a été compté', true);
  return true;
}
let verif = null;   // question en cours
async function verifierOublis(seul, pause) {
  if (verif) { C.fermer(); await verif; }   // question restée ouverte en arrière-plan : on la repose avec les bonnes durées
  if (!$('dlg').hidden || !$('viewer').hidden) return;
  verif = (async () => {
    let change = false;
    for (const x of seul ? [seul] : await S.listProjets()) {
      const p = cur && cur.id === x.id ? cur : await S.getProjet(x.id);   // le projet ouvert est modifié sur place
      if (!p || !oublie(p.temps)) continue;
      if (!await demanderOubli(p, pause)) break;
      change = true;
    }
    if (!change) return;
    if (cur) renderTime(); else if (vue === 'liste') await showList(window.scrollY); else if (vue === 'profil') await showProfil();
  })().catch(() => {});
  await verif; verif = null;
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') verifierOublis(); });

/* ---------- Journal du temps : détail des séances, ajouts et retraits à la main ---------- */
const fmtDurS = ms => (ms < 0 ? '− ' : '') + (Math.abs(ms) < 60000 ? Math.round(Math.abs(ms) / 1000) + ' s' : fmtDur(Math.abs(ms)));
const fmtJourC = t => new Date(t).toLocaleDateString('fr-FR', {weekday: 'short', day: 'numeric', month: 'short'});
function htmlJournalTemps() {
  const t = cur.temps, L = [...t.journal].sort((a, b) => b.debut - a.debut);
  const ligne = e => {
    const quoi = e.avant ? 'Temps compté avant le journal'
      : e.manuel ? (e.ms < 0 ? 'Temps retiré à la main' : 'Temps ajouté à la main')
      : `${fmtHeure(e.debut)} → ${fmtHeure(e.fin)}`;
    return `<li><span class="tj-q"><b>${esc(fmtDurS(e.ms))}</b><span>${esc(quoi)}</span></span>
      <button class="link" data-pick="mod:${esc(e.id)}" aria-label="Modifier la durée : ${esc(fmtDurS(e.ms))}">Modifier</button>
      <button class="tj-x" data-pick="del:${esc(e.id)}" aria-label="Supprimer cette entrée">×</button></li>`;
  };
  let html = '', jour = '';
  for (const e of L) {
    const j = e.avant ? 'Avant' : fmtJourC(e.debut);
    if (j !== jour) { html += `${jour ? '</ul>' : ''}<h3 class="tj-j">${esc(j)}</h3><ul class="tj">`; jour = j; }
    html += ligne(e);
  }
  if (html) html += '</ul>';
  const enCours = t.depuis ? `<p class="tj-live">Chrono en marche depuis ${esc(fmtHeure(t.depuis))}</p>` : '';
  return `<div class="tj-tot"><span>${esc(fmtTime(elapsed(cur)))}</span><small>au total</small></div>${enCours}` +
    (html || '<p>Pas encore de séance. Lance le chrono, ou ajoute du temps à la main.</p>');
}
async function demanderDuree(titre, bouton) {
  const auj = new Date(), iso = `${auj.getFullYear()}-${String(auj.getMonth() + 1).padStart(2, '0')}-${String(auj.getDate()).padStart(2, '0')}`;
  const r = await ask({title: titre, fields: [{label: 'Heures', type: 'number', value: 0}, {label: 'Minutes', type: 'number', value: 30}, {label: 'Jour', type: 'date', value: iso}],
    buttons: [{label: bouton, value: true, cls: 'primary'}, cancelBtn]});
  if (!r) return null;
  const ms = ((parseInt(r[0], 10) || 0) * 60 + (parseInt(r[1], 10) || 0)) * 60000;
  if (ms <= 0) { toast('Indique une durée'); return null; }
  const [a, m, j] = (r[2] || iso).split('-').map(Number);
  const d = new Date(a, (m || 1) - 1, j || 1);
  const debut = (r[2] || iso) === iso ? Date.now() : d.setHours(12, 0, 0, 0);
  return {ms, debut};
}
async function showTemps() {
  for (;;) {
    const a = await ask({title: 'Temps passé', html: htmlJournalTemps(), buttons: [
      {label: '+ Ajouter du temps', value: 'plus', cls: 'primary'}, {label: '− Enlever du temps', value: 'moins'},
      ...(cur.temps.journal.length || cur.temps.depuis ? [{label: 'Remettre à zéro', value: 'zero', cls: 'danger'}] : [])]});
    if (!a) return;
    const t = cur.temps;
    if (a === 'plus' || a === 'moins') {
      const d = await demanderDuree(a === 'plus' ? 'Ajouter du temps' : 'Enlever du temps', a === 'plus' ? 'Ajouter' : 'Enlever');
      if (!d) continue;
      t.journal.push({id: nouvelId(), debut: d.debut, fin: null, ms: a === 'plus' ? d.ms : -d.ms, manuel: true});
      recalcTemps(t); renderTime(); await save(); toast(a === 'plus' ? fmtDur(d.ms) + ' ajoutées' : fmtDur(d.ms) + ' enlevées', true);
    } else if (a === 'zero') {
      if (await ask({title: 'Remettre le temps à zéro ?', text: 'Tout le journal du temps (' + fmtTime(elapsed(cur)) + ') sera effacé.', buttons: [{label: 'Remettre à zéro', value: true, cls: 'danger'}, cancelBtn]})) {
        cur.temps = {total: 0, depuis: null, journal: []}; renderTime(); await save(); toast('Temps remis à zéro', true);
      }
    } else if (a.startsWith('mod:')) {
      const e = t.journal.find(x => x.id === a.slice(4));
      if (!e) continue;
      const r = await ask({title: 'Modifier la durée', fields: champsDuree(Math.abs(e.ms)), buttons: [{label: 'Enregistrer', value: true, cls: 'primary'}, cancelBtn]});
      if (!r) continue;
      const ms = lireDuree(r);
      if (!ms) { toast('Indique une durée, ou supprime la ligne avec la croix'); continue; }
      e.ms = e.ms < 0 ? -ms : ms; if (e.fin) e.fin = e.debut + ms;
      recalcTemps(t); renderTime(); await save(); toast('Durée modifiée', true);
    } else if (a.startsWith('del:')) {
      const e = t.journal.find(x => x.id === a.slice(4));
      if (!e) continue;
      if (await ask({title: 'Supprimer cette entrée ?', text: fmtDurS(e.ms) + (e.avant ? ', temps compté avant le journal' : e.manuel ? '' : ', le ' + fmtJourC(e.debut)), buttons: [{label: 'Supprimer', value: true, cls: 'danger'}, cancelBtn]})) {
        t.journal = t.journal.filter(x => x !== e); recalcTemps(t); renderTime(); await save();
      }
    }
  }
}
$('timeOpen').onclick = showTemps;

/* ---------- Ravelry : lien, infos importées et connexion (ravelry.js) ---------- */
const R = window.Ravelry;
/* Avancement choisi à la main, ou calculé avec les rangs prévus de chaque section. */
function renderAvancement() { const v = lien.val(cur, 'av'); C.valeur('avancement', v == null ? '' : v + ' %'); }
/* Sous les trois onglets : où en est le lien avec Ravelry. Les flèches tournent pendant l'échange, ici et à côté du titre : l'une des deux est toujours sous les yeux. */
function renderLigne() { const l = lien.ligne(cur); if (renderLigne.vu !== l.html || !$('ravLigne').innerHTML) $('ravLigne').innerHTML = renderLigne.vu = l.html; $('ravLigne').disabled = l.tourne; $('ravTourne').hidden = !l.tourne; renderJournal(); }
function renderJournal() { const j = lien.journalEtat(cur); $('journalRav').hidden = !j; if (j) { $('journalOn').checked = j.actif; $('journalEtat').textContent = j.texte; } }
function renderDesc() {
  const d = cur.desc;
  $('desc').textContent = d || 'Raconte ton projet : tes modifications, la taille choisie, tes conseils pour la prochaine fois…'; $('desc').classList.toggle('vide', !d);
  $('descModif').textContent = d ? 'Modifier la description' : 'Écrire la description'; $('descRetour').hidden = !cur.descAvant;
}
/* Ravelry ne connaît parfois que le mois : on n'invente pas de jour. */
const fmtDateProjet = (d, mois = 'short') => new Date(d.slice(0, 7) + (d.slice(7) || '-01') + 'T12:00').toLocaleDateString('fr-FR', {...(d.length > 7 ? {day: 'numeric'} : {}), month: mois, year: 'numeric'});
function renderInfos() {
  $('statut').textContent = STATUTS[cur.statut]; renderAvancement(); renderLigne();
  for (const k of ['debut', 'fin']) { $(k).value = cur[k]; C.valeur(k + 'Txt', cur[k] && fmtDateProjet(cur[k])); }
  details.afficher(cur);
  ecranLaines.duProjet($('pLaines'), cur);
}
async function editRavelry() {
  const r = await ask({title: 'Lien Ravelry',
    text: 'Colle l\'adresse de ce projet sur Ravelry (ex. https://www.ravelry.com/projects/ton-pseudo/pull-torsade). Laisse vide pour enlever le lien.',
    fields: [{label: 'Adresse Ravelry', type: 'url', value: cur.ravelry.url, placeholder: 'https://www.ravelry.com/projects/…'}],
    buttons: [{label: 'Enregistrer', value: true, cls: 'primary'}, cancelBtn]});
  if (!r) return;
  const url = r[0].trim();
  if (!url) { cur.ravelry = Object.assign(cur.ravelry, {url: '', user: '', permalink: ''}); }
  else {
    let u; try { u = new URL(/^https?:\/\//.test(url) ? url : 'https://' + url); } catch (e) { return toast('Cette adresse n\'est pas valide'); }
    if (!/(^|\.)ravelry\.com$/.test(u.hostname)) return toast('Ce n\'est pas une adresse Ravelry');
    const m = u.pathname.match(/\/projects\/([^/]+)\/([^/]+)/);
    cur.ravelry = Object.assign(cur.ravelry, {url: u.href, user: m ? decodeURIComponent(m[1]) : '', permalink: m ? decodeURIComponent(m[2]) : ''});
  }
  renderLigne(); save(); toast(url ? 'Lien Ravelry enregistré' : 'Lien Ravelry enlevé', true);
}

/* Carte Ravelry du profil (les chiffres sont gardés sur le téléphone pour le hors ligne) */
const RAVPROFIL = 'tricot-ravelry-profil';
const lireProfil = () => { try { return JSON.parse(localStorage.getItem(RAVPROFIL)) || null; } catch (e) { return null; } };
function renderRavCard(projets) {
  $('ravCard').hidden = !R.pret;
  const on = R.connecte(), pr = on ? lireProfil() : null;
  const perdue = on ? null : R.perdue();   // code A : jamais reçu de jeton de renouvellement ; code B : renouvellement refusé
  $('ravNom').textContent = on ? R.pseudo() : 'Pas encore connecté·e';
  $('ravSous').textContent = on ? (pr && pr.nom ? pr.nom + (pr.lieu ? ' · ' + pr.lieu : '') : 'Membre de Ravelry') : perdue ? `Ravelry a coupé la connexion le ${new Date(perdue.t).toLocaleDateString('fr-FR', {day: 'numeric', month: 'long'})} à ${fmtHeure(perdue.t)} (code ${perdue.raison === 'sans-renouvellement' ? 'A' : 'B'}). Reconnecte ton compte pour la rétablir.` : 'Connecte ton compte pour importer tes projets (modèle, laine, aiguilles, photo).';
  $('ravChiffres').hidden = !on;
  if (pr && pr.projets != null) chiffre('ravNbProj', pr.projets, 'projet'); else $('ravNbProj').textContent = '–';
  if (pr && pr.amis != null) chiffre('ravNbAmis', pr.amis, 'ami'); else $('ravNbAmis').textContent = '–';
  if (projets) $('ravNbAppli').textContent = projets.filter(p => p.ravelry.id).length;
  const av = $('ravAvatar'), pelote = '<i class="ico yarn" aria-hidden="true"></i>';
  C.poser(av, on && pr && pr.photo ? `<img src="${esc(pr.photo)}" alt="">` : pelote);
  const img = av.querySelector('img'); if (img) img.onerror = () => { av.innerHTML = pelote; };
  $('ravBtn').hidden = on;
  $('ravProfil').hidden = !on; if (on) $('ravProfil').href = 'https://www.ravelry.com/people/' + encodeURIComponent(R.pseudo());
  $('ravOut').hidden = !on;
}
/* Rafraîchit les infos du compte Ravelry au plus une fois par heure. */
async function majProfilRavelry(force) {
  if (!R.pret || !R.connecte() || navigator.onLine === false) return;
  const pr = lireProfil();
  if (!force && pr && Date.now() - pr.t < 3600000) return;
  try {
    const info = await R.profil();
    localStorage.setItem(RAVPROFIL, JSON.stringify(Object.assign(info, {t: Date.now()})));
    renderRavCard(vue === 'profil' ? await S.listProjets() : null);
  } catch (e) {}
}
function ravErreur(e) {
  if (e.code === 'cle') { renderRavCard(null); return toast(e.message || 'Reconnecte-toi à Ravelry'); }
  toast(e.message || 'Ravelry ne répond pas');
}
async function ravConnecter() {
  if (navigator.onLine === false) return toast('Il faut du réseau pour se connecter à Ravelry');
  if (!await ask({title: 'Se connecter avec Ravelry', text: 'Tu vas passer sur le site de Ravelry pour autoriser ton carnet de tricot, puis revenir ici. La connexion reste sur ce téléphone.',
    buttons: [{label: 'Continuer vers Ravelry', value: true, cls: 'primary'}, cancelBtn]})) return;
  try { await R.connecter(); } catch (e) { ravErreur(e); }
}
/* Liste de mes projets Ravelry à toucher ; renvoie l'id choisi ou null. */
/* Statut et date de début d'un projet Ravelry, en français */
function statutRav(nom) {
  if (!nom) return null;
  const k = nom.toLowerCase();
  if (k.includes('progress')) return {t: 'En cours', c: 'encours'};
  if (k.includes('finish')) return {t: 'Terminé', c: 'fini'};
  if (k.includes('hibernat')) return {t: 'En pause', c: 'pause'};
  if (k.includes('frog')) return {t: 'Détricoté', c: 'pause'};
  return {t: nom, c: 'pause'};
}
function dateRav(d) {
  const m = String(d || '').match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/);
  return m ? new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString('fr-FR', {day: 'numeric', month: 'short', year: 'numeric'}) : '';
}
/* `titre` : la question posée au-dessus de la liste. */
async function ravChoisir(titre) {
  toast('Chargement de tes projets Ravelry…');
  let liste;
  try { liste = await R.projets(); } catch (e) { ravErreur(e); return null; }
  if (!liste.length) { toast('Aucun projet sur ton compte Ravelry'); return null; }
  const deja = new Set((await S.listProjets()).map(p => String(p.ravelry.id)));
  const html = C.choix(liste.map(p => {
    const ph = p.first_photo && (p.first_photo.square_url || p.first_photo.small_url), st = statutRav(p.status_name), debut = dateRav(p.started);
    return C.ligneChoix(`data-pick="${esc(p.id)}"`, `${C.vignette(ph ? `<img src="${esc(ph)}" alt="" loading="lazy">` : PELOTE)}<span class="ct"><strong>${esc(p.name)}</strong>
      ${deja.has(String(p.id)) ? '<span class="deja"><i aria-hidden="true">✓</i>Déjà dans ton carnet</span>' : ''}${debut ? `<span>Commencé le ${esc(debut)}</span>` : ''}</span>${st ? `<span class="pill ${st.c}">${esc(st.t)}</span>` : ''}`);
  }));
  $('toast').classList.remove('on');
  const id = await ask({title: titre, html, buttons: [cancelBtn]});
  return id || null;
}
/* Import groupé : les projets Ravelry absents du carnet, rangés par statut et cochés d'avance. */
async function ravImporter() {
  toast('Chargement de tes projets Ravelry…');
  let liste;
  try { liste = await R.projets(); } catch (e) { return ravErreur(e); }
  const deja = new Set((await S.listProjets()).map(p => String(p.ravelry.id)));
  const total = liste.length; liste = liste.filter(p => !deja.has(String(p.id)));
  $('toast').classList.remove('on');
  if (!liste.length) return toast(total ? 'Tous tes projets Ravelry sont déjà dans ton carnet' : 'Aucun projet sur ton compte Ravelry');
  const groupes = Object.keys(STATUTS).map(k => [k, liste.filter(p => S.statutDe(p.status_name) === k)]).filter(g => g[1].length);
  feuille(`<h2>Quels projets souhaites-tu importer ?</h2>${groupes.map(([k, ps]) => C.titreGroupe(PLURIEL[k], ps.length, `data-tout="${k}"`) + C.choix(ps.map(p => {
    const ph = p.first_photo && (p.first_photo.square_url || p.first_photo.small_url), d = dateRav(p.started);
    return C.ligneCase(`value="${esc(p.id)}" data-k="${k}"`, p.name, C.vignette(ph ? `<img src="${esc(ph)}" alt="" loading="lazy">` : PELOTE) + C.texteCarte(p.name, d && 'Commencé le ' + d));
  }))).join('')}<div class="btns ibas"><button id="iOk" class="big primary"></button></div>`);
  const b = $('iOk'), cases = [...$('dlgBody').querySelectorAll('.choix input')], touts = [...$('dlgBody').querySelectorAll('[data-tout]')];
  const du = k => cases.filter(i => i.dataset.k === k);
  const maj = () => {
    const n = cases.filter(i => i.checked).length;
    b.disabled = !n; b.textContent = 'Continuer';
    touts.forEach(t => C.cocherTout(t, du(t.dataset.tout)));
  };
  cases.forEach(i => { i.onchange = maj; });
  touts.forEach(t => { t.onchange = () => { du(t.dataset.tout).forEach(i => { i.checked = t.checked; }); maj(); }; });
  maj();
  b.onclick = () => {
    const ids = cases.filter(i => i.checked).map(i => i.value), n = ids.length, nom = m => (m === 'import' ? 'Importer ' : 'Importer et synchroniser ') + n + ' ' + mot(n, 'projet');
    let mode = 'import';
    feuille(`<h2>Importer ou synchroniser ?</h2><p>Tu pourras changer ce choix plus tard, pour chaque projet.</p>${C.unSeul(lien.MODES, mode, 'Importer ou synchroniser')}<div class="btns"><button id="iFin" class="big primary">${nom(mode)}</button></div>`);
    const f = $('iFin'); C.brancherUnSeul($('dlgBody'), m => { mode = m; f.textContent = nom(m); });
    f.onclick = () => importerTout(ids, mode, f);
  };
}
async function importerTout(ids, mode, b) {
  if (navigator.onLine === false) return toast('Une connexion internet est nécessaire.');
  const file = ids.slice(), venus = []; let fait = 0, erreur = null;
  $('dlgBody').querySelectorAll('button').forEach(i => { i.disabled = true; }); b.textContent = `Import… 0 sur ${ids.length}`;
  /* Trois à la fois, pour ne pas bousculer Ravelry. Un projet raté reste « à importer ». */
  await Promise.all([1, 2, 3].map(async () => {
    for (let id; (id = file.shift());) {
      try { venus.push(await lien.importer(id, mode)); }
      catch (e) { erreur = e; if (e.code === 'cle' || e.code === 'reseau') file.length = 0; }
      b.textContent = `Import… ${++fait} sur ${ids.length}`;
    }
  }));
  if (venus.length) S.persist();
  if (b.isConnected) fermerFeuille();
  if (!venus.length) return ravErreur(erreur);
  /* On montre ce qui vient d'arriver : le filtre du statut importé, ou tout s'il y en a plusieurs. */
  const st = new Set(venus.map(p => p.statut)); pFiltre = st.size === 1 ? [...st][0] : ''; pDemande = $('pCherche').value = '';
  await showList();
  toast(erreur ? `${venus.length} ${mot(venus.length, 'importé')} sur ${ids.length}, relance pour le reste` : `${venus.length} ${mot(venus.length, 'projet')} ${mot(venus.length, mode === 'import' ? 'importé' : 'synchronisé')}`, !erreur);
}
/* Le lien d'un projet avec Ravelry : tout est dans lien.js. redessiner(true) recharge aussi les photos. */
const lien = window.creerLien({ouvert: () => vue === 'projet' ? cur : null, etat: renderLigne, reduire: shrink, connecter: ravConnecter, ravErreur, listeProjets: ravChoisir,
  redessiner(photos) { if (!cur) return; $('title').textContent = cur.nom; renderInfos(); renderDesc(); renderNotes(); if (photos) loadPhotos(); }});
$('ravLigne').onclick = () => { if (lien.ligne(cur).reessayer) lien.synchroniser(cur.id, {demande: true}); else lien.reglages(cur, editRavelry); };
$('ravBtn').onclick = () => R.connecte() ? ravImporter() : ravConnecter();
$('ravOut').onclick = async () => {
  if (await ask({title: 'Se déconnecter de Ravelry ?', text: 'Les projets et les laines déjà importés restent dans ton carnet de tricot.', buttons: [{label: 'Se déconnecter', value: true, cls: 'danger'}, cancelBtn]})) {
    R.oublier(); localStorage.removeItem(RAVPROFIL); ecranLaines.oublierRavelry(); ecranFavoris.oublier(); ecranDecouvrir.oublier(); renderRavCard(await S.listProjets()); toast('Ravelry déconnecté', true); showProfil();
  }
};

/* ---------- Statut du projet ---------- */
$('statutOuvre').onclick = async () => {
  const c = await ask({title: 'Où en est ce projet ?', buttons: Object.entries(STATUTS).map(([k, t]) => ({label: t, value: k, cls: k === cur.statut ? 'coche' : ''}))});
  if (!c || c === cur.statut) return;
  if (c !== 'encours' && cur.temps.depuis) $('timeBtn').onclick();   // un projet arrêté ne garde pas son chrono en marche
  cur.statut = c; if (c === 'fini') cur.avancement = 100;
  renderInfos(); pFiltre = 'encours'; await save();
};

/* ---------- Avancement, dates, description ---------- */
$('avOuvre').onclick = () => {
  const p = cur, auto = lien.selonRangs(p), v = lien.val(p, 'av'), depart = p.avancement == null && auto != null ? 'auto' : v == null ? 0 : v;
  const t = [...Array(11).keys()].map(i => i * 10); if (v != null && !t.includes(v)) t.push(v);   // une valeur précise venue de Ravelry reste dans la liste
  feuille(`<h2>Où en est ton projet ?</h2>${C.molette([...(auto == null ? [] : [['auto', `Selon mes rangs : ${auto} %`]]), ...t.sort((a, b) => a - b).map(n => [n, n + ' %'])], 'Avancement')}<div class="btns"><button id="avOk" class="big primary">Enregistrer</button></div>`);
  const lire = C.brancherMolette(depart);
  $('avOk').onclick = () => { const c = lire(), n = c === 'auto' ? null : +c; fermerFeuille(); if (n === p.avancement) return; p.avancement = n; renderInfos(); save(); };
};
for (const k of ['debut', 'fin']) {
  $(k).onclick = e => { try { e.target.showPicker(); } catch (er) {} };   // sur ordinateur, toucher le texte n'ouvre pas le calendrier
  $(k).onchange = e => {
    const v = e.target.value; if (v === cur[k]) return;
    cur[k] = v; renderInfos(); save();
    if (cur.debut && cur.fin && cur.fin.slice(0, Math.min(cur.fin.length, cur.debut.length)) < cur.debut.slice(0, Math.min(cur.fin.length, cur.debut.length))) toast('La date de fin est avant la date de début.');
  };
}
$('descModif').onclick = () => {
  const p = cur; feuille(`<h2>Description</h2>${lien.synchro(p) ? '<p>Elle sera aussi modifiée sur Ravelry.</p>' : ''}<textarea id="descTxt" rows="7" aria-label="Description"></textarea><div class="btns"><button id="descOk" class="big primary">Enregistrer</button></div>`);
  $('descTxt').value = p.desc;
  $('descOk').onclick = () => { const t = $('descTxt').value.trim(); fermerFeuille(); if (t === p.desc) return; lien.ecrireDesc(p, t); renderDesc(); save(); };
};
$('descRetour').onclick = async () => {
  const p = cur, v = p.descAvant;
  if (!await ask({title: 'Reprendre la version précédente ?', text: 'Elle remplacera la description actuelle.', html: `<dl class="relire"><div><dt>Version précédente</dt><dd>${esc(v.desc)}</dd></div></dl>`, buttons: [{label: 'Reprendre cette version', value: true, cls: 'primary'}, cancelBtn]})) return;
  lien.ecrireDesc(p, v.desc, v.notes); renderDesc(); save(); toast('Version précédente reprise', true);
};
const notesVersDesc = () => lien.notesVersDesc(cur, () => { renderDesc(); save(); choisirTab('desc'); $('patron').scrollIntoView({behavior: M.calme() ? 'auto' : 'smooth', block: 'center'}); toast('Description mise à jour', true); });

/* ---------- Menu du projet ---------- */
$('menu').onclick = async () => {
  const a = await ask({title: cur.nom, buttons: [
    {label: 'Journal de tricot', value: 'journal'},
    {label: 'Renommer', value: 'nom'}, {label: 'Corriger le nombre de rangs', value: 'rangs'}, ...(!sectionDe(cur) || sectionDe(cur).type === 'motif' ? [{label: titreMotif(motifDe(cur)), value: 'motif'}] : []),
    ...(cur.ravelry.id && !lien.synchro(cur) ? [{label: 'Mettre à jour depuis Ravelry', value: 'ravmaj'}] : []), {label: cur.ravelry.id ? 'Lien avec Ravelry' : 'Ajouter à Ravelry', value: 'rav'},
    {label: 'Temps passé et journal', value: 'temps'}, {label: 'Supprimer le projet', value: 'del', cls: 'danger'}]});
  if (a === 'journal') showJournal();
  else if (a === 'ravmaj') lien.synchroniser(cur.id, {demande: true});
  else if (a === 'motif') reglerMotif(motifDe(cur));
  else if (a === 'rav') lien.reglages(cur, editRavelry);
  else if (a === 'nom') {
    const r = await ask({title: 'Renommer', fields: [{label: 'Nom du projet', value: cur.nom}], buttons: [{label: 'Enregistrer', value: true, cls: 'primary'}, cancelBtn]});
    if (r && r[0].trim()) { cur.nom = r[0].trim(); $('title').textContent = cur.nom; save(); }
  } else if (a === 'rangs') {
    const c = compteurDe(cur), s = c === cur ? null : c, r = await ask({title: s ? 'Nombre de rangs : ' + court(titreSection(s)) : 'Nombre de rangs', fields: [{label: 'Rang actuel', type: 'number', value: (s || cur).rangs}], buttons: [{label: 'Enregistrer', value: true, cls: 'primary'}, cancelBtn]});
    if (r) { if (s) corrigerRangs(s, nombre(r[0])); else cur.rangs = nombre(r[0]); render(); save(); }
  } else if (a === 'temps') showTemps(); else if (a === 'del') supprimerProjet(cur);
};

/* ---------- Onglets des détails du patron ---------- */
const VOLETS = {infos: ['tabInfos', 'infosPane'], desc: ['tabDesc', 'descPane'], photos: ['tabPhotos', 'photosPane']};
let volet = 'infos';
function tab(v) {
  volet = v;
  for (const [k, [t, p]] of Object.entries(VOLETS)) { $(t).classList.toggle('on', k === v); $(t).setAttribute('aria-selected', k === v); $(p).hidden = k !== v; }
}
function choisirTab(v) {
  const avant = volet, ordre = Object.keys(VOLETS); if (avant === v) return;
  tab(v);
  M.etiquette($(VOLETS[avant][0]), $(VOLETS[v][0]));
  M.arrive($(VOLETS[v][1]), ordre.indexOf(v) > ordre.indexOf(avant) ? 14 : -14);
}
for (const [k, [t]] of Object.entries(VOLETS)) $(t).onclick = () => choisirTab(k);

/* ---------- Notes ---------- */
const ouNote = n => `${n.section ? n.section + ', ' : ''}rang ${n.rang}`;
/* Comme les sections : une ligne par note, qui s'ouvre. La plus récente en haut, juste sous « Ajouter une note ». */
function renderNotes() {
  const vide = !cur.notes.length;
  $('noter').hidden = !vide; $('journal').hidden = vide;
  $('notes').innerHTML = cur.notes.slice().reverse().map(n => `<li><button class="ouvre" data-id="${esc(n.id)}"><span><small>${esc(fmtDate(n.t) + ' · ' + ouNote(n))}</small>${esc(n.texte)}</span></button></li>`).join('');
  renderJournal();
}
$('journalOn').onclick = e => { e.preventDefault(); lien.journalReglage(cur); };   // l'interrupteur bouge quand c'est fait, pas avant
let brouillon = {};   // note commencée puis refermée sans l'ajouter : on la retrouve en rouvrant {projet, texte}
/* Une note, pour l'ajouter ou la modifier (`n`). */
function feuilleNote(n) {
  const p = cur, c = compteurDe(p), s = c === p ? null : c;   // sur un texte à lire, le rang du projet
  const ici = {rang: (s || p).rangs, ...(s ? {section: court(titreSection(s))} : {})}, ou = ouNote(n || ici);
  feuille(`<h2>${n ? 'Modifier la note' : 'Ajouter une note'}</h2><p>${esc(n ? fmtDate(n.t) + ' · ' + ou : ou.charAt(0).toUpperCase() + ou.slice(1))}</p>
    <textarea id="nModif" rows="5" placeholder="ex. diminution au rang 42" aria-label="Texte de la note"></textarea>
    <div class="btns"><button id="nGarder" class="big primary">${n ? 'Enregistrer' : 'Ajouter la note'}</button>${n ? '<button id="nSuppr" class="link">Supprimer la note</button>' : ''}</div>`);
  const champ = $('nModif'), bouton = $('nGarder');
  champ.value = n ? n.texte : brouillon.projet === p.id ? brouillon.texte : '';
  bouton.disabled = !champ.value.trim();
  champ.oninput = () => { bouton.disabled = !champ.value.trim(); if (!n) brouillon = {projet: p.id, texte: champ.value}; };
  if (!n) setTimeout(() => champ.focus(), 340);   // une fois la feuille montée (voir ask, composants.js)
  bouton.onclick = () => {
    const texte = champ.value.trim(); C.fermer();
    if (n) { if (texte === n.texte) return; n.texte = texte; }
    else { brouillon = {}; p.notes.push({id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), t: Date.now(), ...ici, texte}); }
    renderNotes(); save();
    if (!n) toast('Note ajoutée', true);
  };
  if (n) $('nSuppr').onclick = async () => {
    if (!await ask({title: 'Supprimer cette note ?', text: 'Elle sera définitivement supprimée de ton journal' + (p.ravelry.journal && lien.synchro(p) ? ', et de sa copie dans tes notes privées Ravelry.' : '.') + (n.dansDesc ? ' Le texte déjà ajouté à la description y reste.' : ''), buttons: [{label: 'Supprimer', value: true, cls: 'danger'}, cancelBtn]})) return;
    p.notes = p.notes.filter(x => x !== n); renderNotes(); save(); toast('Note supprimée', true);
  };
}
$('noter').onclick = $('noteAjouter').onclick = () => feuilleNote();
$('notes').onclick = e => { const b = e.target.closest('button'), n = b && cur.notes.find(x => x.id === b.dataset.id); if (n) feuilleNote(n); };

/* ---------- Journal de tricot (texte à copier-coller) ---------- */
function journal(p) {
  const L = [], trait = '━━━━━━━━━━━━━━━━━━';
  L.push('🧶 ' + p.nom.toUpperCase(), 'Journal de tricot', trait);
  L.push('Commencé le ' + (p.debut ? fmtDateProjet(p.debut, 'long') : fmtJour(p.cree)));
  if (p.fin) L.push('Terminé le ' + fmtDateProjet(p.fin, 'long'));
  L.push('Rangs tricotés : ' + p.rangs);
  const ms = elapsed(p); if (ms >= 60000) L.push('Temps de tricot : ' + fmtDur(ms));
  const leMotif = m => !aMotif(m) ? '' : m.total && m.rep > m.total ? 'répétitions terminées' : 'répétition ' + m.rep + (m.total ? ' sur ' + m.total : '') + (m.parMotif ? ` · ${m.parMotif} ${mot(m.parMotif, 'rang')} à chaque fois` : '');
  if (p.sections.length) for (const s of p.sections) L.push(`${s.fait ? '✓' : '•'} ${aCompteur(s) ? titreSection(s) : [s.nom, s.mot].filter(Boolean).join(' · ')}${aCompteur(s) ? ` : ${s.rangs} ${mot(s.rangs, 'rang')}${rangsPrevus(s) ? ' sur ' + rangsPrevus(s) : ''}` : ''}${[aCompteur(s) && sousTitre(s), aCompteur(s) && s.mot, aMotif(s.motif) && leMotif(s.motif)].filter(Boolean).map(t => ' · ' + t).join('')}`);
  else if (aMotif(p.motif)) L.push('Rangs à répéter : ' + leMotif(p.motif));
  if (p.ravelry.url) L.push('Ravelry : ' + p.ravelry.url);
  if (p.desc) L.push(trait, p.desc);
  L.push(trait);
  const notes = p.notes.slice().sort((a, b) => a.t - b.t);
  if (!notes.length) L.push('', '(pas encore de notes)');
  let jour = '';
  for (const n of notes) {
    const j = fmtJour(n.t);
    if (j !== jour) { jour = j; L.push('', '◆ ' + j.charAt(0).toUpperCase() + j.slice(1)); }
    const tete = `  ${n.section ? n.section + ', rg' : 'Rg'} ${n.rang} · `;
    const lignes = n.texte.split('\n');
    L.push(tete + lignes[0], ...lignes.slice(1).map(l => ' '.repeat(tete.length) + l));
  }
  L.push('', trait, 'Au rang ' + p.rangs + ' le ' + new Date().toLocaleDateString('fr-FR', {day: 'numeric', month: 'long', year: 'numeric'}));
  return L.join('\n');
}
/* Le journal entier, et tout ce qu'on peut en faire : le copier, l'envoyer, en ajouter des notes à la description. */
async function showJournal() {
  const txt = journal(cur);
  const btns = [{label: 'Copier le journal', cls: 'primary', act: () => copyText(txt)}];
  if (navigator.share) btns.push({label: 'Partager…', act: () => navigator.share({title: cur.nom, text: txt}).catch(() => {})});
  if (cur.notes.length) btns.push({label: 'Ajouter à la description', value: 'desc'});
  if (await ask({title: 'Journal de tricot', html: `<pre class="journal">${esc(txt)}</pre>`, buttons: btns}) === 'desc') notesVersDesc();
}
$('journalBtn').onclick = showJournal;

/* ---------- Photos ---------- */
async function loadPhotos() {
  urls.forEach(u => URL.revokeObjectURL(u)); urls = [];
  const p = cur; photoList = await S.listPhotos(p.id); if (cur !== p) return;
  const la = photoList.length ? '' : p.ravelry.photo;   // rien sur le téléphone : la photo de Ravelry, à regarder seulement
  $('photos').innerHTML = photoList.map((ph, i) => { const u = URL.createObjectURL(ph.blob); urls.push(u); return `<button data-i="${i}" aria-label="Voir la photo"><img src="${u}" alt="">${ph.ravelry ? C.pastille() : ''}</button>`; }).join('') + (la ? `<button data-la aria-label="Voir la photo de Ravelry"><img src="${esc(la)}" alt="">${C.pastille()}</button>` : '');
  /* Une photo qui ne s'ouvre pas reste visible (et supprimable) sous forme de case « Photo illisible ». */
  $('photos').querySelectorAll('img').forEach(im => { im.onerror = () => { im.parentNode.classList.add('casse'); im.replaceWith(Object.assign(document.createElement('span'), {textContent: 'Photo illisible'})); }; });
  $('noPhotos').hidden = photoList.length > 0 || !!la;
}
/* Réduit une image ; avec strict, renvoie null si ce n'est pas une image lisible. */
function shrink(file, strict, max = 1600) {
  return new Promise(res => {
    const img = new Image(), u = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u);
      c.toBlob(b => res(b || file), 'image/jpeg', 0.82);
    };
    img.onerror = () => { URL.revokeObjectURL(u); res(strict ? null : file); };
    img.src = u;
  });
}
$('photoInput').onchange = async e => {
  const files = [...e.target.files]; e.target.value = '';
  if (!files.length) return;
  toast('Enregistrement…');
  const p = cur, venues = []; for (const f of files) venues.push(await S.addPhoto(p.id, await shrink(f)));
  S.persist(); await S.saveProjet(p); if (cur === p) await loadPhotos();
  toast(files.length > 1 ? files.length + ' photos ajoutées' : 'Photo ajoutée', true);
  if (cur !== p || !p.ravelry.id || !R.connecte() || navigator.onLine === false || !$('dlg').hidden) return;
  const n = venues.length;
  if (await ask({title: n > 1 ? `Ajouter aussi ces ${n} photos sur Ravelry ?` : 'Ajouter aussi cette photo sur Ravelry ?', text: 'Les autres membres pourront peut-être la voir, selon tes réglages.'.replace('la voir', n > 1 ? 'les voir' : 'la voir'),
    buttons: [{label: 'Ajouter sur Ravelry', value: true, cls: 'primary'}, {label: 'Conserver seulement dans mon carnet', value: false}]})) await photosVersRavelry(p, venues);
};
/* Une photo à la fois, seulement quand on le demande. */
let envoiPhotos = false;
async function photosVersRavelry(p, liste) {
  if (envoiPhotos) return toast('Un envoi est déjà en cours');
  envoiPhotos = true; let n = 0, code = '';
  toast('Envoi vers Ravelry…', false, true);
  for (const ph of liste) try { await R.photoProjet(p.ravelry.id, ph.blob); await S.savePhoto({...ph, ravelry: true}); n++; } catch (e) { code = e.photo || 'P0'; }
  envoiPhotos = false;
  if (cur === p) await loadPhotos();
  toast(n === liste.length ? (n > 1 ? n + ' photos ajoutées sur Ravelry' : 'Photo ajoutée sur Ravelry') : `${liste.length - n > 1 ? 'Des photos ne sont pas parties' : 'La photo n\'est pas partie'} sur Ravelry (code ${code}). Elle${liste.length - n > 1 ? 's sont conservées' : ' est conservée'} dans ton carnet.`, n === liste.length);
}
let viewing = null;
$('photos').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  const L = [...$('photos').querySelectorAll('button')], vues = photoList;
  C.voirPhotos(L.map(x => { const im = x.querySelector('img'); return im ? im.src : ''; }), L.indexOf(b), {
    change(i) { viewing = vues[i] || null; $('viewerDel').hidden = !viewing; $('viewerRav').hidden = !viewing || !!viewing.ravelry || !cur.ravelry.id || !R.connecte(); },   // la photo de Ravelry : à regarder seulement
    ferme() { viewing = null; }
  });
};
$('viewerRav').onclick = () => {
  if (navigator.onLine === false) return toast('Une connexion internet est nécessaire.');
  const ph = viewing; C.fermerPhotos(); if (ph) photosVersRavelry(cur, [ph]);
};
$('viewerDel').onclick = async () => {
  const ph = viewing; if (!ph) return;
  if (!await ask({title: 'Supprimer cette photo ?', text: ph.ravelry ? 'Elle sera supprimée de ton carnet et conservée sur Ravelry.' : 'Elle sera définitivement supprimée de ton carnet.', buttons: [{label: 'Supprimer', value: true, cls: 'danger'}, cancelBtn]})) return;
  try {
    await S.deletePhoto(ph.id); localStorage.setItem(MODIF, Date.now()); C.fermerPhotos(); await loadPhotos();
  } catch (e) { toast('La photo n\'a pas pu être supprimée'); }
};

/* ---------- Stats de tricot (sur ce téléphone, localStorage "tricot-stats") ----------
 * { jours: { "2026-12-21": { o: visites, r: rangs ajoutés } }, vu: dernière visite } */
const STATS = 'tricot-stats', SAUVE = 'tricot-sauvegarde', MODIF = 'tricot-modif', RAPPEL = 'tricot-rappel';
const lireStats = () => { try { return Object.assign({jours: {}, vu: 0}, JSON.parse(localStorage.getItem(STATS))); } catch (e) { return {jours: {}, vu: 0}; } };
const jourCle = d => { d = new Date(d); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function compter(cle, n) {
  const st = lireStats(), j = jourCle(Date.now()), d = st.jours[j] || (st.jours[j] = {o: 0, r: 0});
  d[cle] = Math.max(0, (d[cle] || 0) + n);
  localStorage.setItem(STATS, JSON.stringify(st));
}
/* Une visite = l'appli ouverte ou revenue au premier plan après 30 min d'absence. */
function noterVisite() {
  const st = lireStats();
  if (Date.now() - st.vu < 30 * 60000) { st.vu = Date.now(); localStorage.setItem(STATS, JSON.stringify(st)); return; }
  st.vu = Date.now(); localStorage.setItem(STATS, JSON.stringify(st)); compter('o', 1);
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { noterVisite(); if (vue === 'liste') $('tricotStats').innerHTML = totaux(projetsVus); }
  else { const st = lireStats(); st.vu = Date.now(); localStorage.setItem(STATS, JSON.stringify(st)); }
});
function serie(jours) {
  let n = 0; const d = new Date(); d.setHours(12);
  if (!jours[jourCle(d)]) d.setDate(d.getDate() - 1);   // la série tient encore si on n'est pas venu aujourd'hui
  while (jours[jourCle(d)]) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function record(jours) {
  const cles = Object.keys(jours).sort(); let best = 0, n = 0, prev = null;
  for (const k of cles) {
    const t = new Date(k + 'T12:00').getTime();
    n = prev && Math.round((t - prev) / 86400000) === 1 ? n + 1 : 1; prev = t; best = Math.max(best, n);
  }
  return best;
}
/* Les trois chiffres du tricot, sur la carte de l'accueil et en haut du détail. */
const totaux = projets => { const n = projets.reduce((a, p) => a + p.rangs, 0); return C.chiffres([[fmtDur(projets.reduce((a, p) => a + elapsed(p), 0)), 'de tricot'], [n, mot(n, 'rang')], [projets.length, mot(projets.length, 'projet')]]); };
/* Les jours d'affilée. Un jour où le carnet a été ouvert = une pelote ; sinon, un rond vide. */
function suiteJours(J) {
  const n = serie(J), best = record(J), tout = Object.keys(J).length, d = new Date(), sem = [];
  d.setHours(12); d.setDate(d.getDate() - 6);
  for (let i = 0; i < 7; i++) { sem.push({l: 'DLMMJVS'[d.getDay()], on: !!J[jourCle(d)], auj: i === 6}); d.setDate(d.getDate() + 1); }
  return `<div class="serie"><p class="suite"><b>${n}</b> ${mot(n, 'jour')} d'affilée</p>
    <ol class="semaine" aria-label="Les 7 derniers jours">${sem.map(x => `<li class="${x.on ? 'on' : ''}${x.auj ? ' auj' : ''}"><span class="jour" role="img" aria-label="${x.on ? 'Jour compté' : 'Jour sans carnet'}">${x.on ? '<i class="ico yarn"></i>' : ''}</span><small>${x.l}</small></li>`).join('')}</ol>
    <p class="hint">${n ? 'Tu gagnes une pelote chaque jour où tu ouvres ton carnet.' : 'Ouvre ton carnet aujourd\'hui pour gagner une pelote.'}${tout ? ` Ton record : ${best} ${mot(best, 'jour')} d'affilée, sur ${tout} ${mot(tout, 'jour')} en tout.` : ''}</p></div>`;
}
/* Temps tricoté depuis un instant : les séances commencées après, chrono en cours compris.
 * Le temps d'avant le journal n'a pas de vraie date, il ne compte que dans le total. */
const tempsDepuis = (projets, t0) => Math.max(0, projets.reduce((a, {temps: t}) =>
  a + t.journal.reduce((b, e) => b + (!e.avant && e.debut >= t0 ? e.ms : 0), 0) + (t.depuis >= t0 ? Date.now() - t.depuis : 0), 0));
/* Le détail des stats, dans la même feuille que « Mon stash en chiffres ». */
/* Les six derniers mois, celui-ci compris. Avant la première séance datée, on ne sait pas : v est null, pas zéro. */
function tempsParMois(projets) {
  const d = new Date(), rang = t => { const x = new Date(t); return (x.getFullYear() - d.getFullYear()) * 12 + x.getMonth() - d.getMonth(); };
  const seances = projets.flatMap(({temps: t}) => [...t.journal.filter(e => !e.avant).map(e => [rang(e.debut), e.ms]), ...(t.depuis ? [[rang(t.depuis), Date.now() - t.depuis]] : [])]);
  const debut = Math.min(...seances.map(x => x[0]));
  return [-5, -4, -3, -2, -1, 0].map(k => {
    const v = Math.max(0, seances.reduce((a, [r, ms]) => a + (r === k ? ms : 0), 0));
    return {nom: new Date(d.getFullYear(), d.getMonth() + k, 1).toLocaleDateString('fr-FR', {month: 'short'}), v: k < debut ? null : v, dire: v >= 36e6 ? Math.round(v / 36e5) + ' h' : fmtDur(v)};
  });
}
async function detailStats() {
  const projets = await S.listProjets(), J = lireStats().jours, somme = (t, f) => t.reduce((a, x) => a + f(x), 0);
  const jour = new Date(); jour.setHours(0, 0, 0, 0);
  const sem = new Date(jour); sem.setDate(sem.getDate() - 6);
  const auj = J[jourCle(jour)] || {o: 0, r: 0}, sept = Object.keys(J).filter(k => k >= jourCle(sem)).map(k => J[k]);
  const cases = C.chiffres;
  const rangs = v => [v, mot(v, 'rang')];
  const mois = tempsParMois(projets);
  feuille(`<h2>Mon tricot en chiffres</h2>${totaux(projets)}
    ${suiteJours(J)}
    <h3>Aujourd’hui</h3>${cases([[fmtDur(tempsDepuis(projets, +jour)), 'de tricot'], rangs(auj.r), [auj.o, mot(auj.o, 'visite')]])}
    <h3>Ces 7 derniers jours</h3>${cases([[fmtDur(tempsDepuis(projets, +sem)), 'de tricot'], rangs(somme(sept, d => d.r || 0)), [sept.length, mot(sept.length, 'jour') + ' de tricot']])}
    ${mois.some(m => m.v) ? `<h3>Temps par mois</h3>${C.courbe(mois)}` : ''}
    ${projets.length ? `<h3>Où en sont mes projets</h3>${C.colonnes(Object.keys(STATUTS).map(k => ({nom: STATUTS[k], v: projets.filter(p => p.statut === k).length})))}` : ''}
    <div class="btns" style="margin-top:22px"><button id="dFermer" class="big">Fermer</button></div>`);
  $('dFermer').onclick = fermerFeuille;
}
$('bilan').onclick = () => { if (!G.fermerCarte()) detailStats(); };   // toute la carte, « Voir les stats » compris

/* ---------- Écran Laines (laines.js) ---------- */
const ecranLaines = window.creerLaines({reduire: shrink, connecter: ravConnecter, ravErreur,
  noterModif: () => localStorage.setItem(MODIF, Date.now()), visible: () => vue === 'laines',
  projetChange(p) { if (cur === p) save(); else S.saveProjet(p).then(() => lien.change(p)); }, versStash: () => { $('navLaines').click(); $('lAjouter').click(); }, patrons: l => ecranPatrons.ouvrir(l)});
const ecranPatrons = window.creerPatrons({montrer: () => ouvrirPage('patrons'), visible: () => vue === 'patrons', connecter: ravConnecter, favori: (...a) => ecranFavoris.brancher(...a), favoris: () => ecranFavoris});
const details = window.creerDetails({chercher: ecranLaines.recherche, change(p) { if (cur === p) { renderInfos(); save(); } else S.saveProjet(p).then(() => lien.change(p)); }});
$('patronOuvre').onclick = () => details.patron(cur); $('tailleOuvre').onclick = () => details.taille(cur); $('aigOuvre').onclick = () => details.aiguilles(cur);
const ecranFavoris = window.creerFavoris({fiche: (...a) => ecranPatrons.fiche(...a), types: ecranPatrons.TYPES, disponible: ecranPatrons.disponible, visible: () => ['favoris', 'file', 'categories'].includes(vue), connecter: ravConnecter, page: ouvrirPage, fermerCarte: () => G.fermerCarte(), change: () => ecranDecouvrir.majFavoris()});
async function showFavoris(y = 0, force) {
  if (!R.connecte()) return showList();
  entete('favoris');
  await ecranFavoris.afficher(force === true);
  window.scrollTo(0, y);
}
const ecranDecouvrir = window.creerDecouvrir({patrons: ecranPatrons, favoris: ecranFavoris, connecter: ravConnecter, visible: v => vue === v, montrer(titre) { PAGES.selection.titre = titre; ouvrirPage('selection'); }});
async function showDecouvrir(y = 0, force) {
  if (!R.connecte()) return showList();
  entete('decouvrir');
  await ecranDecouvrir.afficher(force === true);
  window.scrollTo(0, y);
}
async function showLaines(y = 0, force) {
  entete('laines');
  await ecranLaines.afficher(force === true);
  window.scrollTo(0, y);
}

/* ---------- Écran Outils (outils.js) ---------- */
window.creerOutils({guide: () => ouvrirPage('guide'), epaisseurs: () => ouvrirPage('epaisseurs')});
function showOutils(y = 0) { entete('boite'); window.scrollTo(0, y); }
const ecranEpaisseurs = window.creerEpaisseurs();
const ecranGuide = window.creerTechniques();   // ouvert par ouvrirPage('guide')

/* ---------- Écran Profil ---------- */
$('versProfil').onclick = () => showProfil();
async function showProfil() { ouvrirPage('profil'); }
async function remplirProfil() {
  const projets = await S.listProjets();
  renderRavCard(projets); renderSave(projets);
  projetsVus = projets; remplirListe();   // la liste attend dessous pour le retour, même si le profil s'est ouvert en premier
  majProfilRavelry();
}

/* Préférences : chaque ligne dit le réglage en cours, la toucher ouvre les choix. L'apparence est gardée et appliquée par window.Apparence (index.html), les unités par unites.js. */
const APPARENCES = {clair: ['Clair', 'Toujours claire'], sombre: ['Sombre', 'Toujours sombre'], auto: ['Automatique', 'Comme ton téléphone']};
const uniteLaine = () => ({poids: 'En grammes', metrage: U.pouces() ? 'En yards' : 'En mètres'});
const MESURES = {cm: 'Centimètres et mètres', in: 'Inches et yards'};
function montrerPreferences() {
  const u = U.choix();
  $('laineTxt').textContent = uniteLaine()[u.laine]; $('mesuresTxt').textContent = MESURES[u.mesures]; $('apparenceTxt').textContent = APPARENCES[window.Apparence.lire()][1];
}
const choisirParmi = (title, noms, ici) => ask({title, buttons: Object.entries(noms).map(([k, t]) => ({label: t, value: k, cls: k === ici ? 'coche' : ''}))});
$('uniteLaine').onclick = async () => { const c = await choisirParmi('Comment compter ta laine ?', uniteLaine(), U.choix().laine); if (c) { U.choisir('laine', c); montrerPreferences(); } };
$('uniteMesures').onclick = async () => { const c = await choisirParmi('Quelles unités préfères-tu ?', MESURES, U.choix().mesures); if (c) { U.choisir('mesures', c); montrerPreferences(); } };
$('apparence').onclick = async () => {
  const c = await choisirParmi('Quelle apparence ?', Object.fromEntries(Object.entries(APPARENCES).map(([k, [t]]) => [k, t])), window.Apparence.lire());
  if (c) { window.Apparence.choisir(c); montrerPreferences(); }
};
$('ecranLigne').hidden = !Ecran.possible; $('ecranOn').checked = Ecran.actif();
$('ecranOn').onchange = e => Ecran.choisir(e.target.checked);
montrerPreferences();

/* ---------- Sauvegarde : iCloud Drive sur iPhone/Mac, Google Drive sur Android, sinon fichier ---------- */
const appareil = (() => {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Macintosh/.test(ua)) return 'mac';
  if (/Android/.test(ua)) return 'android';
  return 'autre';
})();
const NUAGE = {ios: 'iCloud Drive', mac: 'iCloud Drive', android: 'Google Drive', autre: ''}[appareil];
const lireSauve = () => { try { return JSON.parse(localStorage.getItem(SAUVE)) || null; } catch (e) { return null; } };
const ilYa = t => {
  const j = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 86400000);
  return j <= 0 ? 'aujourd\'hui à ' + fmtHeure(t) : j === 1 ? 'hier à ' + fmtHeure(t) : `il y a ${j} jours (${new Date(t).toLocaleDateString('fr-FR', {day: 'numeric', month: 'long'})})`;
};
async function etatSauvegarde(projets) {
  projets = projets || await S.listProjets();
  const tout = [...projets, ...await S.listLaines()];
  const sv = lireSauve(), modif = Math.max(+localStorage.getItem(MODIF) || 0, ...tout.map(p => p.maj || 0));
  const rien = !tout.length;
  return {sv, rien, aJour: rien || (sv && modif <= sv.t), jours: sv ? (Date.now() - sv.t) / 86400000 : Infinity};
}
async function renderSave(projets) {
  const e = await etatSauvegarde(projets);
  $('saveEtat').className = 'etat ' + (e.aJour ? 'ok' : 'todo');
  $('saveTitre').textContent = e.rien ? 'Rien à sauvegarder pour l\'instant' : e.aJour ? 'Tout est à jour' : e.sv ? 'Des nouveautés à sauvegarder' : 'Jamais sauvegardé';
  $('saveDate').textContent = e.sv ? 'Dernière sauvegarde ' + ilYa(e.sv.t) + (e.sv.ou ? ' · ' + e.sv.ou : '') : 'Pas encore de sauvegarde sur ce téléphone';
  $('saveCloud').textContent = NUAGE ? 'Sauvegarder dans ' + NUAGE : 'Télécharger une sauvegarde';
  $('saveCloud').className = 'big ' + (e.aJour && !e.rien ? 'ghost' : 'primary') + (NUAGE ? ' nuage' : '');
  $('saveFichier').hidden = !NUAGE;
}
async function sauvegarder(ou) {
  // La sauvegarde iCloud remplace la précédente : un carnet vide ne doit pas l'écraser.
  if ((await etatSauvegarde()).rien) return toast('Rien à sauvegarder pour l\'instant');
  if (NUAGE && ou === 'nuage') {
    const etapes = appareil === 'android'
      ? 'Dans la feuille de partage, choisis « Drive », puis le dossier où ranger le fichier.'
      : 'Dans la feuille de partage, choisis « Enregistrer dans Fichiers », puis « iCloud Drive » (toujours le même dossier, « Tricot » par exemple). Si l\'iPhone dit que le fichier existe déjà, touche « Remplacer ».';
    if (!await ask({title: 'Sauvegarder dans ' + NUAGE, text: etapes, buttons: [{label: 'Continuer', value: true, cls: 'primary'}, cancelBtn]})) return;
  }
  toast('Préparation…');
  const data = await S.exportAll();
  data.stats = lireStats();
  // iCloud : toujours le même nom, pour remplacer la sauvegarde d'avant. Ailleurs : daté (Drive ne remplace pas).
  const d = new Date(), name = ou === 'nuage' && NUAGE === 'iCloud Drive' ? 'carnet-de-tricot.json' : `tricot-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
  const file = new File([JSON.stringify(data)], name, {type: 'application/json'});
  const fini = () => {
    localStorage.setItem(SAUVE, JSON.stringify({t: Date.now(), ou: ou === 'nuage' && NUAGE ? NUAGE : 'fichier'}));
    renderSave(); toast('Sauvegarde faite', true);
  };
  try {
    if (navigator.canShare && navigator.canShare({files: [file]})) { await navigator.share({files: [file], title: name}); return fini(); }
  } catch (e) { if (e.name === 'AbortError') return toast('Sauvegarde annulée'); }
  const u = URL.createObjectURL(file), l = document.createElement('a');
  l.href = u; l.download = name; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
  fini();
}
$('saveCloud').onclick = () => sauvegarder('nuage');
$('saveFichier').onclick = () => sauvegarder('fichier');
/* Le champ de fichier est dans la page : créé à la volée, Safari peut l'oublier pendant qu'on choisit, et le choix est perdu. */
$('restore').onclick = () => { $('restoreInput').value = ''; $('restoreInput').click(); };   // vidé : on peut rechoisir le même fichier
$('restoreInput').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  toast('Lecture de la sauvegarde…', false, true);
  let txt, data;
  try { txt = await f.text(); } catch (er) { return toast('L\'iPhone n\'a pas pu lire ce fichier. Ouvre-le une fois dans Fichiers pour le télécharger, puis réessaie.'); }
  try { data = JSON.parse(txt); } catch (er) {}
  if (!data || data.app !== 'tricot' || !Array.isArray(data.projets)) return toast('Ce fichier n\'est pas une sauvegarde valide');
  $('toast').classList.remove('on');
  if (!await ask({title: 'Restaurer ?', text: `La sauvegarde${data.date ? ' du ' + new Date(data.date).toLocaleDateString('fr-FR', {day: 'numeric', month: 'long', year: 'numeric'}) + ' à ' + fmtHeure(data.date) : ''} contient ${data.projets.length} ${mot(data.projets.length, 'projet')}, ${(data.laines || []).length} ${mot((data.laines || []).length, 'laine')} et ${(data.photos || []).length} ${mot((data.photos || []).length, 'photo')}. Ce qui est déjà dans ton carnet est mis à jour, le reste ne bouge pas.`, buttons: [{label: 'Restaurer', value: true, cls: 'primary'}, cancelBtn]})) return;
  toast('Restauration en cours…', false, true);
  let perdues;
  try { perdues = await S.importAll(data); } catch (er) { return toast('La restauration n\'a pas marché, ton carnet n\'a pas changé. Réessaie.'); }
  S.persist();
  if (data.stats && data.stats.jours) {   // on fusionne les stats sans perdre celles de ce téléphone
    const st = lireStats();
    for (const [k, v] of Object.entries(data.stats.jours)) { const a = st.jours[k] || {o: 0, r: 0}; st.jours[k] = {o: Math.max(a.o, v.o || 0), r: Math.max(a.r, v.r || 0)}; }
    localStorage.setItem(STATS, JSON.stringify(st));
  }
  localStorage.setItem(SAUVE, JSON.stringify({t: Date.now(), ou: 'restaurée'}));
  toast(perdues ? `Sauvegarde restaurée, sauf ${perdues} ${mot(perdues, 'photo')} illisible${perdues > 1 ? 's' : ''}` : 'Sauvegarde restaurée', !perdues); showProfil();
};

/* ---------- Rappel hebdomadaire : un bandeau qui mène à la carte Sauvegarde ----------
 * Pas de vraie notification (il faudrait un serveur) : le rappel s'affiche à l'ouverture de l'appli,
 * au plus une fois tous les 3 jours, quand la dernière sauvegarde a plus de 7 jours et qu'il y a du nouveau. */
async function peutRappeler() {
  if (vue === 'projet') return;
  const e = await etatSauvegarde();
  if (e.aJour || e.jours < 7) return;
  if (!e.sv) { const plusVieux = Math.min(...[...await S.listProjets(), ...await S.listLaines()].map(p => p.cree || Date.now())); if (Date.now() - plusVieux < 2 * 86400000) return; }
  if (Date.now() - (+localStorage.getItem(RAPPEL) || 0) < 3 * 86400000) return;
  localStorage.setItem(RAPPEL, Date.now());
  $('rappelTxt').textContent = e.sv ? `Ta dernière sauvegarde date ${ilYa(e.sv.t).replace(/^il y a/, 'd\'il y a')}. Souhaites-tu en refaire une ?` : 'Tu n\'as encore jamais sauvegardé ton carnet. Souhaites-tu en faire une ?';
  $('rappel').hidden = false; requestAnimationFrame(() => $('rappel').classList.add('on'));
}
function masquerRappel() { $('rappel').classList.remove('on'); $('rappel').hidden = true; }
$('rappelNon').onclick = masquerRappel;
$('rappelOui').onclick = async () => {
  masquerRappel(); await showProfil();
  const c = $('saveCard'); c.scrollIntoView({behavior: 'smooth', block: 'center'});
  c.classList.remove('flash'); void c.offsetWidth; c.classList.add('flash');
};

/* ---------- Démarrage ---------- */
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
/* Le mini écran d'ouverture laisse la pelote finir de rouler, puis s'efface. Il n'attend jamais plus que le carnet lui-même. */
async function leverRideau() {
  const o = $('ouverture'); if (!o) return;
  if (o.getAnimations) await Promise.race([Promise.all(o.getAnimations({subtree: true}).map(a => a.finished)).catch(() => {}), new Promise(r => setTimeout(r, 1000))]);
  o.classList.add('fini');
  if (AUTONOME) recaler();
  await M.anime(o, [{opacity: 1}, {opacity: 0}], 220, {fill: 'forwards'});
  o.remove();
}
/* L'adresse dit où on était (rechargement) ; sinon, l'application a été relancée et on reprend le projet resté ouvert.
 * Pas au retour de Ravelry (?code=…) : la suite se passe sur le profil. */
const repris = lireOuvert(), adresse = location.hash.match(/^#p-(.+)$/);
const h = adresse ? adresse[1] : !location.hash && !/[?&](code|error)=/.test(location.search) ? repris.id : null;
noterVisite();
/* Retour de la page d'autorisation Ravelry (?code=…) */
R.finirConnexion().then(u => { if (u) { toast('Compte Ravelry connecté : ' + u, true); showProfil().then(() => majProfilRavelry(true)); } }, e => { toast(e.message); showList(); });
(h ? open(h, h === repris.id ? repris.y || 0 : 0).catch(() => showList()) : Promise.resolve((Object.values(ECRANS).find(e => e.adresse && e.adresse === location.hash) || ONGLETS.liste).ouvrir(0))).then(leverRideau).then(() => verifierOublis()).then(() => setTimeout(peutRappeler, 1500)).catch(() => { leverRideau(); $('empty').hidden = false; $('empty').textContent = 'Le stockage de ce navigateur est indisponible (navigation privée ?).'; });
R.entretenir().then(() => { ongletsRavelry(); if (vue === 'profil' && !R.connecte()) renderRavCard(null); return lien.rattraper(); });
}
