/*
 * Connexion à Ravelry (window.Ravelry), utilisable par n'importe qui.
 *
 * OAuth 2.1 avec PKCE :
 *  1. le téléphone envoie la personne sur auth.ravelry.com pour qu'elle autorise l'appli ;
 *  2. Ravelry revient sur l'appli avec un code ;
 *  3. le petit serveur (Cloudflare Worker, dossier worker/) échange ce code contre des jetons,
 *     car l'échange demande le secret client, qui ne doit pas être dans ce dépôt public ;
 *  4. ensuite le téléphone parle directement à api.ravelry.com avec son jeton.
 * Les jetons de chaque personne restent dans son navigateur (localStorage "tricot-ravelry"),
 * jamais dans les sauvegardes JSON.
 * Doc : https://www.ravelry.com/api
 */
(() => {
'use strict';
/* Adresse du Worker Cloudflare (pas secrète). */
const WORKER = 'https://tricot-ravelry.manguincamille.workers.dev';
const API = 'https://api.ravelry.com';
const AUTH = 'https://auth.ravelry.com/oauth2/auth';
const KEY = 'tricot-ravelry', ATTENTE = 'tricot-ravelry-attente', FIN = 'tricot-ravelry-fin';

const lire = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { return null; } };
const ecrire = v => localStorage.setItem(KEY, JSON.stringify(v));
const retour = () => location.origin + location.pathname;   // https://ellenknits.github.io/tricot/
const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const hasard = n => b64url(crypto.getRandomValues(new Uint8Array(n)));
const erreur = (msg, code) => Object.assign(new Error(msg), {code});

async function worker(path, corps) {
  let r;
  try { r = await fetch(WORKER + path, {method: corps ? 'POST' : 'GET', headers: corps ? {'Content-Type': 'application/json'} : {}, body: corps ? JSON.stringify(corps) : undefined}); }
  catch (e) { throw erreur('Pas de réseau', 'reseau'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw erreur(j.error === 'invalid_grant' ? 'Connexion expirée' : 'Le serveur de connexion a refusé', j.error === 'invalid_grant' ? 'cle' : 'http');
  return j;
}
function garder(t, user) {
  const v = Object.assign(lire() || {}, {acces: t.access_token, expire: Date.now() + (t.expires_in || 3600) * 1000 - 60000});
  if (t.refresh_token) v.renouv = t.refresh_token;
  if (user) v.user = user;
  ecrire(v); return v;
}
/* La connexion est perdue pour de bon : on garde la date et la raison pour l'expliquer dans le profil. */
function perdre(raison) {
  localStorage.setItem(FIN, JSON.stringify({t: Date.now(), raison}));
  localStorage.removeItem(KEY);
  return erreur('Reconnecte-toi à Ravelry', 'cle');
}
/*
 * Un jeton de renouvellement ne sert qu'une fois : s'il est envoyé deux fois, Ravelry peut couper toute la connexion.
 * Un seul renouvellement à la fois, donc : « enCours » pour les appels simultanés de cette page,
 * navigator.locks pour les autres onglets.
 */
let enCours = null;
function renouveler() {
  if (!enCours) enCours = (navigator.locks ? navigator.locks.request(KEY, echanger) : echanger()).finally(() => { enCours = null; });
  return enCours;
}
async function echanger() {
  const v = lire();   // relu ici : un autre onglet a pu renouveler pendant l'attente
  if (!v) throw erreur('Pas connecté·e à Ravelry', 'cle');
  if (v.acces && Date.now() < v.expire) return v.acces;
  if (!v.renouv) throw perdre('sans-renouvellement');
  let t;
  try { t = await worker('/refresh', {refresh_token: v.renouv}); }
  catch (e) { throw e.code === 'cle' ? perdre('refus') : e; }   // réseau ou serveur en panne : on reste connecté·e
  if (!lire()) throw erreur('Pas connecté·e à Ravelry', 'cle');   // déconnexion demandée entre-temps
  return garder(t).acces;
}
async function jeton() {
  const v = lire();
  if (!v) throw erreur('Pas connecté·e à Ravelry', 'cle');
  return v.acces && Date.now() < v.expire ? v.acces : renouveler();
}
/* corps : objet envoyé en JSON, ou URLSearchParams (formulaire). */
async function appel(path, encore = true, corps, methode = corps ? 'POST' : 'GET') {
  const t = await jeton();
  let r;
  try { r = await fetch(API + path, {method: methode, cache: 'no-store', headers: {Authorization: 'Bearer ' + t, ...(corps && !(corps instanceof URLSearchParams) ? {'Content-Type': 'application/json'} : {})}, body: !corps ? undefined : corps instanceof URLSearchParams ? corps : JSON.stringify(corps)}); }
  catch (e) { throw erreur(navigator.onLine === false ? 'Pas de réseau' : 'Ravelry ne répond pas', 'reseau'); }
  if (r.status === 401 && encore) { const v = lire(); if (v && v.acces === t) { v.expire = 0; ecrire(v); } return appel(path, false, corps, methode); }
  if (r.status === 401) throw erreur('Reconnecte-toi à Ravelry', 'cle');
  if (!r.ok) throw Object.assign(erreur('Erreur Ravelry ' + r.status, 'http'), {statut: r.status});
  return methode === 'GET' ? r.json() : r.json().catch(() => ({}));   // une écriture peut répondre sans contenu
}

/* « 2026/10/01 » chez Ravelry, « 2026-10-01 » ici. */
const dateIci = d => { const m = String(d || '').match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/); return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : ''; };
const dateLa = d => (/^\d{4}-\d\d$/.test(d) ? d + '-01' : String(d || '')).replace(/-/g, '/');
/* Jour inconnu chez Ravelry (« …_day_set » à false) : on garde le mois, sans inventer de jour. */
const dateConnue = (d, jour) => jour === false ? dateIci(d).slice(0, 7) : dateIci(d);
/* La laine d'un projet, avec les noms du carnet (laine-projet.js). */
function lainesProjet(packs) {
  const chiffre = v => +v > 0 ? Math.round(v * 100) / 100 : null;
  return window.LaineProjet.ecrire(packs.map(k => {
    const once = 28.349523, parPelote = chiffre(k.grams_per_skein) || chiffre(k.ounces_per_skein * once);
    /* Le poids, sinon ce qui permet de le calculer : les onces, les pelotes, ou le métrage. null : Ravelry n'a pas de quantité. */
    const part = (total, une) => +total > 0 && +une > 0 ? total / une : 0;
    const pelotes = +k.skeins || part(k.total_meters, k.meters_per_skein) || part(k.total_yards, k.yards_per_skein), grammes = chiffre(k.total_grams) || chiffre(k.total_ounces * once) || (parPelote && chiffre(pelotes * parPelote));
    return {pack: k.id, stash: k.stash_id, nom: k.yarn_name || k.personal_name || (k.yarn && k.yarn.name) || 'Laine', couleur: k.colorway || k.colorway_name || '',
      pelotes: grammes && parPelote ? chiffre(grammes / parPelote) : chiffre(pelotes), grammes, parPelote};
  }));
}
/* Mètres par gramme de chaque laine du projet, quand Ravelry les connaît. */
const metrages = packs => Object.fromEntries(packs.map(k => [k.id, (+k.meters_per_skein || k.yards_per_skein * .9144) / (+k.grams_per_skein || k.ounces_per_skein * 28.349523)]).filter(x => x[1] > 0 && x[1] < Infinity));
/* Transforme un projet Ravelry (full) en infos utiles à l'appli. */
function infos(rp, user) {
  const laines = (rp.packs || []).map(k => {
    const nom = k.yarn_name || k.personal_name || (k.yarn && k.yarn.name) || '';
    const det = [k.colorway, k.skeins ? k.skeins + ' pelote' + (+k.skeins >= 2 ? 's' : '') : ''].filter(Boolean).join(', ');
    return nom ? nom + (det ? ' (' + det + ')' : '') : '';
  }).filter(Boolean);
  const aig = (rp.needle_sizes || []).map(n => n.metric ? String(n.metric).replace('.', ',') + ' mm' : (n.pretty_metric || n.name || '')).filter(Boolean);
  const photo = (rp.photos && rp.photos[0]) || rp.first_photo || null;
  return {
    id: rp.id, nom: rp.name || '', user, permalink: rp.permalink || '',
    url: `https://www.ravelry.com/projects/${encodeURIComponent(user)}/${encodeURIComponent(rp.permalink || rp.id)}`,
    modele: rp.pattern_name || rp.personal_source_name || '',
    laines, laine: lainesProjet(rp.packs || []), metrages: metrages(rp.packs || []), patron: window.Store.patronTexte({id: rp.pattern_id, nom: (rp.pattern_name || rp.personal_source_name || '').trim()}), aiguilles: window.Store.aiguilles(aig), taille: (rp.size || '').trim(), statutNom: rp.status_name || '', statut: window.Store.statutDe(rp.status_name),
    av: rp.progress == null || rp.progress === '' ? null : +rp.progress, debut: dateConnue(rp.started, rp.started_day_set), fin: dateConnue(rp.completed, rp.completed_day_set),
    desc: (rp.notes || '').replace(/\r\n?/g, '\n').trim(),
    photo: photo ? (photo.medium2_url || photo.medium_url || photo.small2_url || '') : '',
    maj: Date.now(),
  };
}

/* Numéros des statuts chez Ravelry. Leur liste fait foi ; sans réponse, ceux qu'on connaît. */
let statuts = null;
async function numeroStatut(k) {
  if (!statuts) {
    const l = await appel('/projects/project_statuses.json', true, null, 'POST').then(r => r.project_statuses, () => null);
    statuts = {encours: 1, fini: 2, pause: 3, detricote: 4};
    (Array.isArray(l) ? l : []).forEach(x => { const s = window.Store.statutDe(x.name); if (x.id && (s !== 'encours' || /progress/i.test(x.name || ''))) statuts[s] = x.id; });
  }
  return statuts[k];
}
/* Les tailles d'aiguilles que Ravelry connaît : [{id, mm}]. Elles ne changent pas, on ne les demande qu'une fois. */
let tailles = null;
async function taillesAiguilles() {
  if (!tailles) tailles = ((await appel('/needles/sizes.json?craft=knitting')).needle_sizes || []).filter(x => +x.metric).map(x => ({id: x.id, mm: +x.metric}));
  return tailles;
}
/* Les informations du carnet, avec les noms de Ravelry. */
async function versRavelry(v) {
  const c = {};
  if ('nom' in v) c.name = v.nom;
  if ('statut' in v) c.project_status_id = await numeroStatut(v.statut);
  if ('av' in v) c.progress = v.av == null ? '' : v.av;
  if ('debut' in v) c.started = dateLa(v.debut);
  if ('fin' in v) c.completed = dateLa(v.fin);
  if ('desc' in v) c.notes = v.desc;
  if ('taille' in v) c.size = v.taille;
  if ('patron' in v) { const i = v.patron.indexOf('|'), id = +v.patron.slice(0, Math.max(0, i)); c.pattern_id = id || null; if (!id) c.personal_pattern_name = v.patron.slice(i + 1); }
  if ('aiguilles' in v) {
    const t = v.aiguilles.split(', ').filter(Boolean), l = t.length ? await taillesAiguilles() : [], ids = t.map(x => (l.find(y => y.mm === parseFloat(x.replace(',', '.'))) || {}).id);
    if (ids.every(Boolean)) c.needle_sizes = ids;   // une taille inconnue de Ravelry : on n'envoie rien plutôt qu'une liste incomplète
  }
  return c;
}
/* Ce que Ravelry n'a pas gardé, après relecture. */
const pasGarde = (v, r) => Object.keys(v).filter(k => k === 'laine' ? !window.LaineProjet.conforme(v.laine, r.laine)
  : k === 'patron' && /^\d/.test(v.patron) ? v.patron.split('|')[0] !== r.patron.split('|')[0]   // le nom, c'est Ravelry qui le connaît
  : (k === 'debut' || k === 'fin') && v[k].length === 7 ? !r[k].startsWith(v[k]) : (v[k] == null ? '' : typeof v[k] === 'string' ? v[k].trim() : v[k]) !== (r[k] == null ? '' : r[k]));

/* ---------- La laine d'un projet : des « packs » ----------
 * Un pack relié à une fiche du stash reprend tout d'elle ; on ne dit que le poids utilisé. Rien n'est cru sur parole : chaque pack est relu.
 * Un refus n'arrête pas les autres laines : ce qui manque se voit à la relecture du projet (pasGarde). */
const refusPack = e => { if (![400, 403, 404, 415, 422].includes(e.statut)) throw e; return null; };
const lirePack = id => appel(`/packs/${id}.json`).then(r => r.pack || null, refusPack);
/* Les façons de dire une quantité à Ravelry, de la meilleure à la moins bonne. Pour une laine du stash, le poids se donne dans l'unité de sa fiche. */
async function quantitesPack(x) {
  if (!x.grammes && !x.pelotes) return [{total_weight: null, skeins: null}, {total_weight: '', skeins: ''}];
  const enPelotes = x.pelotes ? [{skeins: String(x.pelotes)}] : [];
  if (!x.grammes) return enPelotes;
  if (!x.stash) return [{total_weight: String(x.grammes), weight_units: 'grams'}, ...enPelotes];
  const r = await appel(`/people/${encodeURIComponent(lire().user)}/stash/${x.stash}.json`).catch(refusPack);
  if (!r) return [];
  const k = ((r.stash || {}).packs || []).find(y => y.primary_pack_id == null) || {};
  return [{total_weight: String(k.prefer_metric_weight === false ? Math.round(x.grammes / 28.349523 * 100) / 100 : x.grammes)}];
}
async function ecrireLaines(projet, voulu, la) {
  const L = window.LaineProjet, D = L.lire(la), V = L.reconnaitre(L.lire(voulu), D);
  const envoyer = (chemin, corps, methode) => appel(chemin, true, corps, methode).catch(refusPack);
  const enFormulaire = corps => new URLSearchParams({data: JSON.stringify(corps)});
  const bon = (k, x) => !!k && L.meme(x, L.lire(lainesProjet([k]))[0]);
  for (const x of V) {
    const y = D.find(d => d.pack === x.pack);
    if (y ? L.meme(x, y) : !x.stash) continue;
    const q = await quantitesPack(x);
    if (!q.length) continue;
    let id = y && y.pack;
    if (!id) {
      const r = await envoyer('/packs/create.json', {project_id: +projet, stash_id: +x.stash, ...(q[0].total_weight || q[0].skeins ? q[0] : {})}, 'POST');
      id = r && r.pack && r.pack.id;
      if (!id) continue;
      /* Créé, mais pas dans ce projet : on n'en laisse pas traîner un dans le stash. */
      const k = await lirePack(id);
      if (k && String(k.project_id) !== String(projet)) { if (k.primary_pack_id != null) await envoyer(`/packs/${id}.json`, null, 'DELETE'); continue; }
      if (bon(k, x)) continue;
    }
    for (const corps of [...q, enFormulaire(q[0])]) {
      await envoyer(`/packs/${id}.json`, corps, 'PUT');
      if (bon(await lirePack(id), x)) break;
    }
  }
  for (const d of D) if (!V.some(x => x.pack === d.pack)) {
    const k = await lirePack(d.pack);
    /* Jamais le pack principal d'une fiche : ce serait toucher au stash, pas au projet. */
    if (k && String(k.project_id) === String(projet) && (k.stash_id == null || k.primary_pack_id != null)) await envoyer(`/packs/${d.pack}.json`, null, 'DELETE');
  }
}

/* Ajoute une photo à une fiche du stash. blob : photo du téléphone, envoyée en trois temps (jeton, fichier, rattachement).
 * Sans blob, on donne à Ravelry l'adresse d'une image. L'erreur porte un code (P1 à P4 = étape, puis réponse) pour savoir où ça coince. */
async function envoyerPhoto(chemin, blob, adresse) {
  let etape = 1;
  try {
    let source = {source_url: adresse};
    if (blob) {
      const {upload_token} = await appel('/upload/request_token.json', true, null, 'POST');
      etape = 2;
      /* Copie en mémoire : Safari peut envoyer un fichier vide quand la photo vient directement de la base du téléphone. */
      const copie = new Blob([await new Response(blob).arrayBuffer()], {type: blob.type || 'image/jpeg'});
      if (!copie.size) throw Object.assign(erreur('Photo vide', 'http'), {statut: 'vide'});
      const f = new FormData(); f.append('upload_token', upload_token); f.append('file0', copie, 'laine.' + (/png|heic|heif/.exec(copie.type) || ['jpg'])[0]);
      /* Sans l'en-tête Authorization : Ravelry le refuse à cet endroit (CORS). */
      const x = await fetch(API + '/upload/image.json', {method: 'POST', body: f}), r = await x.json();
      const id = ([].concat(r.uploads || []).find(y => y.file0) || {file0: {}}).file0.image_id;
      if (!id) throw Object.assign(erreur('Photo refusée', 'http'), {statut: String(r.error || x.status).slice(0, 40)});
      source = {image_id: id};
    }
    etape = 3;
    /* Ici Ravelry attend un formulaire, pas du JSON. */
    const {status_token} = await appel(chemin, true, new URLSearchParams(source));
    etape = 4;
    for (let i = 0; status_token && i < 6; i++) {   // Ravelry prépare la photo en quelques secondes
      await new Promise(ok => setTimeout(ok, 1500));
      const s = await appel('/photos/status.json?status_token=' + encodeURIComponent(status_token)).catch(() => ({}));
      if (s.failed) throw erreur('Photo refusée', 'http');
      if (s.complete) return;
    }
  } catch (e) { throw Object.assign(e, {photo: `P${etape}${e.statut ? '-' + e.statut : e.code ? '-' + e.code : ''}`}); }
}
const petite = p => p ? (p.small2_url || p.small_url || p.medium_url || p.square_url || '') : '';
/* La marque n'est pas au même endroit dans une fiche courte et dans une fiche complète. */
const marqueDe = y => (y && (y.yarn_company_name || (y.yarn_company || {}).name)) || '';
/* Ce qu'une fiche du stash dit de la laine (liste ou fiche complète). */
function laineRav(x) {
  const y = x.yarn || {}, k = (x.packs || [])[0] || {};
  return {nom: y.name || x.name || 'Laine', marque: marqueDe(y), couleur: x.colorway_name || k.colorway_name || k.colorway || '',
    famille: x.color_family_name || k.color_family_name || '', photo: petite((x.photos && x.photos[0]) || x.first_photo || y.first_photo || (y.photos && y.photos[0]))};
}

/* Un patron, avec les noms du carnet. p : la version courte (recherche, favoris) ; d : la fiche complète, si on l'a. */
function patronRav(p, d = {}) {
  const m = v => +v > 0 ? v * .9144 : 0, dix = v => d.gauge_divisor > 0 && +v > 0 ? Math.round(v / d.gauge_divisor / .254) : 0, a = m(d.yardage), b = m(d.yardage_max), belles = [...new Set([p.first_photo, ...(d.photos || [])].filter(Boolean).map(x => x.medium2_url || x.medium_url || petite(x)).filter(Boolean))].slice(0, 3);
  const technique = String((d.craft || {}).permalink || (d.craft || {}).name || d.craft_name || ({1: 'crochet', 2: 'knitting'})[d.craft_id] || '').toLowerCase().replace(/ /g, '-'), outil = technique === 'crochet' ? 'crochet' : 'knitting';
  const types = []; (d.pattern_categories || []).forEach(c => { for (let n = 0; c && n < 8; c = c.parent, n++) if (c.permalink) types.push(c.permalink); });   // « beanie-toque », puis « hat » dont il fait partie
  return {id: p.id, nom: p.name || '', de: (p.pattern_author || p.designer || d.pattern_author || {}).name || '', photo: belles[0] || '', photos: belles,   // la première, puis celles à faire glisser dans la fiche
    min: a && b ? Math.min(a, b) : a || b, max: a && b ? Math.max(a, b) : 0, epaisseur: (d.yarn_weight || {}).name || '', types, technique,
    aiguilles: [...new Set((d.pattern_needle_sizes || []).filter(x => +x.metric && x[outil] !== false).map(x => +x.metric))].sort((x, y) => x - y),
    mailles: dix(d.gauge), rangs: dix(d.row_gauge),   // pour 10 cm ; Ravelry compte sur gauge_divisor inches
    tailles: (d.sizes_available || '').trim(), langues: (d.languages || []).map(x => ({code: x.code, nom: x.name || ''})),
    conseillees: [...new Set((d.packs || []).map(x => (x.yarn_name || (x.yarn || {}).name || '').trim()).filter(Boolean))],
    gratuit: d.free === true, prix: d.free === true ? 0 : parseFloat(d.price) || 0, monnaie: d.currency || '', tricote: +d.projects_count || 0,
    auteur: (p.pattern_author || p.designer || d.pattern_author || {}).permalink || '', attributs: (d.pattern_attributes || []).map(x => x.permalink).filter(Boolean), note: +d.rating_average || 0, avis: +d.rating_count || 0,   // pour gouts.js
    url: 'https://www.ravelry.com/patterns/library/' + encodeURIComponent(p.permalink || d.permalink || p.id)};
}
/* Toutes les pages d'une liste. */
async function tout(chemin, nom) {
  const L = [];
  for (let p = 1, fin = 1; p <= fin && p <= 30; p++) {
    const r = await appel(`${chemin}&page_size=100&page=${p}`);
    if (!Array.isArray(r[nom])) throw erreur('Réponse de Ravelry inattendue', 'http');
    L.push(...r[nom]); fin = (r.paginator && (r.paginator.last_page || r.paginator.page_count)) || 1;
  }
  return L;
}
/* Un refus de Ravelry sur un complément : on fait sans. Sans réseau ou sans connexion, on s'arrête. */
const facultatif = e => { if (e.code !== 'http') throw e; return null; };
/* Le patron que désigne un élément d'un groupe. La documentation n'est pas publique : l'élément peut citer le favori ou le patron, par son numéro ou en entier. */
function contenu(x, parFavori, parPatron) {
  const dans = x.favorited || x.item || x.pattern || {}, type = String(x.item_type || x.type || '');
  return parFavori.get(x.bookmark_id || x.favorite_id || (x.bookmark || x.favorite || {}).id) || (/bookmark|favorite/i.test(type) && parFavori.get(x.item_id))
    || (!type || /pattern/i.test(type) ? parPatron.get(x.pattern_id || dans.id) || parPatron.get(x.item_id || x.favorited_id) : null) || parFavori.get(x.id) || null;
}
/* Les étiquettes d'un favori, en liste. Dans un texte, Ravelry les sépare par des espaces. */
const motsDe = x => { const t = x.tag_names || x.tag_list || []; return (Array.isArray(t) ? t : /,/.test(t) ? String(t).split(',') : String(t).match(/"[^"]+"|\S+/g) || []).map(n => String(n && n.name || n).replace(/"/g, '').trim()).filter(Boolean); };
/* Une demande que Ravelry n'accepte pas : on relit pour savoir ce qui est passé. Certains refus arrivent sans les en-têtes CORS : le navigateur les prend pour une panne de réseau. */
const refusEcriture = e => { if (![400, 404, 415, 422, 500].includes(e.statut) && !(e.code === 'reseau' && navigator.onLine !== false)) throw e; return null; };
/* Un projet ou une laine rangés dans un groupe : normal qu'on ne les montre pas. */
const contenuAutre = x => { const t = String(x.item_type || x.type || ''); return !!t && !/pattern|bookmark|favorite/i.test(t); };

window.Ravelry = {
  pret: !WORKER.includes('REMPLACER'),
  connecte: () => !!lire(),
  pseudo: () => (lire() || {}).user || '',

  /* Étape 1 : part sur Ravelry pour autoriser l'appli. */
  async connecter() {
    const {client_id} = await worker('/config');
    const verif = hasard(48), etat = hasard(16);
    const defi = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verif)));
    localStorage.setItem(ATTENTE, JSON.stringify({verif, etat, t: Date.now()}));
    location.href = AUTH + '?' + new URLSearchParams({response_type: 'code', client_id, redirect_uri: retour(),
      scope: 'offline_access', state: etat, code_challenge: defi, code_challenge_method: 'S256'});
  },
  /* Étape 2 : au retour de Ravelry (?code=…&state=…). Renvoie le pseudo, ou null s'il n'y a rien à faire. */
  async finirConnexion() {
    const q = new URLSearchParams(location.search);
    if (!q.has('code') && !q.has('error')) return null;
    history.replaceState(null, '', retour());
    let att = null; try { att = JSON.parse(localStorage.getItem(ATTENTE)); } catch (e) {}
    localStorage.removeItem(ATTENTE);
    if (q.has('error')) throw erreur('Connexion annulée', 'annule');
    if (!att || att.etat !== q.get('state')) throw erreur('Connexion à refaire (lien expiré)', 'etat');
    const t = await worker('/token', {code: q.get('code'), code_verifier: att.verif, redirect_uri: retour()});
    garder(t);
    const me = await appel('/current_user.json');
    ecrire(Object.assign(lire() || {}, {user: me.user.username}));
    localStorage.removeItem(FIN);
    return me.user.username;
  },
  oublier: () => { localStorage.removeItem(KEY); localStorage.removeItem(FIN); },
  /* Dernière connexion perdue sans le vouloir : {t, raison}, ou null. */
  perdue: () => { try { return JSON.parse(localStorage.getItem(FIN)) || null; } catch (e) { return null; } },
  /* À l'ouverture : renouvelle la connexion si besoin, pour qu'elle ne s'éteigne pas faute d'utilisation. */
  async entretenir() { if (lire() && navigator.onLine !== false) await jeton().catch(() => {}); },

  /* Mes projets (petit format), les plus récents d'abord. */
  async projets() {
    const r = await appel(`/projects/${encodeURIComponent(lire().user)}/list.json`);
    return (r.projects || []).sort((a, b) => String(b.updated_at || b.created_at).localeCompare(String(a.updated_at || a.created_at)));
  },
  /* Un projet complet, déjà transformé pour l'appli. */
  async projet(id) {
    const u = lire().user;
    const r = await appel(`/projects/${encodeURIComponent(u)}/${encodeURIComponent(id)}.json`);
    return infos(r.project, u);
  },
  /* Modifie seulement les informations données : {nom, statut, av, debut, fin, desc, laine, patron, taille, aiguilles}. Relit la fiche pour vérifier.
   * Renvoie {projet, manque} : manque liste ce que Ravelry n'a pas enregistré. */
  async modifierProjet(id, v) {
    const u = lire().user, chemin = `/projects/${encodeURIComponent(u)}/${encodeURIComponent(id)}.json`;
    const relire = async () => infos((await appel(chemin)).project, u), refus = e => { if (![400, 415, 422].includes(e.statut)) throw e; };
    const {laine, ...champs} = v;
    if (Object.keys(champs).length) await appel(chemin, true, await versRavelry(champs)).catch(refus);
    if (laine != null) await ecrireLaines(id, laine, (await relire()).laine);
    let projet = await relire(), manque = pasGarde(v, projet);
    const reste = manque.filter(k => k !== 'laine');
    if (reste.length) {   // l'autre forme prévue par la documentation, pour ce qui n'est pas passé
      await appel(chemin, true, new URLSearchParams({data: JSON.stringify(await versRavelry(Object.fromEntries(reste.map(k => [k, v[k]]))))})).catch(refus);
      projet = await relire(); manque = pasGarde(v, projet);
    }
    return {projet, manque};
  },
  /* Notes privées d'un projet, lisibles par la seule personne qui le possède. calcul(texte actuel) rend le nouveau texte, ou null pour ne rien changer.
   * Rien n'est écrit si Ravelry ne montre pas les notes déjà là : on risquerait de les effacer. Rend 'ok', 'rien', 'illisible' ou 'refus'. */
  async notesPrivees(id, calcul) {
    const chemin = `/projects/${encodeURIComponent(lire().user)}/${encodeURIComponent(id)}.json`, propre = t => String(t || '').replace(/\r\n?/g, '\n').trim();
    const relire = async () => (await appel(chemin)).project, refus = e => { if (![400, 415, 422].includes(e.statut)) throw e; };
    const avant = await relire();
    if (!('private_notes' in avant)) return 'illisible';
    const voulu = calcul(propre(avant.private_notes));
    if (voulu == null || propre(voulu) === propre(avant.private_notes)) return 'rien';
    const corps = {private_notes: voulu};
    for (const c of [corps, new URLSearchParams({data: JSON.stringify(corps)})]) {
      await appel(chemin, true, c).catch(refus);
      const p = await relire();
      /* La description, elle, est publique : si elle a bougé, on la remet comme avant et on s'arrête. */
      if (propre(p.notes) !== propre(avant.notes)) { await appel(chemin, true, {notes: avant.notes || ''}).catch(refus); return 'refus'; }
      if (propre(p.private_notes) === propre(voulu)) return 'ok';
    }
    return 'refus';
  },
  /* Crée un projet de tricot (craft_id 2). Le reste est complété s'il en manque. */
  async creerProjet(v) {
    const r = await appel(`/projects/${encodeURIComponent(lire().user)}/create.json`, true, {craft_id: 2, ...await versRavelry(v)});
    const id = r.project && r.project.id;
    if (!id) throw erreur('Réponse de Ravelry inattendue', 'http');
    /* Le projet existe : à partir d'ici, un raté ne fait pas échouer la création. */
    try { const projet = await this.projet(id), manque = pasGarde(v, projet); return manque.length ? await this.modifierProjet(id, Object.fromEntries(manque.map(k => [k, v[k]]))) : {projet, manque}; }
    catch (e) { return {projet: infos(r.project, lire().user), manque: []}; }
  },
  /* Définitif : Ravelry ne garde rien. À n'appeler qu'après l'accord explicite demandé par lien.js. Déjà supprimé là-bas : rien à faire. */
  async supprimerProjet(id) {
    if (!/^\d+$/.test(String(id))) throw erreur('Projet inconnu', 'http');
    await appel(`/projects/${encodeURIComponent(lire().user)}/${id}.json`, true, null, 'DELETE').catch(e => { if (e.statut !== 404) throw e; });
  },
  async photoProjet(id, blob) { await envoyerPhoto(`/projects/${encodeURIComponent(lire().user)}/${encodeURIComponent(id)}/create_photo.json`, blob); },
  /* Mon compte : pseudo, photo, nom, nombre de projets et d'amis (chaque morceau est facultatif). */
  async profil() {
    const u = lire().user;
    const [moi, perso, projets, amis] = await Promise.all([
      appel('/current_user.json'),
      appel(`/people/${encodeURIComponent(u)}.json`).catch(() => null),
      appel(`/projects/${encodeURIComponent(u)}/list.json`).catch(() => null),
      appel(`/people/${encodeURIComponent(u)}/friends/list.json`).catch(() => null),
    ]);
    const m = Object.assign({}, perso && perso.user, moi.user);
    const nbAmis = amis ? (Array.isArray(amis.friendships) ? amis.friendships.length : Array.isArray(amis.friends) ? amis.friends.length : null) : null;
    return {
      user: m.username || u,
      photo: m.large_photo_url || m.photo_url || m.small_photo_url || '',
      nom: m.first_name || '',
      lieu: m.location || '',
      projets: projets && Array.isArray(projets.projects) ? (projets.paginator && projets.paginator.results) || projets.projects.length : null,
      amis: nbAmis,
    };
  },
  /* ---------- Stash ---------- */
  /* Les laines encore en stock (les fiches « utilisée », « vendue »… sont laissées de côté), en petit format. */
  async stash() {
    const u = encodeURIComponent(lire().user), tout = [];
    for (let p = 1, fin = 1; p <= fin && p <= 30; p++) {
      const r = await appel(`/people/${u}/stash/list.json?page_size=100&page=${p}`);
      tout.push(...(r.stash || [])); fin = (r.paginator && (r.paginator.last_page || r.paginator.page_count)) || 1;
    }
    return tout.filter(x => !x.stash_status || !x.stash_status.id || x.stash_status.id === 1).map(x => ({id: x.id, ...laineRav(x)}));
  },
  /* Une fiche complète, avec les pelotes et le poids. */
  async laine(id) {
    const r = await appel(`/people/${encodeURIComponent(lire().user)}/stash/${encodeURIComponent(id)}.json`), x = r.stash;
    const packs = (x.packs || []).filter(k => k.primary_pack_id == null), y = x.yarn || {};
    const somme = f => packs.reduce((a, k) => a + (+f(k) || 0), 0);
    const pelotes = somme(k => k.skeins), parPelote = +(packs[0] || {}).grams_per_skein || +y.grams || null;
    return {...laineRav(x), pelotes: pelotes || null, parPelote, grammes: Math.round(somme(k => +k.total_grams || (+k.skeins || 0) * (+k.grams_per_skein || +y.grams || 0))) || null,
      metrage: +(packs[0] || {}).meters_per_skein || (packs[0] || {}).yards_per_skein * .9144 || y.yardage * .9144 || 0,
      bain: x.dye_lot || (packs[0] || {}).dye_lot || '', notes: (x.notes || '').trim(), ravelry: {id: x.id, yarn: y.id || null}};
  },
  taillesAiguilles,
  async chercherModeles(q) {
    const r = await appel('/patterns/search.json?' + new URLSearchParams({query: q, page_size: 20}));
    return (r.patterns || []).map(y => ({id: y.id, nom: y.name || '', marque: (y.designer || y.pattern_author || {}).name || '', photo: petite(y.first_photo)}));
  },
  /* Les patrons de tricot qui demandent au plus `metres` de laine (null : toutes les quantités). criteres : les filtres du site, avec leurs noms (pc, fit, pa, language, availability, weight, sort).
   * Ravelry compte en yards. `compter` : seulement le nombre et les photos, sans les fiches. */
  async patrons(metres, criteres, page, parPage, compter) {
    const r = await appel('/patterns/search.json?' + new URLSearchParams({craft: 'knitting', photo: 'yes', ...(metres == null ? {} : {yardage: '1|' + Math.max(1, Math.floor(metres / .9144))}), ...criteres, page, page_size: parPage}));
    const recus = r.patterns || [], pg = r.paginator || {}, total = pg.results == null ? recus.length : +pg.results;
    const pages = +pg.page_count || +pg.last_page || 1;
    if (compter) return {total, recus: recus.length, pages, liste: recus.map(p => patronRav(p))};
    /* La recherche ne donne que le nom et la photo : le reste est dans les fiches. Sans elles, la liste reste utile. */
    const f = recus.length ? await appel('/patterns.json?ids=' + recus.map(p => +p.id).join('+')).then(x => x.patterns || {}, e => { if (e.code !== 'http') throw e; return {}; }) : {};
    return {total, recus: recus.length, pages, liste: recus.map(p => patronRav(p, f[p.id]))};
  },
  /* ---------- Favoris et file d'attente ----------
   * Rend {favoris: [{id, favori, nom, de, photo, cats, mots, commentaire…}], cats: [{id, nom, groupe, flou, autres}], file: [{id, patron, nom, photo, infos}], illisibles}.
   * groupe : numéro du « bundle », absent pour une étiquette ; flou : contenu illisible ; autres : ce que le groupe contient d'autre que des patrons ; infos : la place dans la file porte des notes ou des dates ; mots : les étiquettes du favori.
   * Une catégorie est un groupe de favoris (« bundle ») ou une étiquette (« tag ») ; le même nom des deux côtés ne fait qu'une catégorie.
   * illisibles : les groupes que Ravelry annonce sans dire ce qu'ils contiennent. */
  async favoris() {
    const u = `/people/${encodeURIComponent(lire().user)}`;
    const [marques, groupes, attente] = await Promise.all([
      tout(`${u}/favorites/list.json?types=pattern`, 'favorites'), tout(`${u}/bundles/list.json?`, 'bundles').catch(facultatif), tout(`${u}/queue/list.json?`, 'queued_projects').catch(facultatif)]);
    const vus = new Set(), favoris = marques.filter(x => x.favorited && x.favorited.id && (!x.type || /^pattern$/i.test(x.type)) && !vus.has(x.favorited.id) && vus.add(x.favorited.id))
      .map(x => ({...patronRav(x.favorited), favori: x.id, cats: [], mots: motsDe(x), commentaire: x.comment || ''}));
    const parPatron = new Map(favoris.map(p => [p.id, p])), parFavori = new Map(favoris.map(p => [p.favori, p])), cats = new Map();
    const mettre = (nom, p) => { nom = String(nom).trim(); const k = nom.toLowerCase(); if (!nom) return; if (!cats.has(k)) cats.set(k, {id: k, nom}); if (p && !p.cats.includes(k)) p.cats.push(k); };
    let illisibles = 0;
    for (const g of groupes || []) {
      mettre(g.name || '');
      const c = cats.get(String(g.name || '').trim().toLowerCase()); if (c && !c.groupe) c.groupe = g.id;
      const d = Array.isArray(g.bundled_items) ? g : await appel(`${u}/bundles/${encodeURIComponent(g.id)}.json`).then(r => r.bundle || r, facultatif) || {};
      const L = d.bundled_items || d.favorites || [], ici = L.map(x => contenu(x, parFavori, parPatron)).filter(Boolean);
      ici.forEach(p => mettre(g.name || '', p));
      if (c) c.autres = (c.autres || 0) + L.length - ici.length;
      if (!ici.length && (L.length ? L.some(x => !contenuAutre(x)) : +(g.bundled_items_count || g.favorites_count || 0) > 0)) { illisibles++; if (c) c.flou = true; }
    }
    favoris.forEach(p => p.mots.forEach(n => mettre(n, p)));
    const rang = x => +(x.position_in_queue || 0), file = (attente || []).map(x => {
      const p = x.pattern || {}, photo = x.best_photo || p.first_photo;
      return {id: x.id, patron: x.pattern_id || p.id || null, nom: x.pattern_name || p.name || x.short_pattern_name || x.name || 'Projet sans nom', photo: photo ? photo.medium2_url || photo.medium_url || petite(photo) : '', rang: rang(x), infos: !!(x.notes || x.make_for || x.start_on || x.finish_by || x.skeins || x.yarn_id || x.yarn_name)};
    });
    if (file.every(x => x.rang)) file.sort((a, b) => a.rang - b.rang);
    return {favoris, cats: [...cats.values()], file, sansFile: !attente, illisibles};
  },
  /* Ajoute un patron aux favoris et rend le numéro du favori. commentaire : celui d'avant, pour un favori retiré par erreur. */
  async ajouterFavori(patron, commentaire) {
    const u = `/people/${encodeURIComponent(lire().user)}/favorites`, corps = {type: 'pattern', favorited_id: +patron, ...(commentaire ? {comment: commentaire} : {})};
    for (const c of [corps, new URLSearchParams({data: JSON.stringify(corps)})]) {
      const r = await appel(`${u}/create.json`, true, c).catch(refusEcriture), x = r && (r.bookmark || r);
      if (x && x.id) return x.id;
      const vu = ((await appel(`${u}/list.json?types=pattern&page_size=25&page=1`)).favorites || []).find(y => y.favorited && y.favorited.id === +patron);   // réponse sans numéro : il est en tête de liste s'il a bien été créé
      if (vu) return vu.id;
    }
    throw erreur('Ravelry a refusé ce changement', 'refus');
  },
  /* Déjà retiré là-bas : rien à faire. */
  async retirerFavori(favori) {
    if (!/^\d+$/.test(String(favori))) throw erreur('Favori inconnu', 'refus');
    await appel(`/people/${encodeURIComponent(lire().user)}/favorites/${favori}.json`, true, null, 'DELETE').catch(e => { if (e.statut !== 404) throw e; });
  },
  /* Met un favori dans un groupe, ou l'en sort. Ici Ravelry attend un formulaire, pas du JSON. Le favori est relu : on ne croit pas la réponse sur parole. */
  async rangerFavori(groupe, {favori, id}, dedans) {
    const u = `/people/${encodeURIComponent(lire().user)}`, chemin = `${u}/favorites/${encodeURIComponent(favori)}/${dedans ? 'add_to_bundle' : 'remove_from_bundle'}.json`;
    const parFavori = new Map([[favori, 1]]), parPatron = new Map([[id, 1]]);
    const yEst = async () => {
      const r = await appel(`${u}/favorites/${encodeURIComponent(favori)}.json`), f = r.bookmark || r;
      if (Array.isArray(f.bundles)) return f.bundles.some(b => String(b.id) === String(groupe));
      const g = await appel(`${u}/bundles/${encodeURIComponent(groupe)}.json`);
      return ((g.bundle || g).bundled_items || []).some(x => !!contenu(x, parFavori, parPatron));
    };
    for (const c of [new URLSearchParams({bundle_id: groupe}), {bundle_id: +groupe}]) {
      await appel(chemin, true, c).catch(refusEcriture);
      if (await yEst() === dedans) return;
    }
    throw erreur('Ravelry a refusé ce changement', 'refus');
  },
  /* Remplace les étiquettes d'un favori, puis relit. */
  async etiqueterFavori(favori, mots) {
    const chemin = `/people/${encodeURIComponent(lire().user)}/favorites/${encodeURIComponent(favori)}.json`, cle = L => L.map(x => x.toLowerCase()).sort().join('|');
    const corps = {tag_list: mots.map(m => /\s/.test(m) ? `"${m}"` : m).join(' ')};
    for (const c of [corps, new URLSearchParams({data: JSON.stringify(corps)})]) {
      await appel(chemin, true, c).catch(refusEcriture);
      const r = await appel(chemin);
      if (cle(motsDe(r.bookmark || r.favorite || r)) === cle(mots)) return;
    }
    throw erreur('Ravelry a refusé ce changement', 'refus');
  },
  /* Crée un groupe de favoris vide et rend son numéro. */
  async creerGroupe(nom) {
    const u = `/people/${encodeURIComponent(lire().user)}/bundles`;
    for (const c of [{name: nom}, new URLSearchParams({data: JSON.stringify({name: nom})})]) {
      const r = await appel(`${u}/create.json`, true, c).catch(refusEcriture), x = r && (r.bundle || r);
      if (x && x.id) return x.id;
      const vu = (await tout(`${u}/list.json?`, 'bundles')).find(g => String(g.name || '').trim().toLowerCase() === nom.toLowerCase());
      if (vu) return vu.id;
    }
    throw erreur('Ravelry a refusé ce changement', 'refus');
  },
  /* Le nom d'un groupe, relu ensuite. */
  async renommerGroupe(groupe, nom) {
    const chemin = `/people/${encodeURIComponent(lire().user)}/bundles/${encodeURIComponent(groupe)}.json`;
    for (const c of [{name: nom}, new URLSearchParams({data: JSON.stringify({name: nom})})]) {
      await appel(chemin, true, c).catch(refusEcriture);
      const r = await appel(chemin);
      if (String((r.bundle || r).name || '').trim() === nom) return;
    }
    throw erreur('Ravelry a refusé ce changement', 'refus');
  },
  /* Supprime un groupe ; les favoris qu'il contient restent. Déjà supprimé là-bas : rien à faire. */
  async supprimerGroupe(groupe) {
    if (!/^\d+$/.test(String(groupe))) throw erreur('Catégorie inconnue', 'refus');
    await appel(`/people/${encodeURIComponent(lire().user)}/bundles/${groupe}.json`, true, null, 'DELETE').catch(e => { if (e.statut !== 404) throw e; });
  },
  /* Met un patron à la fin de la file d'attente et rend le numéro de sa place. */
  async ajouterFile(patron) {
    const u = `/people/${encodeURIComponent(lire().user)}/queue`, corps = {pattern_id: +patron};
    for (const c of [corps, new URLSearchParams({data: JSON.stringify(corps)})]) {
      const r = await appel(`${u}/create.json`, true, c).catch(refusEcriture), x = r && (r.queued_project || r);
      if (x && x.id) return x.id;
      const vu = ((await appel(`${u}/list.json?pattern_id=${+patron}&page=1&page_size=50`)).queued_projects || []).find(y => +y.pattern_id === +patron);
      if (vu) return vu.id;
    }
    throw erreur('Ravelry a refusé ce changement', 'refus');
  },
  /* Déplace un patron dans la file (rang : 1 pour le premier). Sa place est lue avant et après : on ne croit pas la réponse sur parole. */
  async deplacerFile(place, rang) {
    if (!/^\d+$/.test(String(place))) throw erreur('Place inconnue', 'refus');
    const u = `/people/${encodeURIComponent(lire().user)}/queue/${place}`, ou = async () => { const r = await appel(u + '.json'); return +(r.queued_project || r).position_in_queue || 0; };
    const avant = await ou();
    if (avant === rang) return;
    for (const c of [new URLSearchParams({insert_at: rang}), {insert_at: rang}]) {
      const r = await appel(u + '/reposition.json', true, c).catch(refusEcriture), apres = await ou();
      if (apres ? apres !== avant : r) return;
    }
    throw erreur('Ravelry a refusé ce changement', 'refus');
  },
  async retirerFile(place) {
    if (!/^\d+$/.test(String(place))) throw erreur('Place inconnue', 'refus');
    await appel(`/people/${encodeURIComponent(lire().user)}/queue/${place}.json`, true, null, 'DELETE').catch(e => { if (e.statut !== 404) throw e; });
  },
  /* Les fiches complètes de plusieurs patrons : {id: fiche}. Un patron retiré de Ravelry manque simplement. */
  async fichesPatrons(ids) {
    const r = {}, L = [...ids];
    while (L.length) {
      const f = (await appel('/patterns.json?ids=' + L.splice(0, 40).map(x => +x).join('+'))).patterns || {};
      Object.values(f).forEach(d => { if (d && d.id) r[d.id] = patronRav(d, d); });
    }
    return r;
  },
  async chercherLaines(q) {
    const r = await appel('/yarns/search.json?' + new URLSearchParams({query: q, page_size: 20}));
    return (r.yarns || []).map(y => ({id: y.id, nom: y.name || '', marque: marqueDe(y), grammes: +y.grams || null, metrage: y.yardage * .9144 || 0, photo: petite(y.first_photo)}));
  },
  /* Noms des couleurs connues d'une laine, les plus présentes dans les stashs d'abord. */
  async couleurs(yarn) {
    const r = await appel(`/yarns/${encodeURIComponent(yarn)}.json?include=colorways`);
    const c = (r.colorways || (r.yarn && r.yarn.colorways) || []).slice().sort((a, b) => (b.stashes_count || 0) - (a.stashes_count || 0));
    return [...new Set(c.map(x => { const n = (x.name || '').trim(), k = String(x.code || '').trim(); return k && !n.includes(k) ? (k + ' ' + n).trim() : n; }).filter(Boolean))];
  },
  /* Crée la fiche dans le stash Ravelry, avec sa couleur, ses pelotes et son poids. La photo part ensuite, avec photoLaine.
   * Renvoie {id, manque} : manque liste ce que Ravelry n'a pas gardé, vérifié en relisant la fiche. */
  async ajouterLaine(l, famille) {
    const u = encodeURIComponent(lire().user), pack = {weight_units: 'grams'};
    if (l.couleur) pack.colorway = l.couleur;
    if (l.bain) pack.dye_lot = l.bain;
    /* Pelote entamée : on envoie 1,6 pelote de 25 g plutôt que 2 pelotes de 20 g. */
    if (l.grammes && l.parPelote) { pack.skeins = Math.round(l.grammes / l.parPelote * 100) / 100; pack.skein_weight = l.parPelote; }
    else if (l.pelotes) { pack.skeins = l.pelotes; if (l.grammes) pack.skein_weight = Math.round(l.grammes / l.pelotes * 10) / 10; }
    else if (l.grammes) pack.total_weight = l.grammes;
    if (famille) {
      const f = await appel('/color_families.json').then(r => (r.color_families || []).find(x => x.name === famille), () => null);
      if (f) pack.color_family_id = f.id;
    }
    const r = await appel(`/people/${u}/stash/create.json`, true, {yarn_id: l.ravelry.yarn, stash_status_id: 1, dye_lot: l.bain || undefined, notes: l.notes || undefined, pack});
    const id = r.stash && r.stash.id;
    if (!id) throw erreur('Réponse de Ravelry inattendue', 'http');
    /* La fiche existe : à partir d'ici, un raté est signalé dans « manque » mais ne fait pas échouer l'ajout. */
    const relire = async () => (await appel(`/people/${u}/stash/${id}.json`)).stash;
    const absent = x => {
      const k = (x.packs || []).find(y => y.primary_pack_id == null) || {}, m = [];
      if (pack.colorway && !(x.colorway_name || k.colorway_name || k.colorway)) m.push('la couleur');
      if (pack.skeins && Math.abs((+k.skeins || 0) - pack.skeins) > .02) m.push('les pelotes');
      if ((pack.skein_weight || pack.total_weight) && !+k.grams_per_skein && !+k.total_grams) m.push('le poids');
      return m;
    };
    let manque = [];
    try {
      let x = await relire(); manque = absent(x);
      if (manque.length) {   // le détail des pelotes a sa propre fiche chez Ravelry : on la complète
        const k = (x.packs || []).find(y => y.primary_pack_id == null);
        if (k) await appel(`/packs/${k.id}.json`, true, pack, 'PUT'); else await appel('/packs/create.json', true, {...pack, stash_id: id});
        manque = absent(await relire());
      }
    } catch (e) { if (!manque.length) manque = ['les détails']; }
    return {id, manque};
  },
  /* Marque d'une laine de la base, vide si Ravelry ne la connaît pas. */
  /* Mètres, grammes et épaisseur (« Sport », « DK »…) d'une laine, d'après sa fiche. */
  async metrage(yarn) { const y = (await appel(`/yarns/${encodeURIComponent(yarn)}.json`)).yarn || {}; return {metrage: y.yardage * .9144 || 0, parPelote: +y.grams || null, epaisseur: (y.yarn_weight || {}).name || ''}; },
  async marque(yarn) { return marqueDe((await appel(`/yarns/${encodeURIComponent(yarn)}.json`)).yarn); },
  /* Rattache une fiche du stash à une autre laine de la base (nom et marque). Rend true si Ravelry l'a bien enregistré. */
  async changerLaine(id, yarn) {
    const chemin = `/people/${encodeURIComponent(lire().user)}/stash/${encodeURIComponent(id)}.json`;
    await appel(chemin, true, {yarn_id: yarn});
    const {stash} = await appel(chemin);
    return String(((stash || {}).yarn || {}).id) === String(yarn);
  },
  /* Photo d'une fiche déjà créée : celle du téléphone, sinon la photo de la laine trouvée par la recherche. */
  async photoLaine(id, l, blob) {
    let adresse = l.photo;
    if (!blob && l.ravelry.yarn) try {   // l.photo est une vignette : on cherche la même en plus grand
      const {yarn} = await appel(`/yarns/${encodeURIComponent(l.ravelry.yarn)}.json`), p = yarn && yarn.photos && yarn.photos[0];
      if (p) adresse = p.medium2_url || p.medium_url || adresse;
    } catch (e) {}
    await envoyerPhoto(`/people/${encodeURIComponent(lire().user)}/stash/${encodeURIComponent(id)}/create_photo.json`, blob, adresse);
  },
  /* Supprime la fiche du stash Ravelry (définitif). Déjà supprimée là-bas : rien à faire. */
  async supprimerLaine(id) {
    try { await appel(`/people/${encodeURIComponent(lire().user)}/stash/${encodeURIComponent(id)}.json`, true, null, 'DELETE'); }
    catch (e) { if (e.statut !== 404) throw e; }
  },
  /* Télécharge une photo ; null si elle ne peut pas être récupérée. */
  async photo(url) {
    if (!url) return null;
    try { const r = await fetch(url, {mode: 'cors'}); return r.ok ? await r.blob() : null; } catch (e) { return null; }
  },
};
})();
