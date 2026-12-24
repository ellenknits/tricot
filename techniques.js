/*
 * Abréviations des patrons (dans l'onglet Outils). app.js crée l'écran avec window.creerTechniques(outils).
 * Une ligne : en (abréviation anglaise, en titre), nom (nom anglais entier), texte (nom français, petite explication),
 * fr (abréviation française, si elle existe) et alias (autres écritures, pour la recherche).
 */
'use strict';
window.creerTechniques = ({$, esc, derouler}) => {
const FAMILLES = [
  {nom: 'Monter', titre: 'Monter les mailles', liste: [
    {en: 'CO', nom: 'long-tail cast on', texte: 'Montage à l\'anglaise', alias: 'cast on|longtail'},
    {en: 'CO', nom: 'knitted cast on', texte: 'Montage tricoté', alias: 'cast on'}]},
  {nom: 'De base', titre: 'Mailles de base', liste: [
    {en: 'k', nom: 'knit', texte: 'Maille endroit', fr: 'end', alias: 'm end|m endroit'},
    {en: 'p', nom: 'purl', texte: 'Maille envers', fr: 'env', alias: 'm env|m envers'},
    {en: 'sl', nom: 'slip', texte: 'Maille glissée, sans la tricoter', fr: 'gl', alias: 'glisser|sl1|gl1'},
    {en: 'tbl', nom: 'through back loop', texte: 'Maille torse, tricotée dans le brin arrière', fr: 'torse', alias: 'ktbl|k tbl'}]},
  {nom: 'Augmenter', titre: 'Augmenter', liste: [
    {en: 'yo', nom: 'yarn over', texte: 'Jeté, laisse un petit trou décoratif', fr: 'jeté', alias: 'j|jt|yfwd'},
    {en: 'M1L', nom: 'make one left', texte: 'Augmentation intercalaire, penche à gauche', fr: 'aug-g', alias: 'm1|aug int'},
    {en: 'M1R', nom: 'make one right', texte: 'Augmentation intercalaire, penche à droite', fr: 'aug-d', alias: 'aug int'},
    {en: 'kfb', nom: 'knit front and back', texte: 'Tricoter deux fois la même maille, devant puis derrière', fr: 'endX2', alias: 'k1fb'}]},
  {nom: 'Diminuer', titre: 'Diminuer', liste: [
    {en: 'k2tog', nom: 'knit two together', texte: '2 mailles ensemble à l\'endroit, penche à droite', fr: '2 m ens end', alias: '2end-ens|2 m ens à l\'end'},
    {en: 'ssk', nom: 'slip, slip, knit', texte: 'Glisser, glisser, tricoter ensemble, penche à gauche', fr: 'GGT'},
    {en: 'skp', nom: 'slip, knit, pass over', texte: 'Surjet simple, penche à gauche', fr: 'SS', alias: 's1k1p|sl1 k1 psso'},
    {en: 'sk2p', nom: 'slip, knit two together, pass over', texte: 'Surjet double, enlève 2 mailles', fr: 'SD', alias: 'sl1 k2tog psso'},
    {en: 'p2tog', nom: 'purl two together', texte: '2 mailles ensemble à l\'envers', fr: '2 m ens env', alias: '2env-ens|2 m ens à l\'env'}]},
  {nom: 'Torsades', titre: 'Torsades', liste: [
    {en: 'C4F', nom: 'cable 4 front', texte: 'Torsade à gauche, 2 mailles attendent devant', alias: 'cable front|2/2 LC'},
    {en: 'C4B', nom: 'cable 4 back', texte: 'Torsade à droite, 2 mailles attendent derrière', alias: 'cable back|2/2 RC'}]},
  {nom: 'Rangs raccourcis', titre: 'Rangs raccourcis', liste: [
    {en: 'DS', nom: 'double stitch', texte: 'Maille double des rangs raccourcis à l\'allemande', alias: 'GSR|german short rows|gl1-gsr'}]},
  {nom: 'Finir', titre: 'Finir', liste: [
    {en: 'BO', nom: 'bind off', texte: 'Rabattre les mailles', fr: 'rab', alias: 'cast off'},
    {en: 'pu', nom: 'pick up and knit', texte: 'Relever des mailles le long d\'un bord', alias: 'puk|pick up'},
    {en: 'Kitchener stitch', texte: 'Grafting, couture invisible maille à maille', alias: 'greffage'}]},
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
    `<li><div class="ct"><strong lang="en">${esc(t.en)}${t.nom ? ` <small>${esc(t.nom)}</small>` : ''}</strong><span>${esc(t.texte)}</span></div>${t.fr ? `<b>${esc(t.fr)}</b>` : ''}</li>`).join('')}</ul></section>`).join('')
    || '<p class="lvide">Pas d\'abréviation avec ce mot.</p>';
  if (anime) derouler($('tListe').querySelectorAll('section'));
}
$('tCherche').oninput = () => lister(false);
$('tFiltres').onclick = e => { const b = e.target.closest('[data-f]'); if (!b) return; const x = $('tFiltres').scrollLeft; filtre = b.dataset.f; lister(true); $('tFiltres').scrollLeft = x; };
return {afficher: () => lister(false)};
};
