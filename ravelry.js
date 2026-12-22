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
async function appel(path, encore = true) {
  const t = await jeton();
  let r;
  try { r = await fetch(API + path, {headers: {Authorization: 'Bearer ' + t}, cache: 'no-store'}); }
  catch (e) { throw erreur(navigator.onLine === false ? 'Pas de réseau' : 'Ravelry ne répond pas', 'reseau'); }
  if (r.status === 401 && encore) { const v = lire(); if (v && v.acces === t) { v.expire = 0; ecrire(v); } return appel(path, false); }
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
  /* Télécharge une photo ; null si elle ne peut pas être récupérée. */
  async photo(url) {
    if (!url) return null;
    try { const r = await fetch(url, {mode: 'cors'}); return r.ok ? await r.blob() : null; } catch (e) { return null; }
  },
};
})();
