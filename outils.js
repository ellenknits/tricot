/*
 * Onglet Outils : un menu de petits outils pour tricoter. app.js crée l'écran avec window.creerOutils(outils).
 * Pour ajouter un outil : une entrée de plus dans OUTILS, avec `ouvrir` (une fonction qui ouvre sa feuille, ou sa page avec ouvrirPage) ou `lien` (un site).
 * `teinte` : la couleur du carré, 'peche' ou 'bleu', une sur deux. Le scotch prend la même (composants.css).
 */
'use strict';
window.creerOutils = ({guide, epaisseurs}) => {
const C = window.Composants, {$, esc, feuille} = C;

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

const OUTILS = [
  {nom: 'Convertir une mesure', teinte: 'peche', texte: 'Inches et centimètres', ico: 'metre', ouvrir: convertisseur},
  {nom: 'Liste des techniques', teinte: 'bleu', texte: 'Abréviations anglaises et françaises', ico: 'aiguilles', ouvrir: guide},
  {nom: 'Épaisseurs de laine', teinte: 'peche', texte: 'Noms des laines et aiguilles conseillées', ico: 'brin', ouvrir: epaisseurs},
  {nom: 'Substituer une laine', teinte: 'bleu', texte: 'Trouver une laine équivalente', ico: 'yarn', lien: 'https://yarnsub.com/'},
];
$('outilsListe').innerHTML = OUTILS.map((o, i) => `<li>${C.carte({titre: o.nom, texte: o.texte, lien: o.lien, vignette: C.vignette(C.icone(o.ico), `data-teinte="${o.teinte}"`), attrs: `data-outil="${i}"`})}</li>`).join('');
$('outilsListe').onclick = e => {
  const b = e.target.closest('[data-outil]'); if (!b) return;
  const o = OUTILS[b.dataset.outil];
  if (o.ouvrir) o.ouvrir();
  else C.ouvrirSite(e, o);
};
};
