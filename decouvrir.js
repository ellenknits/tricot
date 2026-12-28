/*
 * L'onglet Découvrir : chercher un patron, choisir un type d'ouvrage, voir ce qui se tricote avec son stash, puis tous les patrons de Ravelry.
 * app.js crée l'écran avec window.creerDecouvrir(outils). Les filtres et la fiche d'un patron viennent de patrons.js, le stash et les favoris de favoris.js, le réseau de ravelry.js.
 *
 * « Ranger par mes goûts », choisi au départ : les recherches et l'ordre viennent de gouts.js.
 *
 * Les photos du haut (types d'ouvrage, « Avec mes laines ») changent une fois par semaine. Leur adresse est conservée dans localStorage « tricot-decouvrir » :
 *   {t, types: {valeur Ravelry: photo}, laines: {cle, photos}}   cle : le stash qui a donné ces photos.
 */
'use strict';
window.creerDecouvrir = ({patrons, favoris, connecter, visible, montrer}) => {
const R = window.Ravelry, C = window.Composants, E = window.Epaisseurs, M = window.Mouvement, G = window.Gouts;
const {$, esc, mot} = C;
const CLE = 'tricot-decouvrir', SEMAINE = 7 * 86400000, FRAIS = 3600000, PAR_PAGE = 20, DEPART = 'recently-popular';
const ORDRES = [['gouts', 'mes goûts'], ...patrons.ORDRES], CHOISI = ORDRES[0][0];
const nb = n => (+n).toLocaleString('fr-FR');
const TYPES = [['Pulls', 'pullover'], ['Gilets', 'cardigan'], ['Châles', 'shawl-wrap'], ['Bonnets', 'hat'], ['Chaussettes', 'socks'], ['Écharpes', 'scarf|cowl'], ['Moufles', 'mittens|gloves|fingerless'], ['Débardeurs', 'vest'], ['Hauts', 'tops'], ['Couvertures', 'blanket']];
/* Ici l'épaisseur se choisit : on ne part pas d'une laine. */
const EPAISSEUR = {nom: 'Épaisseur', tout: 'Toutes', cle: 'weight', choix: E.LISTE.map(e => [e.ravelry, E.poids(e.ravelry)])};
const [TYPE, ...RESTE] = patrons.FILTRES;

/* ---------- Une liste de patrons ----------
 * retient : l'ordre choisi reste d'une visite à l'autre.
 * el : où la dessiner ; p : préfixe des identifiants ; depart() : {criteres, groupes, stash} au moment de chercher. stash : seulement ce qui se tricote avec le stash.
 * Avec le stash, chaque épaisseur a sa propre longueur disponible : une recherche par épaisseur, puis les réponses sont mêlées. */
function creerListe(el, p, ici, depart, retient) {
  let choix = new Set(), ordre = CHOISI, reserve = [], gouts = null, appoint = null, liste = [], sources = [], total = 0, tour = 0, enCours = 0, lue = 0;   // `tour` : la réponse d'une recherche abandonnée est ignorée
  el.innerHTML = `<div class="ranger collant pbarre"><button id="${p}Filtrer" class="big">Filtres</button><label>Ranger par <select id="${p}Ordre">${ORDRES.map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select></label></div>
    <p id="${p}Compte" class="hint dcompte" aria-live="polite" hidden></p><ul id="${p}Patrons" class="lgrille ppatrons"></ul><div id="${p}Suite" role="status"></div>`;
  const [barre, compte, ul, bas] = el.children;
  const actifs = () => patrons.actifs(choix, depart().groupes) + (choix.has('stash') ? 1 : 0);
  function recherches(c) {
    const {criteres, groupes, stash} = depart(), base = {...criteres, ...patrons.criteresDe(c, groupes), sort: ordre === 'gouts' ? DEPART : ordre};
    if (!stash && !c.has('stash')) return [{metres: null, criteres: base}];
    const voulues = base.weight ? base.weight.split('|') : null;
    return favoris.stashParEpaisseur().map(s => ({metres: s.metres, criteres: {...base, weight: E.poids(s.ep)}})).filter(s => !voulues || voulues.includes(s.criteres.weight.split('|')[0]));
  }
  /* Les recherches de gouts.js. Ce qu'on a déjà choisi ou tricoté n'est pas proposé, sauf si on cherche un nom.
   * La liste sans filtre de l'onglet est conservée d'une visite à l'autre (`gouts.garde`). */
  async function selonGouts(neuve) {
    const {criteres, groupes, stash} = depart(), base = {...criteres, ...patrons.criteresDe(choix, groupes)}, mots = !!base.query, voulues = base.weight ? base.weight.split('|') : null;
    const garde = !!retient && !Object.keys(base).length && !choix.has('stash'), retenue = garde && !neuve ? G.listeRetenue(R.pseudo()) : null;
    const c = await favoris.connus(!retenue), L = stash || choix.has('stash') ? favoris.stashParEpaisseur().filter(s => !voulues || voulues.includes(E.poids(s.ep).split('|')[0])) : null;
    const g = {...G.lire(c, patrons.TYPES), deja: mots ? new Set() : c.deja, lots: [], brut: [], mots, garde, t: Date.now(), retenue};
    return [g, G.sources(g, base, L, mots)];
  }
  const fini = () => !reserve.length && !(gouts && gouts.brut.length) && sources.every(s => s.fini);
  async function chercher(neuve) {
    const n = ++tour, a = actifs();
    liste = []; reserve = []; gouts = appoint = null; total = 0; lue = Date.now();
    $(p + 'Ordre').value = ordre; $(p + 'Filtrer').textContent = 'Filtres' + (a ? ` (${a})` : '');
    guetteur.disconnect(); compte.hidden = true; ul.innerHTML = '';
    bas.innerHTML = C.attente(6, 'Recherche des patrons');
    try {
      const [g, S] = ordre === 'gouts' ? await selonGouts(neuve === true) : [null, recherches(choix)];
      if (n !== tour) return;
      gouts = g; sources = S.map(s => ({...s, page: 0, fini: false}));
      if (g && g.retenue) reprendre(n); else await suite(n);
    } catch (e) { if (n === tour) erreur(e); }
  }
  async function suite(n = tour) {
    if (enCours === n) return;
    enCours = n;
    try {
      if (gouts) return await suiteGouts(n);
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
  /* ---------- Selon mes goûts ----------
   * gouts.brut : ce que les recherches ont trouvé, sans fiche ; reserve : les patrons avec leur fiche, pas encore montrés. */
  const note = () => { G.noter(reserve, gouts, p => !!favoris.laineFaisable(p)); };
  async function chercherSources(n) {
    const g = gouts, L = sources.filter(s => !s.fini);
    const reponses = await Promise.all(L.map(s => R.patrons(s.metres, s.criteres, s.page + 1, s.taille, true).catch(e => { if (e.code !== 'http' || s.large) throw e; return null; })));   // une recherche refusée : les autres suffisent
    if (n !== tour) return;
    const connus = new Set([...g.lots, ...reserve].map(x => x.p.id)), bruts = new Map(g.brut.map(x => [x.p.id, x]));
    reponses.forEach((r, i) => {
      const s = L[i];
      if (!r) { s.fini = true; return; }
      if (s.large && !s.page) total += r.total;
      s.page++; s.fini = s.page >= r.pages || !r.recus;
      r.liste.forEach((p, rang) => {
        if (connus.has(p.id) || g.deja.has(p.id)) return;
        const x = bruts.get(p.id) || {p, rang, metres: s.metres};
        if (s.large) x.large = true; else if (s.type && !x.type) Object.assign(x, {type: s.type, ep: s.ep});
        if (!bruts.has(p.id)) { bruts.set(p.id, x); g.brut.push(x); }
      });
    });
  }
  /* Met au moins `voulu` patrons dans la réserve, si Ravelry en a. */
  async function remplir(n, voulu) {
    const g = gouts;
    while (n === tour && reserve.length < voulu && (g.brut.length || sources.some(s => !s.fini))) {
      if (g.brut.length < G.LOT && sources.some(s => !s.fini)) { await chercherSources(n); if (n !== tour) return; }
      const L = G.prendre(g.brut, g), moitie = Math.ceil(L.length / 2);
      try {
        const F = Object.assign({}, ...await Promise.all([L.slice(0, moitie), L.slice(moitie)].filter(x => x.length).map(x => R.fichesPatrons(x.map(y => y.p.id)).catch(e => { if (e.code !== 'http') throw e; return {}; }))));
        if (n !== tour) return;
        L.forEach(x => {
          const f = F[x.p.id], p = f ? {...f, nom: x.p.nom || f.nom, de: x.p.de || f.de, photo: x.p.photo || f.photo} : {...x.p, types: x.type ? [x.type] : [], epaisseur: x.ep || ''};
          if (!(x.metres != null && p.min > x.metres)) reserve.push({p, large: !!x.large});
        });
      } catch (e) { if (n === tour) g.brut.push(...L); throw e; }
    }
    if (n === tour) note();
  }
  /* Prépare la suite pendant qu'on regarde : le lot suivant et la prochaine visite n'attendent plus. */
  function avancer(n, renouveler) {
    const travail = (async () => { if (renouveler) { await chercherSources(n); if (n === tour) gouts.t = Date.now(); } await remplir(n, renouveler ? reserve.length + 1 : 2 * G.LOT); if (n === tour) retenir(); })();
    appoint = travail.catch(() => {}).then(() => { if (n === tour) appoint = null; });
  }
  function retenir() {
    if (!gouts.garde) return;
    const x = L => L.map(({p, large}) => ({p, large}));
    G.retenirListe({user: R.pseudo(), t: gouts.t, premiers: x(gouts.lots.slice(0, 2 * G.LOT)), reserve: x(reserve.slice(0, 60)), brut: gouts.brut.slice(0, 120)});
  }
  function montrerLot(lot) {
    const neufs = lot.map(x => x.p);
    gouts.lots.push(...lot); liste.push(...neufs); G.montre(neufs.map(p => p.id)); ajouter(neufs);
  }
  /* La liste de la dernière visite. Le même jour, elle revient telle quelle ; ensuite elle est mêlée à nouveau, et de nouvelles recherches partent derrière. */
  function reprendre(n) {
    const l = gouts.retenue, libre = L => L.filter(x => !gouts.deja.has(x.p.id));
    gouts.retenue = null; gouts.t = l.t; reserve = libre(l.reserve);
    if (l.vieille) reserve.push(...libre(l.premiers)); else gouts.brut = libre(l.brut);
    note();
    const lot = l.vieille ? G.choisir(reserve, []) : libre(l.premiers);
    if (!lot.length) return suite(n);
    lot.forEach(x => { x.type = G.typeDe(x.p, patrons.TYPES); });
    montrerLot(lot); avancer(n, l.vieille);
  }
  async function suiteGouts(n) {
    if (appoint) await appoint;
    if (n !== tour) return;
    if (gouts.mots) {   // un nom cherché : la recherche large seulement, dans l'ordre de Ravelry
      const s = sources.find(x => !x.fini), r = await R.patrons(s.metres, s.criteres, s.page + 1, G.LOT);
      if (n !== tour) return;
      if (!s.page) total += r.total;
      s.page++; s.fini = s.page >= r.pages || !r.recus;
      const deja = new Set(liste.map(p => p.id)), neufs = r.liste.filter(p => !deja.has(p.id) && !(s.metres != null && p.min > s.metres));
      liste.push(...neufs); return ajouter(neufs);
    }
    await remplir(n, G.LOT);
    if (n !== tour) return;
    montrerLot(G.choisir(reserve, gouts.lots)); retenir(); avancer(n);
  }
  function ajouter(neufs) {
    compte.hidden = !total || !!gouts && !gouts.mots && !actifs();   // selon mes goûts, le nombre de patrons de Ravelry ne dit rien
    compte.textContent = `${nb(total)} ${mot(total, 'patron')}`;
    ul.insertAdjacentHTML('beforeend', neufs.map(carte).join(''));
    bas.innerHTML = !fini() ? C.attente(2, 'La suite arrive') : liste.length ? '' : '<p class="lvide">Aucun patron ne correspond.</p>';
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
      bas.querySelector('button').onclick = () => { bas.innerHTML = C.attente(2, 'La suite arrive'); guetteur.observe(bas); };
    }
  }, {rootMargin: '600px'});
  /* Un nouveau choix : on revient au début de la liste, pas en haut de l'écran. */
  function relancer() {
    const y = el.getBoundingClientRect().top + window.scrollY - parseFloat(getComputedStyle(barre).paddingTop);
    if (window.scrollY > y) { el.style.minHeight = '100vh'; window.scrollTo(0, Math.max(0, y)); }   // la hauteur : vide un instant, la liste laisserait remonter l'écran
    return chercher();
  }
  $(p + 'Ordre').onchange = e => { ordre = e.target.value; if (retient) G.retenirOrdre(ordre); relancer(); };
  if (retient && ORDRES.some(o => o[0] === G.ordre())) ordre = G.ordre();
  $(p + 'Filtrer').onclick = () => patrons.feuilleFiltres({groupes: depart().groupes, choix, total, stash: !depart().stash && favoris.stashParEpaisseur().length > 0,
    compter: c => Promise.all(recherches(c).map(s => R.patrons(s.metres, s.criteres, 1, 1, true))).then(L => L.reduce((n, r) => n + r.total, 0)),
    appliquer(c) { choix = c; relancer(); }});
  ul.onclick = e => {
    const c = e.target.closest('[data-coeur]'), b = e.target.closest('[data-id]'), x = (c || b) && liste.find(k => String(k.id) === (c ? c.dataset.coeur : b.dataset.id));
    if (!x) return;
    if (c) favoris.basculerFavori(x, c.querySelector('.trace')); else { G.ouvert(x.id); favoris.montrerPatron(x); }
  };
  return {chercher, vieille: () => Date.now() - lue > FRAIS, arreter() { tour++; guetteur.disconnect(); lue = 0; liste = []; reserve = []; gouts = appoint = null; ul.innerHTML = bas.innerHTML = ''; compte.hidden = true; }, vierge(o = CHOISI) { choix = new Set(); ordre = o; }};
}
/* Le « # » dit à sw.js de ne pas conserver ces photos : on en voit défiler beaucoup, on en choisit peu. */
const photo = (src, passage) => src ? `<img src="${esc(src)}${passage ? '#passage' : ''}" alt=""${passage ? ' loading="lazy"' : ''} decoding="async">` : '<i class="ico yarn" aria-hidden="true"></i>';
function carte(p) {
  const laine = favoris.laineFaisable(p);
  return `<li><button data-id="${p.id}"><span class="lphoto cliche">${photo(p.photo, true)}</span><strong>${esc(p.nom)}</strong><span class="li">${esc(p.de)}</span>${laine ? `<span class="li stash">Stash : ${esc(laine)}</span>` : ''}${M.marque}</button>${favoris.coeurPhoto(p)}</li>`;
}

/* ---------- L'onglet ---------- */
let demande = '', selection = null, minuteur;
const tous = creerListe($('dListe'), 'd', 'decouvrir', () => ({criteres: demande ? {query: demande} : {}, groupes: [TYPE, EPAISSEUR, ...RESTE]}), true);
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
  const vient = (nom, src) => !src && enRoute[nom];   // la première fois, la place des photos est déjà là
  C.poser($('dTypes'), TYPES.map(([nom, v], i) => `<button data-t="${i}"><span class="lphoto cliche${vient('types', vues.types[v]) ? ' attend' : ''}">${vient('types', vues.types[v]) ? '' : photo(vues.types[v])}</span>${nom}</button>`).join(''));
  const L = cleStash() ? vues.laines.photos : [], attend = cleStash() && vient('laines', L.length);
  $('dLaines').hidden = !L.length && !attend;
  C.poser($('dApercu'), attend ? '<span class="lphoto cliche attend"></span>'.repeat(4) : L.map(x => `<span class="lphoto cliche">${photo(x)}</span>`).join(''));
}
/* Une seule demande à la fois pour chaque rangée. Sans réponse, les photos d'avant restent. */
function uneFois(nom, cle, action) {
  if (enRoute[nom] || (rates[nom] || {}).cle === cle && Date.now() - rates[nom].t < 60000) return;   // après un échec, on attend une minute
  enRoute[nom] = action().then(() => { delete rates[nom]; }, () => { rates[nom] = {cle, t: Date.now()}; }).finally(() => { enRoute[nom] = null; dessinerHaut(); });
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
    conserver();
  });
  if (cle && (vieux || cle !== vues.laines.cle)) uneFois('laines', cle, async () => {
    const S = favoris.stashParEpaisseur().sort((a, b) => b.metres - a.metres).slice(0, 4), L = await Promise.all(S.map(s => lirePhotos(s.metres, {weight: E.poids(s.ep)}, 4))), photos = [];
    for (let k = 0; k < 4; k++) L.forEach(x => { if (x[k] && !photos.includes(x[k])) photos.push(x[k]); });
    vues.laines = {cle, photos: photos.slice(0, 4)};
    conserver();
  });
}

/* ---------- Ouvrir ---------- */
async function afficher(force) {
  await favoris.preparer();
  if (!visible('decouvrir')) return;
  actualiserHaut(force); dessinerHaut();
  if (force) await tous.chercher(true); else if (tous.vieille()) tous.chercher();
}
/* Le stash a peut-être changé (favoris.js, qui met les cœurs à jour lui-même). */
function majFavoris() {
  if (visible('decouvrir')) { actualiserHaut(); dessinerHaut(); }
}
function oublier() {
  G.oublier(); tous.arreter(); tous.vierge(); choisis.arreter(); clearTimeout(minuteur);
  demande = $('dCherche').value = ''; $('dHaut').hidden = $('dTitre').hidden = false;
  vues = {t: 0, types: {}, laines: {cle: '', photos: []}}; try { localStorage.removeItem(CLE); } catch (e) {}
}
return {afficher, afficherSelection() { choisis.chercher(); }, majFavoris, oublier};
};
