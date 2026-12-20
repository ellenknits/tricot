/*
 * Accès à l'API Ravelry (window.Ravelry).
 * Connexion « Basic Auth: personal account access » : access key + personal key,
 * tapées dans l'appli et rangées UNIQUEMENT dans ce navigateur (localStorage, clé "tricot-ravelry").
 * Elles ne sont jamais dans le code, ni dans les sauvegardes JSON.
 * Doc : https://www.ravelry.com/api
 */
(() => {
'use strict';
const API = 'https://api.ravelry.com';
const KEY = 'tricot-ravelry';

const lire = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { return null; } };

async function appel(path, cle = lire()) {
  if (!cle) throw Object.assign(new Error('Pas connecté à Ravelry'), {code: 'cle'});
  let r;
  try {
    r = await fetch(API + path, {headers: {Authorization: 'Basic ' + btoa(cle.access + ':' + cle.perso)}, cache: 'no-store'});
  } catch (e) {
    // Hors ligne, ou clé refusée (Ravelry bloque alors la réponse pour le navigateur)
    throw Object.assign(new Error(navigator.onLine === false ? 'Pas de réseau' : 'Ravelry ne répond pas (clé refusée ou pas de réseau)'), {code: navigator.onLine === false ? 'reseau' : 'inconnu'});
  }
  if (r.status === 401 || r.status === 403) throw Object.assign(new Error('Clé Ravelry refusée'), {code: 'cle'});
  if (!r.ok) throw Object.assign(new Error('Erreur Ravelry ' + r.status), {code: 'http'});
  return r.json();
}

/* Transforme un projet Ravelry (full) en infos utiles à l'appli. */
function infos(rp, user) {
  const laines = (rp.packs || []).map(k => {
    const nom = k.yarn_name || k.personal_name || (k.yarn && k.yarn.name) || '';
    const det = [k.colorway, k.skeins ? k.skeins + ' pelote' + (+k.skeins > 1 ? 's' : '') : ''].filter(Boolean).join(', ');
    return nom ? nom + (det ? ' (' + det + ')' : '') : '';
  }).filter(Boolean);
  const aig = (rp.needle_sizes || []).map(n => n.pretty_metric || (n.metric ? n.metric + ' mm' : n.name)).filter(Boolean)
    .map(s => /mm/.test(s) ? s : s + ' mm');
  const photo = (rp.photos && rp.photos[0]) || rp.first_photo || null;
  return {
    id: rp.id, user, permalink: rp.permalink || '',
    url: `https://www.ravelry.com/projects/${encodeURIComponent(user)}/${encodeURIComponent(rp.permalink || rp.id)}`,
    modele: rp.pattern_name || rp.personal_source_name || '',
    modeleUrl: rp.pattern_id && rp.pattern && rp.pattern.permalink ? 'https://www.ravelry.com/patterns/library/' + rp.pattern.permalink : '',
    laines, aiguilles: [...new Set(aig)].join(', '), taille: rp.size || '', statut: rp.status_name || '',
    progres: rp.progress ?? null, notes: (rp.notes || '').trim(),
    photo: photo ? (photo.medium2_url || photo.medium_url || photo.small2_url || '') : '',
    maj: Date.now(),
  };
}

window.Ravelry = {
  connecte: () => !!lire(),
  pseudo: () => (lire() || {}).user || '',
  /* Vérifie la clé auprès de Ravelry puis la range sur le téléphone. */
  async connecter(access, perso) {
    const cle = {access: access.trim(), perso: perso.trim()};
    const r = await appel('/current_user.json', cle);
    cle.user = r.user.username;
    localStorage.setItem(KEY, JSON.stringify(cle));
    return cle.user;
  },
  oublier: () => localStorage.removeItem(KEY),
  /* Liste de mes projets (petit format), les plus récents d'abord. */
  async projets() {
    const u = lire().user;
    const r = await appel(`/projects/${encodeURIComponent(u)}/list.json`);
    return (r.projects || []).sort((a, b) => String(b.updated_at || b.created_at).localeCompare(String(a.updated_at || a.created_at)));
  },
  /* Un projet complet, déjà transformé pour l'appli. */
  async projet(id) {
    const u = lire().user;
    const r = await appel(`/projects/${encodeURIComponent(u)}/${encodeURIComponent(id)}.json`);
    return infos(r.project, u);
  },
  /* Télécharge une photo ; null si Ravelry ne la laisse pas récupérer. */
  async photo(url) {
    if (!url) return null;
    try { const r = await fetch(url, {mode: 'cors'}); return r.ok ? await r.blob() : null; } catch (e) { return null; }
  },
};
})();
