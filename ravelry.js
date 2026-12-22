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
async function appel(path, encore = true, corps) {
  const t = await jeton();
  let r;
  try { r = await fetch(API + path, corps ? {method: 'POST', headers: {Authorization: 'Bearer ' + t, 'Content-Type': 'application/json'}, body: JSON.stringify(corps)} : {headers: {Authorization: 'Bearer ' + t}, cache: 'no-store'}); }
  catch (e) { throw erreur(navigator.onLine === false ? 'Pas de réseau' : 'Ravelry ne répond pas', 'reseau'); }
  if (r.status === 401 && encore) { const v = lire(); if (v && v.acces === t) { v.expire = 0; ecrire(v); } return appel(path, false, corps); }
  if (r.status === 401) throw erreur('Reconnecte-toi à Ravelry', 'cle');
  if (!r.ok) throw erreur('Erreur Ravelry ' + r.status, 'http');
  return r.json();
}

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
    laines, aiguilles: [...new Set(aig)].join(', '), taille: rp.size || '', statut: rp.status_name || '',
    notes: (rp.notes || '').trim(),
    photo: photo ? (photo.medium2_url || photo.medium_url || photo.small2_url || '') : '',
    maj: Date.now(),
  };
}

const petite = p => p ? (p.small2_url || p.small_url || p.medium_url || p.square_url || '') : '';
/* Ce qu'une fiche du stash dit de la laine (liste ou fiche complète). */
function laineRav(x) {
  const y = x.yarn || {}, k = (x.packs || [])[0] || {};
  return {nom: y.name || x.name || 'Laine', marque: y.yarn_company_name || '', couleur: x.colorway_name || k.colorway_name || k.colorway || '',
    famille: x.color_family_name || k.color_family_name || '', photo: petite((x.photos && x.photos[0]) || x.first_photo || y.first_photo || (y.photos && y.photos[0]))};
}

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
      bain: x.dye_lot || (packs[0] || {}).dye_lot || '', notes: (x.notes || '').trim(), ravelry: {id: x.id, yarn: y.id || null}};
  },
  async chercherLaines(q) {
    const r = await appel('/yarns/search.json?' + new URLSearchParams({query: q, page_size: 20}));
    return (r.yarns || []).map(y => ({id: y.id, nom: y.name || '', marque: y.yarn_company_name || '', grammes: +y.grams || null, photo: petite(y.first_photo)}));
  },
  /* Noms des couleurs connues d'une laine, les plus présentes dans les stashs d'abord. */
  async couleurs(yarn) {
    const r = await appel(`/yarns/${encodeURIComponent(yarn)}.json?include=colorways`);
    const c = (r.colorways || (r.yarn && r.yarn.colorways) || []).slice().sort((a, b) => (b.stashes_count || 0) - (a.stashes_count || 0));
    return [...new Set(c.map(x => { const n = (x.name || '').trim(), k = String(x.code || '').trim(); return k && !n.includes(k) ? (k + ' ' + n).trim() : n; }).filter(Boolean))];
  },
  /* Crée la fiche dans le stash Ravelry et renvoie son numéro. */
  async ajouterLaine(l, famille) {
    const corps = {yarn_id: l.ravelry.yarn, stash_status_id: 1};
    if (l.couleur) corps.colorway_name = l.couleur;
    if (l.bain) corps.dye_lot = l.bain;
    /* Pelote entamée : on envoie 1,6 pelote de 25 g plutôt que 2 pelotes de 20 g. */
    if (l.grammes && l.parPelote) { corps.skeins = Math.round(l.grammes / l.parPelote * 100) / 100; corps.grams_per_skein = l.parPelote; }
    else if (l.pelotes) { corps.skeins = l.pelotes; if (l.grammes) corps.grams_per_skein = Math.round(l.grammes / l.pelotes * 10) / 10; }
    if (famille) {
      const f = await appel('/color_families.json').then(r => (r.color_families || []).find(x => x.name === famille), () => null);
      if (f) corps.color_family_id = f.id;
    }
    const r = await appel(`/people/${encodeURIComponent(lire().user)}/stash/create.json`, true, corps);
    if (!r.stash || !r.stash.id) throw erreur('Réponse de Ravelry inattendue', 'http');
    return r.stash.id;
  },
  /* Télécharge une photo ; null si elle ne peut pas être récupérée. */
  async photo(url) {
    if (!url) return null;
    try { const r = await fetch(url, {mode: 'cors'}); return r.ok ? await r.blob() : null; } catch (e) { return null; }
  },
};
})();
