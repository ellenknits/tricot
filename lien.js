/*
 * Le lien entre un projet du carnet et son projet Ravelry : importer, synchroniser, choisir entre deux versions, créer là-bas.
 * app.js le crée avec window.creerLien(outils) ; les données passent par store.js, le réseau par ravelry.js.
 *
 * Deux façons d'être relié (p.ravelry.mode) :
 *   'import'  : le carnet lit Ravelry quand on le demande, et n'y écrit jamais ;
 *   'synchro' : une modification d'un côté est reportée de l'autre.
 * On compare toujours trois versions : le carnet, Ravelry, et la dernière version commune (p.ravelry.base).
 * Un seul côté a changé : l'autre le suit. Les deux ont changé, ou une information a été supprimée : la personne choisit.
 * Un projet n'est supprimé sur Ravelry que par supprimerPartout, après deux questions et une case à cocher.
 */
'use strict';
window.creerLien = ({ouvert, redessiner, etat, reduire, connecter, ravErreur, listeProjets}) => {
const S = window.Store, R = window.Ravelry, C = window.Composants, M = window.Mouvement, L = window.LaineProjet;
const {$, esc, mot, toast, ask, feuille, fermerFeuille, cancelBtn} = C;
const STATUTS = {encours: 'En cours', pause: 'En pause', fini: 'Terminé', detricote: 'Détricoté'};
const CHAMPS = {nom: 'Nom', statut: 'Statut', av: 'Avancement', debut: 'Date de début', fin: 'Date de fin', patron: 'Modèle', taille: 'Taille', aiguilles: 'Aiguilles', laine: 'Laine', desc: 'Description'};
const LE = {nom: 'le nom', statut: 'le statut', av: 'l’avancement', debut: 'la date de début', fin: 'la date de fin', patron: 'le modèle', taille: 'la taille', aiguilles: 'les aiguilles', laine: 'la laine', desc: 'la description'};
const CLES = Object.keys(CHAMPS), PLUS_TARD = {label: 'Décider plus tard', value: false};
const RELIRE = 10 * 60000;   // on ne redemande pas à Ravelry à chaque ouverture d'un projet
const rien = v => v == null || v === '';
const majuscule = t => t[0].toUpperCase() + t.slice(1);
const lister = t => t.join(', ').replace(/, ([^,]*)$/, ' et $1');
const enLigne = () => navigator.onLine !== false;

/* ---------- Ce qui se compare ---------- */
/* Avancement d'après les sections, de 10 en 10. null s'il manque un nombre de rangs prévu. */
function selonRangs(p) {
  const L = p.sections.filter(s => s.type !== 'texte'), prevu = s => s.but || (s.type === 'motif' ? s.motif.parMotif * s.motif.total : 0);
  if (!L.length || !L.every(prevu)) return null;
  const total = L.reduce((a, s) => a + prevu(s), 0), fait = L.reduce((a, s) => a + (s.fait ? prevu(s) : Math.min(s.rangs, prevu(s))), 0);
  return Math.floor(fait / total * 10) * 10;
}
/* L'avancement choisi à la main passe avant celui des rangs. */
const val = (p, k) => k === 'av' ? (p.avancement != null ? p.avancement : selonRangs(p)) : k === 'laine' ? L.ecrire(p.laines) : k === 'patron' ? S.patronTexte(p.patron) : p[k];
const poser = (p, k, v) => { if (k === 'av') p.avancement = v; else if (k === 'desc') ecrireDesc(p, v); else if (k === 'laine') p.laines = L.prendre(p.laines, v); else if (k === 'patron') { const i = v.indexOf('|'); p.patron = {id: +v.slice(0, Math.max(0, i)) || null, nom: v.slice(i + 1)}; } else p[k] = v; };
const jour = v => new Date((v.length > 7 ? v : v + '-01') + 'T12:00').toLocaleDateString('fr-FR', {...(v.length > 7 ? {day: 'numeric'} : {}), month: 'long', year: 'numeric'});
const dire = (k, v) => rien(v) ? {desc: 'Aucune description', av: 'Non rempli', laine: 'Aucune laine', patron: 'Aucun modèle', taille: 'Non remplie', aiguilles: 'Non remplies'}[k] || 'Aucune date' : k === 'statut' ? STATUTS[v] : k === 'av' ? v + ' %' : k === 'debut' || k === 'fin' ? jour(v) : k === 'laine' ? L.texte(L.lire(v)) : k === 'patron' ? v.slice(v.indexOf('|') + 1) : v;
const synchro = p => !!p.ravelry.id && p.ravelry.mode === 'synchro';
const base = p => p.ravelry.base || (p.ravelry.base = {});
const enAttente = p => synchro(p) ? CLES.filter(k => !(k === 'av' && rien(val(p, k))) && val(p, k) !== base(p)[k] && !(rien(val(p, k)) && rien(base(p)[k]))) : [];
/* Ce que Ravelry a déjà refusé tel quel n'est pas renvoyé tout seul à chaque rang : seulement si on le demande, ou si ça change. */
const aEnvoyer = p => enAttente(p).filter(k => !p.ravelry.refus || p.ravelry.refus[k] !== val(p, k));
const liste = (ks, v) => `<dl class="relire">${ks.map(k => `<div><dt>${CHAMPS[k]}</dt><dd>${esc(dire(k, v(k)))}</dd></div>`).join('')}</dl>`;

/* Toute nouvelle description laisse la précédente à portée de main. notes : ids des notes du journal qu'elle contient. */
function ecrireDesc(p, texte, notes) {
  if (texte === p.desc) return;
  p.descAvant = p.desc ? {desc: p.desc, notes: p.notes.filter(n => n.dansDesc).map(n => n.id)} : null;
  p.desc = texte;
  if (notes) p.notes.forEach(n => { n.dansDesc = notes.includes(n.id); });
}
function comparer(p, r) {
  const envoyer = [], recevoir = [], conflits = [], supprimes = [], b = base(p), sy = synchro(p);
  let laineRecue = false;
  for (const k of CLES) {
    if (k === 'laine') {   // laine par laine ; la supprimer a déjà été confirmé sur sa fiche
      const f = L.fusion(b.laine, p.laines, r.laine), avant = L.texte(p.laines);
      if (f.conflit) { conflits.push(k); continue; }
      laineRecue = b.laine !== undefined && L.texte(f.laines) !== avant;
      p.laines = f.laines; b.laine = r.laine;
      if (sy && L.ecrire(f.laines) !== r.laine) envoyer.push(k);
      continue;
    }
    const l = val(p, k), d = r[k], a = b[k];
    if (l === d || (rien(l) && rien(d))) { b[k] = d; continue; }
    if (k === 'av' && p.avancement == null && !rien(l)) { if (sy) envoyer.push(k); else b[k] = d; continue; }   // les rangs décident
    if (a === undefined) { if (rien(l)) recevoir.push(k); else if (sy) conflits.push(k); else b[k] = d; continue; }   // projet relié avant la synchronisation
    if (d === a || (rien(d) && rien(a))) { if (sy) { if (!rien(l)) envoyer.push(k); else if (k !== 'av') supprimes.push(k); } }
    else if (l === a || (rien(l) && rien(a))) recevoir.push(k); else conflits.push(k);
  }
  return {envoyer, recevoir, conflits, supprimes, laineRecue};
}
function prendre(p, r, ks) { ks.forEach(k => { poser(p, k, r[k]); base(p)[k] = r[k]; }); }
/* Ce que le carnet montre de Ravelry sans le modifier : modèle, laine, aiguilles, taille, photo, adresse. */
function lireInfos(p, r) {
  for (const k of ['id', 'user', 'permalink', 'url', 'modele', 'laines', 'aiguilles', 'taille', 'photo', 'metrages']) p.ravelry[k] = r[k];
  p.ravelry.statut = r.statutNom;
}

/* ---------- Synchroniser ---------- */
/* Le projet ouvert à l'écran est la version la plus fraîche ; les autres sont relus dans le téléphone. */
const vivant = async id => { const o = ouvert(); return o && o.id === id ? o : S.getProjet(id); };
const garder = p => S.saveProjet(p, true);   // sans toucher à la date de modification : ce n'est pas la personne qui tricote
const enVol = new Set(), minuteurs = new Map();
const estOuvert = id => { const o = ouvert(); return !!o && o.id === id; };
const montrer = id => { if (estOuvert(id)) etat(); };
function plusTard(id, ms = 1200, opts) { clearTimeout(minuteurs.get(id)); minuteurs.set(id, setTimeout(() => { minuteurs.delete(id); synchroniser(id, opts); }, ms)); }
/* À appeler après chaque modification d'un projet. Ne fait rien s'il n'y a rien de nouveau pour Ravelry. */
function change(p) {
  if (journalAttend(p) && !p.ravelry.journal.erreur) journalPlusTard(p.id);
  if (!synchro(p) || p.ravelry.alerte) return;
  if (!aEnvoyer(p).length) { if (!enVol.has(p.id)) clearTimeout(minuteurs.get(p.id)), minuteurs.delete(p.id); return montrer(p.id); }
  p.ravelry.erreur = ''; if (R.connecte() && enLigne()) plusTard(p.id); montrer(p.id);
}
/* demande : la personne a touché « Synchroniser » ou « Mettre à jour ». discret : simple vérification à l'ouverture. */
async function synchroniser(id, {demande, discret} = {}) {
  clearTimeout(minuteurs.get(id)); minuteurs.delete(id);
  if (enVol.has(id)) return;
  let p = await vivant(id);
  if (!p || !p.ravelry.id) return;
  if (!R.connecte()) { if (demande) connecter(); return; }
  if (!enLigne()) { if (demande) toast('Une connexion internet est nécessaire.'); return montrer(id); }
  if (!discret && !$('dlg').hidden) return plusTard(id, 1500, {demande});   // jamais par-dessus une question
  if (demande) p.ravelry.erreur = '';
  enVol.add(id); if (!discret || enAttente(p).length) p.enVol = true; montrer(id);
  let suite = null;
  try { suite = await echanger(id, demande, discret); }
  catch (e) {
    p = await vivant(id);
    if (p && e.statut === 404) { p.ravelry.alerte = 'disparu'; await garder(p); if (!discret && estOuvert(id)) suite = () => disparu(p); }
    else { if (p && enAttente(p).length) { p.ravelry.erreur = 'reseau'; await garder(p); } if (demande || e.code === 'cle') ravErreur(e); }
  } finally {
    enVol.delete(id); const v = await vivant(id); if (v) delete v.enVol; montrer(id);
    if (v && !suite && !v.ravelry.alerte && !v.ravelry.erreur && aEnvoyer(v).length) plusTard(id);   // modifié pendant l'envoi
  }
  if (suite) await suite();
}
async function echanger(id, demande, discret) {
  let p = await vivant(id);
  const r = await R.projet(p.ravelry.id);
  p = await vivant(id); if (!p || !p.ravelry.id) return null;
  const {envoyer: tous, recevoir, conflits, supprimes, laineRecue} = comparer(p, r), envoyer = demande ? tous : tous.filter(k => aEnvoyer(p).includes(k));
  const dits = recevoir.filter(k => dire(k, val(p, k)) !== dire(k, r[k]));   // seulement ce qui se voit
  prendre(p, r, recevoir); if (laineRecue) dits.push('laine'); lireInfos(p, r);
  if (conflits.length || supprimes.length) {
    p.ravelry.alerte = 'choix'; p.ravelry.vu = Date.now(); await garder(p); if (estOuvert(id)) redessiner();
    if (discret || !estOuvert(id)) { if (estOuvert(id)) toast('Ravelry et ton carnet sont différents. Ton choix est attendu dans les détails du patron.'); return null; }
    return () => decider(p, r, envoyer, conflits, supprimes);
  }
  p.ravelry.alerte = '';
  if (envoyer.length) await envoyerChamps(id, envoyer, r);
  else { p.ravelry.vu = Date.now(); await garder(p); }
  if ((recevoir.length || laineRecue) && estOuvert(id)) redessiner();
  if (estOuvert(id)) {
    if (dits.length) toast(majuscule(lister(dits.map(k => LE[k]))) + (dits.length > 1 || dits[0] === 'aiguilles' ? ' ont changé' : ' a changé') + ' d’après Ravelry', true);
    else if (demande && !(await vivant(id)).ravelry.erreur) toast('Tout est à jour', true);
  }
  return null;
}
/* Après un envoi : chaque laine retient sa place dans le projet Ravelry. Un choix fait entre-temps est conservé. */
function caler(p, r) { p.laines = L.fusion(r.laine, p.laines, r.laine).laines; base(p).laine = r.laine; p.ravelry.laines = r.laines; }
/* Écrit sur Ravelry, puis vérifie en relisant. r : ce qu'il y avait avant, gardé pour pouvoir l'annuler. */
async function envoyerChamps(id, ks, r) {
  let p = await vivant(id);
  const v = Object.fromEntries(ks.map(k => [k, val(p, k)])), {projet, manque} = await R.modifierProjet(p.ravelry.id, v);
  p = await vivant(id); if (!p || !p.ravelry.id) return;
  ks.filter(k => k !== 'laine' && !manque.includes(k)).forEach(k => { base(p)[k] = v[k]; });
  /* Ravelry donne au modèle son nom exact : on le reprend, sauf si un autre a été choisi entre-temps. */
  if ('patron' in v && !manque.includes('patron') && val(p, 'patron') === v.patron) { prendre(p, projet, ['patron']); if (estOuvert(id)) redessiner(); }
  if ('laine' in v) { caler(p, projet); if (estOuvert(id)) redessiner(); }
  if (manque.length < ks.length) p.ravelry.avant = Object.fromEntries(ks.filter(k => !manque.includes(k)).map(k => [k, r[k]]));
  const refus = p.ravelry.refus = {...p.ravelry.refus}; ks.forEach(k => { if (manque.includes(k)) refus[k] = val(p, k); else delete refus[k]; });
  p.ravelry.erreur = Object.keys(refus).join(' '); p.ravelry.vu = Date.now();
  await garder(p);
  if (manque.length) toast(`Ravelry n'a pas enregistré ${lister(manque.map(k => LE[k]))}. Ton carnet, lui, est à jour.`);
}
/* Deux versions différentes : on demande, puis on envoie ou on reçoit. */
async function decider(p, r, envoyer, conflits, supprimes) {
  const id = p.id;
  if (conflits.length) {
    const c = await choisir(p, r, conflits);
    if (!c) return toast('Les deux versions sont conservées. Tu pourras choisir plus tard.');
    prendre(p, r, conflits.filter(k => c[k] === 'la'));
    conflits.filter(k => c[k] === 'ici').forEach(k => { if (synchro(p)) envoyer.push(k); else base(p)[k] = r[k]; });
  }
  for (const k of supprimes) {
    const v = await ask({title: `Supprimer aussi ${LE[k]} sur Ravelry ?`, text: `Tu as supprimé ${LE[k]} de « ${p.nom} » dans ton carnet. Sur Ravelry, rien n’a encore changé.`, html: liste([k], () => r[k]),
      buttons: [{label: 'Remettre dans mon carnet', value: 'remettre', cls: 'primary'}, {label: 'Supprimer aussi sur Ravelry', value: 'supprimer', cls: 'danger'}, PLUS_TARD]});
    if (!v) { redessiner(); return toast('Rien n’est supprimé sur Ravelry.'); }
    if (v === 'remettre') { prendre(p, r, [k]); if (k === 'desc') p.descAvant = null; } else envoyer.push(k);
  }
  p.ravelry.alerte = ''; await S.saveProjet(p); redessiner();
  await envoyer_(id, envoyer, r);
}
/* Un envoi décidé par la personne, avec les flèches qui tournent. */
async function envoyer_(id, ks, r) {
  if (!ks.length) return toast('Ton carnet est à jour', true);
  const p = await vivant(id); enVol.add(id); p.enVol = true; montrer(id);
  try { await envoyerChamps(id, ks, r); }
  catch (e) { p.ravelry.erreur = 'reseau'; await garder(p); ravErreur(e); }
  finally { enVol.delete(id); delete p.enVol; montrer(id); }
}
/* Un choix par information : la version du carnet, ou celle de Ravelry. Rend {champ: 'ici' | 'la'}, ou null si on ferme. */
function choisir(p, r, ks, commence) {
  return new Promise(res => {
    const c = {}, un = ks.length === 1, k0 = ks[0], feminin = /^la /.test(LE[k0]), pluriel = /^les /.test(LE[k0]);
    feuille(`<h2>${un ? 'Quelle version souhaites-tu conserver ?' : 'Quelles versions souhaites-tu conserver ?'}</h2>
      <p>${un ? majuscule(LE[k0]) + ' de' : 'Certaines informations de'} « ${esc(p.nom)} » ${un && !pluriel ? 'n’est pas ' + (feminin ? 'la' : 'le') + ' même' : 'ne sont pas les mêmes'} dans ton carnet et sur Ravelry. La version choisie remplacera l’autre${synchro(p) || commence ? '' : ' dans ton carnet'}.</p>
      ${ks.map(k => (un ? '' : `<h3>${CHAMPS[k]}</h3>`) + C.unSeul([['ici', 'Dans ton carnet', dire(k, val(p, k))], ['la', 'Sur Ravelry', dire(k, r[k])]], '', CHAMPS[k], k)).join('')}
      <div class="btns"><button id="lienOk" class="big primary" disabled>${commence ? 'Conserver et synchroniser' : un ? 'Conserver cette version' : 'Conserver ces versions'}</button><button id="lienNon" class="big">Décider plus tard</button></div>`);
    const guet = new MutationObserver(() => { if ($('dlg').hidden) fin(null); });
    const fin = v => { guet.disconnect(); if (!$('dlg').hidden) fermerFeuille(); res(v); };
    guet.observe($('dlg'), {attributeFilter: ['hidden']});
    C.brancherUnSeul($('dlgBody'), (v, k) => { c[k] = v; $('lienOk').disabled = Object.keys(c).length < ks.length; });
    $('lienOk').onclick = () => fin(c); $('lienNon').onclick = () => fin(null);
  });
}
async function disparu(p) {
  const c = await ask({title: 'Ce projet n’existe plus sur Ravelry', text: `« ${p.nom} » a été supprimé de ton compte Ravelry. Dans ton carnet, tes rangs, tes notes et tes photos sont toujours là. Que souhaites-tu faire ?`,
    buttons: [{label: 'Conserver le projet dans mon carnet', value: 'garder', cls: 'primary'}, {label: 'Le créer à nouveau sur Ravelry', value: 'creer'}, PLUS_TARD]});
  if (!c) return;
  await separer(p); redessiner();
  if (c === 'creer') publier(p); else toast('Projet conservé dans ton carnet', true);
}

/* ---------- Relier, séparer, importer ---------- */
/* Remplit un projet neuf avec ce qu'il y a sur Ravelry. */
async function importer(id, mode) {
  const r = await R.projet(id), p = S.nouveauProjet(r.nom || r.modele || 'Projet Ravelry');
  lireInfos(p, r); Object.assign(p.ravelry, {mode, vu: Date.now()});
  prendre(p, r, CLES.filter(k => k !== 'nom')); base(p).nom = r.nom;
  if (!r.nom) base(p).nom = p.nom;
  await premierePhoto(p); await S.saveProjet(p);
  return p;
}
async function premierePhoto(p) {
  if (!p.ravelry.photo || (await S.listPhotos(p.id)).length) return;
  const b = await R.photo(p.ravelry.photo), ok = b && await reduire(b, true);   // on ne garde que ce qui s'ouvre vraiment comme une image
  if (ok) await S.addPhoto(p.id, ok, true);
}
/* Relie sans rien remplacer : seules les informations absentes du carnet sont reprises. */
async function lier(p, id) {
  const r = await R.projet(id);
  lireInfos(p, r); Object.assign(p.ravelry, {mode: 'import', vu: Date.now(), base: Object.fromEntries(CLES.map(k => [k, r[k]])), avant: null, alerte: '', erreur: ''});
  p.laines = L.fusion('', p.laines, r.laine).laines;
  prendre(p, r, CLES.filter(k => k !== 'laine' && rien(val(p, k)))); await premierePhoto(p); await S.saveProjet(p);
}
async function separer(p) {
  clearTimeout(minuteurs.get(p.id)); minuteurs.delete(p.id);
  Object.assign(p.ravelry, {id: null, url: '', user: '', permalink: '', mode: '', base: null, avant: null, alerte: '', erreur: '', refus: null, journal: null, vu: 0});
  p.laines = p.laines.map(({ancien, ...x}) => ({...x, pack: null}));
  await S.marquerPhotos(p.id, false); await S.saveProjet(p);
}
async function relier(p) {
  const id = await listeProjets('Lequel de tes projets Ravelry ?'); if (!id) return;
  try { toast('Chargement…'); await lier(p, id); redessiner(true); toast('Les deux projets sont reliés', true); } catch (e) { ravErreur(e); }
}

/* ---------- Créer sur Ravelry : un contrôle des doublons, puis un aperçu ---------- */
async function publier(p) {
  if (!R.connecte()) return connecter();
  if (!enLigne()) return toast('Le projet est dans ton carnet. Pour Ravelry, une connexion internet est nécessaire.');
  let la;
  try { toast('Un instant…'); la = await R.projets(); } catch (e) { return ravErreur(e); }
  $('toast').classList.remove('on');
  const pris = new Set((await S.listProjets()).map(x => String(x.ravelry.id))), nom = p.nom.trim().toLowerCase(), meme = la.find(x => !pris.has(String(x.id)) && String(x.name || '').trim().toLowerCase() === nom);
  if (meme) {
    const c = await ask({title: 'Est-ce le même projet ?', text: `« ${meme.name} » existe déjà sur ton compte Ravelry.`, buttons: [{label: 'Oui, relier les deux', value: 'relier', cls: 'primary'}, {label: 'Non, créer un autre projet', value: 'creer'}, cancelBtn]});
    if (c === 'relier') { try { await lier(p, meme.id); redessiner(true); toast('Les deux projets sont reliés', true); } catch (e) { ravErreur(e); } return; }
    if (!c) return;
  }
  const ks = CLES.filter(k => !rien(val(p, k)));
  if (!await ask({title: 'Créer ce projet sur Ravelry ?', text: 'Voici ce qui sera ajouté à ton compte. Les autres membres de Ravelry pourront peut-être le voir, selon tes réglages.', html: liste(ks, k => val(p, k)),
    buttons: [{label: 'Créer sur Ravelry', value: true, cls: 'primary'}, {label: 'Conserver seulement dans mon carnet', value: false}]})) return toast('Projet conservé dans ton carnet', true);
  if (enVol.has(p.id)) return;
  enVol.add(p.id); p.enVol = true; montrer(p.id);
  try {
    const v = Object.fromEntries(ks.map(k => [k, val(p, k)])), {projet: r, manque} = await R.creerProjet(v);
    const q = await vivant(p.id) || p;
    lireInfos(q, r); Object.assign(q.ravelry, {mode: 'synchro', vu: Date.now(), base: Object.fromEntries(CLES.map(k => [k, manque.includes(k) ? r[k] : k in v ? v[k] : r[k]])), avant: null, alerte: '', erreur: manque.join(' '), refus: Object.fromEntries(manque.map(k => [k, v[k]]))});
    caler(q, r);
    prendre(q, r, CLES.filter(k => k !== 'laine' && !(k in v) && rien(val(q, k))));   // ce que Ravelry a rempli de lui-même
    await S.saveProjet(q); if (estOuvert(q.id)) redessiner(true);
    if (manque.length) toast(`Le projet est sur Ravelry, mais il y manque ${lister(manque.map(k => LE[k]))}.`); else toast('Projet créé sur Ravelry', true);
  } catch (e) {
    if (e.code === 'reseau') toast('Ravelry n’a pas répondu. Le projet y est peut-être déjà : ton carnet vérifiera avant d’en créer un autre.'); else ravErreur(e);
  } finally { enVol.delete(p.id); delete p.enVol; montrer(p.id); }
}

/* ---------- La feuille « Lien avec Ravelry » ---------- */
const MODES = [['import', 'Importer', 'Ton carnet reprend les informations de Ravelry quand tu le demandes. Ton projet sur Ravelry ne change pas.'],
  ['synchro', 'Synchroniser', 'Ce que tu modifies dans ton carnet est aussi modifié sur Ravelry, et inversement.']];
function reglages(p, collerLien) {
  if (p.ravelry.alerte && p.ravelry.id) return synchroniser(p.id, {demande: true});
  if (!p.ravelry.id) {
    const on = R.pret && R.connecte();
    return ask({title: 'Ajouter à Ravelry', text: on ? `« ${p.nom} » existe-t-il déjà sur ton compte Ravelry ?` : 'Connecte ton compte pour créer ce projet sur Ravelry, ou le relier à un projet qui y est déjà.',
      buttons: [...(on ? [{label: 'Non, le créer sur Ravelry', value: 'creer', cls: 'primary'}, {label: 'Oui, choisir ce projet', value: 'relier'}] : R.pret ? [{label: 'Me connecter à Ravelry', value: 'connecter', cls: 'primary'}] : []), {label: p.ravelry.url ? 'Modifier le lien' : 'Coller un lien', value: 'lien'}]})
      .then(c => c === 'creer' ? publier(p) : c === 'relier' ? relier(p) : c === 'connecter' ? connecter() : c === 'lien' ? collerLien() : null);
  }
  const s = synchro(p), r = p.ravelry;
  feuille(`<h2>Lien avec Ravelry</h2>${C.unSeul(MODES, r.mode, 'Lien avec Ravelry')}
    <div class="btns"><button id="lienMaj" class="big primary">${s ? 'Synchroniser maintenant' : 'Mettre à jour depuis Ravelry'}</button></div>
    <div class="btns menu lienplus">${r.avant ? '<button id="lienAvant" class="big">Annuler ma dernière modification</button>' : ''}<button id="lienFin" class="big">Ne plus relier ce projet à Ravelry</button></div>`);
  C.brancherUnSeul($('dlgBody'), async v => {
    if (v === r.mode) return;
    fermerFeuille();
    if (v === 'synchro') return activer(p);
    r.mode = 'import'; r.erreur = ''; clearTimeout(minuteurs.get(p.id)); await garder(p); redessiner(); toast('La synchronisation est arrêtée', true);
  }, true);
  $('lienMaj').onclick = () => { fermerFeuille(); synchroniser(p.id, {demande: true}); };
  if ($('lienAvant')) $('lienAvant').onclick = () => annuler(p);
  $('lienFin').onclick = async () => {
    if (!await ask({title: 'Ne plus relier ce projet à Ravelry ?', text: 'Le projet est conservé dans ton carnet et sur Ravelry. Une modification d’un côté ne sera plus reportée de l’autre.', buttons: [{label: 'Ne plus les relier', value: true, cls: 'primary'}, cancelBtn]})) return;
    await separer(p); redessiner(); toast('Les deux projets sont conservés, chacun de son côté', true);
  };
}
async function activer(p) {
  if (!R.connecte()) return connecter();
  if (!enLigne()) return toast('Une connexion internet est nécessaire.');
  let r;
  try { toast('Un instant…'); r = await R.projet(p.ravelry.id); $('toast').classList.remove('on'); }
  catch (e) { if (e.statut === 404) return disparu(p); return ravErreur(e); }
  if (!estOuvert(p.id)) return;
  const ks = CLES.filter(k => val(p, k) !== r[k] && !(rien(val(p, k)) && rien(r[k])));
  /* Une information qui n'existe que d'un côté est reprise par l'autre. Il ne reste à choisir que les vraies différences. */
  const seulLa = ks.filter(k => rien(val(p, k))), seulIci = ks.filter(k => rien(r[k])), aChoisir = ks.filter(k => !seulLa.includes(k) && !seulIci.includes(k));
  let c = {};
  if (aChoisir.length) { c = await choisir(p, r, aChoisir, true); if (!c) return toast('Rien n’a changé. Le projet n’est pas synchronisé.'); }
  if (seulIci.length || !aChoisir.length) {
    if (!await ask({title: 'Synchroniser ce projet ?', text: seulIci.length ? 'Ces informations de ton carnet seront ajoutées sur Ravelry. Les autres membres pourront peut-être les voir, selon tes réglages.' : 'Tes prochaines modifications se feront des deux côtés.', html: seulIci.length ? liste(seulIci, k => val(p, k)) : '',
      buttons: [{label: 'Synchroniser', value: true, cls: 'primary'}, cancelBtn]})) return toast('Rien n’a changé. Le projet n’est pas synchronisé.');
  }
  const b = base(p); CLES.forEach(k => { b[k] = r[k]; });
  prendre(p, r, [...seulLa, ...aChoisir.filter(k => c[k] === 'la')]);
  Object.assign(p.ravelry, {mode: 'synchro', alerte: '', erreur: '', vu: Date.now()}); lireInfos(p, r);
  await S.saveProjet(p); redessiner();
  const env = [...seulIci, ...aChoisir.filter(k => c[k] === 'ici')];
  if (env.length) await envoyer_(p.id, env, r); else toast('Le projet est synchronisé avec Ravelry', true);
}
async function annuler(p) {
  const v = p.ravelry.avant, ks = Object.keys(v);
  if (!await ask({title: 'Annuler ta dernière modification sur Ravelry ?', text: 'Ton projet sur Ravelry retrouvera les informations ci-dessous. Ton carnet ne change pas, et la synchronisation de ce projet s’arrête.', html: liste(ks, k => v[k]),
    buttons: [{label: 'Retrouver ces informations', value: true, cls: 'primary'}, {label: 'Ne rien changer', value: false}]})) return;
  if (!enLigne()) return toast('Une connexion internet est nécessaire.');
  try {
    toast('Un instant…');
    const {projet, manque} = await R.modifierProjet(p.ravelry.id, v);
    ks.filter(k => !manque.includes(k)).forEach(k => { base(p)[k] = k === 'laine' ? projet.laine : v[k]; });
    Object.assign(p.ravelry, {mode: 'import', avant: null, erreur: ''}); await garder(p); redessiner();
    if (manque.length) toast(`Ravelry n'a pas repris ${lister(manque.map(k => LE[k]))}.`); else toast('Ravelry a retrouvé la version précédente', true);
  } catch (e) { ravErreur(e); }
}

/* ---------- Le journal, copié dans les notes privées ----------
 * Au choix pour chaque projet synchronisé, et dans un seul sens : du carnet vers Ravelry. La copie est entre deux lignes repères ;
 * tout ce que la personne a écrit autour est conservé. Si la copie a été retouchée là-bas, on demande avant de la remplacer. */
const DEBUT = '— Journal de tricot (mon carnet) —', FIN = '— Fin du journal —';
const texteJournal = p => p.notes.length ? [DEBUT, ...p.notes.slice().sort((a, b) => a.t - b.t).map(n => `${new Date(n.t).toLocaleDateString('fr-FR', {day: 'numeric', month: 'long', year: 'numeric'})}, ${n.section ? n.section + ', ' : ''}rang ${n.rang} : ${n.texte}`), FIN].join('\n\n') : '';
/* Sépare les notes privées en trois : avant la copie, la copie, après. */
function couper(t) {
  const a = t.indexOf(DEBUT), z = a < 0 ? -1 : t.indexOf(FIN, a), fin = z < 0 ? t.length : z + FIN.length;
  return a < 0 ? {avant: t, copie: '', apres: ''} : {avant: t.slice(0, a), copie: t.slice(a, fin), apres: t.slice(fin)};
}
const recoller = (c, copie) => [c.avant.trim(), copie, c.apres.trim()].filter(Boolean).join('\n\n');
const journalAttend = p => synchro(p) && !!p.ravelry.journal && !p.ravelry.journal.alerte && texteJournal(p) !== p.ravelry.journal.texte;
const minJournal = new Map();
function journalPlusTard(id, ms = 1500) { clearTimeout(minJournal.get(id)); minJournal.set(id, setTimeout(() => { minJournal.delete(id); copierJournal(id); }, ms)); }
/* forcer : la personne a choisi de remplacer une copie retouchée sur Ravelry. */
async function copierJournal(id, {demande, forcer} = {}) {
  let p = await vivant(id);
  if (!p || !synchro(p) || !p.ravelry.journal || !R.connecte() || !enLigne()) return montrer(id);
  if (enVol.has(id)) return journalPlusTard(id);
  enVol.add(id); p.enVol = true; montrer(id);
  const voulu = texteJournal(p), dernier = p.ravelry.journal.texte || '';
  let r, erreur = null, retouche = false;
  try { r = await R.notesPrivees(p.ravelry.id, t => { const c = couper(t); if (c.copie && !forcer && c.copie !== dernier && c.copie !== voulu) { retouche = true; return null; } return recoller(c, voulu); }); }
  catch (e) { erreur = e; }
  finally { enVol.delete(id); }
  p = await vivant(id); if (!p) return;
  delete p.enVol;
  const j = p.ravelry.journal;
  if (j) {
    if (erreur) j.erreur = 'reseau'; else if (retouche) j.alerte = 'retouche'; else if (r === 'ok' || r === 'rien') Object.assign(j, {texte: voulu, vu: Date.now(), erreur: '', alerte: ''}); else j.erreur = r;
    await garder(p);
    if (demande || r === 'refus' || r === 'illisible') {
      if (erreur) erreur.code === 'cle' ? ravErreur(erreur) : toast('Ravelry n’a pas répondu. Ton journal est toujours dans ton carnet.');
      else if (j.erreur) toast('Ravelry n’a pas enregistré ton journal. Il est toujours dans ton carnet.');
      else if (!retouche) toast('Journal copié dans tes notes privées', true);
    }
  }
  montrer(id);
  if (enAttente(p).length || (journalAttend(p) && !j.erreur)) change(p);   // modifié pendant la copie
}
/* L'interrupteur, sous le journal. null : rien à proposer. */
function journalEtat(p) {
  const j = p.ravelry.journal;
  if (!synchro(p) || (!j && !p.notes.length)) return null;
  return {actif: !!j, texte: !j ? 'Dans tes notes privées, pour toi seul·e' : j.alerte ? 'La copie a été modifiée sur Ravelry. Touche ici pour décider.' : j.erreur ? 'Pas encore copié. Touche ici pour réessayer.'
    : journalAttend(p) ? (enLigne() ? 'Copie en cours…' : 'En attente d’internet') : 'Copié dans tes notes privées'};
}
/* La personne touche l'interrupteur. Rien ne change avant sa réponse. */
async function journalReglage(p) {
  const j = p.ravelry.journal;
  if (!R.connecte()) return connecter();
  if (!enLigne()) return toast('Une connexion internet est nécessaire.');
  if (!j) {
    if (!await ask({title: 'Copier ton journal sur Ravelry\u00a0?', text: 'Il sera ajouté à tes notes privées, que toi seul·e peux lire. Ce que tu y as déjà écrit est conservé. Tes prochaines notes seront copiées aussi.', html: `<div class="relire prive">${esc(texteJournal(p))}</div>`,
      buttons: [{label: 'Copier mon journal', value: true, cls: 'primary'}, cancelBtn]})) return;
    p.ravelry.journal = {texte: '', vu: 0, erreur: '', alerte: ''}; await garder(p); return copierJournal(p.id, {demande: true});
  }
  if (j.erreur && !j.alerte) { j.erreur = ''; return copierJournal(p.id, {demande: true}); }
  if (j.alerte) {
    const c = await ask({title: 'La copie de ton journal a été modifiée sur Ravelry', text: 'La remplacer par le journal de ton carnet effacera ces modifications.', buttons: [{label: 'Conserver celle de Ravelry', value: 'la', cls: 'primary'}, {label: 'Remplacer par mon journal', value: 'ici'}, PLUS_TARD]});
    if (c === 'ici') { j.alerte = ''; return copierJournal(p.id, {demande: true, forcer: true}); }
    if (c === 'la') { p.ravelry.journal = null; await garder(p); montrer(p.id); toast('Ravelry ne change pas. Ton journal n’y est plus copié.', true); }
    return;
  }
  const c = await ask({title: 'Ne plus copier ton journal sur Ravelry\u00a0?', text: 'Dans ton carnet, ton journal ne change pas.', buttons: [{label: 'Arrêter, et conserver la copie', value: 'garder', cls: 'primary'}, {label: 'Arrêter, et supprimer la copie', value: 'oter', cls: 'danger'}, cancelBtn]});
  if (!c) return;
  if (c === 'oter') {
    if (enVol.has(p.id)) return toast('Un échange avec Ravelry est en cours. Réessaie dans un instant.');
    enVol.add(p.id); p.enVol = true; montrer(p.id);
    let r, retouche = false;
    try { r = await R.notesPrivees(p.ravelry.id, t => { const k = couper(t); if (k.copie && k.copie !== j.texte) { retouche = true; return null; } return recoller(k, ''); }); } catch (e) {}
    finally { enVol.delete(p.id); delete p.enVol; montrer(p.id); }
    if (retouche) { j.alerte = 'retouche'; await garder(p); montrer(p.id); return toast('La copie a été modifiée sur Ravelry : elle n’est pas supprimée.'); }
    if (r !== 'ok' && r !== 'rien') return toast('Ravelry n’a pas supprimé la copie. Réessaie dans un instant.');
  }
  p.ravelry.journal = null; await garder(p); montrer(p.id); toast(c === 'oter' ? 'La copie est supprimée de Ravelry' : 'Ton journal n’est plus copié sur Ravelry', true);
}

/* ---------- Supprimer aussi sur Ravelry ---------- */
/* Deuxième question, avec une case à cocher. Ravelry d'abord : s'il refuse, le carnet garde tout. Rend true si c'est supprimé là-bas. */
async function supprimerPartout(p) {
  if (!R.connecte()) { connecter(); return false; }
  const hors = () => toast('Une connexion internet est nécessaire pour supprimer sur Ravelry. Rien n’est supprimé.');
  if (!enLigne()) { hors(); return false; }
  let r;
  try { toast('Un instant…'); r = await R.projet(p.ravelry.id); $('toast').classList.remove('on'); }
  catch (e) { if (e.statut !== 404) { ravErreur(e); return false; } }
  if (!r) return ask({title: 'Ce projet n’existe plus sur Ravelry', text: `Il reste à supprimer « ${p.nom} » de ton carnet.`, buttons: [{label: 'Supprimer de mon carnet', value: true, cls: 'danger'}, {label: 'Conserver mon projet', value: false}]});
  const oui = await new Promise(res => {
    feuille(`<h2>Supprimer aussi sur Ravelry ?</h2><p>« ${esc(r.nom || p.nom)} » sera supprimé de ton carnet et de ton compte Ravelry, avec sa description, ses photos et les commentaires reçus. Il ne sera pas possible de le retrouver.</p>
      <label class="comprend"><input id="supOui" type="checkbox"><span>J’ai compris, c’est définitif</span></label>
      <div class="btns"><button id="supOk" class="big danger" disabled>Supprimer des deux côtés</button><button id="supNon" class="big">Conserver mon projet</button></div>`);
    const guet = new MutationObserver(() => { if ($('dlg').hidden) fin(false); });
    const fin = v => { guet.disconnect(); if (!$('dlg').hidden) fermerFeuille(); res(v); };
    guet.observe($('dlg'), {attributeFilter: ['hidden']});
    $('supOui').onchange = e => { $('supOk').disabled = !e.target.checked; };
    $('supOk').onclick = () => fin(true); $('supNon').onclick = () => fin(false);
  });
  if (!oui) return false;
  if (enVol.has(p.id)) { toast('Un échange avec Ravelry est en cours. Réessaie dans un instant.'); return false; }
  clearTimeout(minuteurs.get(p.id)); minuteurs.delete(p.id);
  try { toast('Suppression…', false, true); await R.supprimerProjet(r.id); return true; }
  catch (e) { toast('Ravelry n’a pas confirmé la suppression. Le projet est conservé dans ton carnet.'); return false; }
}

/* ---------- La ligne Ravelry, sous les trois onglets d'un projet ---------- */
function ligne(p) {
  const r = p.ravelry, quand = r.vu && Date.now() - r.vu < 60000 ? 'à l’instant' : r.vu || r.maj ? new Date(r.vu || r.maj).toLocaleString('fr-FR', {day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit'}) : '';
  const attend = enAttente(p).length, tourne = !!p.enVol || (attend && enLigne() && R.connecte() && !r.erreur && !r.alerte);
  const [t, x] = p.enVol && !r.id ? ['Création sur Ravelry…', ''] : !r.id ? ['Ajouter à Ravelry', '']
    : r.alerte === 'disparu' ? ['Ce projet n’existe plus sur Ravelry', 'Touche ici pour décider quoi faire']
    : r.alerte ? ['Ton choix est attendu', 'Touche ici pour voir la différence avec Ravelry']
    : tourne ? [synchro(p) ? 'Synchronisation en cours…' : 'Mise à jour en cours…', attend ? majuscule(lister(enAttente(p).map(k => LE[k]))) : '']
    : attend && !R.connecte() ? ['Ton compte Ravelry est déconnecté', 'Touche ici pour te reconnecter']
    : attend && !enLigne() ? ['En attente d’internet', 'Ravelry sera mis à jour dès le retour de la connexion']
    : r.erreur ? ['Ravelry n’est pas à jour', 'Touche ici pour réessayer']
    : [synchro(p) ? 'Synchronisé avec Ravelry' : 'Importé de Ravelry', quand ? 'Dernière mise à jour : ' + quand : ''];
  return {html: (r.id ? C.pastille(r.mode) : '') + C.texteCarte(t, x) + (tourne ? '<i class="trace i-synchro tournant" aria-hidden="true"></i>' : ''), tourne, reessayer: !!r.erreur || (attend && !R.connecte())};
}
/* À l'ouverture d'un projet synchronisé : on envoie ce qui attend, et on regarde de temps en temps ce qui a changé là-bas. */
function ouvrir(p) {
  if (journalAttend(p) && R.connecte() && enLigne()) journalPlusTard(p.id);
  if (!synchro(p) || p.ravelry.alerte || !R.connecte() || !enLigne()) return;
  if (aEnvoyer(p).length || p.laines.some(x => x.ancien) || Date.now() - (p.ravelry.vu || 0) > RELIRE) synchroniser(p.id, {discret: true});
}
/* Modifications restées dans le téléphone (pas de réseau, application fermée trop vite). */
async function rattraper() {
  if (!R.connecte() || !enLigne()) return;
  for (const p of await S.listProjets()) if (!p.ravelry.alerte && aEnvoyer(p).length) await synchroniser(p.id, {discret: true});
  for (const p of await S.listProjets()) if (journalAttend(p)) await copierJournal(p.id);
}
addEventListener('online', () => { const o = ouvert(); if (o) montrer(o.id); rattraper(); });
addEventListener('offline', () => { const o = ouvert(); if (o) montrer(o.id); });

/* ---------- Des notes du journal à la description ---------- */
/* Deux écrans : choisir les notes, puis relire et retoucher le texte. Les notes du journal, elles, ne changent pas. */
function notesVersDesc(p, fini) {
  const l = p.notes.slice().sort((a, b) => a.t - b.t), ou = n => (n.section ? n.section + ', rang ' : 'Rang ') + n.rang;
  let prises = l.filter(n => !n.dansDesc), place = false, propose = '', retouche = '';
  const texte = () => { const t = prises.map(n => `${ou(n)} : ${n.texte}`).join('\n'); return p.desc && !place ? p.desc + '\n\n' + t : t; };
  const choisirNotes = () => {
    feuille(`<span class="letape">Étape 1 sur 2</span><h2>Quelles notes ajouter à la description ?</h2>${C.choix(l.map((n, i) => C.ligneCase(`value="${i}"`, n.texte, `<span class="ct">${n.dansDesc ? '<span class="deja"><i aria-hidden="true">✓</i>Déjà dans la description</span>' : ''}<span class="note">${esc(n.texte)}</span><span>${esc(new Date(n.t).toLocaleDateString('fr-FR', {day: 'numeric', month: 'long'}) + ' · ' + ou(n))}</span></span>`)))}
      ${p.desc ? `<h3>Ta description existe déjà</h3>${C.unSeul([['suite', 'Ajouter les notes à la suite', 'Ta description actuelle est conservée.'], ['place', 'Remplacer la description', 'Tu pourras reprendre la version précédente.']], place ? 'place' : 'suite', 'Où placer les notes')}` : ''}
      <div class="btns ibas"><button id="nSuite" class="big primary">Continuer</button></div>`);
    const cases = [...$('dlgBody').querySelectorAll('.choix input')];
    const maj = () => { prises = cases.filter(i => i.checked).map(i => l[+i.value]); $('nSuite').disabled = !prises.length; };
    cases.forEach(i => { i.checked = prises.includes(l[+i.value]); i.onchange = maj; }); maj();
    C.brancherUnSeul($('dlgBody'), v => { place = v === 'place'; });
    $('nSuite').onclick = relireTexte;
  };
  const relireTexte = () => {
    if (texte() !== propose) propose = retouche = texte();   // mêmes notes qu'avant le retour en arrière : les retouches sont toujours là
    feuille(`<button type="button" id="nRetour" class="lretour">‹ Retour</button><h2>Relis ta description</h2><p>Tu peux encore la modifier.${synchro(p) ? ' Elle sera aussi modifiée sur Ravelry.' : ''}</p>
      <textarea id="nTexte" rows="10" aria-label="Description"></textarea><div class="btns"><button id="nOk" class="big primary">Enregistrer la description</button></div>`);
    $('nTexte').value = retouche;
    $('nTexte').oninput = e => { retouche = e.target.value; $('nOk').disabled = !retouche.trim(); };
    $('nRetour').onclick = choisirNotes;
    $('nOk').onclick = () => {
      const ids = prises.map(n => n.id); ecrireDesc(p, retouche.trim(), place ? ids : [...p.notes.filter(n => n.dansDesc).map(n => n.id), ...ids]);
      fermerFeuille(); fini();
    };
  };
  choisirNotes();
}

return {MODES, CHAMPS, selonRangs, val, synchro, change, synchroniser, reglages, importer, publier, relier, ligne, ouvrir, rattraper, ecrireDesc, notesVersDesc, journalEtat, journalReglage, supprimerPartout};
};
