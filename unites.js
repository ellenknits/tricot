/*
 * Les unités choisies dans Profil, et tout ce qui en dépend à l'écran.
 * Le carnet enregistre toujours des centimètres, des grammes et des mètres : le choix ne change que l'affichage et la saisie, jamais les données ni ce qui part sur Ravelry.
 *   mesures : 'cm' (centimètres et mètres) ou 'in' (inches et yards). laine : 'poids' (grammes) ou 'metrage' (mètres ou yards, selon « mesures »).
 */
'use strict';
window.Unites = (() => {
const CLE = 'tricot-unites', CM = 2.54;
let choix = {mesures: 'cm', laine: 'poids'};
try { choix = {...choix, ...JSON.parse(localStorage.getItem(CLE))}; } catch (e) {}
const pouces = () => choix.mesures === 'in';

const FRACTIONS = {'⅛': .125, '¼': .25, '⅜': .375, '½': .5, '⅝': .625, '¾': .75, '⅞': .875, '⅓': 1 / 3, '⅔': 2 / 3};
const HUITIEMES = ['', '⅛', '¼', '⅜', '½', '⅝', '¾', '⅞'];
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

/* Une longueur de tricot, enregistrée en centimètres. */
const nbLongueur = cm => !cm ? '' : pouces() ? graduation(cm / CM) || '⅛' : String(Math.round(cm * 10) / 10).replace('.', ',');
const longueur = cm => nbLongueur(cm) + (pouces() ? (cm / CM < 1.9375 ? ' inch' : ' inches') : ' cm');
const enCm = t => { const v = lire(t); return pouces() ? v * CM : v; };

return {
  CM, lire, graduation, nbLongueur, longueur, enCm, pouces,
  choix: () => ({...choix}),
  choisir(quoi, v) { choix[quoi] = v; try { localStorage.setItem(CLE, JSON.stringify(choix)); } catch (e) {} },
};
})();
