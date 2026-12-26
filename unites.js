/*
 * Les unités montrées à l'écran, à un seul endroit. Les données, elles, sont toujours en grammes : rien n'est à convertir quand l'unité change.
 * Pour ajouter une unité : une ligne dans POIDS. Pour suivre un réglage : `choisie`.
 */
'use strict';
window.Unites = (() => {
const nb = (n, d = 1) => (+n).toLocaleString('fr-FR', {maximumFractionDigits: d});
/* grammes : ce que vaut une unité. pas : ce qu'ajoute le bouton +. */
const POIDS = {g: {nom: 'grammes', court: 'g', grammes: 1, pas: 10, decimales: 0}};
const choisie = () => POIDS.g;
const poids = {
  nom: () => choisie().nom,
  pas: () => choisie().pas,
  /* Des grammes au nombre affiché, et retour. */
  depuis: g => { const u = choisie(), k = 10 ** u.decimales; return Math.round(g / u.grammes * k) / k; },
  vers: n => Math.round(n * choisie().grammes * 100) / 100,
  dire: g => `${nb(poids.depuis(g), choisie().decimales)}\u00a0${choisie().court}`,
  /* Pour un stash entier : les grands nombres passent en kilos. */
  total: g => choisie() === POIDS.g && g >= 1000 ? nb(g / 1000) + ' kg' : poids.dire(g),
};
return {nb, poids};
})();
