/*
 * Les épaisseurs de laine : la liste commune (window.Epaisseurs) et sa page, dans l'onglet Outils. app.js crée la page avec window.creerEpaisseurs().
 * patrons.js se sert de la même liste pour demander l'épaisseur d'une laine.
 * Une ligne : ravelry (nom chez Ravelry, conservé avec la laine), nom, mot (en français), alias (autres noms), de et a (mètres pour 100 g), aiguilles (mm).
 * Aiguilles : Craft Yarn Council (craftyarncouncil.com/standards/yarn-weight-system). Les longueurs se recoupent d'une marque à l'autre : ce sont des repères.
 */
'use strict';
window.Epaisseurs = (() => {
const LISTE = [
  {ravelry: 'Lace', nom: 'Lace', mot: 'Très fine', alias: '2 ply', de: 550, aiguilles: '1,5 à 2,25 mm'},
  {ravelry: 'Fingering', nom: 'Fingering', mot: 'Fine', alias: '4 ply, Sock', de: 350, a: 550, aiguilles: '2,25 à 3,25 mm'},
  {ravelry: 'Sport', nom: 'Sport', mot: 'Assez fine', alias: '5 ply', de: 270, a: 350, aiguilles: '3,25 à 3,75 mm'},
  {ravelry: 'DK', nom: 'DK', mot: 'Moyenne', alias: '8 ply, Light worsted', de: 200, a: 270, aiguilles: '3,75 à 4,5 mm'},
  {ravelry: 'Worsted / Aran', nom: 'Worsted ou Aran', mot: 'Assez épaisse', alias: '10 ply', de: 150, a: 200, aiguilles: '4,5 à 5,5 mm'},
  {ravelry: 'Bulky', nom: 'Bulky', mot: 'Épaisse', alias: '12 ply, Chunky', de: 90, a: 150, aiguilles: '5,5 à 8 mm'},
  {ravelry: 'Super Bulky', nom: 'Super Bulky', mot: 'Très épaisse', alias: 'Super chunky, Jumbo', de: 0, a: 90, aiguilles: '8 mm et plus'},
];
/* « 350 à 550 m », ou en yards arrondis à la dizaine selon les préférences. */
const U = window.Unites, unite = () => U.pouces() ? 'yd' : 'm', n = m => U.pouces() ? Math.round(U.metresAffiches(m) / 10) * 10 : m;
const longueur = e => (!e.a ? `Plus de ${n(e.de)}` : !e.de ? `Moins de ${n(e.a)}` : `${n(e.de)} à ${n(e.a)}`) + '\u00a0' + unite();
/* Le nom d'une épaisseur chez Ravelry, ramené à la liste commune : « Aran » devient « Worsted / Aran ». Vide si on ne le connaît pas. */
const VOISINES = {'thread': 'Lace', 'cobweb': 'Lace', 'light fingering': 'Fingering', 'worsted': 'Worsted / Aran', 'aran': 'Worsted / Aran', 'jumbo': 'Super Bulky'};
const ranger = nom => { const n = String(nom || '').trim().toLowerCase(); return VOISINES[n] || (LISTE.find(e => e.ravelry.toLowerCase() === n) || {}).ravelry || ''; };
/* Les valeurs du critère « weight » de Ravelry pour une épaisseur de la liste, ses voisines comprises. */
const poids = e => [...new Set([...e.split(' / '), ...Object.keys(VOISINES).filter(v => VOISINES[v] === e)].map(x => x.toLowerCase().replace(/\s+/g, '-')))].join('|');
return {LISTE, longueur, ranger, poids};
})();

window.creerEpaisseurs = () => {
const {$, esc} = window.Composants, {LISTE, longueur} = window.Epaisseurs;
return {afficher() {
  $('epListe').innerHTML = LISTE.map(e => `<li><div class="ct"><strong lang="en">${esc(e.nom.replace(' ou ', ' / '))}</strong><span>${esc(e.mot)}</span><span lang="en">${esc(e.alias)}</span></div>
    <dl><dt>Aiguilles</dt><dd>${esc(e.aiguilles)}</dd><dt>Pour 100 g</dt><dd>${esc(longueur(e))}</dd></dl></li>`).join('');
}};
};
