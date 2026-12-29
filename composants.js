/*
 * Les composants du carnet : ce qu'ils contiennent, et surtout comment ils se comportent. Toutes les pages passent par ici,
 * pour que les gestes et les animations soient les mêmes partout. Leur dessin est dans composants.css, leurs mouvements dans mouvement.js.
 *
 *   Message       toast(texte, reussite)
 *   Feuille       ask({titre…}) pour une question, feuille(html) pour un contenu libre. Tirer vers le bas ferme ;
 *                 s'il y a un bouton « ‹ Retour » (.lretour), glisser vers la droite revient à l'étape d'avant.
 *   Photo         data-photos sur un groupe de photos : chacune s'ouvre en plein écran, les autres suivent en glissant. voirPhotos(…) à la main.
 *   Site          ouvrirSite(e, {lien, ico}) : une page monte, puis le site s'ouvre par-dessus le carnet.
 *   Page          gestes({page}) : glisser vers la droite revient à l'écran d'avant, la page suit le doigt.
 *   Carte         carte({…}) ; carteGlissante({…}) ajoute des actions découvertes en glissant vers la gauche.
 *                 actions([{nom, ico, attrs}]) : ces actions, pour toute ligne .swipe.
 *                 reordonner(ul, fin) : appui long, puis on déplace la ligne.
 *   Listes        filtres, choix, chiffres, barres, bilans, colonnes, courbe, parts. unSeul(…) : un choix parmi deux ou trois, chacun expliqué.
 *   Pastille R    pastille('synchro') pleine, pastille('import') en pointillés.
 *   Molette       molette({valeurs, valeur, nom}) : on fait défiler pour choisir. lireMolette() rend la valeur au centre.
 *
 * Tout texte passé à un composant est échappé ici, sauf les champs nommés `html` ou `vignette`.
 */
'use strict';
window.Composants = (() => {
const M = window.Mouvement;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/* Accord en français : le mot prend un « s » à partir de 2 (0 rang, 1 rang, 1,5 pelote, 2 rangs). */
const mot = (n, m) => m + (Math.abs(+n) >= 2 ? 's' : '');

/* ---------- Message ---------- */
let toastT;
/* `ok` : c'est une réussite, on ajoute la coche verte. `reste` : le message reste jusqu'au suivant. */
/* `action` : {nom, faire}, un bouton dans le message, qui reste alors plus longtemps. */
function toast(msg, ok, reste, action) {
  const t = $('toast'); t.textContent = msg; t.classList.toggle('agit', !!action);
  if (action) {
    const b = document.createElement('button'); b.className = 'big primary'; b.textContent = action.nom;
    b.onclick = () => { clearTimeout(toastT); t.classList.remove('on', 'agit'); action.faire(); };
    t.append(b);
  }
  t.classList.toggle('ok', !!ok); t.classList.add('on');
  clearTimeout(toastT); if (!reste) toastT = setTimeout(() => t.classList.remove('on', 'agit'), action ? 6000 : Math.max(2200, msg.length * 60));   // un long message reste plus longtemps
}

/* ---------- Cartes d'attente ----------
 * La forme des cartes de patrons qui arrivent : une photo, un nom, une ligne. `dire` : lu à voix haute, jamais affiché. Un seul bloc : la classe `attend`. */
const attente = (n, dire) => `<ul class="lgrille ppatrons attente" role="status" aria-label="${esc(dire)}">${'<li aria-hidden="true"><span class="lphoto cliche attend"></span><i class="attend"></i><i class="attend"></i></li>'.repeat(n)}</ul>`;

/* ---------- Listes « Ranger par » ---------- */
/* Le contour de sélection reste pour le clavier, pas pour le doigt : Safari ne fait pas la différence sur une liste. */
document.addEventListener('pointerdown', e => { const l = e.target.closest('.ranger label'); if (l) l.querySelector('select').classList.add('au-doigt'); });
document.addEventListener('keydown', e => { if (e.key === 'Tab') document.querySelectorAll('.au-doigt').forEach(s => s.classList.remove('au-doigt')); });

/* ---------- Outils communs aux gestes ---------- */
/* Vitesse du doigt en px/ms sur les 90 dernières millisecondes : un petit coup vif suffit, sans aller au bout du geste. */
function vitesse() {
  const pts = [];
  return {
    note(x) { const t = performance.now(); pts.push({x, t}); while (pts.length > 2 && t - pts[0].t > 90) pts.shift(); },
    lire() { const a = pts[0], b = pts[pts.length - 1]; return !a || b.t === a.t || performance.now() - b.t > 90 ? 0 : (b.x - a.x) / (b.t - a.t); }
  };
}
/* Revenir en arrière : un tiers de la largeur, ou un petit coup vif. Pareil pour une page et pour une étape dans une feuille. */
const assezPourRevenir = (dx, v) => v > .35 || (v > -.2 && dx > innerWidth * .33);
/* Après un glissement, ignore le clic que le navigateur enverrait dans la foulée. Safari n'en envoie souvent aucun :
 * on n'attend pas plus longtemps, sinon c'est le toucher suivant qui serait perdu. */
function avalerClic(el) {
  const non = ev => { ev.stopPropagation(); ev.preventDefault(); };
  el.addEventListener('click', non, {once: true, capture: true});
  setTimeout(() => el.removeEventListener('click', non, {capture: true}), 80);
}
/* Tirer vers le bas pour fermer : feuille du bas et photo en grand.
 * `peut(e)` : le geste peut partir d'ici ; `versDroite` (facultatif) : ce que fait un glissement vers la droite. */
function tirerPourFermer(el, {peut, ferme, versDroite}) {
  let g = null;
  el.addEventListener('touchstart', e => {
    const t = e.touches[0];
    g = e.touches.length === 1 ? {x: t.clientX, y: t.clientY, d: 0, v: vitesse(), peut: peut(e), droite: versDroite && versDroite(e), cible: e.target, sens: null} : null;
    if (g) g.v.note(0);
  }, {passive: true});
  el.addEventListener('touchmove', e => {
    if (!g) return;
    const dx = e.touches[0].clientX - g.x, dy = e.touches[0].clientY - g.y;
    if (!g.sens) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (dx > Math.abs(dy) && g.droite) g.sens = 'h';
      else if (dy > 8 && dy > Math.abs(dx) && g.peut()) g.sens = 'v';
      else { g = null; return; }
    }
    if (e.cancelable) e.preventDefault();
    g.d = Math.max(0, g.sens === 'h' ? dx : dy); g.v.note(g.d);
    if (g.sens === 'h') g.droite.suit(g.d);
    else { el.style.transition = 'none'; el.style.transform = `translateY(${g.d}px)`; }
  }, {passive: false});
  const finir = annule => {
    if (!g || !g.sens) { g = null; return; }
    const {d, sens, droite, cible} = g, v = g.v.lire(); g = null;
    if (sens === 'h') droite.lache(!annule && assezPourRevenir(d, v), d);   // avant avalerClic, qui bloquerait aussi son click()
    avalerClic(cible);
    if (sens === 'h') return;
    el.style.transition = '';
    if (!annule && (d > 110 || (d > 24 && v > .5))) ferme(d); else el.style.transform = '';
  };
  el.addEventListener('touchend', () => finir(false));
  el.addEventListener('touchcancel', () => finir(true));
}

/* ---------- Feuille du bas ----------
 * La page dessous ne bouge plus. On ferme avec la croix, en touchant le fond, ou en tirant la feuille vers le bas. */
const dlg = $('dlg'), corps = $('dlgBody'), bas = $('dlgBtns'), sheet = dlg.firstElementChild;
let fermerDlg = null, pageY = 0, versArriere = false;
function bloquerPage(on) {
  const b = document.body;
  if (on && b.style.position !== 'fixed') { pageY = window.scrollY; Object.assign(b.style, {position: 'fixed', top: -pageY + 'px', left: '0', right: '0'}); }
  else if (!on && b.style.position === 'fixed') { Object.assign(b.style, {position: '', top: '', left: '', right: ''}); window.scrollTo(0, pageY); }
}
/* Montre la feuille. Si elle était déjà là, on change d'étape : le contenu arrive de la droite, ou de la gauche quand on revient. */
function montrerFeuille() {
  const etape = !dlg.hidden;
  M.oublierFantome();
  dlg.hidden = false; bloquerPage(true);
  sheet.scrollTop = 0; sheet.style.transform = corps.style.transform = corps.style.opacity = '';
  if (etape) M.arrive(corps, versArriere ? -24 : 24);
  versArriere = false;
}
function cacherFeuille() { M.sortirFeuille(dlg); dlg.hidden = true; bloquerPage(false); fermerDlg = null; dlg.onkeydown = null; }
/* Une question. Rend la valeur du bouton touché (ou les champs), null si on ferme sans choisir.
 * Un bouton avec `act` lance act() tout de suite (dans le geste) sans fermer. Plus de trois boutons, ou un choix déjà coché : un menu. */
function ask({title = '', text = '', html = '', fields = [], buttons = [{label: 'OK', value: true, cls: 'primary'}]}) {
  return new Promise(res => {
    corps.innerHTML = (title ? `<h2>${esc(title)}</h2>` : '') + (text ? `<p>${esc(text)}</p>` : '') + html +
      fields.map((f, i) => `<label for="f${i}">${esc(f.label)}</label><input id="f${i}" type="${f.type || 'text'}" ${f.type === 'number' ? 'inputmode="numeric" min="0"' : ''} value="${esc(f.value ?? '')}" placeholder="${esc(f.placeholder || '')}" autocomplete="off" autocapitalize="${f.type === 'url' ? 'off' : 'sentences'}">`).join('');
    bas.classList.toggle('menu', buttons.length > 3 || buttons.some(b => b.cls === 'coche'));
    bas.innerHTML = buttons.map((b, i) => `<button class="big ${b.cls || ''}" data-i="${i}">${esc(b.label)}</button>`).join('');
    M.sensible(...bas.querySelectorAll('.primary'));
    montrerFeuille();
    const first = $('f0'); if (first) setTimeout(() => { first.focus(); first.select && first.select(); }, 340);   // une fois la feuille montée, sinon iOS fait défiler la page vers le champ
    const done = v => { cacherFeuille(); bas.onclick = corps.onclick = null; res(v); };
    fermerDlg = () => done(null);
    /* Un élément data-pick dans le contenu choisit sa valeur (listes à toucher). */
    corps.onclick = e => { const b = e.target.closest('[data-pick]'); if (b) done(b.dataset.pick); };
    const vals = () => fields.map((f, i) => $('f' + i).value);
    bas.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      const bt = buttons[+b.dataset.i];
      if (bt.act) return bt.act();
      done(bt.value === false || bt.value == null ? null : (fields.length ? vals() : bt.value));
    };
    dlg.onkeydown = e => {
      if (e.key === 'Escape') done(null);
      else if (e.key === 'Enter' && fields.length) { e.preventDefault(); done(vals()); }
    };
  });
}
const cancelBtn = {label: 'Annuler', value: false};
/* Un contenu libre : les boutons sont dans le contenu. Rappeler feuille() change d'étape sans refermer. */
function feuille(html) {
  corps.innerHTML = html; bas.innerHTML = ''; corps.onclick = bas.onclick = null;
  M.sensible(...corps.querySelectorAll('.big.primary:not(a)'));   // pas sur un lien : l'étiquette prendrait le toucher à sa place
  montrerFeuille();
  dlg.onkeydown = e => { if (e.key === 'Escape') fermerFeuille(); };
  fermerDlg = fermerFeuille;
}
function fermerFeuille() { cacherFeuille(); corps.innerHTML = ''; }
const fermer = () => { if (fermerDlg) fermerDlg(); };
$('dlgX').onclick = fermer;
dlg.addEventListener('click', e => { if (e.target === dlg) fermer(); });
/* Le fond ne défile jamais : seul le contenu de la feuille bouge */
dlg.addEventListener('touchmove', e => { if (!e.target.closest('.sheet')) e.preventDefault(); }, {passive: false});
/* « ‹ Retour » : l'étape d'avant arrivera par la gauche */
corps.addEventListener('click', e => { if (e.target.closest('.lretour')) { versArriere = true; setTimeout(() => { versArriere = false; }); } }, {capture: true});
tirerPourFermer(sheet, {
  peut: e => { if (e.target.closest('.molette')) return () => false; const poignee = !!e.target.closest('.poignee'), haut = sheet.scrollTop <= 0; return () => poignee || (haut && sheet.scrollTop <= 0); },
  ferme: fermer,   // la copie de la feuille finit la descente
  versDroite: e => {
    const b = corps.querySelector('.lretour:not(#lZero):not(:disabled)');
    if (!b || (e.target === document.activeElement && e.target.matches('input,textarea'))) return null;   // dans un champ où on écrit, le doigt déplace le curseur
    return {
      suit: d => { corps.style.transform = `translateX(${d}px)`; corps.style.opacity = 1 - Math.min(.6, d / innerWidth); },
      lache: (ok, d) => {
        if (ok) return b.click();
        corps.style.transform = corps.style.opacity = ''; M.anime(corps, [{transform: `translateX(${d}px)`}, {transform: 'none'}], 220);
      }};
  }});

/* ---------- Ouvrir un site ----------
 * À appeler au toucher d'un vrai lien : ouvrirSite(e, {lien, ico}). L'ouverture du navigateur appartient à iOS : on ne peut pas l'animer.
 * Une page monte donc du bas, puis le site s'ouvre par-dessus. Avec les animations réduites, le lien s'ouvre tout seul.
 * `retour` : ce qu'on retrouve en revenant du site, si ce n'est pas la page (la fiche d'où on est parti, par exemple).
 * Safari n'accepte d'ouvrir un site qu'à moins d'une seconde du toucher : garder ce délai court. */
function ouvrirSite(e, {lien, ico, retour = fermerFeuille}) {
  if (navigator.onLine === false) { e.preventDefault(); return toast('Il faut du réseau pour ouvrir ce site'); }
  if (M.calme()) return;
  e.preventDefault();
  feuille(`<div class="site"><i class="ico ${ico}" aria-hidden="true"></i><p role="status">Ouverture du site…</p><a class="big primary" href="${esc(lien)}" target="_blank" rel="noopener" hidden>Ouvrir le site</a></div>`);
  const page = corps.querySelector('.site');
  setTimeout(() => {
    if (!page.isConnected) return;   // refermée entre-temps
    const w = window.open(lien, '_blank');
    if (w) { try { w.opener = null; } catch (x) {} }
    else { page.querySelector('p').hidden = true; page.querySelector('a').hidden = false; }   // refusé : un vrai lien à toucher
    const ranger = () => { if (page.isConnected) retour(); };
    if (w) setTimeout(ranger, 1200);   // le site couvre l'écran : au retour, on retrouve l'écran d'avant
    else page.querySelector('a').onclick = () => setTimeout(ranger, 1200);
  }, 360);
}

/* ---------- Liste qu'on réorganise ----------
 * Appui long sur une ligne, elle se soulève, on la fait monter ou descendre. L'attente laisse la place aux autres gestes :
 * défiler, découvrir les actions, revenir en arrière. `fin(de, a)` range la liste et la redessine. */
const APPUI = 380, BORD = 90;
let porte = false;   // une ligne est soulevée : les gestes de la page attendent
function reordonner(ul, fin) {
  let d = null, attente = 0;
  const oublier = () => { clearTimeout(attente); attente = 0; };
  function soulever(li, t) {
    const L = [...ul.children], y0 = window.scrollY, places = L.map(x => { const r = x.getBoundingClientRect(); return {haut: r.top + y0, h: r.height}; });
    d = {li, L, places, de: L.indexOf(li), a: L.indexOf(li), y: t.clientY, depart: t.clientY + y0, cadre: 0};
    porte = true; li.classList.add('porte'); ul.classList.add('range');
    d.cadre = requestAnimationFrame(defiler);
  }
  function suivre() {
    const {li, L, places, de} = d, p = places[de], fond = places[L.length - 1];
    const dy = Math.max(places[0].haut - p.haut, Math.min(fond.haut + fond.h - p.haut - p.h, d.y + window.scrollY - d.depart)), haut = p.haut + dy, bas = haut + p.h;   // une ligne s'écarte quand on dépasse son milieu
    li.style.transform = `translateY(${dy}px)`; d.a = de;
    L.forEach((x, i) => {
      if (i === de) return;
      const m = places[i].haut + places[i].h / 2, sens = i < de && haut < m ? 1 : i > de && bas > m ? -1 : 0;
      d.a -= sens; x.style.transform = sens ? `translateY(${sens * p.h}px)` : '';
    });
  }
  /* Près du haut ou du bas de l'écran, la page défile toute seule. */
  function defiler() {
    if (!d) return;
    const v = d.y < BORD + 40 ? -6 : d.y > innerHeight - BORD ? 6 : 0;
    if (v && d.bouge) { window.scrollBy(0, v); suivre(); }
    d.cadre = requestAnimationFrame(defiler);
  }
  async function poser(annule) {
    const {li, L, places, de, a, cadre} = d; d = null; cancelAnimationFrame(cadre);
    const y = annule || a === de ? 0 : a > de ? places[a].haut + places[a].h - places[de].haut - places[de].h : places[a].haut - places[de].haut;
    const avant = li.style.transform || 'none'; li.style.transform = `translateY(${y}px)`;
    if (annule) L.forEach(x => { x.style.transform = ''; });
    await M.anime(li, [{transform: avant}, {transform: `translateY(${y}px)`}], 180);
    ul.classList.remove('range'); li.classList.remove('porte'); L.forEach(x => { x.style.transform = ''; }); porte = false;
    if (!annule && a !== de && li.isConnected) fin(de, a);
  }
  ul.addEventListener('touchstart', e => {
    oublier(); if (d) return;
    const li = e.target.closest('li'), t = e.touches[0];
    if (porte || e.touches.length !== 1 || !li || li.classList.contains('ouvert') || ul.children.length < 2) return;
    ul.depart = {x: t.clientX, y: t.clientY};
    attente = setTimeout(() => { attente = 0; soulever(li, t); }, APPUI);
  }, {passive: true});
  ul.addEventListener('touchmove', e => {
    const t = e.touches[0];
    if (attente && Math.hypot(t.clientX - ul.depart.x, t.clientY - ul.depart.y) > 8) oublier();
    if (!d) return;
    if (e.cancelable) e.preventDefault();
    d.y = t.clientY; d.bouge = true; suivre();
  }, {passive: false});
  ul.addEventListener('touchend', e => { oublier(); if (d) { if (e.cancelable) e.preventDefault(); poser(false); } });   // preventDefault : pas de clic en relâchant
  ul.addEventListener('touchcancel', () => { oublier(); if (d) poser(true); });
  ul.addEventListener('contextmenu', e => { if (d || attente) e.preventDefault(); });
}

/* ---------- Photos en plein écran ----------
 * Toute photo dans un bouton, sous un élément marqué `data-photos`, s'ouvre en grand quand on la touche ; ses voisines suivent en glissant.
 * voirPhotos(adresses, i, {change, ferme}) fait la même chose à la main. Une adresse vide : la photo est illisible.
 * `change(i)` : la photo affichée, dès l'ouverture puis à chaque glissement ; `ferme(i)` : la dernière affichée.
 * On ferme avec le bouton, ou en tirant la photo vers le bas. */
const grand = $('viewer'), pleines = $('viewerVues');
let surPhoto = null;   // {adresses, i, change, ferme, avant}
const illisible = '<p class="vmsg">Cette photo ne s\'ouvre pas.</p>';
function voirPhotos(adresses, i = 0, {change, ferme} = {}) {
  surPhoto = {adresses, i: -1, change, ferme, avant: document.activeElement};
  pleines.innerHTML = adresses.map(a => `<div>${a ? '' : illisible}</div>`).join('');
  $('viewerDel').hidden = $('viewerRav').hidden = true;   // seulement pour les photos d'un projet, qui les remet dans `change`
  grand.classList.toggle('dessus', !dlg.hidden);
  grand.hidden = false; pleines.scrollLeft = i * pleines.clientWidth; montrerPhoto(i);
  pleines.focus({preventScroll: true});
}
function montrerPhoto(i) {
  const s = surPhoto; if (!s || i === s.i || !(i in s.adresses)) return;
  s.i = i;
  /* Seulement la photo affichée et ses deux voisines : un projet peut en avoir beaucoup. */
  for (const k of [i, i - 1, i + 1]) {
    const place = pleines.children[k];
    if (!place || place.firstChild) continue;
    const im = Object.assign(new Image(), {alt: `Photo ${k + 1} sur ${s.adresses.length}`, src: s.adresses[k]});
    im.onerror = () => { place.innerHTML = illisible; };
    place.append(im);
  }
  $('viewerNum').textContent = s.adresses.length > 1 ? `${i + 1} sur ${s.adresses.length}` : '';
  if (s.change) s.change(i);
}
function fermerPhotos() {
  const s = surPhoto; if (!s) return;
  surPhoto = null; grand.hidden = true; pleines.innerHTML = '';
  if (s.avant && s.avant.isConnected) s.avant.focus({preventScroll: true});
  if (s.ferme) s.ferme(s.i);
}
pleines.addEventListener('scroll', () => montrerPhoto(Math.round(pleines.scrollLeft / pleines.clientWidth)), {passive: true});
$('viewerClose').onclick = fermerPhotos;
grand.addEventListener('keydown', e => { if (e.key === 'Escape') fermerPhotos(); });
const agrandie = () => !!window.visualViewport && visualViewport.scale > 1.01;   // écartée à deux doigts : le doigt déplace la photo
tirerPourFermer(grand, {peut: () => () => !agrandie(), ferme: async d => {
  await M.anime(grand, [{transform: `translateY(${d}px)`}, {transform: 'translateY(100%)'}], 220, {fill: 'forwards'});
  grand.style.transform = ''; fermerPhotos(); grand.getAnimations && grand.getAnimations().forEach(a => a.cancel());
}});
document.addEventListener('click', e => {
  const b = e.target.closest('button'), groupe = b && b.closest('[data-photos]'), im = groupe && b.querySelector('img');
  if (!im) return;
  const L = [...groupe.querySelectorAll('img')];
  /* En fermant, la rangée montre la photo qu'on vient de quitter. */
  voirPhotos(L.map(x => x.getAttribute('src')), L.indexOf(im), {ferme: i => { if (L[i].isConnected) L[i].closest('button').scrollIntoView({block: 'nearest', inline: 'start'}); }});
});

/* ---------- Réafficher sans clignoter ----------
 * Remplace le contenu de `el` en gardant les photos déjà chargées : une image recréée s'affiche vide un instant sur iPhone. */
function poser(el, html) {
  const t = document.createElement('template'); t.innerHTML = html;
  mettreAJour(el, t.content);
}
/* Ce qui est identique ne bouge pas : même déplacée sans changement, une photo peut clignoter. Dans une ligne qui change, seul ce qui change est remplacé. */
function mettreAJour(vieux, neuf) {
  const avant = [...vieux.childNodes], apres = [...neuf.childNodes];
  if (!avant.length || avant.length > apres.length || !avant.some((x, i) => memeBalise(x, apres[i]))) { garderPhotos(vieux, neuf); return vieux.replaceChildren(...neuf.childNodes); }
  apres.forEach((n, i) => {
    const x = avant[i];
    if (!x) vieux.append(n);
    else if (x.isEqualNode(n)) return;
    else if (x.nodeType === 1 && n.nodeType === 1 && memeBalise(x, n)) mettreAJour(x, n);
    else { if (x.nodeType === 1 && n.nodeType === 1) garderPhotos(x, n); x.replaceWith(n); }
  });
}
const memeBalise = (a, b) => a.isEqualNode(b) || a.cloneNode(false).isEqualNode(b.cloneNode(false));
/* Les photos déjà là, même en cours de chargement, passent dans le nouveau contenu. Celles en échec sont redemandées. */
function garderPhotos(vieux, neuf) {
  const la = [...vieux.querySelectorAll('img')].filter(i => !i.complete || i.naturalWidth);
  neuf.querySelectorAll('img').forEach(n => { const i = la.findIndex(a => a.getAttribute('src') === n.getAttribute('src')); if (i >= 0) n.replaceWith(la.splice(i, 1)[0]); });
}

/* ---------- Cartes ---------- */
const PELOTE = '<i class="ico yarn def" aria-hidden="true"></i>';
const icone = n => `<i class="ico ${n} def" aria-hidden="true"></i>`;
const vignette = (html, attrs = '') => `<span class="thumb" ${attrs}>${html}</span>`;
const texteCarte = (titre, texte) => `<span class="ct"><strong>${esc(titre)}</strong>${texte ? `<span>${esc(texte)}</span>` : ''}</span>`;
/* Une carte qui ouvre quelque chose. Avec `lien`, un vrai lien vers un autre site : depuis l'écran d'accueil, iOS l'ouvre par-dessus
 * l'application, avec un bouton pour revenir. Pas de sensation dessus : son étiquette prendrait le toucher à la place du lien. */
const carte = ({titre, texte, vignette: v = '', attrs = '', lien, fin = ''}) => lien
  ? `<a class="pcard" href="${esc(lien)}" target="_blank" rel="noopener" ${attrs}>${v}${texteCarte(titre, texte)}</a>`
  : `<button class="pcard" ${attrs}>${v}${texteCarte(titre, texte)}${fin}${M.marque}</button>`;
/* Le R de Ravelry. Pleine : aussi sur Ravelry, les deux se suivent. En pointillés : importé, Ravelry ne change pas. */
const pastille = etat => `<span class="rpast${etat === 'import' ? ' importe' : ''}" role="img" aria-label="${{import: 'Importé de Ravelry', synchro: 'Synchronisé avec Ravelry'}[etat] || 'Aussi sur Ravelry'}">R</span>`;
/* Icônes d'action, au trait : modifier, dupliquer, supprimer (composants.css). */
const trace = ico => `<i class="trace i-${ico}" aria-hidden="true"></i>`;
/* La valeur d'une ligne .valeur : ce qui est réglé, ou « À remplir » en plus doux. */
const valeur = (id, v) => { $(id).textContent = v || 'À remplir'; $(id).classList.toggle('vide', !v); };
/* Actions découvertes en glissant une ligne vers la gauche : deux ou trois, toujours une icône et un mot. */
const actions = liste => `<div class="actions">${liste.map(a => `<button class="act ${a.ico}" ${a.attrs} tabindex="-1">${trace(a.ico)}${esc(a.nom)}</button>`).join('')}</div>`;
/* La même, avec « Renommer », « Dupliquer » et « Supprimer » dessous. */
const carteGlissante = ({id, ...c}) => `<li class="swipe">${actions([{nom: 'Renommer', ico: 'modifier', attrs: `data-ren="${esc(id)}"`}, {nom: 'Dupliquer', ico: 'dupliquer', attrs: `data-dup="${esc(id)}"`}, {nom: 'Supprimer', ico: 'supprimer', attrs: `data-del="${esc(id)}"`}])}${carte({...c, attrs: `data-id="${esc(id)}"`})}</li>`;

/* ---------- Listes ---------- */
/* Filtres : [{v: valeur, nom, n: nombre (facultatif), couleur (facultative)}]. La valeur touchée est dans data-v. */
const filtres = (t, actif) => t.map(f => `<button data-v="${esc(f.v)}" aria-pressed="${f.v === actif}">${f.couleur ? `<i style="background:${f.couleur}"></i>` : ''}${esc(f.nom)}${f.n == null ? '' : `<small>${f.n}</small>`}</button>`).join('');
/* Branche une rangée de filtres : elle garde sa position, et la liste se déroule. `choisir(v)` met la liste à jour et rend ses lignes. */
function brancherFiltres(el, choisir) {
  el.onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; const x = el.scrollLeft, barre = el.closest('.pbarre'), L = choisir(b.dataset.v); if (barre) debutListe(barre.closest('main'), barre); M.derouler(L); el.scrollLeft = x; };
}
/* La barre d'une longue liste : « Filtres » s'il y en a, la loupe, puis les filtres rapides. Elle reste en haut pendant le défilement.
 * `naturel` : la hauteur de page où elle se colle. */
function naturel(barre) {
  barre.style.position = 'relative';
  const y = barre.getBoundingClientRect().top + window.scrollY;
  barre.style.position = '';
  return Math.max(0, Math.ceil(y - parseFloat(getComputedStyle(barre).top)));
}
/* La liste vient de changer : si la barre est collée, on revient au début de la liste. La hauteur de l'écran est tenue, sinon une liste courte ferait retomber la barre. */
function debutListe(vue, barre) {
  if (!barre.offsetParent) return;
  vue.style.minHeight = '';
  const y = naturel(barre);
  if (!barre.classList.contains('colle') && window.scrollY < y) return;
  tenir(vue, y); window.scrollTo(0, y);
}
const tenir = (vue, y) => { vue.style.minHeight = y + window.innerHeight - vue.offsetTop + 'px'; };
/* Le mouvement de la loupe. La page est tout de suite à sa place finale, et seuls des déplacements et des fondus la dessinent en route :
 * le téléphone les calcule à part, ils restent fluides même pendant que le clavier s'ouvre. Rien d'autre (largeur, défilement image par image) ici. */
const ALLER = {duration: 480, easing: 'cubic-bezier(.32,.72,0,1)', fill: 'both'};   // la courbe des feuilles et du clavier de l'iPhone
const place = (cls, avant) => { const e = document.createElement('i'); e.className = cls; e.setAttribute('aria-hidden', 'true'); avant.before(e); return e; };
/* La recherche dans une longue liste. La loupe s'ouvre en champ, dans la barre même : rien d'autre ne disparaît ni ne change de place.
 * Le clavier prend le bas de l'écran : si la barre est trop basse, la page glisse juste assez pour l'amener en haut, et revient à la fermeture.
 * `vue` : l'écran, avec une barre .pbarre ; `p` : préfixe des identifiants. `change(fini)` : le texte a changé ; fini : la touche « Rechercher », ou la fermeture.
 * Une recherche regarde dans toute la liste, quel que soit le filtre rapide ; la feuille « Filtres », elle, s'applique toujours. */
const recherches = [];
function brancherRecherche(vue, p, {nom, ex}, change) {
  const barre = vue.querySelector('.pbarre');
  const loupe = `<button id="${p}Loupe" class="big loupe" aria-label="${esc(nom)}">${trace('loupe')}</button>`;
  barre.insertAdjacentHTML('afterbegin', loupe);
  $(p + 'Loupe').insertAdjacentHTML('afterend', `<div class="recherche">${trace('loupe')}<input id="${p}Cherche" type="search" placeholder="${esc(ex)}" aria-label="${esc(nom)}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="search"><button id="${p}Annuler" aria-label="Fermer la recherche">×</button></div>`);
  const champ = $(p + 'Cherche'), boite = champ.parentElement, croix = $(p + 'Annuler');
  let depart = null, arreter = null, gauche = 0;   // depart : d'où la page a glissé, pour y revenir ; gauche : où en étaient les filtres rapides
  const ouverte = () => vue.classList.contains('cherche'), texte = () => champ.value.trim();
  const rapides = barre.querySelector('.filtres');
  /* Ouvre (sens 1) ou ferme (sens -1), la page finissant à la hauteur `y`. `fini` : une fois tout en place. */
  function etirer(sens, y, fini) {
    if (arreter) arreter();
    const filtrer = barre.querySelector('.filtrer'), x = () => filtrer ? filtrer.getBoundingClientRect().left : 0, x0 = x(), de = window.scrollY, avant = boite.offsetWidth;
    if (sens > 0 && rapides) gauche = rapides.scrollLeft;
    vue.classList.toggle('cherche', sens > 0);
    if (sens < 0) vue.style.minHeight = '';
    window.scrollTo(0, y);
    if (sens < 0 && rapides) rapides.scrollLeft = gauche;
    const d = window.scrollY - de, dx = x0 - x(), L = [], extras = [];
    const joue = (e, prop, de, a, opts) => { if (!M.calme() && e.animate) L.push(e.animate({[prop]: [de, a]}, {...ALLER, ...opts})); };
    vue.classList.add('bouge'); vue.classList.toggle('glisse', !!d);   // la loupe, le champ et la suite sont là tous les trois
    if (rapides) rapides.scrollLeft = gauche;
    /* La page */
    if (d) {
      const fond = place('fondpage', document.body.firstElementChild), voile = place('voile', barre.firstElementChild);
      fond.style.height = window.innerHeight + Math.max(de, y) + 'px'; extras.push(fond, voile);
      joue(fond, 'transform', `translateY(${-de}px)`, `translateY(${-window.scrollY}px)`);
      for (const e of [$('top'), vue]) joue(e, 'transform', `translateY(${d}px)`, 'translateY(0)');
      if (sens > 0) joue(voile, 'opacity', 0, 1, {duration: 240, delay: 160}); else joue(voile, 'opacity', 1, 0, {duration: 200});
    }
    /* Le cadre du champ, en trois morceaux : le bord gauche ne bouge pas, le milieu s'allonge, le bord droit s'éloigne. */
    const long = sens > 0 ? boite.offsetWidth : avant, petit = boite.offsetHeight, cadre = place('cadre', boite), B = 8, sensDe = (p, g) => sens > 0 ? [p, g] : [g, p];
    extras.push(cadre); boite.style.width = long + 'px';
    Object.assign(cadre.style, {left: boite.offsetLeft + 'px', top: boite.offsetTop + 'px', width: long + 'px', height: petit + 'px'});
    cadre.innerHTML = '<i></i><i></i><i></i>';
    joue(cadre.children[1], 'transform', ...sensDe(`scaleX(${(petit - 2 * B) / (long - 2 * B)})`, 'scaleX(1)'));
    joue(cadre.children[2], 'transform', ...sensDe(`translateX(${petit - long}px)`, 'translateX(0)'));
    /* Le texte arrive quand il y a la place, la suite s'écarte en pâlissant. */
    for (const e of [champ, croix]) if (sens > 0) joue(e, 'opacity', 0, 1, {duration: 220, delay: 140}); else joue(e, 'opacity', 1, 0, {duration: 90});
    if (filtrer) joue(filtrer, 'transform', `translateX(${dx}px)`, 'translateX(0)');
    for (const e of barre.querySelectorAll(':scope>.filtres,:scope>label')) {
      if (e === rapides) joue(e, 'transform', ...sensDe('translateX(0)', 'translateX(56px)'));
      if (sens > 0) joue(e, 'opacity', 1, 0, {duration: 180}); else joue(e, 'opacity', 0, 1, {duration: 260, delay: 120});
    }
    const ranger = () => { arreter = null; vue.classList.remove('bouge', 'glisse'); L.forEach(a => a.cancel()); extras.forEach(e => e.remove()); boite.style.width = ''; if (rapides && sens < 0) rapides.scrollLeft = gauche; coller(); };
    let la = true;
    arreter = () => { la = false; ranger(); };
    const fin = () => { if (la) { la = false; ranger(); fini(); } };
    if (!L.length) return fin();
    Promise.all(L.map(a => a.finished)).then(fin, () => {}); setTimeout(fin, ALLER.duration + 300);   // l'écran peut s'éteindre en route
  }
  function ouvrir() {
    const y = naturel(barre), haut = $(p + 'Loupe').getBoundingClientRect().top, loin = window.scrollY < y && haut > window.innerHeight * .3;
    tenir(vue, y);
    depart = loin ? {de: window.scrollY, a: y} : null;
    /* Le clavier s'ouvre dans le toucher, ou pas du tout. Si le champ est encore trop bas, l'iPhone déplacerait la page à sa façon :
     * un champ invisible, en haut de l'écran, reçoit le clavier et le rend au vrai champ une fois la page arrivée. */
    const relais = loin ? Object.assign(document.createElement('input'), {type: 'search', className: 'relais', enterKeyHint: 'search', autocomplete: 'off'}) : null;
    if (relais) { relais.setAttribute('aria-hidden', 'true'); relais.setAttribute('autocorrect', 'off'); relais.setAttribute('autocapitalize', 'off'); document.body.append(relais); relais.focus({preventScroll: true}); }
    etirer(1, loin ? y : window.scrollY, () => {
      if (relais) { const v = relais.value; if (v) champ.value = v; champ.focus({preventScroll: true}); sansRelais(); if (v) change(); }
    });
    if (!relais) champ.focus({preventScroll: true});
  }
  const sansRelais = () => document.querySelectorAll('.relais').forEach(e => e.remove());
  function fermer() {
    if (arreter) arreter();
    sansRelais(); champ.value = ''; vue.classList.remove('cherche'); vue.style.minHeight = '';
  }
  function annuler() {
    const avait = texte(), d = depart, y = naturel(barre), encoreLa = d && Math.abs(window.scrollY - d.a) < 60; depart = null;
    sansRelais(); champ.blur(); champ.value = ''; if (avait) change(true);
    etirer(-1, encoreLa ? d.de : avait ? Math.min(window.scrollY, y) : window.scrollY, () => {});
  }
  $(p + 'Loupe').onclick = ouvrir;
  $(p + 'Annuler').onclick = annuler;
  champ.oninput = () => { change(); if (window.scrollY > naturel(barre)) window.scrollTo(0, naturel(barre)); };
  champ.onkeydown = e => { if (e.key === 'Enter') { champ.blur(); change(true); } };   // referme le clavier, garde les résultats
  const r = {ouverte, texte, fermer, quitter() { if (ouverte()) { fermer(); change(true); } }};
  recherches.push(r);
  return r;
}
/* En changeant d'onglet : une recherche oubliée ne doit pas attendre au retour. */
const quitterRecherches = () => recherches.forEach(r => r.quitter());
/* La recherche ou le rangement reste en haut pendant le défilement : la barre ne prend un fond qu'une fois collée. */
function coller() {
  document.querySelectorAll('.collant').forEach(o => {
    if (o.offsetParent) o.classList.toggle('colle', window.scrollY > 0 && o.getBoundingClientRect().top <= parseFloat(getComputedStyle(o).top) + .5);
  });
}
addEventListener('scroll', coller, {passive: true});
const choix = (lignes, attrs = '') => `<ul class="choix" ${attrs}>${lignes.join('')}</ul>`;
const ligneChoix = (attrs, html) => `<li><button ${attrs}>${html}</button></li>`;
/* Un seul choix parmi quelques-uns : [[valeur, titre, explication]]. `groupe` : quand une feuille en montre plusieurs. */
const unSeul = (t, actif, nom, groupe = '') => `<ul class="choix" role="radiogroup" aria-label="${esc(nom)}">${t.map(([v, n, x]) => `<li role="none"><button type="button" role="radio" data-un="${esc(v)}" data-groupe="${esc(groupe)}" aria-checked="${v === actif}">${texteCarte(n, x)}</button></li>`).join('')}</ul>`;
/* `fini(valeur, groupe)`. `sansCocher` : l'écran change tout de suite, inutile de déplacer le point. */
function brancherUnSeul(el, fini, sansCocher) {
  const L = [...el.querySelectorAll('[data-un]')];
  L.forEach(b => { b.onclick = () => { if (!sansCocher) L.forEach(x => { if (x.dataset.groupe === b.dataset.groupe) x.setAttribute('aria-checked', x === b); }); fini(b.dataset.un, b.dataset.groupe); }; });
}
/* Molette : [[valeur, texte]]. Le web n'a pas celle de l'iPhone ; celle-ci défile et s'arrête pareil. */
const CRAN = 44;
const molette = (t, nom) => `<div class="molette"><ul id="molette" tabindex="0" role="listbox" aria-label="${esc(nom)}">${t.map(([v, n]) => `<li role="option" data-v="${esc(v)}">${esc(n)}</li>`).join('')}</ul></div>`;
function brancherMolette(valeur) {
  const u = $('molette'), L = [...u.children], ici = () => L[Math.max(0, Math.min(L.length - 1, Math.round(u.scrollTop / CRAN)))];
  const dire = () => { const a = ici(); L.forEach(x => x.setAttribute('aria-selected', x === a)); };
  u.scrollTop = Math.max(0, L.findIndex(x => x.dataset.v === String(valeur))) * CRAN; dire();
  u.onscroll = dire;
  u.onclick = e => { const i = L.indexOf(e.target.closest('li')); if (i >= 0) u.scrollTo({top: i * CRAN, behavior: M.calme() ? 'auto' : 'smooth'}); };
  u.onkeydown = e => { const d = {ArrowDown: 1, ArrowUp: -1}[e.key]; if (d) { e.preventDefault(); u.scrollTop = (L.indexOf(ici()) + d) * CRAN; } };
  return () => ici().dataset.v;
}
/* Cochée au départ, sauf si `coche` est faux. */
const ligneCase = (attrs, nom, html, coche = true) => `<li><label>${html}<input type="checkbox" ${attrs}${coche ? ' checked' : ''} aria-label="${esc(nom)}"></label></li>`;
/* Case « Tout » d'un groupe : cochée, vide, ou un trait quand le choix est partiel. */
const titreGroupe = (nom, n, attrs) => `<label class="igroupe"><h3>${esc(nom)} <small>${n}</small></h3>${n > 1 ? `<span>Tout</span><input type="checkbox" ${attrs} aria-label="${esc(nom)} : tout cocher">` : ''}</label>`;
function cocherTout(t, g) { const n = g.filter(i => i.checked).length; t.checked = n === g.length; t.indeterminate = n > 0 && n < g.length; }

/* ---------- Chiffres ---------- */
const chiffres = t => `<div class="chiffres">${t.map(([v, l]) => `<div><b>${esc(v)}</b><small>${esc(l)}</small></div>`).join('')}</div>`;
/* [{nom, dire: « 3 h 20 », v: 200}] : la plus longue barre remplit la largeur. */
const barres = t => { const maxi = Math.max(...t.map(x => x.v)); return `<ul class="barres">${t.map(x => `<li><div><span>${esc(x.nom)}</span><b>${esc(x.dire)}</b></div><span class="bar"><i style="width:${x.v / maxi * 100}%"></i></span></li>`).join('')}</ul>`; };
/* [{nom, detail, dire, ok}] : une ligne par cas ; la pastille dit si ça suffit (coche verte) ou non (point d'exclamation rouge). */
const bilans = t => `<ul class="bilans">${t.map(x => `<li class="${x.ok ? 'ok' : 'todo'}"><span class="pastille" aria-hidden="true"></span><span>${esc(x.nom)}</span><span>${esc(x.detail)}</span><b>${esc(x.dire)}</b></li>`).join('')}</ul>`;
/* [{nom, v}] : quelques nombres côte à côte, debout ; la plus haute colonne remplit la hauteur, un zéro reste au sol. */
const colonnes = t => { const maxi = Math.max(1, ...t.map(x => x.v)); return `<ul class="colonnes">${t.map(x => `<li><span class="col"><b>${esc(x.v)}</b>${x.v ? `<i style="height:${x.v / maxi * 100}%"></i>` : ''}</span><span>${esc(x.nom)}</span></li>`).join('')}</ul>`; };
/* [{nom, dire, v}] : une évolution, un point par période. `v` null : rien de noté, la courbe part du sol juste avant le premier point. */
const courbe = t => {
  const maxi = Math.max(1, ...t.map(x => x.v || 0)), l = 100 / t.length;
  const pts = t.map((x, i) => ({x: (i + .5) * l, y: 100 - x.v / maxi * 100, vide: x.v === null})).filter(p => !p.vide), fin = pts[pts.length - 1];
  const ligne = pts[0].x > l ? [{x: pts[0].x - l, y: 100}, ...pts] : pts;
  /* Tangentes à plat sur chaque point : la courbe ne monte jamais plus haut que les vraies valeurs. */
  const trace = ligne.map((p, i) => i ? `C${p.x - l / 2} ${ligne[i - 1].y} ${p.x - l / 2} ${p.y} ${p.x} ${p.y}` : `M${p.x} ${p.y}`).join('');
  return `<div class="courbe"><div class="plan" aria-hidden="true">${ligne.length > 1 ? `<svg viewBox="0 0 100 100" preserveAspectRatio="none"><path class="aplat" d="${trace}V100H${ligne[0].x}Z"/><path d="${trace}"/></svg>` : ''}${pts.map(p => `<i style="left:${p.x}%;top:${p.y}%"${p === fin ? ' class="fin"' : ''}></i>`).join('')}</div>
    <ul>${t.map(x => `<li>${esc(x.nom)}<b>${x.v === null ? '–' : esc(x.dire)}</b></li>`).join('')}</ul></div>`;
};
/* [{nom, dire, v, couleur}] : une bande partagée, et sa légende. */
const parts = t => `<span class="bande" aria-hidden="true">${t.map(x => `<i style="flex:${x.v};background:${x.couleur}"></i>`).join('')}</span><ul class="legende">${t.map(x => `<li><i style="background:${x.couleur}"></i>${esc(x.nom)}<b>${esc(x.dire)}</b></li>`).join('')}</ul>`;

/* ---------- Gestes de l'écran : revenir d'une page, glisser une carte, tirer pour rafraîchir ----------
 * `page()` rend la page ouverte par-dessus un onglet, ou null : {ecran: son id, dessous(): pose la copie de l'écran d'avant, revenir()}.
 * `rafraichir()` : absent si le navigateur le fait déjà. */
const SEUIL_TIRER = 90;
const largeActions = c => c.closest('.swipe').querySelector('.actions').offsetWidth;   // selon le nombre d'actions
const etroit = () => innerWidth <= 720;   // sur grand écran la page ne couvre pas toute la largeur : retour simple
function gestes({page, rafraichir}) {
  let retourX = null, sur = null;   // null : pas de retour en cours ; sur : la page qui glisse
  let enRetour = false;             // la page finit de glisser : on n'accepte plus de geste
  const enPage = () => [$(sur.ecran), $('top')];
  /* La page suit le doigt, l'écran d'où elle vient est déjà visible dessous et avance avec elle. */
  function retourSuit(x) {
    if (retourX === null) { sur = page(); sur.dessous(); document.body.classList.add('glisse'); }
    retourX = Math.max(0, x);
    const p = Math.min(1, retourX / innerWidth), c = $('copie');
    enPage().forEach(el => { el.style.transform = `translateX(${retourX}px)`; });
    c.style.transform = `translateX(${(p - 1) * 25}%)`; c.lastElementChild.style.opacity = (1 - p) * .16;
  }
  function ranger() { retourX = null; document.body.classList.remove('glisse'); enPage().forEach(el => { el.style.transform = ''; }); }
  async function retourLache(ok, v = 0) {
    const L = innerWidth, de = retourX, a = ok ? L : 0, c = $('copie'), voile = c.lastElementChild;
    /* Plus le geste est vif, plus la fin est courte. */
    const duree = Math.round(Math.max(160, Math.min(340, Math.abs(a - de) / Math.max(1.1, Math.abs(v)))));
    const depart = [c.style.transform, voile.style.opacity];
    enRetour = true;
    try {
      retourSuit(a);
      await Promise.all([...enPage().map(el => M.anime(el, [{transform: `translateX(${de}px)`}, {transform: `translateX(${a}px)`}], duree)),
        M.anime(c, [{transform: depart[0]}, {transform: c.style.transform}], duree), M.anime(voile, [{opacity: depart[1]}, {opacity: voile.style.opacity}], duree)]);
      if (ok) await sur.revenir();
    } finally { ranger(); enRetour = false; }
    /* Le vrai écran est en place sous sa copie : on laisse ses photos s'afficher avant d'enlever la copie. */
    if (ok) await new Promise(r => setTimeout(r, 90));
    if ($('copie') === c) M.retirerCopie();
  }
  /* Le même retour, avec la flèche. */
  function retour() {
    if (enRetour) return;
    if (M.calme() || !etroit()) return page().revenir();
    retourSuit(0); return retourLache(true);
  }
  /* La page entre par la droite et recouvre l'écran d'où elle vient : le geste de retour, à l'envers. */
  function entrer() { if (M.calme() || !etroit()) return; retourSuit(innerWidth); retourLache(false); }

  let ouverte = null;   // carte glissée (actions visibles)
  function fermerCarte() { if (!ouverte) return false; ouverte.style.transform = ''; ouverte.closest('.swipe').classList.remove('ouvert'); ouverte = null; return true; }

  /* Une pelote descend sous le bandeau et tourne pendant que l'écran se met à jour. */
  function tirer(dy) {
    const el = $('tirer'), d = Math.min(130, dy * .55);
    el.hidden = false; el.style.transition = 'none';
    el.style.transform = `translate(-50%, ${d}px) rotate(${dy * 1.6}deg)`;
    el.classList.toggle('pret', dy > SEUIL_TIRER);
  }
  async function lacher(ok) {
    const el = $('tirer'); el.style.transition = '';
    if (ok) { el.classList.add('tourne'); el.style.transform = 'translate(-50%, 70px)'; if (await rafraichir() === false) return; }   // false : la page se recharge
    el.classList.remove('tourne', 'pret'); el.style.transform = '';
    setTimeout(() => { el.hidden = true; }, 250);
  }

  let g = null;   // geste en cours
  document.addEventListener('touchstart', e => {
    g = null;
    if (e.touches.length !== 1 || porte || enRetour || !dlg.hidden || !$('viewer').hidden) return;
    const t = e.touches[0], c = e.target.closest('.swipe.ouvert') ? ouverte : e.target.closest('.swipe>:not(.actions)');   // ouverte : on peut aussi la refermer depuis ses boutons
    if (ouverte && !e.target.closest('.swipe.ouvert')) fermerCarte();
    g = {x: t.clientX, y: t.clientY, dx: 0, dy: 0, sens: null, haut: window.scrollY <= 0, carte: c, v: vitesse(), bord: !!page() && etroit() && !e.target.closest('textarea,input,.filtres'), cible: e.target, large: c ? largeActions(c) : 0, base: c && c === ouverte ? -largeActions(c) : 0};
    g.v.note(0);
  }, {passive: true});
  document.addEventListener('touchmove', e => {
    if (!g) return;
    if (porte) { g = null; return; }
    const t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y;
    g.v.note(dx);
    if (!g.sens) { if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return; g.sens = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v'; g.x0 = dx;
      /* Sur une page, vers la gauche la ligne découvre ses actions, vers la droite on revient en arrière (ou on referme la ligne ouverte). */
      if (g.bord && g.carte) { if (dx < 0 || g.base) g.bord = false; else g.carte = null; }
    }
    if (g.sens === 'v') {   // tirer vers le bas en haut de page : recharger
      if (!g.haut || dy <= 0 || !rafraichir) return;
      e.preventDefault(); g.dy = dy; tirer(dy); return;
    }
    g.dx = dx - g.x0;   // on compte depuis le moment où le geste est reconnu : la page ne saute pas
    if (g.bord && (g.dx > 0 || retourX !== null)) {
      if (e.cancelable) e.preventDefault(); retourSuit(g.dx);
    } else if (g.carte) {
      if (e.cancelable) e.preventDefault();
      let x = g.base + g.dx;   // au-delà des boutons, ou vers la droite, la carte résiste
      if (x > 0) x *= .15; else if (x < -g.large) x = -g.large + (x + g.large) * .2;
      g.carte.closest('.swipe').classList.add('tire');
      g.carte.style.transition = 'none'; g.carte.style.transform = `translateX(${x}px)`;
    }
  }, {passive: false});
  const finir = annule => {
    if (g && g.sens === 'v' && g.dy) { const ok = !annule && g.dy > SEUIL_TIRER; g = null; return lacher(ok); }
    if (!g || g.sens !== 'h') { g = null; return; }
    const {dx, carte: c, bord, base, cible, large} = g, v = g.v.lire(); g = null;
    if (bord) {
      if (retourX === null) return;
      avalerClic(cible);
      retourLache(!annule && assezPourRevenir(dx, v), v);
      return;
    }
    if (!c) return;
    c.style.transition = ''; c.closest('.swipe').classList.remove('tire');
    avalerClic(cible);
    /* Un petit coup vif décide ; sinon, un cinquième du chemin suffit dans un sens comme dans l'autre. */
    const ouvre = annule ? !!base : Math.abs(v) > .2 ? v < 0 : base ? dx < large / 5 : dx < -large / 5;
    if (ouvre) {
      if (ouverte && ouverte !== c) fermerCarte();
      c.style.transform = `translateX(${-large}px)`; c.closest('.swipe').classList.add('ouvert'); ouverte = c;
    } else {
      c.style.transform = ''; c.closest('.swipe').classList.remove('ouvert');
      if (ouverte === c) ouverte = null;
    }
  };
  document.addEventListener('touchend', () => finir(false));
  document.addEventListener('touchcancel', () => finir(true));
  return {retour, entrer, fermerCarte};
}

return {$, esc, mot, toast, attente, poser, ask, cancelBtn, feuille, fermerFeuille, fermer, ouvrirSite, hauteurPage: () => document.body.style.position === 'fixed' ? pageY : window.scrollY,
  voirPhotos, fermerPhotos, PELOTE, icone, vignette, texteCarte, carte, carteGlissante, actions, valeur, pastille, unSeul, brancherUnSeul, molette, brancherMolette, filtres, brancherFiltres, brancherRecherche, quitterRecherches, choix, ligneChoix, ligneCase, titreGroupe, cocherTout, chiffres, barres, bilans, colonnes, courbe, parts, reordonner, gestes};
})();
