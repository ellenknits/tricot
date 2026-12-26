/*
 * Le modèle, la taille et les aiguilles d'un projet : trois lignes à toucher dans ses infos.
 * app.js le crée avec window.creerDetails(outils). Pour l'envoi à Ravelry, voir lien.js et ravelry.js.
 *   p.patron = {id, nom} (id : le modèle dans Ravelry, null si le nom est écrit à la main), p.taille = texte, p.aiguilles = « 3,5 mm, 4 mm ».
 */
'use strict';
window.creerDetails = ({change, chercher}) => {
const S = window.Store, R = window.Ravelry, C = window.Composants;
const {$, esc, toast, ask, feuille, fermerFeuille} = C;
/* Les tailles d'aiguilles courantes, quand on ne connaît pas celles de Ravelry. */
const TAILLES = [2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75, 4, 4.5, 5, 5.5, 6, 6.5, 7, 8, 9, 10, 12, 15];
const enLigne = () => R.pret && R.connecte() && navigator.onLine !== false;
const suivi = p => p.ravelry.mode === 'synchro' ? '<p class="hint">Ton projet sur Ravelry sera mis à jour.</p>' : '';

function afficher(p) {
  $('patronNom').textContent = p.patron.nom || 'À remplir'; $('taille').textContent = p.taille || 'À remplir'; $('aiguilles').textContent = p.aiguilles || 'À remplir';
}
const garder = (p, k, v) => { fermerFeuille(); if (JSON.stringify(v) === JSON.stringify(p[k])) return; p[k] = v; change(p); };

async function taille(p) {
  const r = await ask({title: 'Quelle taille tricotes-tu ?', html: suivi(p), fields: [{label: 'Taille', value: p.taille, placeholder: 'Ex. M, 38, 90 cm de tour'}], buttons: [{label: 'Enregistrer', value: true, cls: 'primary'}, C.cancelBtn]});
  if (r) garder(p, 'taille', r[0].trim());
}

async function aiguilles(p) {
  let connues = null;
  if (p.ravelry.mode === 'synchro' && R.connecte()) connues = await R.taillesAiguilles().catch(() => null);
  const prises = new Set(p.aiguilles.split(', ').filter(Boolean));
  const toutes = S.aiguilles([...(connues ? connues.map(x => x.mm).filter(n => n >= 1.5 && n <= 25) : TAILLES).map(n => `${n} mm`), ...prises]).split(', ');
  feuille(`<h2>Quelles aiguilles&nbsp;?</h2><p>Tu peux en choisir plusieurs, par exemple pour les côtes et pour le corps.</p>
    <div class="tailles" role="group" aria-label="Taille des aiguilles, en millimètres">${toutes.map(t => `<button type="button" data-t="${esc(t)}" aria-pressed="${prises.has(t)}">${esc(t)}</button>`).join('')}</div>
    ${suivi(p)}<div class="btns ibas"><button id="aigOk" class="big primary">Enregistrer</button></div>`);
  $('dlgBody').querySelectorAll('[data-t]').forEach(b => { b.onclick = () => { const t = b.dataset.t, on = !prises.has(t); on ? prises.add(t) : prises.delete(t); b.setAttribute('aria-pressed', on); }; });
  $('aigOk').onclick = () => garder(p, 'aiguilles', S.aiguilles([...prises]));
}

function patron(p) {
  if (!enLigne()) return patronMain(p);
  const etat = {q: p.patron.nom, res: [], chercher: q => R.chercherModeles(q), aucun: 'Aucun modèle trouvé.'};
  feuille(`<h2>Quel modèle tricotes-tu&nbsp;?</h2>${chercher.champ(etat.q, 'Nom du modèle, ou de la personne qui l’a créé', 'Ex. ranunculus')}${suivi(p)}
    <div class="btns"><button id="patMain" class="big">Je ne le trouve pas, je l’écris</button>${p.patron.nom ? '<button id="patOte" class="link">Retirer le modèle</button>' : ''}</div>`);
  chercher.brancher(etat, y => garder(p, 'patron', {id: y.id, nom: y.nom}), 'Tu peux écrire le nom du modèle.');
  $('patMain').onclick = () => patronMain(p, $('lq').value.trim());
  if ($('patOte')) $('patOte').onclick = () => garder(p, 'patron', {id: null, nom: ''});
}
async function patronMain(p, nom = p.patron.nom) {
  const r = await ask({title: 'Quel modèle tricotes-tu ?', html: suivi(p), fields: [{label: 'Nom du modèle', value: nom}], buttons: [{label: 'Enregistrer', value: true, cls: 'primary'}, C.cancelBtn]});
  if (r) garder(p, 'patron', r[0].trim() === p.patron.nom ? p.patron : {id: null, nom: r[0].trim()});
}
return {afficher, taille, aiguilles, patron};
};
