/*
 * Onglet Outils : un menu de petits outils pour tricoter. app.js crée l'écran avec window.creerOutils(outils).
 * Pour ajouter un outil : une entrée de plus dans OUTILS, avec `ouvrir` (une fonction qui ouvre sa feuille, ou sa page avec ouvrirPage) ou `lien` (un site).
 */
'use strict';
window.creerOutils = ({guide}) => {
const C = window.Composants, {$, esc, toast, feuille, fermerFeuille} = C;

/* ---------- Inches et centimètres ---------- */
const {CM, lire, graduation} = window.Unites;
const affiche = (n, d) => n.toLocaleString('fr-FR', {maximumFractionDigits: d, useGrouping: false});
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
  {nom: 'Liste des techniques', teinte: 'bleu', texte: 'Abréviations anglaises et françaises', ico: 'aiguilles', ouvrir: guide},
  {nom: 'Substituer une laine', texte: 'Trouver une laine équivalente', ico: 'yarn', lien: 'https://yarnsub.com/'},
];
$('outilsListe').innerHTML = OUTILS.map((o, i) => `<li>${C.carte({titre: o.nom, texte: o.texte, lien: o.lien, vignette: C.vignette(C.icone(o.ico), o.teinte ? `data-teinte="${o.teinte}"` : ''), attrs: `data-outil="${i}"`})}</li>`).join('');
$('outilsListe').onclick = e => {
  const b = e.target.closest('[data-outil]'); if (!b) return;
  const o = OUTILS[b.dataset.outil];
  if (o.ouvrir) o.ouvrir();
  else if (navigator.onLine === false) { e.preventDefault(); toast('Il faut du réseau pour ouvrir ce site'); }
  else if (!window.Mouvement.calme()) { e.preventDefault(); ouvrirSite(o); }
};
};
