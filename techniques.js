/*
 * Guide des techniques (dans l'onglet Outils). app.js crée l'écran avec window.creerTechniques(outils).
 * Une technique : nom, fr et en (abréviations des patrons), nomEn, alias (autres écritures, pour la recherche),
 * puis but, etapes [dessin ou null, texte], couleurs (légende orange, bleu) et savoir. Les dessins sont dans techniques-dessins.js.
 */
'use strict';
window.creerTechniques = ({$, esc, feuille, derouler}) => {
const LANCE = 'Pique l\'aiguille droite dans la première maille, par devant, de gauche à droite.';
const FAMILLES = [
  {nom: 'Monter', titre: 'Monter les mailles', liste: [
    {nom: 'Montage à l\'anglaise', nomEn: 'long-tail cast on', en: 'CO', alias: 'cast on longtail',
      but: 'Le montage le plus courant : rapide, net et un peu élastique.',
      etapes: [
        ['coFronde', 'Garde un long bout de fil, environ trois fois la largeur du tricot. Fais un nœud coulant sur l\'aiguille. Passe le bout libre autour du pouce, et le fil de la pelote sur l\'index.'],
        ['coTrajet', 'Passe l\'aiguille sous le fil du pouce, attrape le fil de l\'index par-dessus, puis reviens dans la boucle du pouce.'],
        ['coFini', 'Retire le pouce et tire sur le bout libre pour serrer. Recommence pour chaque maille.']],
      couleurs: ['fil du pouce', 'fil de l\'index'],
      savoir: 'Si ton bord est trop serré, monte les mailles sur une aiguille plus grosse.'},
    {nom: 'Montage tricoté', nomEn: 'knitted cast on', en: 'CO', alias: 'cast on',
      but: 'Pratique pour ajouter des mailles en cours d\'ouvrage, sans calculer la longueur de fil.',
      etapes: [
        ['endPique', 'Mets un nœud coulant sur l\'aiguille gauche. Pique dedans avec la droite, comme pour une maille endroit.'],
        ['endFil', 'Passe le fil autour de l\'aiguille droite et ramène-le à travers la maille, sans lâcher l\'ancienne.'],
        ['ctFini', 'Pose la boucle neuve sur l\'aiguille gauche. C\'est la maille suivante : recommence dedans.']],
      savoir: 'Le bord est souple. Serre un peu chaque maille pour qu\'il ne baille pas.'}]},
  {nom: 'De base', titre: 'Mailles de base', liste: [
    {nom: 'Maille endroit', nomEn: 'knit', fr: 'end', en: 'k', alias: 'm end m. endroit',
      but: 'La maille de base. Vue de face, elle forme un V.',
      etapes: [
        ['endPique', 'Garde le fil derrière. ' + LANCE],
        ['endFil', 'Passe le fil autour de l\'aiguille droite : par dessous, puis par devant.'],
        ['endFini', 'Ramène ce fil à travers la maille, puis lâche l\'ancienne maille de l\'aiguille gauche.']],
      savoir: 'Que des mailles endroit à tous les rangs, en aller-retour, donnent du point mousse.'},
    {nom: 'Maille envers', nomEn: 'purl', fr: 'env', en: 'p', alias: 'm env m. envers',
      but: 'L\'inverse de la maille endroit. Vue de face, elle forme une petite barre.',
      etapes: [
        ['envPique', 'Mets le fil devant. Pique l\'aiguille droite dans la première maille, de droite à gauche. Elle reste devant l\'aiguille gauche.'],
        ['envFil', 'Passe le fil autour de l\'aiguille droite : par-dessus, puis par derrière.'],
        ['envFini', 'Repousse ce fil vers l\'arrière à travers la maille, puis lâche l\'ancienne maille.']],
      savoir: 'Un rang endroit, un rang envers, en aller-retour : c\'est le jersey.'},
    {nom: 'Maille glissée', nomEn: 'slip', fr: 'gl', en: 'sl', alias: 'glisser sl1 gl1',
      but: 'La maille change d\'aiguille sans être tricotée.',
      etapes: [
        ['envPique', 'Pique l\'aiguille droite de droite à gauche, comme pour une maille envers.'],
        ['glFini', 'Fais-la passer sur l\'aiguille droite et continue. La maille s\'étire sur deux rangs, le fil passe derrière.']],
      savoir: 'Sans précision, glisse comme à l\'envers. Le patron dit « comme à l\'endroit » (knitwise) quand il faut faire l\'inverse. Fil derrière se note wyib, fil devant wyif.'},
    {nom: 'Maille torse', nomEn: 'through back loop', fr: 'torse', en: 'tbl', alias: 'ktbl k tbl',
      but: 'Une maille endroit dont les deux brins se croisent. Elle est plus serrée et plus marquée.',
      etapes: [
        ['torsPique', 'Pique l\'aiguille droite dans le brin arrière de la maille, celui qui est derrière l\'aiguille gauche.'],
        ['torsFini', 'Tricote-la à l\'endroit. La maille du dessous se croise.']],
      savoir: 'On la trouve souvent dans les côtes torses, pour un bord bien net.'}]},
  {nom: 'Augmenter', titre: 'Augmenter', liste: [
    {nom: 'Jeté', nomEn: 'yarn over', fr: 'jeté', en: 'yo', alias: 'j jt yfwd',
      but: 'Ajoute une maille et forme un petit trou décoratif. C\'est la base de la dentelle.',
      etapes: [
        ['jeteFil', 'Entre deux mailles, ramène le fil devant, puis passe-le par-dessus l\'aiguille droite vers l\'arrière.'],
        ['jeteFini', 'Continue à tricoter. Au rang suivant, tricote le jeté comme une maille normale.']],
      savoir: 'Si le nombre de mailles ne doit pas changer, le patron place une diminution à côté du jeté.'},
    {nom: 'Augmentation intercalaire à gauche', nomEn: 'make one left', fr: 'aug-g', en: 'M1L', alias: 'm1 aug int',
      but: 'Ajoute une maille presque invisible, qui penche vers la gauche.',
      etapes: [
        ['auggLeve', 'Repère le brin entre deux mailles. Soulève-le avec l\'aiguille gauche, en piquant de l\'avant vers l\'arrière.'],
        ['auggFini', 'Tricote ce brin à l\'endroit dans son brin arrière. Il se croise et ne laisse pas de trou.']],
      savoir: 'Si le patron écrit seulement M1, fais celle-ci.'},
    {nom: 'Augmentation intercalaire à droite', nomEn: 'make one right', fr: 'aug-d', en: 'M1R', alias: 'aug int',
      but: 'Ajoute une maille presque invisible, qui penche vers la droite.',
      etapes: [
        ['augdLeve', 'Repère le brin entre deux mailles. Soulève-le avec l\'aiguille gauche, en piquant de l\'arrière vers l\'avant.'],
        ['augdFini', 'Tricote ce brin à l\'endroit dans son brin avant. Il se croise dans l\'autre sens.']],
      savoir: 'C\'est un peu serré, c\'est normal. Si tu vois un trou, le brin n\'est pas croisé.'},
    {nom: 'Deux mailles dans une', nomEn: 'knit front and back', fr: 'endX2', en: 'kfb', alias: 'k1fb',
      but: 'Ajoute une maille en tricotant deux fois la même. Elle laisse une petite barre.',
      etapes: [
        ['endFil', 'Tricote la maille à l\'endroit, mais ne la lâche pas de l\'aiguille gauche.'],
        ['torsPique', 'Pique dans le brin arrière de la même maille et tricote-la encore une fois.'],
        ['kfbFini', 'Lâche l\'ancienne maille. Deux mailles neuves en sortent.']],
      savoir: 'La petite barre se voit sur le jersey. Elle se fond dans le point mousse.'}]},
  {nom: 'Diminuer', titre: 'Diminuer', liste: [
    {nom: '2 mailles ensemble à l\'endroit', nomEn: 'knit two together', fr: '2 m ens end', en: 'k2tog', alias: '2end-ens 2 m ens à l\'end|2 mailles ens',
      but: 'Enlève une maille. La diminution penche vers la droite.',
      etapes: [
        ['k2Pique', 'Pique l\'aiguille droite dans les deux premières mailles à la fois, comme pour une maille endroit.'],
        ['k2Fini', 'Tricote-les ensemble, comme une seule maille. La maille de gauche passe devant l\'autre.']],
      savoir: 'Pour une diminution qui penche vers la gauche, fais un GGT (ssk).'},
    {nom: 'Glisser, glisser, tricoter', nomEn: 'slip, slip, knit', fr: 'GGT', en: 'ssk',
      but: 'Enlève une maille. La diminution penche vers la gauche.',
      etapes: [
        ['sskGlisse', 'Glisse une maille sur l\'aiguille droite, comme pour la tricoter à l\'endroit. Glisse la suivante de la même façon.'],
        ['sskPique', 'Pique l\'aiguille gauche dans ces deux mailles, par devant, de gauche à droite.'],
        ['sskFini', 'Tricote-les ensemble. La maille de droite passe devant l\'autre.']],
      savoir: 'C\'est le miroir de 2 m ens end (k2tog). Les patrons les utilisent souvent par paire.'},
    {nom: 'Surjet simple', nomEn: 'slip, knit, pass over', fr: 'SS', en: 'skp', alias: 's1k1p sl1 k1 psso',
      but: 'Enlève une maille. La diminution penche vers la gauche.',
      etapes: [
        ['sskGlisse', 'Glisse une maille sur l\'aiguille droite, comme pour la tricoter à l\'endroit.'],
        ['ssPasse', 'Tricote la maille suivante. Avec l\'aiguille gauche, passe la maille glissée par-dessus.'],
        ['sskFini', 'Il reste une maille. Celle que tu as glissée est devant.']],
      savoir: 'Le résultat ressemble au GGT (ssk). Tu peux remplacer l\'un par l\'autre.'},
    {nom: 'Surjet double', nomEn: 'slip, knit two together, pass over', fr: 'SD', en: 'sk2p', alias: 'sl1 k2tog psso',
      but: 'Enlève deux mailles d\'un coup. La diminution penche vers la gauche.',
      etapes: [
        ['sskGlisse', 'Glisse une maille sur l\'aiguille droite, comme pour la tricoter à l\'endroit.'],
        ['k2Pique', 'Tricote les deux mailles suivantes ensemble à l\'endroit.'],
        ['ssPasse', 'Avec l\'aiguille gauche, passe la maille glissée par-dessus.'],
        ['sdFini', 'Trois mailles n\'en font plus qu\'une.']],
      savoir: 'En dentelle, il est souvent entouré de deux jetés, pour garder le même nombre de mailles.'},
    {nom: '2 mailles ensemble à l\'envers', nomEn: 'purl two together', fr: '2 m ens env', en: 'p2tog', alias: '2env-ens 2 m ens à l\'env',
      but: 'Enlève une maille sur un rang envers. Vue sur l\'endroit, elle penche vers la droite.',
      etapes: [
        ['env2Pique', 'Fil devant, pique l\'aiguille droite dans les deux premières mailles à la fois, de droite à gauche.'],
        ['env2Fini', 'Tricote-les ensemble à l\'envers. Le dessin montre le côté envers du tricot.']],
      savoir: 'Sur l\'endroit, elle ressemble à 2 m ens end (k2tog).'}]},
  {nom: 'Torsades', titre: 'Torsades', liste: [
    {nom: 'Torsade à gauche', nomEn: 'cable 4 front', en: 'C4F', alias: 'cable front 2/2 LC',
      but: 'Croise deux mailles par-dessus deux autres. La torsade monte vers la gauche.',
      etapes: [
        ['c4fAttend', 'Glisse 2 mailles sur l\'aiguille à torsades et laisse-les attendre devant le tricot.'],
        ['c4fFini', 'Tricote les 2 mailles suivantes à l\'endroit, puis les 2 mailles qui attendaient.']],
      couleurs: ['mailles qui attendent'],
      savoir: 'Le chiffre donne le nombre total de mailles : C6F se fait avec 3 et 3.'},
    {nom: 'Torsade à droite', nomEn: 'cable 4 back', en: 'C4B', alias: 'cable back 2/2 RC',
      but: 'Croise deux mailles par-dessous deux autres. La torsade monte vers la droite.',
      etapes: [
        ['c4bAttend', 'Glisse 2 mailles sur l\'aiguille à torsades et laisse-les attendre derrière le tricot.'],
        ['c4bFini', 'Tricote les 2 mailles suivantes à l\'endroit, puis les 2 mailles qui attendaient.']],
      couleurs: ['mailles qui attendent'],
      savoir: 'Pour t\'en souvenir : devant, ça part à gauche ; derrière, ça part à droite.'}]},
  {nom: 'Rangs raccourcis', titre: 'Rangs raccourcis', liste: [
    {nom: 'Rangs raccourcis à l\'allemande', nomEn: 'german short rows', en: 'DS', alias: 'GSR gl1-gsr maille double double stitch',
      but: 'Tricote une partie du rang seulement, pour donner du volume : une encolure, un talon.',
      etapes: [
        ['dsGlisse', 'Tricote jusqu\'à l\'endroit indiqué, puis tourne. Mets le fil devant et glisse la première maille, comme à l\'envers.'],
        ['dsDouble', 'Tire le fil vers le haut, par-dessus l\'aiguille, puis vers l\'arrière. La maille montre deux brins : c\'est la maille double. Continue le rang.'],
        ['dsEnsemble', 'Plus tard, quand tu la retrouves, tricote ses deux brins ensemble, comme une seule maille.']],
      couleurs: ['maille double', 'fil'],
      savoir: 'Si le rang continue à l\'envers, ramène le fil devant avant de tricoter. Une maille double compte pour une seule maille.'}]},
  {nom: 'Finir', titre: 'Finir', liste: [
    {nom: 'Rabattre', nomEn: 'bind off', fr: 'rab', en: 'BO', alias: 'cast off',
      but: 'Ferme les mailles à la fin du tricot, pour qu\'il ne se défasse pas.',
      etapes: [
        ['rabPasse', 'Tricote 2 mailles. Avec l\'aiguille gauche, passe la première par-dessus la deuxième. Il en reste une.'],
        ['rabFini', 'Tricote une maille et recommence. À la fin, coupe le fil et passe-le dans la dernière maille.']],
      couleurs: ['mailles à rabattre', 'bord rabattu'],
      savoir: 'Rabats sans serrer, ou prends une aiguille plus grosse. Les patrons britanniques disent « cast off ».'},
    {nom: 'Relever des mailles', nomEn: 'pick up and knit', en: 'pu', alias: 'puk pick up',
      but: 'Crée des mailles le long d\'un bord : un col, une manche, une bande de boutonnage.',
      etapes: [
        ['relPique', 'Sur l\'endroit, pique l\'aiguille dans une maille du bord, de l\'avant vers l\'arrière.'],
        ['relFini', 'Passe le fil autour de l\'aiguille et ramène-le : une maille neuve. Recommence le long du bord.']],
      couleurs: ['mailles du bord', 'mailles neuves'],
      savoir: 'Sur un côté en jersey, relève environ 3 mailles pour 4 rangs, sinon le bord gondole.'},
    {nom: 'Grafting', nomEn: 'Kitchener stitch', alias: 'greffage',
      but: 'Coud deux rangées de mailles encore ouvertes, sans couture visible. Idéal pour une pointe de chaussette.',
      etapes: [
        ['graftFil', 'Mets les deux aiguilles côte à côte, envers contre envers, et enfile le fil sur une aiguille à laine. Pour démarrer : pique la première maille de devant comme à l\'envers, puis la première de derrière comme à l\'endroit, sans les lâcher.'],
        [null, 'Aiguille de devant : pique la première maille comme à l\'endroit et lâche-la. Pique la suivante comme à l\'envers et garde-la.'],
        [null, 'Aiguille de derrière : pique la première maille comme à l\'envers et lâche-la. Pique la suivante comme à l\'endroit et garde-la.'],
        ['graftFini', 'Alterne devant et derrière jusqu\'au bout. Le fil forme un rang de plus.']],
      couleurs: [null, 'fil de couture'],
      savoir: 'Couds sans serrer, puis ajuste la tension maille par maille à la fin. Le dessin montre le travail à plat.'}]},
];
const toutes = FAMILLES.flatMap(f => f.liste.map(t => ({...t, famille: f.nom})));
const plat = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\s.,']+/g, '');
const cle = t => plat([t.nom, t.nomEn, t.fr, t.en, t.alias].join('|'));
let filtre = '';

const dessin = n => `<div class="tdessin">${window.DESSINS[n]}</div>`;
/* Légende : seulement les couleurs présentes dans les dessins de la fiche. */
function couleurs(t) {
  const [o, b] = t.couleurs || ['maille travaillée', 'fil neuf'];
  const vu = c => t.etapes.some(([d]) => d && window.DESSINS[d].includes(`class="${c}"`));
  return `<p class="tcouleurs">${o && vu('t') ? `<span><i class="t"></i>${esc(o)}</span>` : ''}${b && vu('b') ? `<span><i class="b"></i>${esc(b)}</span>` : ''}</p>`;
}
function fiche(t) {
  const abrev = (ou, a, nom) => a ? `<div${nom ? ' class="en"' : ''}><span>${ou}</span><b>${esc(a)}</b>${nom ? `<small>${esc(nom)}</small>` : ''}</div>` : '';
  feuille(`<h2>${esc(t.nom)}</h2><div class="tabrev"${t.fr || t.en ? '' : ' hidden'}>${abrev('En français', t.fr)}${abrev('En anglais', t.en, t.nomEn)}</div>
    <p>${esc(t.but)}</p>
    <ol class="tetapes">${t.etapes.map(([d, texte]) => `<li>${d ? dessin(d) : ''}<p>${esc(texte)}</p></li>`).join('')}</ol>
    ${couleurs(t)}
    <p class="tsavoir"><b>À savoir.</b> ${esc(t.savoir)}</p>`);
}
function lister(anime) {
  const q = plat($('tCherche').value);
  const groupes = FAMILLES.filter(f => q || !filtre || f.nom === filtre)
    .map(f => ({...f, liste: f.liste.filter(t => !q || cle(t).includes(q))})).filter(f => f.liste.length);
  $('tFiltres').hidden = !!q;
  $('tFiltres').innerHTML = [['', 'Toutes'], ...FAMILLES.map(f => [f.nom, f.nom])].map(([v, n]) => `<button data-f="${esc(v)}" aria-pressed="${v === filtre}">${esc(n)}</button>`).join('');
  $('tListe').innerHTML = groupes.map(f => `<section class="tfamille"><h2>${esc(f.titre)}</h2><ul>${f.liste.map(t =>
    `<li><button data-t="${toutes.findIndex(x => x.nom === t.nom)}"><span class="ct"><strong>${esc(t.nom)}</strong><span>${esc(t.nomEn)}</span></span><span class="tmini">${t.fr ? `<b>${esc(t.fr)}</b>` : ''}${t.en ? `<b class="en">${esc(t.en)}</b>` : ''}</span></button></li>`).join('')}</ul></section>`).join('')
    || '<p class="lvide">Aucune technique avec ce mot. Essaie l\'abréviation écrite dans ton patron.</p>';
  if (anime) derouler($('tListe').querySelectorAll('section'));
}
$('tCherche').oninput = () => lister(false);
$('tFiltres').onclick = e => { const b = e.target.closest('[data-f]'); if (!b) return; const x = $('tFiltres').scrollLeft; filtre = b.dataset.f; lister(true); $('tFiltres').scrollLeft = x; };
$('tListe').onclick = e => { const b = e.target.closest('[data-t]'); if (b) fiche(toutes[b.dataset.t]); };
return {afficher: () => lister(false)};
};
