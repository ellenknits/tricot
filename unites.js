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
const nb = (n, d = 1) => (+n).toLocaleString('fr-FR', {maximumFractionDigits: d});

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

/* ---------- Quantités de laine, enregistrées en grammes ----------
 * densite : mètres par gramme de cette laine. Sans elle, le métrage ne se calcule pas : on reste en grammes.
 * laine(densite) donne de quoi afficher et saisir une quantité ; `pas` : ce qu'ajoute le bouton +. */
const YARD = .9144;
const enMetrage = () => choix.laine === 'metrage';
const metres = m => pouces() ? m / YARD : m, uniteMetrage = () => pouces() ? 'yards' : 'mètres';
const direMetres = m => `${nb(metres(m), 0)}\u00a0${pouces() ? 'yd' : 'm'}`;
const direGrammes = g => g >= 1000 ? nb(g / 1000) + '\u00a0kg' : Math.round(g) + '\u00a0g';
function laine(densite) {
  if (!enMetrage() || !densite) return {nom: 'grammes', pas: 10, depuis: Math.round, vers: n => Math.round(n * 100) / 100, dire: g => Math.round(g) + '\u00a0g'};
  return {nom: uniteMetrage(), pas: 10, depuis: g => Math.round(metres(g * densite)), vers: n => Math.round((pouces() ? n * YARD : n) / densite * 100) / 100, dire: g => direMetres(g * densite)};
}
/* Densité d'une laine du carnet : le métrage d'une pelote, divisé par son poids. */
const densite = l => { const g = l && (l.parPelote || (l.grammes && l.pelotes ? l.grammes / l.pelotes : 0)); return g && l.metrage ? l.metrage / g : 0; };
/* Plusieurs laines ensemble. En métrage, celles dont on ne connaît que le poids s'ajoutent en grammes : « 1 240 m + 150 g ». */
function total(liste) {
  let m = 0, g = 0;
  liste.forEach(l => { const d = enMetrage() ? densite(l) : 0; if (d) m += (l.grammes || 0) * d; else g += l.grammes || 0; });
  return [m ? direMetres(m) : '', g || !m ? direGrammes(g) : ''].filter(Boolean).join(' + ');
}

return {
  nb, laine, densite, total, enMetrage, direGrammes, uniteMetrage,
  metresAffiches: m => m ? Math.round(metres(m)) : '', metresSaisis: n => n > 0 ? (pouces() ? n * YARD : n) : null,
  CM, lire, graduation, nbLongueur, longueur, enCm, pouces,
  choix: () => ({...choix}),
  choisir(quoi, v) { choix[quoi] = v; try { localStorage.setItem(CLE, JSON.stringify(choix)); } catch (e) {} },
};
})();
