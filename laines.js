/*
 * Espace Laines : le stash, gardé sur le téléphone, avec import depuis Ravelry.
 * app.js crée l'écran avec window.creerLaines(outils) ; les données passent par store.js, le réseau par ravelry.js.
 * La forme d'une laine est décrite en haut de store.js.
 */
'use strict';
window.creerLaines = ({$, esc, mot, toast, cocherTout, ask, cancelBtn, feuille, fermerFeuille, reduire, connecter, ravErreur, noterModif, visible}) => {
const S = window.Store, R = window.Ravelry;
const AUSSI = 'tricot-laines-ravelry';   // dernier choix de « Ajouter aussi sur Ravelry » : oui ou non
const CACHE = 'tricot-ravelry-stash';   // laines vues sur Ravelry : {t, liste: [{id, nom, marque, couleur, famille, photo}]}

/* ---------- Couleurs : une famille par laine (nom, teinte, mots français et anglais, nom chez Ravelry) ---------- */
const FAMILLES = [
  ['Multicolore', 'conic-gradient(#b83a24,#efc84f,#6f8f62,#5f83ab,#a48bc0,#b83a24)', /multi|variegat|rainbow|arc.?en.?ciel/, ''],
  ['Vert', '#6f8f62', /green|vert|moss|mousse|olive|sage|sauge|forest|for[eê]t|kaki|khaki|mint|menthe/, 'Green'],
  ['Bleu', '#5f83ab', /blue|bleu|navy|marine|teal|canard|turquoise|jean|denim|indigo|p[eé]trole/, 'Blue'],
  ['Violet', '#a48bc0', /blue-purple|purple|violet|lilas|lilac|lavand|lavender|prune|plum|mauve|aubergine/, 'Purple'],
  ['Rose', '#e8a9ad', /pink|\brose\b|\brosa\b|blush|fuchsia|magenta|saumon|salmon/, 'Pink'],
  ['Orange', '#f3a05c', /orange|abricot|apricot|rouille|rust|peach|p[eê]che|corail|coral|terracotta/, 'Orange'],
  ['Rouge', '#b83a24', /\bred\b|rouge|bordeaux|burgundy|wine|cherry|cerise|brique|brick/, 'Red'],
  ['Jaune', '#efc84f', /yellow|jaune|moutarde|mustard|\bgold|\bdor[eé]|curry|citron|lemon/, 'Yellow'],
  ['Marron', '#7b5136', /brown|marron|chocolat|coffee|caf[eé]|chestnut|noisette|cognac/, 'Brown'],
  ['Beige', '#cfae85', /beige|camel|sand|sable|\btan\b|oat|avoine|caramel/, ''],
  ['Gris', '#a5a19c', /gr[ae]y|gris|ardoise|slate|silver|argent|charcoal|anthracite/, 'Gray'],
  ['Noir', '#3a3636', /black|\bnoire?\b/, 'Black'],
  ['Blanc', '#f7f1e3', /white|blanc|[eé]cru|cream|cr[eè]me|ivory|ivoire|natural|naturel|undyed/, 'White'],
];
const SANS = 'Sans couleur';
const teinte = f => (FAMILLES.find(x => x[0] === f) || [0, '#ded3c2'])[1];
const uni = f => { const c = teinte(f); return c[0] === '#' ? c : '#d8b4c4'; };   // une seule couleur, pour la pelote dessinée
const devine = t => { const f = FAMILLES.find(x => x[2].test(String(t || '').toLowerCase())); return f ? f[0] : ''; };

/* ---------- Petits outils ---------- */
const nb = n => (+n).toLocaleString('fr-FR', {maximumFractionDigits: 1});
const s = (n, m) => `${nb(n)} ${mot(n, m)}`;
const poids = g => g >= 1000 ? nb(g / 1000) + ' kg' : Math.round(g) + ' g';
const simple = t => String(t || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
const total = t => t.reduce((a, l) => a + (l.grammes || 0), 0);
const fam = l => l.famille || SANS;
/* Regroupe par couleur ou par marque, du plus lourd au plus léger ; sans poids connu, on compte les références. */
const parts = (t, cle) => {
  const o = new Map();
  t.forEach(l => { const k = cle(l); if (!o.has(k)) o.set(k, []); o.get(k).push(l); });
  return [...o].map(([nom, liste]) => ({nom, liste, g: total(liste)})).sort((a, b) => b.g - a.g || b.liste.length - a.liste.length);
};
const pelote = c => `<svg viewBox="0 0 32 32" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 4.6c6.4-.3 11.5 4.6 11.3 11.1-.2 6.2-5.2 10.9-11.4 10.8C9.6 26.4 4.7 21.5 4.8 15.3 5 9.4 9.9 4.9 16 4.6" fill="${c}" transform="translate(1.8 1.6)"/><g stroke="#2e2220" stroke-width="1.7"><path d="M16 4.6c6.4-.3 11.5 4.6 11.3 11.1-.2 6.2-5.2 10.9-11.4 10.8C9.6 26.4 4.7 21.5 4.8 15.3 5 9.4 9.9 4.9 16 4.6z"/><path d="M7.2 10.4c4.6 1.8 9.4 7 11.4 15.6"/><path d="M12 5.4c4 3.2 7.4 9 8.4 14.6"/><path d="M5.4 18.4c5-1.6 12.4-1.4 20.6 1.8"/><path d="M16.4 26.4c2.8 2.4 7 2.6 11 .4"/></g></svg>`;

/* ---------- Photos : une photo du téléphone passe avant celle de Ravelry ---------- */
const urls = new Map();   // id de laine -> adresse blob:
async function chargerPhoto(l) {
  if (!l.aPhoto || urls.has(l.id)) return;
  const ph = (await S.listPhotos(l.id))[0];
  if (ph) urls.set(l.id, URL.createObjectURL(ph.blob));
}
function oublierPhoto(id) { const u = urls.get(id); if (u) { URL.revokeObjectURL(u); urls.delete(id); } }
const image = l => urls.get(l.id) || l.photo || '';
const dessin = (l, src = image(l)) => pelote(uni(l.famille)) + (src ? `<img src="${esc(src)}" alt="" loading="lazy" decoding="async">` : '');
/* Image impossible à ouvrir : la pelote dessinée est déjà dessous. */
document.addEventListener('error', e => { if (e.target.tagName === 'IMG' && e.target.closest('.lphoto,.lvign')) e.target.remove(); }, true);
const vign = (l, src) => `<span class="thumb lvign">${dessin(l, src)}</span>`;
const lignes = l => `<strong>${esc(l.nom)}</strong><span>${esc([l.marque, l.couleur].filter(Boolean).join(' · '))}</span>`;
const quantite = l => [l.pelotes ? s(l.pelotes, 'pelote') : '', l.grammes ? poids(l.grammes) : ''].filter(Boolean).join(' · ');

/* ---------- Ce qu'il y a sur Ravelry ---------- */
const lireCache = () => { if (!R.connecte()) return null; try { return JSON.parse(localStorage.getItem(CACHE)) || null; } catch (e) { return null; } };
const ecrireCache = liste => localStorage.setItem(CACHE, JSON.stringify({t: Date.now(), liste}));
const surRavelry = (l, c) => !!l.ravelry.id && (!c || c.liste.some(x => String(x.id) === String(l.ravelry.id)));
const manquantes = c => { const ici = new Set(laines.map(l => String(l.ravelry.id))); return c ? c.liste.filter(x => !ici.has(String(x.id))) : []; };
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
let laines = [], filtre = '', demande = '';
async function afficher(force) {
  laines = await S.listLaines();
  await Promise.all(laines.map(l => chargerPhoto(l).catch(() => {})));
  resume(); filtres(); stock();
  majRavelry(force);
}
const bande = p => `<span class="bande" aria-hidden="true">${p.map(x => `<i style="flex:${x.g || x.liste.length};background:${teinte(x.nom)}"></i>`).join('')}</span>`;
function resume() {
  const n = laines.length, pel = laines.reduce((a, l) => a + (l.pelotes || 0), 0);
  $('stashVide').hidden = !!n; $('stashStats').hidden = !n;
  if (n) $('stashStats').innerHTML = `<span class="chiffres"><span><b>${poids(total(laines))}</b><small>de laine</small></span><span><b>${n}</b><small>${mot(n, 'référence')}</small></span><span><b>${nb(pel)}</b><small>${mot(pel, 'pelote')}</small></span></span>`;
  $('stashVoir').hidden = !n;
}
function filtres() {
  const coul = parts(laines, fam);
  if (filtre && !coul.some(x => x.nom === filtre)) filtre = '';
  $('lFiltres').hidden = coul.length < 2; $('lRanger').hidden = $('lCherche').hidden = !laines.length;
  $('lFiltres').innerHTML = `<button data-fam="" aria-pressed="${!filtre}">Toutes</button>` + coul.map(x => `<button data-fam="${esc(x.nom)}" aria-pressed="${filtre === x.nom}"><i style="background:${teinte(x.nom)}"></i>${esc(x.nom)}</button>`).join('');
}
function stock() {
  const mots = demande.split(/\s+/).map(simple).filter(Boolean), tri = $('lTri').value, c = lireCache();
  const v = laines.filter(l => (!filtre || fam(l) === filtre) && mots.every(x => simple([l.marque, l.nom, l.couleur, fam(l)].join(' ')).includes(x)));
  $('lCompte').textContent = `${s(v.length, 'laine')} · ${poids(total(v))}`;
  const groupes = tri === 'famille' ? parts(v, fam) : tri === 'marque' ? parts(v, l => l.marque || 'Sans marque')
    : [{nom: '', liste: v.sort(tri === 'poids' ? (a, b) => (b.grammes || 0) - (a.grammes || 0) : (a, b) => b.cree - a.cree)}];
  $('stock').innerHTML = !laines.length ? '' : !v.length ? '<p class="lvide">Aucune laine ne correspond.</p>' : groupes.map(g =>
    (g.nom ? `<h2 class="lgroupe">${esc(g.nom)}<small>${s(g.liste.length, 'laine')} · ${poids(g.g)}</small></h2>` : '') +
    `<ul class="lgrille">${g.liste.map(l => `<li><button data-id="${esc(l.id)}"><span class="lphoto" style="background:${uni(l.famille)}55">${dessin(l)}${surRavelry(l, c) ? '<span class="rpast" role="img" aria-label="Aussi sur Ravelry">R</span>' : ''}</span><strong>${esc(l.nom)}</strong><span class="li">${esc(l.couleur || l.marque || '')}</span><span class="li">${l.grammes ? poids(l.grammes) : quantite(l)}</span>${window.Mouvement.marque}</button></li>`).join('')}</ul>`).join('');
}

/* ---------- Stats ---------- */
function stats() {
  const T = total(laines), n = laines.length, pel = laines.reduce((a, l) => a + (l.pelotes || 0), 0), c = lireCache();
  const coul = parts(laines, fam), marq = parts(laines, l => l.marque || 'Sans marque');
  const part = x => Math.round((T ? x.g / T : x.liste.length / n) * 100) + ' %';
  const maxi = Math.max(...marq.map(x => T ? x.g : x.liste.length));
  const deux = c ? laines.filter(l => surRavelry(l, c)).length : 0;
  feuille(`<h2>Mon stash en chiffres</h2><div class="chiffres"><div><b>${poids(T)}</b><small>de laine</small></div><div><b>${n}</b><small>${mot(n, 'référence')}</small></div><div><b>${nb(pel)}</b><small>${mot(pel, 'pelote')}</small></div></div>
    <h3>Par couleur</h3>${bande(coul)}<ul class="legende">${coul.map(x => `<li><i style="background:${teinte(x.nom)}"></i>${esc(x.nom)}<b>${part(x)}</b></li>`).join('')}</ul>
    <h3>Par marque</h3><ul class="barres">${marq.map(x => `<li><div><span>${esc(x.nom)}</span><b>${T ? poids(x.g) : s(x.liste.length, 'laine')}</b></div><span class="bar"><i style="width:${(T ? x.g : x.liste.length) / maxi * 100}%"></i></span></li>`).join('')}</ul>
    ${c ? `<h3>Avec Ravelry</h3><div class="chiffres"><div><b>${deux}</b><small>aux deux endroits</small></div><div><b>${manquantes(c).length}</b><small>seulement sur Ravelry</small></div><div><b>${n - deux}</b><small>seulement dans ton carnet</small></div></div>` : ''}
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
  feuille(`<button class="lretour" id="lRet">‹ Retour</button><h2>Importer de Ravelry</h2><p>Décoche ce que tu ne veux pas dans ton carnet.</p>${m.length > 1 ? `<label class="igroupe"><h3>Laines <small>${m.length}</small></h3><span>Tout</span><input id="lTout" type="checkbox" aria-label="Tout cocher"></label>` : ''}<ul class="choix">${m.map(x => `<li><label>${vign(x, x.photo)}<span class="ct">${lignes(x)}</span><input type="checkbox" value="${esc(x.id)}" checked aria-label="${esc(x.nom)}"></label></li>`).join('')}</ul><div class="btns ibas"><button id="lOk" class="big primary"></button></div>`);
  $('lRet').onclick = chercher;
  const b = $('lOk'), cases = [...$('dlgBody').querySelectorAll('.choix input')], tout = $('lTout');
  const maj = () => { if (tout) cocherTout(tout, cases); const n = cases.filter(i => i.checked).length; b.disabled = !n; b.textContent = n ? 'Importer ' + s(n, 'laine') : 'Rien à importer'; };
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
const ligneChoix = (attr, i, contenu) => `<li><button data-${attr}="${i}">${contenu}</button></li>`;
function chercher() {
  reprise = chercher; photoNeuf = null;
  neuf = {nom: '', marque: '', couleur: '', famille: '', pelotes: 1, grammes: null, parPelote: null, photo: '', ravelry: {id: null, yarn: null}, couleurs: []};
  const enLigne = R.pret && R.connecte();
  if (!enLigne) return saisir('', true);
  feuille(`<span class="letape">Étape 1 sur 3</span><h2>Quelle laine&nbsp;?</h2><label for="lq">Nom ou marque</label><input id="lq" type="text" value="${esc(cherche.q)}" placeholder="Ex. kid silk" autocomplete="off" autocorrect="off"><p id="lEtat" class="hint" role="status"></p><ul id="lRes" class="choix"></ul><div class="btns"><button id="lMain" class="big">Je ne la trouve pas, je la saisis</button>${boutonImport()}</div>`);
  brancherImport();
  let minuteur, tour = 0;
  const montrerRes = () => { $('lRes').innerHTML = cherche.res.map((y, i) => ligneChoix('y', i, `${vign(y, y.photo)}<span class="ct">${lignes(y)}</span>`)).join(''); };
  montrerRes();
  $('lq').oninput = () => {
    clearTimeout(minuteur); const q = $('lq').value.trim(), t = ++tour; cherche.q = q;
    if (q.length < 2) { cherche.res = []; $('lRes').innerHTML = ''; $('lEtat').textContent = ''; return; }
    minuteur = setTimeout(async () => {
      $('lEtat').textContent = 'Recherche…';
      let r;
      try { r = await R.chercherLaines(q); if (t !== tour || cherche.q !== q) return; cherche.res = r; if (!$('lRes')) return; }
      catch (e) { if (t === tour && $('lEtat')) $('lEtat').textContent = e.code === 'reseau' ? 'Pas de réseau. Tu peux saisir ta laine à la main.' : 'La recherche ne répond pas. Tu peux saisir ta laine à la main.'; return; }
      $('lEtat').textContent = r.length ? '' : 'Aucune laine trouvée.';
      montrerRes();
    }, 350);
  };
  $('lRes').onclick = async e => {
    const b = e.target.closest('[data-y]'); if (!b) return;
    const y = cherche.res[b.dataset.y], ici = neuf;
    Object.assign(ici, {nom: y.nom, marque: y.marque, parPelote: y.grammes || null, photo: y.photo, ravelry: {id: null, yarn: y.id}});
    couleur(true);
    ici.couleurs = await R.couleurs(y.id).catch(() => []);
    if (neuf === ici && $('lCoul')) couleurs();
  };
  $('lMain').onclick = () => saisir($('lq').value.trim());
  setTimeout(() => $('lq') && $('lq').focus(), 50);
  if (cherche.q.length > 1 && !cherche.res.length) $('lq').oninput();
}
function saisir(nom, premiere) {
  reprise = () => saisir($('lNom') ? $('lNom').value : neuf.nom || nom, premiere);
  feuille(`${premiere ? '<span class="letape">Étape 1 sur 3</span>' : '<button class="lretour" id="lRet">‹ Retour</button>'}<h2>Quelle laine&nbsp;?</h2><label for="lNom">Nom</label><input id="lNom" type="text" value="${esc(nom)}" autocomplete="off"><label for="lMarque">Marque, si tu la connais</label><input id="lMarque" type="text" value="${esc(neuf.marque)}" autocomplete="off"><div class="btns"><button id="lOk" class="big primary">Choisir la couleur</button>${premiere ? boutonImport() : ''}</div>`);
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
  $('lCouls').innerHTML = v.map(c => ligneChoix('c', esc(c), `<span class="ct"><strong>${esc(c)}</strong></span>`)).join('');
}
/* Pelotes, poids et photo : même bloc pour l'ajout et la modification. Renvoie une fonction qui donne la nouvelle photo, ou null. */
const champs = (l, blob) => `<label>Nombre de pelotes</label><div class="pelotes"><button type="button" id="lMoins" class="big" aria-label="Une pelote de moins">−</button><b id="lNb" aria-live="polite">${nb(l.pelotes || 0)}</b><button type="button" id="lPlus" class="big" aria-label="Une pelote de plus">+</button></div>
    <label for="lPoids">Poids total en grammes, à corriger si une pelote est entamée</label><input id="lPoids" type="number" inputmode="decimal" min="0" value="${l.grammes || ''}" placeholder="Ex. 150">
    <label class="ajphoto"><span id="lApercu">${blob || image(l) ? `<img src="${blob ? URL.createObjectURL(blob) : esc(image(l))}" alt="">` : '<i class="ico photoico" aria-hidden="true"></i>'}</span><span id="lPhTxt">${blob || image(l) ? 'Changer la photo' : 'Ajouter une photo (facultatif)'}</span><input id="lPh" type="file" accept="image/*"></label>`;
function brancherChamps(l, blob = null, garder = () => {}) {
  const bouge = d => {
    l.pelotes = Math.max(d < 0 ? Math.min(1, l.pelotes || 0) : 1, (l.pelotes || 0) + d); $('lNb').textContent = nb(l.pelotes);
    if (l.parPelote) { l.grammes = Math.round(l.pelotes * l.parPelote); $('lPoids').value = l.grammes; }
  };
  $('lMoins').onclick = () => bouge(-1); $('lPlus').onclick = () => bouge(1);
  $('lPoids').oninput = () => { l.grammes = Math.max(0, parseFloat($('lPoids').value.replace(',', '.')) || 0) || null; };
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
  feuille(`${enTete(3)}<div class="choisi">${vign(neuf, neuf.photo)}<span class="ct">${lignes(neuf)}</span></div>${champs(neuf, photoNeuf)}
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
  const infos = [['Poids', l.grammes ? poids(l.grammes) : ''], ['Pelotes', l.pelotes ? s(l.pelotes, 'pelote') : ''], ['Couleur', l.famille], ['Bain', l.bain], ['Notes', l.notes], ['Ravelry', sur ? 'Aussi dans ton stash' : 'Dans ton carnet seulement']].filter(x => x[1]);
  feuille(`<div class="choisi">${vign(l)}<span class="ct">${lignes(l)}</span></div><dl class="fichel">${infos.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
    <div class="btns"><button id="lModif" class="big primary">Modifier</button>${!sur && l.ravelry.yarn && R.pret && R.connecte() ? '<button id="lEnvoi" class="big">Ajouter aussi sur Ravelry</button>' : ''}${sur && !l.ravelry.photo && (l.aPhoto || l.ravelry.photo === false && l.photo) && R.pret && R.connecte() ? '<button id="lEnvPh" class="big">Envoyer la photo sur Ravelry</button>' : ''}<button id="lSuppr" class="link">Supprimer</button></div>`);
  $('lModif').onclick = () => modifier(l);
  $('lSuppr').onclick = () => supprimer(l);
  if ($('lEnvoi')) $('lEnvoi').onclick = () => envoyer(l);
  if ($('lEnvPh')) $('lEnvPh').onclick = () => envoyerPhotoSeule(l);
}
function modifier(l) {
  const m = structuredClone(l);
  feuille(`<button class="lretour" id="lRet">‹ Retour</button><h2>Modifier</h2><label for="lNom">Nom</label><input id="lNom" type="text" value="${esc(m.nom)}" autocomplete="off"><label for="lMarque">Marque</label><input id="lMarque" type="text" value="${esc(m.marque)}" autocomplete="off"><label for="lCoul">Nom ou numéro de la couleur</label><input id="lCoul" type="text" value="${esc(m.couleur)}" autocomplete="off"><label>Couleur la plus proche</label>${pastilles(m.famille)}${champs(m)}
    ${l.ravelry.id ? '<p class="hint" style="margin-bottom:14px">Tes changements restent dans ton carnet, la fiche Ravelry ne bouge pas.</p>' : ''}<div class="btns"><button id="lOk" class="big primary">Enregistrer</button></div>`);
  brancher(f => { m.famille = f; });
  const photo = brancherChamps(m);
  $('lRet').onclick = () => fiche(l);
  $('lOk').onclick = async () => {
    m.nom = $('lNom').value.trim(); if (!m.nom) { $('lNom').focus(); return toast('Donne un nom à cette laine'); }
    m.marque = $('lMarque').value.trim(); m.couleur = $('lCoul').value.trim();
    await garderPhoto(m, photo()); if (photo() && m.ravelry.id) m.ravelry.photo = false; await S.saveLaine(m); fermerFeuille(); await afficher(); toast('Laine enregistrée', true);
  };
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

/* ---------- Boutons de la page ---------- */
$('stashVoir').onclick = () => { stats(); window.Mouvement.deployer($('dlg'), $('stashVoir')); };
$('lAjouter').onclick = () => { (reprise || chercher)(); window.Mouvement.deployer($('dlg'), $('lAjouter')); };
$('lCherche').oninput = e => { demande = e.target.value; stock(); };
$('lTri').onchange = stock;
$('lFiltres').onclick = e => { const b = e.target.closest('[data-fam]'); if (!b) return; filtre = b.dataset.fam; $('lFiltres').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); stock(); window.Mouvement.arrive($('stock'), 0, 6, 220); };
$('stock').onclick = e => { const b = e.target.closest('[data-id]'); if (b) fiche(laines.find(l => l.id === b.dataset.id)); };

return {afficher, oublierRavelry: () => localStorage.removeItem(CACHE)};
};
