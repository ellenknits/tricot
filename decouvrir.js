/*
 * L'onglet Découvrir : chercher un patron, choisir un type d'ouvrage, voir ce qui se tricote avec son stash, puis tous les patrons de Ravelry.
 * app.js crée l'écran avec window.creerDecouvrir(outils). Les filtres et la fiche d'un patron viennent de patrons.js, le stash et les favoris de favoris.js, le réseau de ravelry.js.
 *
 * Les photos du haut (types d'ouvrage, « Avec mes laines ») changent une fois par semaine. Leur adresse est conservée dans localStorage « tricot-decouvrir » :
 *   {t, types: {valeur Ravelry: photo}, laines: {cle, photos}}   cle : le stash qui a donné ces photos.
 */
'use strict';
window.creerDecouvrir = ({patrons, favoris, connecter, visible, montrer}) => {
const R = window.Ravelry, C = window.Composants, E = window.Epaisseurs, M = window.Mouvement;
const {$, esc, mot} = C;
const CLE = 'tricot-decouvrir', SEMAINE = 7 * 86400000, FRAIS = 3600000, PAR_PAGE = 20, DEPART = 'recently-popular';
const nb = n => (+n).toLocaleString('fr-FR');
const TYPES = [['Pulls', 'pullover'], ['Gilets', 'cardigan'], ['Châles', 'shawl-wrap'], ['Bonnets', 'hat'], ['Chaussettes', 'socks'], ['Écharpes', 'scarf|cowl'], ['Moufles', 'mittens|gloves|fingerless'], ['Débardeurs', 'vest'], ['Hauts', 'tops'], ['Couvertures', 'blanket']];
/* Ici l'épaisseur se choisit : on ne part pas d'une laine. */
const EPAISSEUR = {nom: 'Épaisseur', tout: 'Toutes', cle: 'weight', choix: E.LISTE.map(e => [e.ravelry, E.poids(e.ravelry)])};
const [TYPE, ...RESTE] = patrons.FILTRES;

/* ---------- Une liste de patrons ----------
 * el : où la dessiner ; p : préfixe des identifiants ; depart() : {criteres, groupes, stash} au moment de chercher. stash : seulement ce qui se tricote avec le stash.
 * Avec le stash, chaque épaisseur a sa propre longueur disponible : une recherche par épaisseur, puis les réponses sont mêlées. */
function creerListe(el, p, ici, depart) {
  let choix = new Set(), ordre = DEPART, liste = [], sources = [], total = 0, tour = 0, enCours = 0, lue = 0;   // `tour` : la réponse d'une recherche abandonnée est ignorée
  el.innerHTML = `<div class="ranger collant pbarre"><button id="${p}Filtrer" class="big">Filtres</button><label>Ranger par <select id="${p}Ordre">${patrons.ORDRES.map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select></label></div>
    <p id="${p}Compte" class="hint dcompte" aria-live="polite" hidden></p><ul id="${p}Patrons" class="lgrille ppatrons"></ul><div id="${p}Suite" role="status"></div>`;
  const [barre, compte, ul, bas] = el.children;
  const actifs = () => patrons.actifs(choix, depart().groupes) + (choix.has('stash') ? 1 : 0);
  function recherches(c) {
    const {criteres, groupes, stash} = depart(), base = {...criteres, ...patrons.criteresDe(c, groupes), sort: ordre};
    if (!stash && !c.has('stash')) return [{metres: null, criteres: base}];
    const voulues = base.weight ? base.weight.split('|') : null;
    return favoris.stashParEpaisseur().map(s => ({metres: s.metres, criteres: {...base, weight: E.poids(s.ep)}})).filter(s => !voulues || voulues.includes(s.criteres.weight.split('|')[0]));
  }
  const fini = () => sources.every(s => s.fini);
  async function chercher() {
    const n = ++tour, a = actifs();
    liste = []; total = 0; lue = Date.now();
    sources = recherches(choix).map(s => ({...s, page: 0, fini: false}));
    $(p + 'Ordre').value = ordre; $(p + 'Filtrer').textContent = 'Filtres' + (a ? ` (${a})` : '');
    guetteur.disconnect(); compte.hidden = true; ul.innerHTML = '';
    bas.innerHTML = '<p class="lvide">Recherche des patrons…</p>';
    try { await suite(n); } catch (e) { if (n === tour) erreur(e); }
  }
  async function suite(n = tour) {
    if (enCours === n) return;
    enCours = n;
    try {
      const L = sources.filter(s => !s.fini), taille = Math.max(4, Math.ceil(PAR_PAGE / (L.length || 1)));
      const reponses = await Promise.all(L.map(s => R.patrons(s.metres, s.criteres, s.page + 1, s.taille || taille)));
      if (n !== tour) return;
      const deja = new Set(liste.map(x => x.id)), neufs = [];
      reponses.forEach((r, i) => { const s = L[i]; s.taille = s.taille || taille; if (!s.page) total += r.total; s.page++; s.fini = s.page >= r.pages || !r.recus; });
      for (let k = 0; k < Math.max(0, ...reponses.map(r => r.liste.length)); k++) reponses.forEach((r, i) => {
        const x = r.liste[k];
        if (x && !deja.has(x.id) && !(L[i].metres != null && x.min > L[i].metres)) { deja.add(x.id); neufs.push(x); }
      });
      liste.push(...neufs); ajouter(neufs);
    } finally { if (enCours === n) enCours = 0; }
  }
  function ajouter(neufs) {
    compte.hidden = !total; compte.textContent = `${nb(total)} ${mot(total, 'patron')}`;
    ul.insertAdjacentHTML('beforeend', neufs.map(carte).join(''));
    bas.innerHTML = !fini() ? '<p class="lvide">La suite arrive…</p>' : liste.length ? '' : '<p class="lvide">Aucun patron ne correspond.</p>';
    guetteur.disconnect(); if (!fini()) guetteur.observe(bas);   // encore visible : la page suivante part aussitôt
  }
  function erreur(e) {
    lue = 0;
    const [titre, texte, bouton, action] = !R.connecte() ? ['Connecte-toi à Ravelry pour voir les patrons', '', 'Se connecter à Ravelry', connecter]
      : e.code === 'reseau' ? ['Pas de connexion internet', 'Les patrons viennent de Ravelry. Réessaie quand ton téléphone sera connecté.', 'Réessayer', chercher] : ['Ravelry n\'a pas répondu', '', 'Réessayer', chercher];
    bas.innerHTML = `<div class="empty"><i class="ico aiguilles" aria-hidden="true"></i><h2>${titre}</h2>${texte ? `<p>${texte}</p>` : ''}<button class="big primary">${bouton}</button></div>`;
    bas.querySelector('button').onclick = action;
  }
  /* La suite se charge un peu avant d'arriver en bas. */
  const guetteur = new IntersectionObserver(async L => {
    if (!L.some(x => x.isIntersecting) || !visible(ici)) return;
    const n = tour;
    try { await suite(n); } catch (e) {
      if (n !== tour) return;
      guetteur.disconnect();
      bas.innerHTML = '<p class="lvide"><button class="link">Afficher la suite</button></p>';
      bas.querySelector('button').onclick = () => { bas.innerHTML = '<p class="lvide">La suite arrive…</p>'; guetteur.observe(bas); };
    }
  }, {rootMargin: '600px'});
  /* Un nouveau choix : on revient au début de la liste, pas en haut de l'écran. */
  function relancer() {
    const y = el.getBoundingClientRect().top + window.scrollY - parseFloat(getComputedStyle(barre).paddingTop);
    if (window.scrollY > y) { el.style.minHeight = '100vh'; window.scrollTo(0, Math.max(0, y)); }   // la hauteur : vide un instant, la liste laisserait remonter l'écran
    return chercher();
  }
  $(p + 'Ordre').onchange = e => { ordre = e.target.value; relancer(); };
  $(p + 'Filtrer').onclick = () => patrons.feuilleFiltres({groupes: depart().groupes, choix, total, stash: !depart().stash && favoris.stashParEpaisseur().length > 0,
    compter: c => Promise.all(recherches(c).map(s => R.patrons(s.metres, s.criteres, 1, 1, true))).then(L => L.reduce((n, r) => n + r.total, 0)),
    appliquer(c) { choix = c; relancer(); }});
  ul.onclick = e => {
    const c = e.target.closest('[data-coeur]'), b = e.target.closest('[data-id]'), x = (c || b) && liste.find(k => String(k.id) === (c ? c.dataset.coeur : b.dataset.id));
    if (!x) return;
    if (c) favoris.basculerFavori(x, c.querySelector('.trace')); else favoris.montrerPatron(x);
  };
  return {chercher, vieille: () => Date.now() - lue > FRAIS, arreter() { tour++; guetteur.disconnect(); lue = 0; liste = []; ul.innerHTML = bas.innerHTML = ''; compte.hidden = true; }, vierge() { choix = new Set(); ordre = DEPART; }};
}
/* Le « # » dit à sw.js de ne pas conserver ces photos : on en voit défiler beaucoup, on en choisit peu. */
const photo = (src, passage) => src ? `<img src="${esc(src)}${passage ? '#passage' : ''}" alt=""${passage ? ' loading="lazy"' : ''} decoding="async">` : '<i class="ico yarn" aria-hidden="true"></i>';
function carte(p) {
  const laine = favoris.laineFaisable(p), oui = favoris.estFavori(p.id);
  return `<li><button data-id="${p.id}"><span class="lphoto cliche">${photo(p.photo, true)}</span><strong>${esc(p.nom)}</strong><span class="li">${esc(p.de)}</span>${laine ? `<span class="li stash">Stash : ${esc(laine)}</span>` : ''}${M.marque}</button>
    <button class="vite" data-coeur="${p.id}" aria-pressed="${!!oui}" aria-label="${esc(p.nom)}, dans mes favoris"${oui == null ? ' hidden' : ''}><i class="trace i-coeur" aria-hidden="true"></i>${M.marque}</button></li>`;
}

/* ---------- L'onglet ---------- */
let demande = '', selection = null, minuteur;
const tous = creerListe($('dListe'), 'd', 'decouvrir', () => ({criteres: demande ? {query: demande} : {}, groupes: [TYPE, EPAISSEUR, ...RESTE]}));
const choisis = creerListe($('sListe'), 's', 'selection', () => selection.stash ? {criteres: {}, groupes: [TYPE, EPAISSEUR, ...RESTE], stash: true} : {criteres: {pc: selection.type}, groupes: [EPAISSEUR, ...RESTE]});
function ouvrir(titre, s) { selection = s; choisis.vierge(); montrer(titre); }
$('dTypes').onclick = e => { const b = e.target.closest('[data-t]'); if (b) ouvrir(TYPES[b.dataset.t][0], {type: TYPES[b.dataset.t][1]}); };
$('dLaines').onclick = () => ouvrir('Avec mes laines', {stash: true});
/* La recherche part quand on arrête d'écrire. */
function chercherMots() {
  const q = $('dCherche').value.trim();
  clearTimeout(minuteur); if (q === demande) return;
  demande = q; $('dHaut').hidden = $('dTitre').hidden = !!q;
  tous.chercher();
}
$('dCherche').oninput = () => { clearTimeout(minuteur); minuteur = setTimeout(chercherMots, $('dCherche').value.trim() ? 450 : 0); };
$('dCherche').onkeydown = e => { if (e.key === 'Enter') { e.target.blur(); chercherMots(); } };   // referme le clavier

/* ---------- Les photos du haut ---------- */
let vues = {t: 0, types: {}, laines: {cle: '', photos: []}}, enRoute = {}, rates = {};
try { vues = {...vues, ...JSON.parse(localStorage.getItem(CLE))}; } catch (e) {}
const conserver = () => { try { localStorage.setItem(CLE, JSON.stringify(vues)); } catch (e) {} };
const cleStash = () => favoris.stashParEpaisseur().map(s => s.ep + ':' + Math.round(s.metres)).sort().join(' ');
function dessinerHaut() {
  C.poser($('dTypes'), TYPES.map(([nom, v], i) => `<button data-t="${i}"><span class="lphoto cliche">${photo(vues.types[v])}</span>${nom}</button>`).join(''));
  const L = cleStash() ? vues.laines.photos : [];
  $('dLaines').hidden = !L.length;
  C.poser($('dApercu'), L.map(x => `<span class="lphoto cliche">${photo(x)}</span>`).join(''));
}
/* Une seule demande à la fois pour chaque rangée. Sans réponse, les photos d'avant restent. */
function uneFois(nom, cle, action) {
  if (enRoute[nom] || (rates[nom] || {}).cle === cle && Date.now() - rates[nom].t < 60000) return;   // après un échec, on attend une minute
  enRoute[nom] = action().then(() => { delete rates[nom]; }, () => { rates[nom] = {cle, t: Date.now()}; }).finally(() => { enRoute[nom] = null; });
}
const lirePhotos = (metres, criteres, n) => R.patrons(metres, {sort: DEPART, ...criteres}, 1, n, true).then(r => r.liste.map(p => p.photo).filter(Boolean));
function actualiserHaut(force) {
  if (!R.connecte()) return;
  const vieux = force || Date.now() - vues.t > SEMAINE, cle = cleStash();
  if (vieux) uneFois('types', '', async () => {
    const L = await Promise.all(TYPES.map(([, v]) => lirePhotos(null, {pc: v}, 1).catch(() => [])));
    TYPES.forEach(([, v], i) => { if (L[i][0]) vues.types[v] = L[i][0]; });
    if (!L.some(x => x[0])) throw Error('aucune photo');
    vues.t = Date.now();
    conserver(); dessinerHaut();
  });
  if (cle && (vieux || cle !== vues.laines.cle)) uneFois('laines', cle, async () => {
    const S = favoris.stashParEpaisseur().sort((a, b) => b.metres - a.metres).slice(0, 4), L = await Promise.all(S.map(s => lirePhotos(s.metres, {weight: E.poids(s.ep)}, 4))), photos = [];
    for (let k = 0; k < 4; k++) L.forEach(x => { if (x[k] && !photos.includes(x[k])) photos.push(x[k]); });
    vues.laines = {cle, photos: photos.slice(0, 4)};
    conserver(); dessinerHaut();
  });
}

/* ---------- Ouvrir ---------- */
async function afficher(force) {
  await favoris.preparer();
  if (!visible('decouvrir')) return;
  dessinerHaut(); actualiserHaut(force);
  if (force) await tous.chercher(); else if (tous.vieille()) tous.chercher();
}
/* Les favoris ou le stash ont changé : les cœurs suivent, sans redessiner les listes. */
function majFavoris() {
  document.querySelectorAll('#dListe [data-coeur],#sListe [data-coeur]').forEach(b => { const oui = favoris.estFavori(+b.dataset.coeur); b.hidden = oui == null; b.setAttribute('aria-pressed', !!oui); });
  if (visible('decouvrir')) { dessinerHaut(); actualiserHaut(); }
}
function oublier() {
  tous.arreter(); choisis.arreter(); clearTimeout(minuteur);
  demande = $('dCherche').value = ''; $('dHaut').hidden = $('dTitre').hidden = false;
  vues = {t: 0, types: {}, laines: {cle: '', photos: []}}; try { localStorage.removeItem(CLE); } catch (e) {}
}
return {afficher, afficherSelection() { choisis.chercher(); }, majFavoris, oublier};
};
