/*
 * Espace Laines : le stash, gardé sur le téléphone, avec import depuis Ravelry.
 * app.js crée l'écran avec window.creerLaines(outils) ; les données passent par store.js, le réseau par ravelry.js.
 * La forme d'une laine est décrite en haut de store.js.
 */
'use strict';
window.creerLaines = ({reduire, connecter, ravErreur, noterModif, visible, projetChange, versStash, patrons}) => {
const S = window.Store, R = window.Ravelry, C = window.Composants, LP = window.LaineProjet, U = window.Unites;
const {$, esc, mot, toast, ask, cancelBtn, feuille, fermerFeuille} = C;
const AUSSI = 'tricot-laines-ravelry';   // dernier choix de « Ajouter aussi sur Ravelry » : oui ou non
const CACHE = 'tricot-ravelry-stash';   // laines vues sur Ravelry : {t, liste: [{id, nom, marque, couleur, famille, photo}]}

/* ---------- Couleurs : une famille par laine (nom, teinte, mots français et anglais, nom chez Ravelry) ---------- */
const FAMILLES = [
  ['Multicolore', 'var(--laine-multicolore)', /multi|variegat|rainbow|arc.?en.?ciel/, ''],
  ['Vert', 'var(--laine-vert)', /green|vert|moss|mousse|olive|sage|sauge|forest|for[eê]t|kaki|khaki|mint|menthe/, 'Green'],
  ['Bleu', 'var(--laine-bleu)', /blue|bleu|navy|marine|teal|canard|turquoise|jean|denim|indigo|p[eé]trole/, 'Blue'],
  ['Violet', 'var(--laine-violet)', /blue-purple|purple|violet|lilas|lilac|lavand|lavender|prune|plum|mauve|aubergine/, 'Purple'],
  ['Rose', 'var(--laine-rose)', /pink|\brose\b|\brosa\b|blush|fuchsia|magenta|saumon|salmon/, 'Pink'],
  ['Orange', 'var(--laine-orange)', /orange|abricot|apricot|rouille|rust|peach|p[eê]che|corail|coral|terracotta/, 'Orange'],
  ['Rouge', 'var(--laine-rouge)', /\bred\b|rouge|bordeaux|burgundy|wine|cherry|cerise|brique|brick/, 'Red'],
  ['Jaune', 'var(--laine-jaune)', /yellow|jaune|moutarde|mustard|\bgold|\bdor[eé]|curry|citron|lemon/, 'Yellow'],
  ['Marron', 'var(--laine-marron)', /brown|marron|chocolat|coffee|caf[eé]|chestnut|noisette|cognac/, 'Brown'],
  ['Beige', 'var(--laine-beige)', /beige|camel|sand|sable|\btan\b|oat|avoine|caramel/, ''],
  ['Gris', 'var(--laine-gris)', /gr[ae]y|gris|ardoise|slate|silver|argent|charcoal|anthracite/, 'Gray'],
  ['Noir', 'var(--laine-noir)', /black|\bnoire?\b/, 'Black'],
  ['Blanc', 'var(--laine-blanc)', /white|blanc|[eé]cru|cream|cr[eè]me|ivory|ivoire|natural|naturel|undyed/, 'White'],
];
const SANS = 'Sans couleur';
const teinte = f => (FAMILLES.find(x => x[0] === f) || [0, 'var(--laine-sans)'])[1];
const uni = f => f === 'Multicolore' ? 'var(--laine-melange)' : teinte(f);   // une seule couleur, pour la pelote dessinée
const devine = t => { const f = FAMILLES.find(x => x[2].test(String(t || '').toLowerCase())); return f ? f[0] : ''; };

/* ---------- Petits outils ---------- */
const nb = n => (+n).toLocaleString('fr-FR', {maximumFractionDigits: 1});
const s = (n, m) => `${nb(n)} ${mot(n, m)}`;
const simple = t => String(t || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
const total = t => t.reduce((a, l) => a + (l.grammes || 0), 0);
/* Du plus grand au plus petit, dans l'unité choisie ; en métrage, les laines sans métrage passent après les autres. */
const taille = l => U.enMetrage() ? U.densite(l) ? 1e6 + l.grammes * U.densite(l) : l.grammes || 0 : l.grammes || 0;
const fam = l => l.famille || SANS;
/* Regroupe par couleur ou par marque, du plus lourd au plus léger ; sans poids connu, on compte les références. */
const parts = (t, cle) => {
  const o = new Map();
  t.forEach(l => { const k = cle(l); if (!o.has(k)) o.set(k, []); o.get(k).push(l); });
  return [...o].map(([nom, liste]) => ({nom, liste, g: total(liste)})).sort((a, b) => b.g - a.g || b.liste.length - a.liste.length);
};
const pelote = c => `<svg viewBox="0 0 32 32" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 4.6c6.4-.3 11.5 4.6 11.3 11.1-.2 6.2-5.2 10.9-11.4 10.8C9.6 26.4 4.7 21.5 4.8 15.3 5 9.4 9.9 4.9 16 4.6" style="fill:${c}" transform="translate(1.8 1.6)"/><g style="stroke:var(--pelote-trait)" stroke-width="1.7"><path d="M16 4.6c6.4-.3 11.5 4.6 11.3 11.1-.2 6.2-5.2 10.9-11.4 10.8C9.6 26.4 4.7 21.5 4.8 15.3 5 9.4 9.9 4.9 16 4.6z"/><path d="M7.2 10.4c4.6 1.8 9.4 7 11.4 15.6"/><path d="M12 5.4c4 3.2 7.4 9 8.4 14.6"/><path d="M5.4 18.4c5-1.6 12.4-1.4 20.6 1.8"/><path d="M16.4 26.4c2.8 2.4 7 2.6 11 .4"/></g></svg>`;

/* ---------- Photos : une photo du téléphone passe avant celle de Ravelry ---------- */
const urls = new Map();   // id de laine -> adresse blob:
async function chargerPhoto(l) {
  if (!l.aPhoto || urls.has(l.id)) return;
  const ph = (await S.listPhotos(l.id))[0];
  if (ph) urls.set(l.id, URL.createObjectURL(await reduire(ph.blob, false, 400)));
}
function oublierPhoto(id) { const u = urls.get(id); if (u) { URL.revokeObjectURL(u); urls.delete(id); } }
const image = l => urls.get(l.id) || l.photo || '';
const dessin = (l, src = image(l)) => pelote(uni(l.famille)) + (src ? `<img src="${esc(src)}" alt="" decoding="sync">` : '');
/* Image impossible à ouvrir : la pelote dessinée est déjà dessous. */
document.addEventListener('error', e => { if (e.target.tagName === 'IMG' && e.target.closest('.lphoto:not(.cliche),.lvign')) e.target.remove(); }, true);
const vign = (l, src) => `<span class="thumb lvign">${dessin(l, src)}</span>`;
const lignes = l => C.texteCarte(l.nom, [l.marque, l.couleur].filter(Boolean).join(' · '));
const quantite = l => LP.quantite(l, U.densite(l));

/* ---------- Ce qu'il y a sur Ravelry ---------- */
const lireCache = () => { if (!R.connecte()) return null; try { return JSON.parse(localStorage.getItem(CACHE)) || null; } catch (e) { return null; } };
const ecrireCache = liste => localStorage.setItem(CACHE, JSON.stringify({t: Date.now(), liste}));
const surRavelry = (l, c) => !!l.ravelry.id && (!c || c.liste.some(x => String(x.id) === String(l.ravelry.id)));
const manquantes = c => { const ici = new Set(laines.map(l => String(l.ravelry.id))); return c ? c.liste.filter(x => !ici.has(String(x.id))) : []; };
/* En métrage seulement : demande à Ravelry le métrage des laines qui ne l'ont pas encore. Rend le nombre de laines complétées. */
let metragesEnCours = null;
const chercherMetrages = () => metragesEnCours || (metragesEnCours = (async () => {
  if (!U.enMetrage() || !R.pret || !R.connecte() || navigator.onLine === false) return 0;
  const file = laines.filter(l => l.metrage == null && l.ravelry.yarn); let n = 0;
  await Promise.all([1, 2, 3, 4].map(async () => {
    for (let l; (l = file.shift());) try {
      const y = await R.metrage(l.ravelry.yarn), frais = (await S.listLaines()).find(x => x.id === l.id);
      if (!frais || frais.metrage != null) continue;
      frais.metrage = y.metrage; frais.parPelote = frais.parPelote || y.parPelote; await S.saveLaine(frais); n++;
    } catch (e) { if (e.code === 'cle' || e.code === 'reseau') file.length = 0; }
  }));
  return n;
})().finally(() => { metragesEnCours = null; }));
let enCours = false;
async function majRavelry(force) {
  if (!R.pret || !R.connecte() || navigator.onLine === false || enCours) return;
  const c = lireCache();
  if (!force && c && Date.now() - c.t < 600000) return;
  enCours = true;
  try { ecrireCache(await R.stash()); if (visible()) resume(); }
  catch (e) {}   // on réessaiera ; l'import, lui, dit ce qui ne va pas
  finally { enCours = false; }
}

/* ---------- La page ---------- */
let laines = [], filtre = '';
async function charger() {
  laines = await S.listLaines();
  await Promise.all(laines.map(l => chargerPhoto(l).catch(() => {})));
}
async function afficher(force) {
  await charger();
  $('lTri').querySelector('[value=poids]').textContent = U.enMetrage() ? 'métrage' : 'poids';
  resume(); filtres(); stock();
  majRavelry(force);
  chercherMetrages().then(n => { if (n && visible()) afficher(); }).catch(() => {});
}
/* Les trois chiffres du stash, sur la carte et en haut du détail. */
function resumer() {
  const n = laines.length, pel = laines.reduce((a, l) => a + (l.pelotes || 0), 0);
  return C.chiffres([[U.total(laines), 'de laine'], [n, mot(n, 'référence')], [nb(pel), mot(pel, 'pelote')]]);
}
function resume() {
  const n = laines.length;
  $('stashVide').hidden = !!n; $('stashStats').hidden = !n;
  if (n) $('stashStats').innerHTML = resumer();
  $('stashVoir').hidden = !n;
}
function filtres() {
  const coul = parts(laines, fam);
  if (filtre && !coul.some(x => x.nom === filtre)) filtre = '';
  $('lFiltres').hidden = coul.length < 2; $('lRanger').hidden = $('lBarre').hidden = !laines.length;
  $('lFiltres').innerHTML = C.filtres([{v: '', nom: 'Toutes'}, ...coul.map(x => ({v: x.nom, nom: x.nom, couleur: teinte(x.nom)}))], filtre);
}
function stock() {
  const mots = rechercheLaines.texte().split(/\s+/).map(simple).filter(Boolean), tri = $('lTri').value, c = lireCache();
  const v = laines.filter(l => (!filtre || mots.length || fam(l) === filtre) && mots.every(x => simple([l.marque, l.nom, l.couleur, fam(l)].join(' ')).includes(x)));
  $('lCompte').textContent = `${s(v.length, 'laine')} · ${U.total(v)}`;
  const groupes = tri === 'famille' ? parts(v, fam) : tri === 'marque' ? parts(v, l => l.marque || 'Sans marque')
    : [{nom: '', liste: v.sort(tri === 'poids' ? (a, b) => taille(b) - taille(a) : (a, b) => b.cree - a.cree)}];
  C.poser($('stock'), !laines.length ? '' : !v.length ? '<p class="lvide">Aucune laine ne correspond.</p>' : groupes.map(g =>
    (g.nom ? `<h2 class="lgroupe">${esc(g.nom)}<small>${s(g.liste.length, 'laine')} · ${U.total(g.liste)}</small></h2>` : '') +
    `<ul class="lgrille">${g.liste.map(l => `<li><button data-id="${esc(l.id)}"><span class="lphoto" style="--teinte:${uni(l.famille)}">${dessin(l)}${surRavelry(l, c) ? C.pastille() : ''}</span><strong>${esc(l.nom)}</strong><span class="li">${esc(l.couleur || l.marque || '')}</span><span class="li">${quantite(l)}</span>${window.Mouvement.marque}</button></li>`).join('')}</ul>`).join(''));
}

/* ---------- Stats ---------- */
function stats() {
  const n = laines.length, c = lireCache();
  /* Des barres ne se comparent que dans une seule unité : en mètres si on connaît tous les métrages, sinon en grammes. */
  const enM = U.enMetrage() && laines.every(l => l.grammes && U.densite(l)), mesure = l => (l.grammes || 0) * (enM ? U.densite(l) : 1);
  const T = laines.reduce((a, l) => a + mesure(l), 0), dire = x => enM ? U.total(x.liste) : U.direGrammes(x.g);
  const ranger = t => t.map(x => ({...x, g: x.liste.reduce((a, l) => a + mesure(l), 0)})).sort((a, b) => b.g - a.g || b.liste.length - a.liste.length);
  const coul = ranger(parts(laines, fam)), marq = ranger(parts(laines, l => l.marque || 'Sans marque'));
  const part = x => Math.round((T ? x.g / T : x.liste.length / n) * 100) + ' %';
  const deux = c ? laines.filter(l => surRavelry(l, c)).length : 0;
  feuille(`<h2>Mon stash en chiffres</h2>${resumer()}
    <h3>Par couleur</h3>${C.parts(coul.map(x => ({nom: x.nom, v: x.g || x.liste.length, dire: part(x), couleur: teinte(x.nom)})))}
    <h3>Par marque</h3>${C.barres(marq.map(x => ({nom: x.nom, v: T ? x.g : x.liste.length, dire: T ? dire(x) : s(x.liste.length, 'laine')})))}
    ${c ? `<h3>Avec Ravelry</h3>${C.chiffres([[deux, 'aux deux endroits'], [manquantes(c).length, 'seulement sur Ravelry'], [n - deux, 'seulement dans ton carnet']])}` : ''}
    <div class="btns" style="margin-top:22px"><button id="lFermer" class="big">Fermer</button></div>`);
  $('lFermer').onclick = fermerFeuille;
}

/* ---------- Import depuis Ravelry : tout est coché d'avance ---------- */
async function importer() {
  if (!R.connecte()) return connecter();
  if (navigator.onLine === false) return toast('Il faut du réseau pour importer');
  toast('Chargement de ton stash Ravelry…');
  try { ecrireCache(await R.stash()); } catch (e) { return ravErreur(e); }
  $('toast').classList.remove('on');
  const c = lireCache(), m = manquantes(c);
  if (!m.length) return toast(c.liste.length ? 'Tout ton stash Ravelry est déjà ici' : 'Ton stash Ravelry est vide', !!c.liste.length);
  feuille(`<button class="lretour" id="lRet">‹ Retour</button><h2>Importer de Ravelry</h2><p>Décoche ce que tu ne veux pas dans ton carnet.</p>${C.titreGroupe('Laines', m.length, 'id="lTout"')}${C.choix(m.map(x => C.ligneCase(`value="${esc(x.id)}"`, x.nom, vign(x, x.photo) + lignes(x))))}<div class="btns ibas"><button id="lOk" class="big primary"></button></div>`);
  $('lRet').onclick = chercher;
  const b = $('lOk'), cases = [...$('dlgBody').querySelectorAll('.choix input')], tout = $('lTout');
  const maj = () => { if (tout) C.cocherTout(tout, cases); const n = cases.filter(i => i.checked).length; b.disabled = !n; b.textContent = n ? 'Importer ' + s(n, 'laine') : 'Rien à importer'; };
  cases.forEach(i => { i.onchange = maj; }); maj();
  if (tout) tout.onchange = () => { cases.forEach(i => { i.checked = tout.checked; }); maj(); };
  b.onclick = async () => {
    if (navigator.onLine === false) return toast('Il faut du réseau pour importer');
    const ids = cases.filter(i => i.checked).map(i => i.value); let fait = 0, faits = 0, erreur = null;
    [...cases, tout, $('lRet')].forEach(i => { if (i) i.disabled = true; }); b.disabled = true; b.textContent = `Import… 0 sur ${ids.length}`;
    const file = ids.slice();
    /* Quatre à la fois : assez rapide sans bousculer Ravelry. Une laine ratée reste « à importer ». */
    await Promise.all([1, 2, 3, 4].map(async () => {
      for (let id; (id = file.shift());) {
        try {
          const l = await R.laine(id);
          if (!(await S.listLaines()).some(x => String(x.ravelry.id) === String(id))) await S.saveLaine(S.nouvelleLaine({...l, famille: l.famille ? devine(l.famille) : devine(l.couleur)}));
          faits++;
        } catch (e) { erreur = e; if (e.code === 'cle' || e.code === 'reseau') file.length = 0; }
        b.textContent = `Import… ${++fait} sur ${ids.length}`;
      }
    }));
    if (faits) S.persist();
    fermerFeuille(); await afficher();
    if (erreur && !faits) ravErreur(erreur);
    else toast(erreur ? `${s(faits, 'laine')} sur ${ids.length} ${mot(faits, 'importée')}, relance pour le reste` : `${s(faits, 'laine')} ${mot(faits, 'importée')}`, !erreur);
  };
}

/* ---------- Ajouter une laine, en trois étapes ---------- */
let neuf = null;
/* L'import se propose au moment d'ajouter, avec le nombre de laines qui manquent quand on le connaît. */
const boutonImport = () => { const n = R.pret ? manquantes(lireCache()).length : 0; return R.pret ? `<button id="lImport" class="big"><span class="rpast" aria-hidden="true">R</span>Importer de Ravelry${n ? ` (${n})` : ''}</button>` : ''; };
const brancherImport = () => { if ($('lImport')) $('lImport').onclick = importer; };
/* Ce qu'on est en train d'ajouter survit à une feuille fermée par erreur : « + Ajouter » reprend où on en était. */
let reprise = null, cherche = {q: '', res: []}, photoNeuf = null;
const vierge = () => { neuf = null; reprise = null; cherche = {q: '', res: []}; photoNeuf = null; };
const recommencer = () => { vierge(); chercher(); };
const enTete = (n, retour = true) => `<div class="lhaut">${retour ? '<button class="lretour" id="lRet">‹ Retour</button>' : ''}<button class="lretour" id="lZero"${n === 1 ? ' hidden' : ''}>Recommencer</button></div><span class="letape">Étape ${n} sur 3</span>`;
const brancherZero = () => { $('lZero').onclick = recommencer; };
function chercher() {
  reprise = chercher; photoNeuf = null;
  neuf = {nom: '', marque: '', couleur: '', famille: '', pelotes: 1, grammes: null, parPelote: null, metrage: null, photo: '', ravelry: {id: null, yarn: null}, couleurs: []};
  const enLigne = R.pret && R.connecte();
  if (!enLigne) return saisir('', true);
  feuille(`<span class="letape">Étape 1 sur 3</span><h2>Quelle laine&nbsp;?</h2>${champRecherche(cherche.q)}<div class="btns"><button id="lMain" class="big">Je ne la trouve pas, je la saisis</button>${boutonImport()}</div>`);
  brancherImport();
  brancherRecherche(cherche, async y => {
    const ici = neuf;
    Object.assign(ici, {nom: y.nom, marque: y.marque, parPelote: y.grammes || null, metrage: y.metrage, photo: y.photo, ravelry: {id: null, yarn: y.id}});
    couleur(true);
    ici.couleurs = await R.couleurs(y.id).catch(() => []);
    if (neuf === ici && $('lCoul')) couleurs();
  }, 'Tu peux saisir ta laine à la main.');
  $('lMain').onclick = () => saisir($('lq').value.trim());
}
/* La recherche dans Ravelry, pour ajouter une laine, en changer, ou choisir un modèle. `etat` = {q, res, chercher, aucun} ; `secours` : quoi faire si elle ne répond pas. */
const champRecherche = (q, nom = 'Nom ou marque', ex = 'Ex. kid silk') => `<label for="lq">${esc(nom)}</label><input id="lq" type="text" value="${esc(q)}" placeholder="${esc(ex)}" autocomplete="off" autocorrect="off"><p id="lEtat" class="hint" role="status"></p><ul id="lRes" class="choix"></ul>`;
function brancherRecherche(etat, choisir, secours) {
  const champ = $('lq'), ici = () => $('lq') === champ;   // la feuille a pu changer pendant la recherche
  let minuteur, tour = 0;
  const montrerRes = () => { $('lRes').innerHTML = etat.res.map((y, i) => C.ligneChoix(`data-y="${i}"`, `${vign(y, y.photo)}${lignes(y)}`)).join(''); };
  montrerRes();
  champ.oninput = () => {
    clearTimeout(minuteur); const q = champ.value.trim(), t = ++tour; etat.q = q;
    if (q.length < 2) { etat.res = []; $('lRes').innerHTML = ''; $('lEtat').textContent = ''; return; }
    minuteur = setTimeout(async () => {
      if (!ici()) return;
      $('lEtat').textContent = 'Recherche…';
      let r;
      try { r = await (etat.chercher || R.chercherLaines)(q); if (t !== tour || etat.q !== q) return; etat.res = r; if (!ici()) return; }
      catch (e) { if (t === tour && ici()) $('lEtat').textContent = (e.code === 'reseau' ? 'Pas de réseau. ' : 'La recherche ne répond pas. ') + secours; return; }
      $('lEtat').textContent = r.length ? '' : etat.aucun || 'Aucune laine trouvée.';
      montrerRes();
    }, 350);
  };
  $('lRes').onclick = e => { const b = e.target.closest('[data-y]'); if (b) choisir(etat.res[b.dataset.y]); };
  setTimeout(() => ici() && champ.focus(), 340);
  if (etat.q.length > 1 && !etat.res.length) champ.oninput();
}
function saisir(nom, premiere) {
  reprise = () => saisir($('lNom') ? $('lNom').value : neuf.nom || nom, premiere);
  feuille(`${premiere ? '<span class="letape">Étape 1 sur 3</span>' : '<button class="lretour" id="lRet">‹ Retour</button>'}<h2>Quelle laine&nbsp;?</h2><label for="lNom">Nom</label><input id="lNom" type="text" value="${esc(nom)}" autocomplete="off"><label for="lMarque">Marque, si tu la connais</label><input id="lMarque" type="text" value="${esc(neuf.marque)}" autocomplete="off">${premiere ? '' : '<p class="hint" style="margin-bottom:14px">Une laine saisie à la main reste dans ton carnet. Pour l\'ajouter aussi à Ravelry, choisis-la dans la recherche.</p>'}<div class="btns"><button id="lOk" class="big primary">Choisir la couleur</button>${premiere ? boutonImport() : ''}</div>`);
  brancherImport();
  if (!premiere) $('lRet').onclick = chercher;
  $('lNom').oninput = () => { neuf.nom = $('lNom').value; }; $('lMarque').oninput = () => { neuf.marque = $('lMarque').value; };
  $('lOk').onclick = () => {
    const n = $('lNom').value.trim(); if (!n) { $('lNom').focus(); return toast('Donne un nom à cette laine'); }
    Object.assign(neuf, {nom: n, marque: $('lMarque').value.trim(), couleurs: [], photo: '', ravelry: {id: null, yarn: null}}); couleur();
  };
}
/* Pastilles de familles ; choisir(f) est appelé à chaque choix. */
const pastilles = f => `<div class="familles" role="group" aria-label="Couleur la plus proche">${FAMILLES.map(x => `<button type="button" data-f="${x[0]}" aria-pressed="${x[0] === f}" aria-label="${x[0]}" style="background:${x[1]}"></button>`).join('')}</div>`;
function brancher(choisir) {
  const bs = [...$('dlgBody').querySelectorAll('[data-f]')], montre = f => bs.forEach(b => b.setAttribute('aria-pressed', b.dataset.f === f));
  bs.forEach(b => { b.onclick = () => { montre(b.dataset.f); choisir(b.dataset.f); }; });
  return montre;
}
function couleur(attente) {
  reprise = () => couleur();
  let main = !!neuf.famille;   // famille choisie à la main : on ne la devine plus
  feuille(`${enTete(2)}<h2>${esc(neuf.nom)}, quelle couleur&nbsp;?</h2>
    <label for="lCoul">Nom ou numéro sur l'étiquette</label><input id="lCoul" type="text" value="${esc(neuf.couleur)}" placeholder="Facultatif" autocomplete="off" autocorrect="off">
    <ul id="lCouls" class="choix"></ul><label>Couleur la plus proche</label>${pastilles(neuf.famille)}
    <div class="btns"><button id="lOk" class="big primary">Continuer</button></div>`);
  if (attente) $('lCouls').innerHTML = '<li class="hint">Je cherche les couleurs de cette laine…</li>';
  brancherZero();
  const montre = brancher(f => { neuf.famille = f; main = true; });
  const deviner = () => { if (!main) { neuf.famille = devine(neuf.couleur); montre(neuf.famille); } };
  $('lRet').onclick = () => neuf.ravelry.yarn ? chercher() : saisir(neuf.nom, !(R.pret && R.connecte()));
  $('lCoul').oninput = () => { neuf.couleur = $('lCoul').value.trim(); deviner(); couleurs(); };
  $('lCouls').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; neuf.couleur = b.dataset.c; $('lCoul').value = neuf.couleur; deviner(); $('lCouls').innerHTML = ''; };
  $('lOk').onclick = () => { if (!neuf.couleur && !neuf.famille) return toast('Choisis une couleur ou écris son nom'); details(); };
  if (!attente) couleurs();
}
/* Couleurs connues de Ravelry pour cette laine : les plus tricotées d'abord, puis filtrées par ce qu'on écrit. */
function couleurs() {
  const q = simple($('lCoul').value), v = neuf.couleurs.filter(c => simple(c).includes(q) && c !== neuf.couleur).slice(0, q ? 12 : 6);
  $('lCouls').innerHTML = v.map(c => C.ligneChoix(`data-c="${esc(c)}"`, C.texteCarte(c))).join('');
}
/* Pelotes, poids et photo : même bloc pour l'ajout et la modification. Renvoie une fonction qui donne la nouvelle photo, ou null. */
const champs = (l, blob) => `<label>Nombre de pelotes</label><div class="pelotes"><button type="button" id="lMoins" class="big" aria-label="Une pelote de moins">−</button><b id="lNb" aria-live="polite">${nb(l.pelotes || 0)}</b><button type="button" id="lPlus" class="big" aria-label="Une pelote de plus">+</button></div>
    <label for="lPoids">Poids total en grammes, à corriger si une pelote est entamée</label><input id="lPoids" type="number" inputmode="decimal" min="0" value="${l.grammes || ''}" placeholder="Ex. 150">
    ${U.enMetrage() ? `<label for="lMetrage">Métrage d'une pelote, en ${U.uniteMetrage()}</label><input id="lMetrage" type="number" inputmode="decimal" min="0" value="${U.metresAffiches(l.metrage)}" placeholder="Sur l'étiquette"><p id="lSoit" class="hint" aria-live="polite"></p>` : ''}
    <label class="ajphoto"><span id="lApercu">${blob || image(l) ? `<img src="${blob ? URL.createObjectURL(blob) : esc(image(l))}" alt="">` : '<i class="ico photoico" aria-hidden="true"></i>'}</span><span id="lPhTxt">${blob || image(l) ? 'Changer la photo' : 'Ajouter une photo (facultatif)'}</span><input id="lPh" type="file" accept="image/*"></label>`;
function brancherChamps(l, blob = null, garder = () => {}) {
  const soit = () => { if ($('lSoit')) $('lSoit').textContent = l.grammes && U.densite(l) ? `Soit ${quantite(l)} en tout.` : ''; };
  soit();
  if ($('lMetrage')) $('lMetrage').oninput = () => { l.metrage = U.metresSaisis(parseFloat($('lMetrage').value)); soit(); };
  const bouge = d => {
    l.pelotes = Math.max(d < 0 ? Math.min(1, l.pelotes || 0) : 1, (l.pelotes || 0) + d); $('lNb').textContent = nb(l.pelotes);
    if (l.parPelote) { l.grammes = Math.round(l.pelotes * l.parPelote); $('lPoids').value = l.grammes; }
    soit();
  };
  $('lMoins').onclick = () => bouge(-1); $('lPlus').onclick = () => bouge(1);
  $('lPoids').oninput = () => { l.grammes = Math.max(0, parseFloat($('lPoids').value.replace(',', '.')) || 0) || null; soit(); };
  $('lPh').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    $('lPhTxt').textContent = 'Préparation…';
    const b = await reduire(f, true, 800); if (b) garder(b); if (!$('lPhTxt')) return;
    if (!b) { $('lPhTxt').textContent = 'Ajouter une photo (facultatif)'; return toast('Cette image ne s\'ouvre pas'); }
    blob = b; const u = URL.createObjectURL(b);
    $('lApercu').innerHTML = `<img src="${u}" alt="">`; $('lPhTxt').textContent = 'Changer la photo';
  };
  return () => blob;
}
async function garderPhoto(l, blob) {
  if (!blob) return;
  for (const p of await S.listPhotos(l.id)) await S.deletePhoto(p.id);
  await S.addPhoto(l.id, blob); oublierPhoto(l.id); l.aPhoto = true;
}
function details() {
  if (neuf.grammes == null && neuf.parPelote) neuf.grammes = Math.round(neuf.pelotes * neuf.parPelote);
  reprise = details;
  const enLigne = R.pret && R.connecte(), lie = !!neuf.ravelry.yarn;
  feuille(`${enTete(3)}<div class="choisi">${vign(neuf, neuf.photo)}${lignes(neuf)}</div>${champs(neuf, photoNeuf)}
    ${enLigne ? `<label class="lbascule"><span>Ajouter aussi sur Ravelry<small>${lie ? 'Avec la couleur, les pelotes, le poids et la photo' : 'Possible seulement pour une laine trouvée par la recherche'}</small></span><input id="lAussi" type="checkbox" role="switch" ${lie && localStorage.getItem(AUSSI) !== 'non' ? 'checked' : ''} ${lie ? '' : 'disabled'}></label>` : ''}
    <div class="btns"><button id="lFin" class="big primary">Ajouter</button><button id="lEncore" class="big">Ajouter, puis une autre</button></div>`);
  brancherZero();
  const laine = neuf, photo = brancherChamps(neuf, photoNeuf, b => { if (neuf === laine) photoNeuf = b; });
  if ($('lAussi')) $('lAussi').onchange = () => localStorage.setItem(AUSSI, $('lAussi').checked ? 'oui' : 'non');
  $('lRet').onclick = () => couleur();
  const ajouter = async suite => {
    $('lEncore').disabled = $('lFin').disabled = true;
    try {
      const {couleurs, ...infos} = neuf, l = S.nouvelleLaine(infos), aussi = $('lAussi') && $('lAussi').checked;
      await garderPhoto(l, photo()); await S.saveLaine(l); S.persist();   // d'abord sur le téléphone : rien ne se perd si Ravelry ne répond pas
      vierge(); suite(); await afficher();
      if (aussi) await versRavelry(l); else toast(l.nom + ' ajoutée à ton carnet', true);
    } catch (e) { toast('La laine n\'a pas pu être enregistrée'); if ($('lEncore')) $('lEncore').disabled = $('lFin').disabled = false; }
  };
  $('lEncore').onclick = () => ajouter(chercher);
  $('lFin').onclick = () => ajouter(fermerFeuille);
}

/* ---------- Fiche d'une laine ---------- */
function fiche(l) {
  const sur = surRavelry(l, lireCache());
  const infos = [['Marque', l.marque || 'Non renseignée'], ['Métrage', U.enMetrage() ? l.grammes && U.densite(l) ? quantite(l) : 'Inconnu' : ''], ['Poids', l.grammes ? U.laine().dire(l.grammes) : ''], ['Pelotes', l.pelotes ? s(l.pelotes, 'pelote') : ''], ['Épaisseur', l.epaisseur], ['Couleur', l.famille], ['Bain', l.bain], ['Notes', l.notes], ['Ravelry', sur ? 'Présente sur ton compte' : 'Dans ton carnet seulement']].filter(x => x[1]);
  feuille(`<div class="choisi" data-photos>${image(l) ? `<button class="thumb lvign" aria-label="Voir la photo en plein écran">${dessin(l)}</button>` : vign(l)}${lignes(l)}</div><dl class="fichel">${infos.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
    ${R.pret ? '<button id="lPatrons" class="porte ouvre"><i class="ico aiguilles" aria-hidden="true"></i><span class="ct"><strong>Que tricoter avec cette laine ?</strong></span></button>' : ''}<div class="btns"><button id="lModif" class="big primary">Modifier</button>${!sur && l.ravelry.yarn && R.pret && R.connecte() ? '<button id="lEnvoi" class="big">Ajouter aussi sur Ravelry</button>' : ''}${sur && !l.ravelry.photo && (l.aPhoto || l.ravelry.photo === false && l.photo) && R.pret && R.connecte() ? '<button id="lEnvPh" class="big">Envoyer la photo sur Ravelry</button>' : ''}<button id="lSuppr" class="link">Supprimer</button></div>`);
  const voir = $('lModif').onclick = () => modifier(l);
  /* Marque manquante mais connue de Ravelry : on la complète, et la fiche ouverte se met à jour. */
  if (!l.marque && l.ravelry.yarn && R.pret && R.connecte() && navigator.onLine !== false) R.marque(l.ravelry.yarn).then(async m => {
    const frais = m && (await S.listLaines()).find(x => x.id === l.id); if (!frais || frais.marque) return;
    frais.marque = m; await S.saveLaine(frais);
    const ouverte = $('lModif') && $('lModif').onclick === voir; if (visible()) await afficher(); if (ouverte) fiche(frais);
  }).catch(() => {});
  $('lSuppr').onclick = () => supprimer(l);
  if ($('lPatrons')) $('lPatrons').onclick = () => patrons(l);
  if ($('lEnvoi')) $('lEnvoi').onclick = () => envoyer(l);
  if ($('lEnvPh')) $('lEnvPh').onclick = () => envoyerPhotoSeule(l);
}
/* Une laine reliée à Ravelry ne se renomme pas à la main : son nom et sa marque viennent de la recherche.
 * `m` et `blob` : les changements en cours, gardés pendant un détour par la recherche. `change` : la laine vient d'être choisie. */
function modifier(l, m = structuredClone(l), blob = null, change = false) {
  const connecte = R.pret && R.connecte(), relie = connecte && !!(m.ravelry.id || m.ravelry.yarn), la = !!l.ravelry.id;
  feuille(`<button class="lretour" id="lRet">‹ Retour</button><h2>Modifier</h2>
    ${relie ? `<div class="choisi">${vign(m)}${lignes(m)}</div>` : `<label for="lNom">Nom</label><input id="lNom" type="text" value="${esc(m.nom)}" autocomplete="off"><label for="lMarque">Marque</label><input id="lMarque" type="text" value="${esc(m.marque)}" autocomplete="off">`}
    ${connecte ? `<div class="btns lchanger"><button type="button" id="lChange" class="big">${relie ? 'Choisir une autre laine' : 'La retrouver dans Ravelry'}</button></div>` : ''}
    ${change && la ? '<label class="lbascule"><span>Changer aussi sur Ravelry<small>Le nom et la marque, dans ton stash</small></span><input id="lAussi" type="checkbox" role="switch" checked></label>' : ''}
    <label for="lCoul">Nom ou numéro de la couleur</label><input id="lCoul" type="text" value="${esc(m.couleur)}" autocomplete="off"><label>Couleur la plus proche</label>${pastilles(m.famille)}${champs(m, blob)}
    ${la ? `<p class="hint" style="margin-bottom:14px">${change ? 'La couleur, les pelotes, le poids et la photo changent dans ton carnet seulement.' : 'Tes changements restent dans ton carnet, la fiche Ravelry ne bouge pas.'}</p>` : ''}<div class="btns"><button id="lOk" class="big primary">Enregistrer</button></div>`);
  brancher(f => { m.famille = f; });
  const photo = brancherChamps(m, blob);
  const noter = () => { if ($('lNom')) { m.nom = $('lNom').value.trim(); m.marque = $('lMarque').value.trim(); } m.couleur = $('lCoul').value.trim(); };
  $('lRet').onclick = () => fiche(l);
  if ($('lChange')) $('lChange').onclick = () => {
    if (navigator.onLine === false) return toast('Une connexion internet est nécessaire pour chercher dans Ravelry.');
    noter(); changerLaine(l, m, photo(), change);
  };
  $('lOk').onclick = async () => {
    noter(); if (!m.nom) { $('lNom').focus(); return toast('Donne un nom à cette laine'); }
    const aussi = $('lAussi') && $('lAussi').checked;
    await garderPhoto(m, photo()); if (photo() && m.ravelry.id) m.ravelry.photo = false; await S.saveLaine(m); fermerFeuille(); await afficher();
    if (aussi) await changerSurRavelry(m); else toast('Laine enregistrée', true);
  };
}
function changerLaine(l, m, blob, change) {
  feuille(`<button class="lretour" id="lRet">‹ Retour</button><h2>Quelle laine&nbsp;?</h2>${champRecherche(m.nom)}`);
  $('lRet').onclick = () => modifier(l, m, blob, change);
  brancherRecherche({q: m.nom, res: []}, y => {
    Object.assign(m, {nom: y.nom, marque: y.marque, parPelote: y.grammes || m.parPelote, metrage: y.metrage, epaisseur: '', epaisseurDite: false, ravelry: {...m.ravelry, yarn: y.id}});
    if (!m.ravelry.id || !m.photo) m.photo = y.photo;   // une photo venue de ton stash est conservée
    modifier(l, m, blob, true);
  }, 'Réessaie dans un instant.');
}
/* La fiche du stash passe à la laine choisie. Le carnet est déjà enregistré : un raté ici ne perd rien. */
async function changerSurRavelry(l) {
  if (navigator.onLine === false) return toast('Laine enregistrée dans ton carnet. Pour Ravelry, une connexion internet est nécessaire.');
  toast('Envoi vers Ravelry…', false, true);
  try {
    if (!await R.changerLaine(l.ravelry.id, l.ravelry.yarn)) return toast('Ton carnet est à jour, mais Ravelry n\'a pas enregistré la nouvelle laine.');
    const k = lireCache(); if (k) ecrireCache(k.liste.map(x => String(x.id) === String(l.ravelry.id) ? {...x, nom: l.nom, marque: l.marque} : x));
    toast('Laine changée dans ton carnet et sur Ravelry', true);
  } catch (e) { e.code === 'cle' ? ravErreur(e) : toast('Ton carnet est à jour, mais Ravelry n\'a pas répondu. Tu peux choisir la laine à nouveau pour réessayer.'); }
}
/* Comme pour une application de l'iPhone : enlever d'ici seulement, ou supprimer partout. */
async function supprimer(l) {
  const deux = surRavelry(l, lireCache()) && R.pret && R.connecte();
  const c = await ask({title: `Supprimer « ${l.nom} » ?`, text: deux ? 'Elle est dans ton carnet et sur Ravelry. Si tu la gardes sur Ravelry, tu pourras la réimporter. Sur Ravelry, la suppression est définitive.' : 'Elle sera effacée de ton carnet.' + (l.ravelry.id ? ' Elle reste sur Ravelry.' : ''),
    buttons: deux ? [{label: 'Supprimer du carnet seulement', value: 'ici'}, {label: 'Supprimer aussi de Ravelry', value: 'partout', cls: 'danger'}, cancelBtn] : [{label: 'Supprimer', value: 'ici', cls: 'danger'}, cancelBtn]});
  if (!c) return;
  if (c === 'partout') {
    if (navigator.onLine === false) return toast('Il faut du réseau pour supprimer sur Ravelry');
    toast('Suppression…');
    try { await R.supprimerLaine(l.ravelry.id); }
    catch (e) { return e.code === 'reseau' ? toast('Ravelry ne répond pas. La laine est toujours dans ton carnet.') : ravErreur(e); }
    const k = lireCache(); if (k) ecrireCache(k.liste.filter(x => String(x.id) !== String(l.ravelry.id)));
  }
  await S.deleteLaine(l.id); oublierPhoto(l.id); noterModif(); await afficher();
  toast(c === 'partout' ? 'Supprimée du carnet et de Ravelry' : 'Supprimée de ton carnet', true);
}
const enEnvoi = new Set();
/* Envoie une laine du carnet vers le stash Ravelry, avec la photo du téléphone s'il y en a une. */
async function versRavelry(l) {
  if (enEnvoi.has(l.id)) return;
  if (navigator.onLine === false) return toast(l.nom + ' est dans ton carnet. Pour Ravelry, il faut du réseau.');
  enEnvoi.add(l.id); toast('Envoi vers Ravelry…');
  try {
    const {id, manque} = await R.ajouterLaine(l, (FAMILLES.find(x => x[0] === l.famille) || [])[3]);
    const frais = (await S.listLaines()).find(x => x.id === l.id);   // elle a pu être modifiée ou supprimée pendant l'envoi
    if (frais) { frais.ravelry.id = id; if (l.aPhoto || l.photo) frais.ravelry.photo = false; await S.saveLaine(frais); }
    const c = lireCache(); if (c) ecrireCache([...c.liste, {id, nom: l.nom, marque: l.marque, couleur: l.couleur, famille: '', photo: ''}]);
    if (visible()) await afficher();
    if (frais && (l.aPhoto || l.photo)) try { await photoVersRavelry(frais); } catch (e) { manque.push(`la photo (code ${e.photo || 'P0'})`); }
    toast(manque.length ? `${l.nom} est sur Ravelry, mais il y manque ${manque.join(', ').replace(/, ([^,]*)$/, ' et $1')}` : `${l.nom} est dans ton carnet et sur Ravelry`, !manque.length);
  } catch (e) {
    if (e.code === 'reseau') { toast('Pas de réponse de Ravelry. Vérifie ton stash là-bas avant de renvoyer cette laine.'); majRavelry(true); }
    else ravErreur(e);
  } finally { enEnvoi.delete(l.id); }
}
/* ravelry.photo : false = pas encore envoyée, true = envoyée, absent = laine importée. */
async function photoVersRavelry(l) {
  const ph = l.aPhoto ? (await S.listPhotos(l.id))[0] : null;
  await R.photoLaine(l.ravelry.id, l, ph && ph.blob);
  const frais = (await S.listLaines()).find(x => x.id === l.id);
  if (frais) { frais.ravelry.photo = true; await S.saveLaine(frais); if (visible()) await afficher(); }
}
/* Depuis la fiche : envoie seulement la photo, sans recréer la laine. */
async function envoyerPhotoSeule(l) {
  if (enEnvoi.has(l.id)) return;
  if (navigator.onLine === false) return toast('Il faut du réseau pour envoyer la photo');
  enEnvoi.add(l.id); fermerFeuille(); toast('Envoi de la photo…');
  try { await photoVersRavelry(l); toast('Photo ajoutée sur Ravelry', true); }
  catch (e) { e.code === 'cle' ? ravErreur(e) : toast(`La photo n'est pas passée (code ${e.photo || 'P0'})`); }
  finally { enEnvoi.delete(l.id); }
}
async function envoyer(l) {
  if (await ask({title: 'Ajouter aussi sur Ravelry ?', text: `« ${l.nom} » sera créée dans ton stash Ravelry avec sa couleur, ses pelotes et son poids${l.aPhoto || l.photo ? ', et la photo' : ''}.`, buttons: [{label: 'Ajouter sur Ravelry', value: true, cls: 'primary'}, cancelBtn]})) versRavelry(l);
}

/* ---------- La laine d'un projet ---------- */
/* La même laine dans le carnet : choisie ici, ou reconnue par sa fiche Ravelry. */
const auCarnet = x => laines.find(l => l.id === x.laine) || laines.find(l => x.stash && String(l.ravelry.id) === String(x.stash));
const densiteDe = (x, l = auCarnet(x)) => LP.densites[x.pack] || U.densite(l);
const vignProjet = x => vign(auCarnet(x) || {famille: devine(x.couleur), photo: ''});
/* Dans les infos du projet : une ligne à remplir, puis une ligne par laine. */
async function duProjet(el, p) {
  el.pour = p; await charger(); if (el.pour !== p) return;
  Object.assign(LP.densites, p.ravelry.metrages); chercherMetrages().then(n => { if (n && el.pour === p) duProjet(el, p); });
  C.poser(el, p.laines.length ? `<div class="valeur"><span>Laine</span></div><ul>${p.laines.map((x, i) =>
    `<li><button class="ouvre" data-i="${i}">${vignProjet(x)}${C.texteCarte(x.nom, [x.couleur, LP.quantite(x, densiteDe(x)) || 'Quantité à préciser'].filter(Boolean).join(' · '))}</button></li>`).join('')}</ul><button class="link" data-plus>Ajouter une laine</button>` : '<button class="valeur ouvre" data-plus><span>Laine</span><b class="vide">À choisir</b></button>');
  el.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if ('plus' in b.dataset) return choisirPour(p);
    const x = p.laines[+b.dataset.i];
    if (x.ancien) return toast('Mets d’abord ce projet à jour depuis Ravelry : touche la ligne Ravelry, juste en dessous.');
    quantitePour(p, x);
  };
}
async function choisirPour(p) {
  await charger();
  const libres = laines.filter(l => !p.laines.some(x => auCarnet(x) === l)).sort((a, b) => b.cree - a.cree);
  feuille(`<h2>Quelle laine pour ce projet&nbsp;?</h2>${libres.length > 6 ? '<label for="lqp">Nom, marque ou couleur</label><input id="lqp" type="text" autocomplete="off" autocorrect="off">' : ''}
    ${libres.length ? '<ul id="lPour" class="choix"></ul>' : `<p>${laines.length ? 'Toutes les laines de ton stash sont déjà dans ce projet.' : 'Ton stash est vide pour l’instant.'}</p>`}
    <div class="btns"><button id="lNeuve" class="big">Ajouter une laine à mon stash</button></div>`);
  const montrer = q => { const m = q.split(/\s+/).map(simple).filter(Boolean), v = libres.filter(l => m.every(t => simple([l.marque, l.nom, l.couleur, fam(l)].join(' ')).includes(t)));
    $('lPour').innerHTML = v.map(l => C.ligneChoix(`data-l="${esc(l.id)}"`, vign(l) + C.texteCarte(l.nom, [l.marque, l.couleur, quantite(l)].filter(Boolean).join(' · ')))).join('') || '<li class="hint">Aucune laine ne correspond.</li>'; };
  if (libres.length) { montrer(''); $('lPour').onclick = e => { const b = e.target.closest('[data-l]'); if (b) quantitePour(p, null, laines.find(l => l.id === b.dataset.l)); }; }
  if ($('lqp')) $('lqp').oninput = e => montrer(e.target.value);
  $('lNeuve').onclick = () => { fermerFeuille(); versStash(); };
}
/* x : une laine déjà dans le projet. Sinon l : une laine du stash à y ajouter. */
function quantitePour(p, x, l = auCarnet(x)) {
  const m = x ? {...x} : {laine: l.id, nom: l.nom, couleur: l.couleur}, relie = p.ravelry.mode === 'synchro', depart = {...m};
  if (l) { m.stash = m.stash || l.ravelry.id || null; m.parPelote = m.parPelote || l.parPelote || (l.grammes && l.pelotes ? l.grammes / l.pelotes : null); }
  const la = relie && (m.pack || m.stash), u = U.laine(densiteDe(m, l)), aide = [l && quantite(l) && `Stash : ${quantite(l)}.`, m.parPelote && `Une pelote fait ${u.dire(m.parPelote)}.`, U.enMetrage() && !densiteDe(m, l) && 'Le métrage de cette laine est inconnu, la quantité se note en grammes.', !m.grammes && m.pelotes && `Noté jusqu’ici : ${LP.quantite(m)}.`].filter(Boolean).join(' ');
  feuille(`${x ? '' : '<button class="lretour" id="lRet">‹ Retour</button>'}<div class="choisi">${vignProjet(m)}${C.texteCarte(m.nom, [l && l.marque, m.couleur].filter(Boolean).join(' · '))}</div>
    <h2>Quelle quantité pour ce projet&nbsp;?</h2><label for="lPoids">En ${u.nom}</label><div class="pelotes"><button type="button" id="lMoins" class="big" aria-label="Moins">−</button><input id="lPoids" type="number" inputmode="decimal" min="0" placeholder="–"><button type="button" id="lPlus" class="big" aria-label="Plus">+</button></div>
    ${aide ? `<p class="hint">${aide}</p>` : ''}${relie ? `<p class="hint">${la ? 'Ton projet sur Ravelry sera mis à jour.' : 'Cette laine n’est pas dans ton stash Ravelry : elle sera notée dans ton carnet seulement.'}</p>` : ''}
    <div class="btns"><button id="lOk" class="big primary">${x ? 'Enregistrer' : 'Ajouter au projet'}</button>${x ? '<button id="lOte" class="link">Retirer du projet</button>' : ''}</div>`);
  /* Zéro ou un champ vide : la quantité n'est pas précisée. */
  const noter = n => { m.grammes = n > 0 ? u.vers(n) : null; m.pelotes = m.grammes && m.parPelote ? Math.round(m.grammes / m.parPelote * 100) / 100 : null; };
  const bouge = d => { const n = Math.max(0, (parseFloat($('lPoids').value) || 0) + d * u.pas); noter(n); $('lPoids').value = n || ''; };
  $('lPoids').value = m.grammes ? u.depuis(m.grammes) : '';
  $('lMoins').onclick = () => bouge(-1); $('lPlus').onclick = () => bouge(1);
  $('lPoids').oninput = () => noter(parseFloat($('lPoids').value));
  if ($('lRet')) $('lRet').onclick = () => choisirPour(p);
  /* La liste a pu être relue depuis Ravelry pendant que la feuille était ouverte. */
  const place = () => p.laines.findIndex(y => x && (y === x || (x.pack ? y.pack === x.pack : x.laine && y.laine === x.laine)));
  const fini = () => { projetChange(p); const el = $('pLaines'); if (el.pour === p) duProjet(el, p); };
  $('lOk').onclick = () => {
    fermerFeuille(); if (x && m.grammes === depart.grammes && m.pelotes === depart.pelotes && (m.pack || m.stash === depart.stash)) return;
    const i = place(); if (i >= 0) p.laines[i] = {...m, pack: p.laines[i].pack}; else p.laines.push(m);
    fini(); if (!la) toast(x ? 'Quantité enregistrée' : m.nom + ' ajoutée au projet', true);
  };
  if ($('lOte')) $('lOte').onclick = async () => {
    if (!await ask({title: 'Retirer cette laine du projet ?', text: `« ${m.nom} » ne sera plus dans « ${p.nom} »${relie && m.pack ? ', ni dans ton carnet ni sur Ravelry' : ''}.${l || m.stash ? ' Elle reste dans ton stash.' : ''}`, buttons: [{label: 'Retirer du projet', value: true, cls: 'danger'}, cancelBtn]})) return;
    const i = place(); if (i >= 0) p.laines.splice(i, 1); fini(); if (!(relie && m.pack)) toast('Laine retirée du projet', true);
  };
}

/* ---------- Boutons de la page ---------- */
$('stashVoir').closest('.bilan').onclick = () => { if (laines.length) stats(); };
$('lAjouter').onclick = () => (reprise || chercher)();
const rechercheLaines = C.brancherRecherche($('laines-view'), 'l', {nom: 'Chercher dans mes laines', ex: 'Chercher une laine'}, () => stock());
$('lTri').onchange = stock;
C.brancherFiltres($('lFiltres'), v => { filtre = v; filtres(); stock(); return $('stock').querySelectorAll('.lgroupe,.lgrille li'); });
$('stock').onclick = e => { const b = e.target.closest('[data-id]'); if (b) fiche(laines.find(l => l.id === b.dataset.id)); };

return {afficher, duProjet, recherche: {champ: champRecherche, brancher: brancherRecherche}, oublierRavelry: () => localStorage.removeItem(CACHE)};
};
