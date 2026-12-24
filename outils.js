/*
 * Onglet Outils : un menu de petits outils pour tricoter. app.js crée l'écran avec window.creerOutils(outils).
 * Pour ajouter un outil : une entrée de plus dans OUTILS, avec `ouvrir` (une fonction qui ouvre sa feuille) ou `lien` (un site).
 */
'use strict';
window.creerOutils = ({$, esc, toast, feuille, fermerFeuille, marque, calme, guide}) => {

/* ---------- Inches et centimètres ---------- */
const CM = 2.54;
const FRACTIONS = {'⅛': .125, '¼': .25, '⅜': .375, '½': .5, '⅝': .625, '¾': .75, '⅞': .875, '⅓': 1 / 3, '⅔': 2 / 3};
const HUITIEMES = ['', '⅛', '¼', '⅜', '½', '⅝', '¾', '⅞'];
const affiche = (n, d) => n.toLocaleString('fr-FR', {maximumFractionDigits: d, useGrouping: false});
/* Lit « 15,75 », « 15.75 », « 15 3/4 », « 3/4 » ou « 15¾ ». Rend NaN si ce n'est pas une mesure. */
function lire(t) {
  t = t.trim().replace(',', '.');
  const f = t.slice(-1);
  if (FRACTIONS[f]) { const e = t.slice(0, -1).trim(); return /^\d*$/.test(e) ? +e + FRACTIONS[f] : NaN; }
  const m = t.match(/^(?:(\d+)\s+)?(\d+)\/(\d+)$/);
  if (m) return +m[3] ? +(m[1] || 0) + m[2] / m[3] : NaN;
  return /^(\d+\.?\d*|\.\d+)$/.test(t) ? +t : NaN;
}
/* La graduation la plus proche sur un mètre ruban en inches, au huitième. */
function graduation(inches) {
  const h = Math.round(inches * 8), e = Math.floor(h / 8);
  return h ? [e || '', HUITIEMES[h % 8]].filter(Boolean).join(' ') : '';
}
function convertisseur() {
  feuille(`<h2>Convertir une mesure</h2><div class="conv">
    <div><label for="cIn">Inches</label><input id="cIn" type="text" inputmode="decimal" placeholder="0" autocomplete="off"></div>
    <span aria-hidden="true">=</span>
    <div><label for="cCm">Centimètres</label><input id="cCm" type="text" inputmode="decimal" placeholder="0" autocomplete="off"></div>
  </div><p id="cAide" class="hint" role="status"></p>`);
  const pouces = $('cIn'), cm = $('cCm'), aide = $('cAide');
  const repere = () => { aide.textContent = '1 inch = 2,54 cm'; };
  const relier = (de, vers, versCm) => {
    de.onfocus = () => de.select();
    de.oninput = () => {
      const v = lire(de.value);
      if (!de.value.trim()) { vers.value = ''; return repere(); }
      if (Number.isNaN(v)) { vers.value = ''; aide.textContent = 'Écris un nombre, par exemple 15,75.'; return; }
      vers.value = versCm ? affiche(v * CM, 1) : affiche(v / CM, 2);
      const g = versCm ? '' : graduation(v / CM);
      if (g) aide.innerHTML = `Sur un mètre en inches : environ <b>${g}</b>`; else repere();
    };
  };
  relier(pouces, cm, true); relier(cm, pouces, false); repere();
  setTimeout(() => { if (pouces.isConnected) pouces.focus(); }, 340);   // une fois la feuille montée, comme les autres feuilles
}

/* ---------- Ouvrir un site ----------
 * L'ouverture du navigateur appartient à iOS : on ne peut pas l'animer. Une page monte donc du bas, puis le site s'ouvre par-dessus.
 * Safari n'accepte d'ouvrir un site qu'à moins d'une seconde du toucher : garder ce délai court. */
function ouvrirSite(o) {
  feuille(`<div class="site"><i class="ico ${o.ico}" aria-hidden="true"></i><p role="status">Ouverture du site…</p><a class="big primary" href="${esc(o.lien)}" target="_blank" rel="noopener" hidden>Ouvrir le site</a></div>`);
  const page = document.querySelector('#dlgBody .site');
  setTimeout(() => {
    if (!page.isConnected) return;   // refermée entre-temps
    const w = window.open(o.lien, '_blank');
    if (w) { try { w.opener = null; } catch (e) {} }
    else { page.querySelector('p').hidden = true; page.querySelector('a').hidden = false; }   // refusé : un vrai lien à toucher
    const ranger = () => { if (page.isConnected) fermerFeuille(); };
    if (w) setTimeout(ranger, 1200);   // le site couvre l'écran : au retour, on retrouve les outils
    else page.querySelector('a').onclick = () => setTimeout(ranger, 1200);
  }, 360);
}

const OUTILS = [
  {nom: 'Convertir une mesure', texte: 'Inches et centimètres', ico: 'metre', ouvrir: convertisseur},
  {nom: 'Substituer une laine', texte: 'Trouver une laine équivalente', ico: 'yarn', lien: 'https://yarnsub.com/'},
  {nom: 'Comprendre une technique', texte: 'Abréviations anglaises et françaises', ico: 'aiguilles', ouvrir: guide},
];
/* Un vrai lien vers un autre site : depuis l'écran d'accueil, iOS l'ouvre par-dessus l'application, avec un bouton pour revenir.
 * Pas d'étiquette `marque` dessus : elle prendrait le toucher à la place du lien. */
$('outilsListe').innerHTML = OUTILS.map((o, i) => {
  const [debut, fin] = o.lien ? [`<a class="pcard" href="${esc(o.lien)}" target="_blank" rel="noopener"`, '</a>'] : ['<button class="pcard"', marque + '</button>'];
  return `<li>${debut} data-outil="${i}"><span class="thumb"><i class="ico ${o.ico} def" aria-hidden="true"></i></span><span class="ct"><strong>${esc(o.nom)}</strong><span>${esc(o.texte)}</span></span>${fin}</li>`;
}).join('');
$('outilsListe').onclick = e => {
  const b = e.target.closest('[data-outil]'); if (!b) return;
  const o = OUTILS[b.dataset.outil];
  if (o.ouvrir) o.ouvrir();
  else if (navigator.onLine === false) { e.preventDefault(); toast('Il faut du réseau pour ouvrir ce site'); }
  else if (!calme()) { e.preventDefault(); ouvrirSite(o); }
};
};
