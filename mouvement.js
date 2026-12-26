/*
 * Mouvements de l'application (micro-interactions) et petite sensation dans la main.
 * Tout passe par ici pour garder le même rythme partout. Rien ne bouge si « Réduire les animations » est activé sur l'iPhone.
 */
'use strict';
window.Mouvement = (() => {
const DOUX = 'cubic-bezier(.32,.72,0,1)';   // départ vif, arrivée douce, comme les feuilles d'iOS
const calme = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
/* Joue une animation et rend une promesse. Le minuteur évite de rester bloqué si l'écran s'éteint en route. */
function anime(el, images, duree, opts = {}) {
  if (calme() || !el.animate) return Promise.resolve();
  const a = el.animate(images, {duration: duree, easing: DOUX, ...opts});
  return Promise.race([a.finished.catch(() => {}), new Promise(r => setTimeout(r, duree + 200))]);
}

/* Le contenu arrive en fondu, avec un léger décalage. */
const arrive = (el, x = 0, y = 0, duree = 260) => anime(el, [{opacity: 0, transform: `translate(${x}px,${y}px)`}, {opacity: 1, transform: 'none'}], duree);
/* Une liste se déroule du haut vers le bas : chaque ligne descend à sa place, un instant après celle du dessus. */
const derouler = lignes => [...lignes].slice(0, 12).forEach((l, i) => anime(l, [{opacity: 0, transform: 'translateY(-14px)'}, {opacity: 1, transform: 'none'}], 280, {delay: i * 32, fill: 'backwards'}));
/* Un chiffre qui change monte (+1) ou descend (−1), comme sur un compteur à rouleau. */
const roule = (el, sens) => anime(el, [{opacity: .25, transform: `translateY(${sens * .22}em)`}, {opacity: 1, transform: 'none'}], 240);
/* L'étiquette de l'onglet actif (son ::before) glisse depuis l'ancien onglet. */
function etiquette(avant, apres) {
  if (avant === apres) return;
  const dx = avant.getBoundingClientRect().left - apres.getBoundingClientRect().left, t = getComputedStyle(apres, '::before').transform, fin = t === 'none' ? 'rotate(0deg)' : t;
  anime(apres, [{transform: `translateX(${dx}px) ${fin}`}, {transform: `translateX(0px) ${fin}`}], 340, {pseudoElement: '::before'});
}

/* ---------- Petite sensation dans la main ----------
 * Safari n'a pas de commande de vibration. Seul l'interrupteur natif d'iOS (17.4 et plus) en donne une, et depuis iOS 26.5
 * seulement sous un vrai toucher. Chaque bouton choisi reçoit donc une étiquette invisible reliée à un interrupteur caché.
 * Le clic remonte normalement au bouton : si iOS ne donne rien, le bouton marche pareil. */
const TIC = 'switch' in HTMLInputElement.prototype;
const marque = TIC ? '<label class="tic" for="tic" aria-hidden="true"></label>' : '';
if (TIC) document.body.insertAdjacentHTML('beforeend', '<input id="tic" type="checkbox" switch tabindex="-1" aria-hidden="true">');
const sensible = (...boutons) => boutons.forEach(b => b.insertAdjacentHTML('beforeend', marque));

/* ---------- Feuille du bas : elle redescend au lieu de disparaître ----------
 * On anime une copie, pour que la vraie feuille soit libre tout de suite. */
let fantome = null;
function oublierFantome() { if (fantome) { fantome.remove(); fantome = null; } }
function sortirFeuille(dlg) {
  oublierFantome();
  if (dlg.hidden || calme()) return;
  const c = dlg.cloneNode(true), f = c.firstElementChild, vrai = dlg.firstElementChild, champs = vrai.querySelectorAll('input,textarea,select');
  c.querySelectorAll('input,textarea,select').forEach((x, i) => { x.value = champs[i].value; x.checked = champs[i].checked; });
  [c, ...f.querySelectorAll('[id]:not(#dlgBody,#dlgBtns)')].forEach(x => x.removeAttribute('id'));   // ces deux-là servent au style
  figerPhotos(dlg, c);
  c.classList.add('fantome'); c.inert = true;
  document.body.append(c); f.scrollTop = vrai.scrollTop; fantome = c;
  anime(f, [{transform: vrai.style.transform || 'none'}, {transform: 'translateY(100%)'}], 260, {fill: 'forwards'});
  anime(c, [{backgroundColor: getComputedStyle(dlg).backgroundColor}, {backgroundColor: 'transparent'}], 260, {fill: 'forwards'}).then(() => { if (fantome === c) oublierFantome(); });
}

/* ---------- Copie d'un écran, posée sous la page le temps d'une transition ---------- */
let copie = null;
/* Dans une copie d'écran, les photos sont redessinées sur place : recopiées telles quelles, elles s'afficheraient vides un instant. */
function figerPhotos(vrai, double) {
  const doubles = double.querySelectorAll('img');
  vrai.querySelectorAll('img').forEach((i, n) => {
    if (!i.complete || !i.naturalWidth) return;
    const c = document.createElement('canvas'), k = Math.min(1, 400 / Math.max(i.naturalWidth, i.naturalHeight));
    c.width = Math.max(1, Math.round(i.naturalWidth * k)); c.height = Math.max(1, Math.round(i.naturalHeight * k));
    c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
    doubles[n].replaceWith(c);
  });
}
function retirerCopie() { if (copie) { copie.remove(); copie = null; } }
function copier(elements, barre, y) {
  retirerCopie();
  const c = document.createElement('div'); c.id = 'copie'; c.inert = true; c.setAttribute('aria-hidden', 'true');
  const d = document.createElement('div'); d.className = 'defile'; d.append(...elements);
  const v = document.createElement('div'); v.className = 'voile';
  c.append(d, barre, v); document.body.append(c); d.scrollTop = y;
  return copie = c;
}
return {DOUX, calme, anime, arrive, derouler, roule, etiquette, marque, sensible, sortirFeuille, oublierFantome, figerPhotos, copier, retirerCopie};
})();
