/*
 * Couche de stockage de l'appli.
 * L'interface (window.Store) est la seule chose que app.js utilise.
 * Aujourd'hui : IndexedDB sur le téléphone (base "tricot", stores "projets", "photos" et "laines").
 * Plus tard : on pourra écrire un autre adaptateur (ex. Supabase) avec les mêmes fonctions,
 * et le choisir en bas de ce fichier, sans toucher à l'interface.
 *
 * Forme d'un projet :
 * { id, nom, rangs, motif:{rep,total,parMotif,ligne}, notes:[{id,t,rang,texte,section}],
 *   sections:[{id,type,nom,rangs,but,cible,mot,fait,motif}], section,
 *   type = 'rangs' (but = rangs à faire), 'motif' (« Répétition » à l'écran ; motif = ce qui se répète), 'texte' (mot = la consigne, rien à compter),
 *   'mesure' (cible en cm) ou 'mailles' (cible = nombre de mailles). Le nom est facultatif : sans nom, on montre l'objectif.
 *   passage = {de, a, rangs} : dernier passage automatique d'une section à l'autre, pour que −1 puisse l'annuler.
 *   sections = vide pour un compteur simple ; section = id de celle qu'on tricote ; but, nom et mot (à retenir) sont facultatifs.
 *   rangs = tous les rangs du projet, sections comprises. Avec des sections, c'est leur motif qui sert, pas celui du projet.
 *   note.rang = rang de la section si note.section (son nom ce jour-là) est rempli, sinon rang du projet.
 *   statut:'encours'|'pause'|'fini'|'detricote',
 *   temps:{total,depuis,dernier,journal:[{id,debut,fin,ms,manuel}]}, cree, maj,
 *   temps.journal = chaque séance de chrono ou ajustement à la main (ms négatif = temps retiré) ;
 *   temps.dernier = heure du dernier rang compté pendant la séance en cours (chrono oublié) ;
 *   temps.total = somme du journal (gardé pour les anciennes versions et les sauvegardes).
 *   ravelry:{url,id,user,permalink, modele,laines[],aiguilles,taille,statut,photo,maj} }
 *   ravelry.id = id du projet sur Ravelry quand il a été importé ou relié par l'API (ravelry.js).
 * Forme d'une photo : { id, projet, t, blob } (projet = id d'un projet ou d'une laine)
 * Forme d'une laine : { id, nom, marque, couleur, famille (Bleu, Rose…), pelotes, grammes, parPelote, bain, notes,
 *   photo (adresse Ravelry), aPhoto (photo du téléphone dans « photos »), ravelry:{id (fiche du stash), yarn (laine de la base)}, cree, maj }
 */
(() => {
'use strict';
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

/* Statut de l'application à partir du nom donné par Ravelry (« Finished », « Hibernating »…). */
function statutDe(nom) {
  const k = String(nom || '').toLowerCase();
  return k.includes('finish') ? 'fini' : k.includes('hibernat') ? 'pause' : k.includes('frog') ? 'detricote' : 'encours';
}
const nouveauMotif = m => Object.assign({rep: 1, total: 0, parMotif: 0, ligne: 1}, m);
/* Sans type (sections créées avant les types) : « motif » si elle en a un, sinon « rangs ». Tout le reste est gardé tel quel. */
const nouvelleSection = infos => {
  const s = Object.assign({id: uid(), type: '', nom: '', rangs: 0, but: 0, cible: null, mot: '', fait: false}, infos), m = s.motif = nouveauMotif(s.motif);
  s.type = s.type || (m.parMotif || m.total || m.rep > 1 ? 'motif' : 'rangs');
  return s;
};
/* Complète un projet ancien avec les champs ajoutés depuis (sans rien perdre). */
function normalize(p) {
  p.motif = nouveauMotif(p.motif);
  p.sections = (Array.isArray(p.sections) ? p.sections : []).map(nouvelleSection);
  if (!p.sections.some(s => s.id === p.section)) p.section = p.sections.length ? p.sections[0].id : null;
  p.notes = p.notes || [];
  p.temps = Object.assign({total: 0, depuis: null}, p.temps);
  if (!Array.isArray(p.temps.journal)) {
    /* Projet d'avant le journal : son temps devient une première entrée. */
    p.temps.journal = p.temps.total > 0 ? [{id: 'avant', debut: p.cree || Date.now(), fin: null, ms: p.temps.total, manuel: true, avant: true}] : [];
  }
  p.ravelry = Object.assign({url: '', id: null, user: '', permalink: '', modele: '', laines: [], aiguilles: '', taille: '', statut: '', photo: '', maj: null}, p.ravelry);
  p.rangs = p.rangs || 0;
  p.statut = p.statut || statutDe(p.ravelry.statut);
  return p;
}
function nouveauProjet(nom) {
  return normalize({id: uid(), nom, rangs: 0, cree: Date.now(), maj: Date.now()});
}

function nouvelleLaine(infos) {
  const l = Object.assign({id: uid(), nom: '', marque: '', couleur: '', famille: '', pelotes: null, grammes: null, parPelote: null, bain: '', notes: '', photo: '', aPhoto: false, cree: Date.now(), maj: Date.now()}, infos);
  l.ravelry = Object.assign({id: null, yarn: null}, infos && infos.ravelry);
  return l;
}

/* ---------- Adaptateur local : IndexedDB ---------- */
function localAdapter() {
  let dbp = null;
  const db = () => dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open('tricot', 2);   // 2 : ajout des laines, sans toucher au reste
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains('projets')) d.createObjectStore('projets', {keyPath: 'id'});
      if (!d.objectStoreNames.contains('photos')) d.createObjectStore('photos', {keyPath: 'id'}).createIndex('projet', 'projet');
      if (!d.objectStoreNames.contains('laines')) d.createObjectStore('laines', {keyPath: 'id'});
    };
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbp = null; }; res(r.result); };
    r.onerror = () => rej(r.error);
  }));
  const tx = async (store, mode, fn) => {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction(store, mode);
      let out; const r = fn(t.objectStore(store));
      if (r) r.onsuccess = () => { out = r.result; };
      t.oncomplete = () => res(out);
      t.onerror = t.onabort = () => rej(t.error);
    });
  };
  return {
    listProjets: () => tx('projets', 'readonly', s => s.getAll()),
    getProjet: id => tx('projets', 'readonly', s => s.get(id)),
    saveProjet: p => tx('projets', 'readwrite', s => s.put(p)),
    deleteProjet: id => tx('projets', 'readwrite', s => s.delete(id)),
    listPhotos: pid => tx('photos', 'readonly', s => s.index('projet').getAll(pid)),
    allPhotos: () => tx('photos', 'readonly', s => s.getAll()),
    savePhoto: ph => tx('photos', 'readwrite', s => s.put(ph)),
    deletePhoto: id => tx('photos', 'readwrite', s => s.delete(id)),
    listLaines: () => tx('laines', 'readonly', s => s.getAll()),
    saveLaine: l => tx('laines', 'readwrite', s => s.put(l)),
    deleteLaine: id => tx('laines', 'readwrite', s => s.delete(id)),
    /* Tout ou rien : si une écriture échoue, aucune n'est gardée. */
    async saveTout(parStore) {
      const d = await db();
      return new Promise((res, rej) => {
        const t = d.transaction(Object.keys(parStore), 'readwrite');
        t.oncomplete = () => res();
        t.onerror = t.onabort = () => rej(t.error);
        try { for (const [nom, liste] of Object.entries(parStore)) for (const x of liste) t.objectStore(nom).put(x); }
        catch (e) { rej(e); t.abort(); }
      });
    },
  };
}

/* ---------- Interface commune ---------- */
function makeStore(a) {
  const toData = b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });
  return {
    nouveauProjet, nouvelleSection, nouvelleLaine, statutDe,
    async listProjets() { return (await a.listProjets()).map(normalize).sort((x, y) => y.maj - x.maj); },
    async getProjet(id) { const p = await a.getProjet(id); return p ? normalize(p) : null; },
    saveProjet(p) { p.maj = Date.now(); return a.saveProjet(p); },
    async deleteProjet(id) {
      for (const ph of await a.listPhotos(id)) await a.deletePhoto(ph.id);
      return a.deleteProjet(id);
    },
    async listLaines() { return (await a.listLaines()).map(nouvelleLaine); },
    saveLaine(l) { l.maj = Date.now(); return a.saveLaine(l); },
    async deleteLaine(id) {
      for (const ph of await a.listPhotos(id)) await a.deletePhoto(ph.id);
      return a.deleteLaine(id);
    },
    async listPhotos(pid) { return (await a.listPhotos(pid)).sort((x, y) => y.t - x.t); },
    addPhoto(pid, blob) { return a.savePhoto({id: uid(), projet: pid, t: Date.now(), blob}); },
    deletePhoto: id => a.deletePhoto(id),
    async persist() {
      try { if (navigator.storage && navigator.storage.persist && !(await navigator.storage.persisted())) await navigator.storage.persist(); } catch (e) {}
    },
    /* Sauvegarde complète en un objet JSON (format v1, lisible par importAll). */
    async exportAll() {
      const ph = await a.allPhotos();
      return {app: 'tricot', v: 1, date: Date.now(), projets: await a.listProjets(), laines: await a.listLaines(),
        photos: await Promise.all(ph.map(async p => ({id: p.id, projet: p.projet, t: p.t, data: await toData(p.blob)})))};
    },
    /* Remet une sauvegarde, en une seule fois. Rend le nombre de photos illisibles, laissées de côté. */
    async importAll(data) {
      if (!data || data.app !== 'tricot' || !Array.isArray(data.projets)) throw new Error('format');
      const photos = []; let perdues = 0;
      for (const p of data.photos || []) {
        try { photos.push({id: p.id, projet: p.projet, t: p.t, blob: await (await fetch(p.data)).blob()}); } catch (e) { perdues++; }
      }
      await a.saveTout({projets: data.projets.map(normalize), laines: (data.laines || []).map(l => nouvelleLaine(l)), photos});
      return perdues;
    },
  };
}

window.Store = makeStore(localAdapter());
})();
