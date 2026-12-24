/*
 * Guide des techniques (dans l'onglet Outils). app.js crée l'écran avec window.creerTechniques(outils).
 * Une technique : nom, fr et en (abréviations des patrons), nomEn, alias (autres écritures, pour la recherche),
 * puis but, etapes [dessin, texte], fini (dessin du résultat) et savoir. Les dessins sont dans techniques-dessins.js.
 */
'use strict';
window.creerTechniques = ({$, esc, feuille, derouler}) => {
const FAMILLES = [
  {nom: 'Monter', titre: 'Monter les mailles', liste: [
    {nom: 'Montage à l\'anglaise', nomEn: 'long-tail cast on', en: 'CO'},
    {nom: 'Montage tricoté', nomEn: 'knitted cast on', en: 'CO'}]},
  {nom: 'De base', titre: 'Mailles de base', liste: [
    {nom: 'Maille endroit', nomEn: 'knit', fr: 'end', en: 'k', alias: 'm end m. endroit',
      but: 'La maille de base. Vue de face, elle forme un V.',
      etapes: [
        ['endPique', 'Garde le fil derrière. Pique l\'aiguille droite dans la première maille, par devant, de gauche à droite.'],
        ['endFil', 'Passe le fil autour de l\'aiguille droite : par dessous, puis par devant.'],
        ['endFini', 'Ramène ce fil à travers la maille, puis lâche l\'ancienne maille de l\'aiguille gauche.']],
      savoir: 'Que des mailles endroit à tous les rangs, en aller-retour, donnent du point mousse.'},
    {nom: 'Maille envers', nomEn: 'purl', fr: 'env', en: 'p'},
    {nom: 'Maille glissée', nomEn: 'slip', fr: 'gl', en: 'sl'},
    {nom: 'Maille torse', nomEn: 'through back loop', fr: 'torse', en: 'tbl', alias: 'ktbl'}]},
  {nom: 'Augmenter', titre: 'Augmenter', liste: [
    {nom: 'Jeté', nomEn: 'yarn over', fr: 'j', en: 'yo'},
    {nom: 'Augmentation intercalaire à gauche', nomEn: 'make one left', fr: 'aug-g', en: 'M1L'},
    {nom: 'Augmentation intercalaire à droite', nomEn: 'make one right', fr: 'aug-d', en: 'M1R'},
    {nom: 'Deux mailles dans une', nomEn: 'knit front and back', fr: 'end x2', en: 'kfb'}]},
  {nom: 'Diminuer', titre: 'Diminuer', liste: [
    {nom: '2 mailles ensemble à l\'endroit', nomEn: 'knit two together', fr: '2 m ens end', en: 'k2tog', alias: '2end-ens 2 ens',
      but: 'Enlève une maille. La diminution penche vers la droite.',
      etapes: [
        ['k2Pique', 'Pique l\'aiguille droite dans les deux premières mailles à la fois, comme pour une maille endroit.'],
        ['k2Fini', 'Tricote-les ensemble, comme une seule maille. La maille de gauche passe devant l\'autre.']],
      savoir: 'Pour une diminution qui penche vers la gauche, fais un GGT (ssk).'},
    {nom: 'Glisser, glisser, tricoter', nomEn: 'slip, slip, knit', fr: 'GGT', en: 'ssk'},
    {nom: 'Surjet simple', nomEn: 'slip, knit, pass over', fr: 'SS', en: 'skp', alias: 's1k1p'},
    {nom: 'Surjet double', nomEn: 'slip, knit two together, pass over', fr: 'SD', en: 'sk2p'},
    {nom: '2 mailles ensemble à l\'envers', nomEn: 'purl two together', fr: '2 m ens env', en: 'p2tog', alias: '2env-ens'}]},
  {nom: 'Torsades', titre: 'Torsades', liste: [
    {nom: 'Torsade à gauche', nomEn: 'cable front', en: 'C4F'},
    {nom: 'Torsade à droite', nomEn: 'cable back', en: 'C4B'}]},
  {nom: 'Rangs raccourcis', titre: 'Rangs raccourcis', liste: [
    {nom: 'Rangs raccourcis à l\'allemande', nomEn: 'german short rows', en: 'GSR', alias: 'ds maille double'}]},
  {nom: 'Finir', titre: 'Finir', liste: [
    {nom: 'Rabattre', nomEn: 'bind off', fr: 'rab', en: 'BO', alias: 'cast off'},
    {nom: 'Relever des mailles', nomEn: 'pick up and knit', en: 'puk'},
    {nom: 'Grafting', nomEn: 'Kitchener stitch'}]},
];
const toutes = FAMILLES.flatMap(f => f.liste.map(t => ({...t, famille: f.nom})));
const plat = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\s.,']+/g, '');
const cle = t => plat([t.nom, t.nomEn, t.fr, t.en, t.alias].join('|'));
let filtre = '';

const dessin = n => `<div class="tdessin">${window.DESSINS[n]}</div>`;
function fiche(t) {
  const abrev = (ou, a, nom) => a ? `<div${nom ? ' class="en"' : ''}><span>${ou}</span><b>${esc(a)}</b>${nom ? `<small>${esc(nom)}</small>` : ''}</div>` : '';
  feuille(`<h2>${esc(t.nom)}</h2><div class="tabrev">${abrev('En français', t.fr)}${abrev('En anglais', t.en, t.nomEn)}</div>
    <p>${esc(t.but)}</p>
    <ol class="tetapes">${t.etapes.map(([d, texte]) => `<li>${dessin(d)}<p>${esc(texte)}</p></li>`).join('')}</ol>
    <p class="tcouleurs"><i class="t"></i>maille travaillée<i class="b"></i>fil neuf</p>
    <p class="tsavoir"><b>À savoir.</b> ${esc(t.savoir)}</p>`);
}
function lister(anime) {
  const q = plat($('tCherche').value);
  const groupes = FAMILLES.filter(f => q || !filtre || f.nom === filtre)
    .map(f => ({...f, liste: f.liste.filter(t => !q || cle(t).includes(q))})).filter(f => f.liste.length);
  $('tFiltres').hidden = !!q;
  $('tFiltres').innerHTML = [['', 'Toutes'], ...FAMILLES.map(f => [f.nom, f.nom])].map(([v, n]) => `<button data-f="${esc(v)}" aria-pressed="${v === filtre}">${esc(n)}</button>`).join('');
  $('tListe').innerHTML = groupes.map(f => `<section class="tfamille"><h2>${esc(f.titre)}</h2><ul>${f.liste.map(t =>
    `<li><button data-t="${toutes.findIndex(x => x.nom === t.nom)}"${t.etapes ? '' : ' disabled'}><span class="ct"><strong>${esc(t.nom)}</strong><span>${esc(t.nomEn)}</span></span><span class="tmini">${t.fr ? `<b>${esc(t.fr)}</b>` : ''}${t.en ? `<b class="en">${esc(t.en)}</b>` : ''}</span></button></li>`).join('')}</ul></section>`).join('')
    || '<p class="lvide">Aucune technique avec ce mot. Essaie l\'abréviation écrite dans ton patron.</p>';
  if (anime) derouler($('tListe').querySelectorAll('section'));
}
$('tCherche').oninput = () => lister(false);
$('tFiltres').onclick = e => { const b = e.target.closest('[data-f]'); if (!b) return; const x = $('tFiltres').scrollLeft; filtre = b.dataset.f; lister(true); $('tFiltres').scrollLeft = x; };
$('tListe').onclick = e => { const b = e.target.closest('[data-t]'); if (b) fiche(toutes[b.dataset.t]); };
return {afficher: () => lister(false)};
};
