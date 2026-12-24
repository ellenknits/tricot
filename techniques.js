/*
 * Techniques et abréviations des patrons (dans l'onglet Outils). app.js crée l'écran avec window.creerTechniques(outils).
 * Une ligne : nom (nom anglais, en titre), texte (nom français), en et fr (abréviations, à droite) et alias (autres écritures, pour la recherche).
 */
'use strict';
window.creerTechniques = ({$, esc, derouler}) => {
const FAMILLES = [
  {nom: 'Monter', titre: 'Monter les mailles', liste: [
    {en: 'CO', nom: 'Long-tail cast on', texte: 'Montage à l\'anglaise', alias: 'cast on|longtail'},
    {en: 'CO', nom: 'Knitted cast on', texte: 'Montage tricoté', alias: 'cast on'}]},
  {nom: 'De base', titre: 'Mailles de base', liste: [
    {en: 'k', nom: 'Knit', texte: 'Maille endroit', fr: 'end', alias: 'm end|m endroit'},
    {en: 'p', nom: 'Purl', texte: 'Maille envers', fr: 'env', alias: 'm env|m envers'},
    {en: 'sl', nom: 'Slip', texte: 'Maille glissée', fr: 'gl', alias: 'glisser|sl1|gl1'},
    {en: 'tbl', nom: 'Through back loop', texte: 'Maille torse', fr: 'torse', alias: 'ktbl|k tbl'}]},
  {nom: 'Augmenter', titre: 'Augmenter', liste: [
    {en: 'yo', nom: 'Yarn over', texte: 'Jeté', fr: 'jeté', alias: 'j|jt|yfwd'},
    {en: 'M1L', nom: 'Make one left', texte: 'Augmentation intercalaire à gauche', fr: 'aug-g', alias: 'm1|aug int'},
    {en: 'M1R', nom: 'Make one right', texte: 'Augmentation intercalaire à droite', fr: 'aug-d', alias: 'aug int'},
    {en: 'kfb', nom: 'Knit front and back', texte: 'Deux mailles dans une', fr: 'endX2', alias: 'k1fb'}]},
  {nom: 'Diminuer', titre: 'Diminuer', liste: [
    {en: 'k2tog', nom: 'Knit two together', texte: '2 mailles ensemble à l\'endroit', fr: '2 m ens end', alias: '2end-ens|2 m ens à l\'end'},
    {en: 'ssk', nom: 'Slip, slip, knit', texte: 'Glisser, glisser, tricoter', fr: 'GGT'},
    {en: 'skp', nom: 'Slip, knit, pass over', texte: 'Surjet simple', fr: 'SS', alias: 's1k1p|sl1 k1 psso'},
    {en: 'sk2p', nom: 'Slip, knit two together, pass over', texte: 'Surjet double', fr: 'SD', alias: 'sl1 k2tog psso'},
    {en: 'p2tog', nom: 'Purl two together', texte: '2 mailles ensemble à l\'envers', fr: '2 m ens env', alias: '2env-ens|2 m ens à l\'env'}]},
  {nom: 'Torsades', titre: 'Torsades', liste: [
    {en: 'C4F', nom: 'Cable 4 front', texte: 'Torsade à gauche', alias: 'cable front|2/2 LC'},
    {en: 'C4B', nom: 'Cable 4 back', texte: 'Torsade à droite', alias: 'cable back|2/2 RC'}]},
  {nom: 'Rangs raccourcis', titre: 'Rangs raccourcis', liste: [
    {en: 'DS', nom: 'German short rows', texte: 'Rangs raccourcis à l\'allemande', alias: 'GSR|double stitch|maille double|gl1-gsr'}]},
  {nom: 'Finir', titre: 'Finir', liste: [
    {en: 'BO', nom: 'Bind off', texte: 'Rabattre les mailles', fr: 'rab', alias: 'cast off'},
    {en: 'pu', nom: 'Pick up and knit', texte: 'Relever des mailles', alias: 'puk|pick up'},
    {nom: 'Kitchener stitch', texte: 'Grafting', alias: 'greffage'}]},
];
const plat = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\s.,']+/g, '');
const cle = t => plat([t.en, t.nom, t.texte, t.fr, t.alias].join('|'));
let filtre = '';

function lister(anime) {
  const q = plat($('tCherche').value);
  const groupes = FAMILLES.filter(f => q || !filtre || f.nom === filtre)
    .map(f => ({...f, liste: f.liste.filter(t => !q || cle(t).includes(q))})).filter(f => f.liste.length);
  $('tFiltres').hidden = !!q;
  $('tFiltres').innerHTML = [['', 'Toutes'], ...FAMILLES.map(f => [f.nom, f.nom])].map(([v, n]) => `<button data-f="${esc(v)}" aria-pressed="${v === filtre}">${esc(n)}</button>`).join('');
  $('tListe').innerHTML = groupes.map(f => `<section class="tfamille"><h2>${esc(f.titre)}</h2><ul>${f.liste.map(t =>
    `<li><div class="ct"><strong lang="en">${esc(t.nom)}</strong><span>${esc(t.texte)}</span></div><div class="tabr">${t.en ? `<b class="en" lang="en">${esc(t.en)}</b>` : ''}${t.fr ? `<b>${esc(t.fr)}</b>` : ''}</div></li>`).join('')}</ul></section>`).join('')
    || '<p class="lvide">Aucune technique avec ce mot.</p>';
  if (anime) derouler($('tListe').querySelectorAll('section'));
}
$('tCherche').oninput = () => lister(false);
$('tFiltres').onclick = e => { const b = e.target.closest('[data-f]'); if (!b) return; const x = $('tFiltres').scrollLeft; filtre = b.dataset.f; lister(true); $('tFiltres').scrollLeft = x; };
return {afficher: () => lister(false)};
};
