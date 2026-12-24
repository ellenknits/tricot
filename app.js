{
'use strict';
const $ = id => document.getElementById(id);
/* Accord en français : le mot prend un « s » à partir de 2 (0 rang, 1 rang, 1,5 pelote, 2 rangs). */
const mot = (n, m) => m + (Math.abs(+n) >= 2 ? 's' : '');
/* Un chiffre et son étiquette accordée : <b id="…">3</b><small>rangs en tout</small> */
const chiffre = (id, n, m, suite = '') => { $(id).textContent = n; $(id).nextElementSibling.textContent = mot(n, m) + suite; };
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const M = window.Mouvement;   // animations et petite sensation dans la main
const S = window.Store;   // toute la lecture/écriture passe par store.js

/* ---------- Petits outils d'interface ---------- */
let toastT;
/* `ok` : c'est une réussite, on ajoute la coche verte. */
function toast(msg, ok) {
  const t = $('toast'); t.textContent = msg; t.classList.toggle('ok', !!ok); t.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), Math.max(2200, msg.length * 60));   // un long message reste plus longtemps
}
/* Fenêtre du bas. Un bouton avec `act` lance act() tout de suite (dans le geste) sans fermer. */
function ask({title = '', text = '', html = '', fields = [], buttons = [{label: 'OK', value: true, cls: 'primary'}]}) {
  return new Promise(res => {
    M.oublierFantome();
    $('dlgBody').innerHTML = (title ? `<h2>${esc(title)}</h2>` : '') + (text ? `<p>${esc(text)}</p>` : '') + html +
      fields.map((f, i) => `<label for="f${i}">${esc(f.label)}</label><input id="f${i}" type="${f.type || 'text'}" ${f.type === 'number' ? 'inputmode="numeric" min="0"' : ''} value="${esc(f.value ?? '')}" placeholder="${esc(f.placeholder || '')}" autocomplete="off" autocapitalize="${f.type === 'url' ? 'off' : 'sentences'}">`).join('');
    $('dlgBtns').classList.toggle('menu', buttons.length > 3);   // un menu : des lignes, pas une pile de gros boutons
    $('dlgBtns').innerHTML = buttons.map((b, i) => `<button class="big ${b.cls || ''}" data-i="${i}">${esc(b.label)}</button>`).join('');
    M.sensible(...$('dlgBtns').querySelectorAll('.primary'));
    $('dlg').hidden = false; bloquerPage(true);
    const sh = $('dlg').firstElementChild; sh.scrollTop = 0; sh.style.transform = '';
    const first = $('f0'); if (first) setTimeout(() => { first.focus(); first.select && first.select(); }, 340);   // une fois la feuille montée, sinon iOS fait défiler la page vers le champ
    const done = v => { M.sortirFeuille($('dlg')); $('dlg').hidden = true; bloquerPage(false); fermerDlg = null; $('dlgBtns').onclick = $('dlgBody').onclick = null; $('dlg').onkeydown = null; res(v); };
    fermerDlg = () => done(null);
    /* Un élément data-pick dans le contenu choisit sa valeur (listes à toucher). */
    $('dlgBody').onclick = e => { const b = e.target.closest('[data-pick]'); if (b) done(b.dataset.pick); };
    const vals = () => fields.map((f, i) => $('f' + i).value);
    $('dlgBtns').onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      const bt = buttons[+b.dataset.i];
      if (bt.act) return bt.act();
      done(bt.value === false || bt.value == null ? null : (fields.length ? vals() : bt.value));
    };
    $('dlg').onkeydown = e => {
      if (e.key === 'Escape') done(null);
      else if (e.key === 'Enter' && fields.length) { e.preventDefault(); done(vals()); }
    };
  });
}
/* Vitesse du doigt en px/ms sur les 90 dernières millisecondes : un petit coup vif suffit, sans aller au bout du geste. */
function vitesse() {
  const pts = [];
  return {
    note(x) { const t = performance.now(); pts.push({x, t}); while (pts.length > 2 && t - pts[0].t > 90) pts.shift(); },
    lire() { const a = pts[0], b = pts[pts.length - 1]; return !a || b.t === a.t || performance.now() - b.t > 90 ? 0 : (b.x - a.x) / (b.t - a.t); }
  };
}
/* Feuille du bas façon iOS : la page dessous ne bouge plus, on ferme avec la croix,
 * en touchant le fond, ou en tirant la feuille vers le bas (depuis la poignée ou quand elle est en haut). */
let fermerDlg = null, pageY = 0;
/* Feuille au contenu libre (espace Laines) : les boutons sont dans le contenu. */
function feuille(html) {
  M.oublierFantome();
  $('dlgBody').innerHTML = html; $('dlgBtns').innerHTML = '';
  $('dlgBody').onclick = $('dlgBtns').onclick = null; $('dlg').onkeydown = e => { if (e.key === 'Escape') fermerFeuille(); };
  M.sensible(...$('dlgBody').querySelectorAll('.big.primary'));
  $('dlg').hidden = false; bloquerPage(true);
  const sh = $('dlg').firstElementChild; sh.scrollTop = 0; sh.style.transform = '';
  fermerDlg = fermerFeuille;
}
function fermerFeuille() { M.sortirFeuille($('dlg')); $('dlg').hidden = true; $('dlgBody').innerHTML = ''; $('dlg').onkeydown = null; fermerDlg = null; bloquerPage(false); }
function bloquerPage(on) {
  const b = document.body;
  if (on && b.style.position !== 'fixed') { pageY = window.scrollY; Object.assign(b.style, {position: 'fixed', top: -pageY + 'px', left: '0', right: '0'}); }
  else if (!on && b.style.position === 'fixed') { Object.assign(b.style, {position: '', top: '', left: '', right: ''}); window.scrollTo(0, pageY); }
}
$('dlgX').onclick = () => fermerDlg && fermerDlg();
$('dlg').addEventListener('click', e => { if (e.target === $('dlg') && fermerDlg) fermerDlg(); });
(() => {
  const sh = $('dlg').firstElementChild; let g = null;
  sh.addEventListener('touchstart', e => {
    const t = e.touches[0];
    g = {y: t.clientY, dy: 0, v: vitesse(), poignee: !!e.target.closest('.poignee'), haut: sh.scrollTop <= 0, tire: false};
    g.v.note(0);
  }, {passive: true});
  sh.addEventListener('touchmove', e => {
    if (!g) return;
    const dy = e.touches[0].clientY - g.y;
    if (!g.tire) { if (dy > 8 && (g.poignee || (g.haut && sh.scrollTop <= 0))) g.tire = true; else if (Math.abs(dy) > 8) { g = null; return; } else return; }
    e.preventDefault(); g.dy = Math.max(0, dy); g.v.note(dy);
    sh.style.transition = 'none'; sh.style.transform = `translateY(${g.dy}px)`;
  }, {passive: false});
  sh.addEventListener('touchend', () => {
    if (!g || !g.tire) { g = null; return; }
    const v = g.v.lire(), ferme = g.dy > 110 || (g.dy > 24 && v > .5); g = null;
    sh.style.transition = '';
    if (ferme && fermerDlg) fermerDlg();   // la copie de la feuille finit la descente
    else sh.style.transform = '';
  });
  /* Le fond ne défile jamais : seul le contenu de la feuille bouge */
  $('dlg').addEventListener('touchmove', e => { if (!e.target.closest('.sheet')) e.preventDefault(); }, {passive: false});
})();
const cancelBtn = {label: 'Annuler', value: false};
const fmtTime = ms => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const fmtDur = ms => { const m = Math.round(ms / 60000), h = Math.floor(m / 60); return h ? `${h} h ${String(m % 60).padStart(2, '0')}` : `${m} min`; };
const fmtDate = t => new Date(t).toLocaleString('fr-FR', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'});
const fmtJour = t => new Date(t).toLocaleDateString('fr-FR', {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'});
const fmtHeure = t => new Date(t).toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'});

function copyText(txt) {
  const fallback = () => {
    const ta = document.createElement('textarea'); ta.value = txt; ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;opacity:0;top:0'; document.body.append(ta);
    ta.select(); ta.setSelectionRange(0, txt.length);
    let ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
    ta.remove(); toast(ok ? 'Copié !' : 'Copie impossible, sélectionne le texte à la main');
  };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(() => toast('Copié !', true), fallback);
  else fallback();
}

/* ---------- Garder l'écran allumé ---------- */
let lock = null;
async function keepAwake() {
  if (document.visibilityState !== 'visible' || lock || !('wakeLock' in navigator)) return;
  try { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } catch (e) { lock = null; }
}
document.addEventListener('visibilitychange', () => { keepAwake(); renderTime(); });
document.addEventListener('touchend', keepAwake, {passive: true});
document.addEventListener('click', keepAwake);

/* ---------- État ---------- */
let cur = null;      // projet ouvert
let urls = [];       // URLs d'images à libérer
let photoList = [];
const vignettes = new Map();   // photo de couverture déjà montrée : id de projet -> {cle, url}, pour réafficher la liste sans clignoter
const PELOTE = '<i class="ico yarn def" aria-hidden="true"></i>';
let ravCherche = new Set();   // projets Ravelry déjà interrogés pour leur photo pendant cette visite
async function fillThumbs(projets) {
  for (const p of projets) {
    try {
      const el = document.querySelector(`[data-ph="${CSS.escape(p.id)}"]`);
      if (!el || cur) continue;
      const ph = (await S.listPhotos(p.id)).sort((a, b) => a.t - b.t)[0];
      const deja = vignettes.get(p.id);
      if (ph && deja && deja.cle === ph.id) continue;
      let u = '';
      if (ph) u = URL.createObjectURL(ph.blob);
      else {
        /* Projet relié à Ravelry sans photo connue : on va la chercher une fois (si connecté et en ligne). */
        if (!p.ravelry.photo && p.ravelry.id && R.pret && R.connecte() && navigator.onLine !== false && !ravCherche.has(p.id)) {
          ravCherche.add(p.id);
          const info = await R.projet(p.ravelry.id).catch(() => null);
          if (info && info.photo) { const frais = await S.getProjet(p.id); if (frais) { frais.ravelry.photo = info.photo; await S.saveProjet(frais); } p.ravelry.photo = info.photo; }
        }
        u = p.ravelry.photo;   // photo Ravelry (gardée en cache par sw.js pour le hors ligne)
      }
      if (deja && deja.url === u) continue;
      const garder = v => { if (deja && deja.url.startsWith('blob:')) URL.revokeObjectURL(deja.url); if (v) vignettes.set(p.id, v); else vignettes.delete(p.id); };
      const pelote = () => { const i = el.querySelector('img'); if (i) i.outerHTML = PELOTE; };
      if (!u) { garder(null); pelote(); continue; }
      if (cur || !el.isConnected) { if (ph) URL.revokeObjectURL(u); continue; }
      const img = new Image();
      img.alt = ''; img.decoding = 'async';
      /* Photo du téléphone illisible : on essaie la photo Ravelry, sinon la pelote. */
      img.onerror = () => { if (ph && p.ravelry.photo && img.src !== p.ravelry.photo) img.src = p.ravelry.photo; else { garder(null); pelote(); } };
      img.onload = () => { garder({cle: ph ? ph.id : u, url: img.src}); const a = el.querySelector('img,.def'); if (a && a !== img) a.replaceWith(img); };
      img.src = u;
    } catch (e) {}
  }
}
const save = () => S.saveProjet(cur);

/* ---------- Liste des projets ---------- */
/* ---------- Navigation : onglets du bas (Projets / Laines / Outils / Profil) et vue projet ---------- */
let vue = '';   // rien d'affiché tant que le carnet s'ouvre
/* Projet affiché en ce moment, et hauteur de la page. iOS ferme souvent l'application en arrière-plan (une vidéo suffit)
 * et la relance à son adresse de départ : on s'en sert pour revenir au même endroit. Vide sur les autres écrans. */
const OUVERT = 'tricot-ouvert';
const lireOuvert = () => { try { return JSON.parse(localStorage.getItem(OUVERT)) || {}; } catch (e) { return {}; } };
function retenirOuvert() {
  try { if (vue === 'projet' && cur) localStorage.setItem(OUVERT, JSON.stringify({id: cur.id, y: document.body.style.position === 'fixed' ? pageY : window.scrollY})); else localStorage.removeItem(OUVERT); } catch (e) {}
}
document.addEventListener('visibilitychange', () => { if (vue && document.visibilityState === 'hidden') retenirOuvert(); });
addEventListener('pagehide', () => { if (vue) retenirOuvert(); });
const ONGLETS = {liste: 'navProjets', laines: 'navLaines', boite: 'navOutils', profil: 'navProfil'};
function montrer(v) {
  const avant = vue; vue = v; retenirOuvert();
  $('list-view').hidden = v !== 'liste'; $('laines-view').hidden = v !== 'laines'; $('boite-view').hidden = v !== 'boite'; $('guide-view').hidden = v !== 'guide'; $('profil-view').hidden = v !== 'profil'; $('proj-view').hidden = v !== 'projet';
  $('tabbar').hidden = v === 'projet';
  for (const [x, id] of Object.entries(ONGLETS)) {
    const la = v === x || (v === 'guide' && x === 'boite');   // le guide fait partie de l'onglet Outils
    $(id).classList.toggle('on', la);
    if (la) $(id).setAttribute('aria-current', 'page'); else $(id).removeAttribute('aria-current');
  }
  if (v !== 'projet') { $('back').hidden = $('menu').hidden = true; $('top').className = 'home ' + v; }
  else masquerRappel();
  if (avant !== v && ONGLETS[avant] && ONGLETS[v]) {   // d'un onglet à l'autre : l'étiquette glisse, l'écran arrive du même côté
    const ordre = Object.keys(ONGLETS), sens = Math.sign(ordre.indexOf(v) - ordre.indexOf(avant));
    M.etiquette($(ONGLETS[avant]), $(ONGLETS[v]));
    M.anime($(ONGLETS[v]).querySelector('.ico'), [{scale: .8}, {scale: 1.08, offset: .5}, {scale: 1}], 340);
    M.arrive($(v === 'liste' ? 'list-view' : v + '-view'), sens * 18);
    M.arrive($('top').querySelector('.wrap'), sens * 8);
  }
}
$('navProjets').onclick = () => { if (vue === 'liste') window.scrollTo({top: 0, behavior: 'smooth'}); else showList(); };
$('navLaines').onclick = () => { if (vue === 'laines') window.scrollTo({top: 0, behavior: 'smooth'}); else showLaines(); };
$('navOutils').onclick = () => { if (vue === 'boite') window.scrollTo({top: 0, behavior: 'smooth'}); else showOutils(); };
$('navProfil').onclick = () => { if (vue === 'profil') window.scrollTo({top: 0, behavior: 'smooth'}); else showProfil(); };

/* Statuts d'un projet, dans l'ordre des filtres. */
const STATUTS = {encours: 'En cours', pause: 'En pause', fini: 'Terminé', detricote: 'Détricoté'};
const PLURIEL = {encours: 'En cours', pause: 'En pause', fini: 'Terminés', detricote: 'Détricotés'};
let projetsVus = [], pFiltre = 'encours', pDemande = '';
const plat = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
let listeY = 0;   // hauteur de la liste au moment d'ouvrir un projet, pour la retrouver au retour
/* `t` : le vrai bandeau, ou sa copie pendant le geste de retour. */
function bandeauListe(t) {
  const n = projetsVus.length, actifs = projetsVus.filter(p => p.statut === 'encours').length;
  t.className = 'home liste';
  t.querySelector('#back').hidden = t.querySelector('#menu').hidden = true;
  t.querySelector('#title').textContent = 'Carnet de tricot';
  t.querySelector('#sub').innerHTML = n
    ? `<span class="stat"><b>${actifs}</b> en cours</span><span class="stat"><b>${fmtDur(projetsVus.reduce((a, p) => a + elapsed(p), 0))}</b> de tricot</span>`
    : 'Compte tes rangs, note tes avancées';
}
function remplirListe() {
  const n = projetsVus.length;
  $('empty').hidden = $('newBox').hidden = n > 0;
  $('pOutils').hidden = $('pFiltres').hidden = $('pRanger').hidden = !n;
  $('ravImport').hidden = !(R.pret && R.connecte());
  listerProjets();
}
async function showList(y = 0) {
  cur = null; stopTick(); fermerSwipe();
  projetsVus = await S.listProjets();
  bandeauListe($('top'));
  montrer('liste');
  remplirListe();
  if (location.hash) history.replaceState(null, '', location.pathname);
  window.scrollTo(0, y);
}
function listerProjets() {
  fermerSwipe();
  const nb = k => projetsVus.filter(p => p.statut === k).length;
  if (pFiltre && pFiltre !== 'encours' && !nb(pFiltre)) pFiltre = 'encours';
  if (pFiltre === 'encours' && !nb('encours')) pFiltre = '';   // rien en cours : on montre tout plutôt qu'une page vide
  const choix = Object.keys(STATUTS).filter(k => k === 'encours' || nb(k));
  $('pFiltres').innerHTML = [...choix.map(k => [k, PLURIEL[k], nb(k)]), ['', 'Tous', projetsVus.length]]
    .map(([k, t, x]) => `<button data-statut="${k}" aria-pressed="${pFiltre === k}">${t}<small>${x}</small></button>`).join('');
  const mots = plat(pDemande).split(/\s+/).filter(Boolean), tri = $('pTri').value;
  /* Une recherche regarde dans tous les projets, quel que soit le filtre. */
  const v = projetsVus.filter(p => mots.length ? mots.every(x => plat([p.nom, p.ravelry.modele, ...(p.ravelry.laines || [])].join(' ')).includes(x)) : !pFiltre || p.statut === pFiltre);
  v.sort(tri === 'nom' ? (a, b) => a.nom.localeCompare(b.nom, 'fr') : tri === 'temps' ? (a, b) => elapsed(b) - elapsed(a) : (a, b) => (b.maj || 0) - (a.maj || 0));
  $('pCompte').textContent = v.length + ' ' + mot(v.length, 'projet');
  $('pVide').hidden = v.length > 0 || !projetsVus.length; $('pVide').textContent = 'Aucun projet ne correspond.';
  $('projects').innerHTML = v.map(p => {
    const m = p.motif, t = elapsed(p), encours = p.statut === 'encours';
    const infos = [encours ? '' : STATUTS[p.statut], encours || p.rangs ? 'Rang ' + p.rangs : '', encours && m.parMotif ? `motif ${m.ligne}/${m.parMotif}` : '', encours || t ? fmtDur(t) : '', p.temps.depuis ? 'chrono en marche' : ''].filter(Boolean).join(' · ');
    return `<li class="swipe"><div class="actions"><button class="act ren" data-ren="${esc(p.id)}" tabindex="-1">Renommer</button><button class="act del" data-del="${esc(p.id)}" tabindex="-1">Supprimer</button></div><button class="pcard" data-id="${esc(p.id)}">
    <span class="thumb" data-ph="${esc(p.id)}">${vignettes.has(p.id) ? `<img src="${esc(vignettes.get(p.id).url)}" alt="">` : PELOTE}${p.temps.depuis ? '<i class="live"></i>' : ''}</span>
    <span class="ct"><strong>${esc(p.nom)}</strong><span>${infos}</span></span>${M.marque}</button></li>`;
  }).join('');
  fillThumbs(v);
}
$('pFiltres').onclick = e => { const b = e.target.closest('[data-statut]'); if (!b) return; pFiltre = b.dataset.statut; pDemande = $('pCherche').value = ''; listerProjets(); M.derouler($('projects').children); };
$('pCherche').oninput = e => { pDemande = e.target.value; listerProjets(); };
$('pTri').onchange = listerProjets;
$('pAjouter').onclick = async () => {
  if (!R.pret) return $('new').onclick();
  const c = await ask({title: 'Ajouter un projet', buttons: [{label: 'Nouveau projet', value: 'neuf', cls: 'primary'}, {label: R.connecte() ? 'Importer de Ravelry' : 'Me connecter à Ravelry', value: 'rav'}]});
  if (c === 'neuf') $('new').onclick(); else if (c === 'rav') { if (R.connecte()) ravImporter(); else ravConnecter(); }
};
$('projects').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.ren) { fermerSwipe(); return renommer(b.dataset.ren); }
  if (b.dataset.del) { fermerSwipe(); return supprimer(b.dataset.del); }
  if (ouvert) { fermerSwipe(); return; }   // un toucher referme la carte ouverte
  open(b.dataset.id);
};
async function renommer(id) {
  const p = await S.getProjet(id); if (!p) return;
  const r = await ask({title: 'Renommer', fields: [{label: 'Nom du projet', value: p.nom}], buttons: [{label: 'Enregistrer', value: true, cls: 'primary'}, cancelBtn]});
  if (r && r[0].trim()) { p.nom = r[0].trim(); await S.saveProjet(p); showList(); }
}
async function supprimer(id) {
  const p = await S.getProjet(id); if (!p) return;
  if (await ask({title: 'Supprimer « ' + p.nom + ' » ?', text: 'Le compteur, les notes et les photos de ce projet seront effacés pour de bon.', buttons: [{label: 'Supprimer', value: true, cls: 'danger'}, cancelBtn]})) {
    await S.deleteProjet(id); localStorage.setItem(MODIF, Date.now()); showList();
  }
}

/* ---------- Gestes : glisser une carte vers la gauche (Renommer / Supprimer),
 *            glisser depuis le bord gauche de l'écran pour revenir aux projets ---------- */
const LARGE_ACTIONS = 200, SEUIL_TIRER = 90;
/* Dans Safari, tirer pour rafraîchir existe déjà ; on l'ajoute pour l'appli posée sur l'écran d'accueil. */
const AUTONOME = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches || /[?&]autonome/.test(location.search);
/* Sur l'écran d'accueil, iOS se trompe parfois de hauteur d'écran (après un rechargement ou le clavier) :
 * tout ce qui est collé en bas remonte. On garde la plus grande hauteur vue pour cette largeur d'écran ;
 * s'il en manque, réafficher la page oblige iOS à la remesurer. */
function recaler() {
  const k = 'tricot-hauteur-' + innerWidth, max = +localStorage.getItem(k) || 0, b = document.body;
  if ($('ouverture') && !$('ouverture').classList.contains('fini')) return;   // réafficher la page relancerait l'animation d'ouverture : leverRideau s'en charge
  if (innerHeight >= max) { if (innerHeight > max) localStorage.setItem(k, innerHeight); return; }
  if (max - innerHeight <= 4 || !$('dlg').hidden || /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
  const y = window.scrollY;
  b.style.display = 'none'; void b.offsetHeight; b.style.display = '';
  window.scrollTo(0, y);
}
if (AUTONOME) {
  addEventListener('resize', recaler);
  addEventListener('pageshow', () => setTimeout(recaler, 300));
  document.addEventListener('focusout', () => setTimeout(recaler, 300));
}
/* Une nouvelle version vient d'être installée pendant que la page était ouverte. */
let nouvelle = false;
if ('serviceWorker' in navigator && navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', () => { nouvelle = true; });
/* Tirer pour rafraîchir : une pelote descend sous le bandeau et tourne pendant que l'écran se met à jour.
 * La page entière n'est rechargée que s'il y a une nouvelle version (c'est le rechargement qui fait remonter la barre du bas). */
function tirer(dy) {
  const el = $('tirer'), d = Math.min(130, dy * .55);
  el.hidden = false; el.style.transition = 'none';
  el.style.transform = `translate(-50%, ${d}px) rotate(${dy * 1.6}deg)`;
  el.classList.toggle('pret', dy > SEUIL_TIRER);
}
async function lacher(ok) {
  const el = $('tirer'); el.style.transition = '';
  if (!ok) { el.style.transform = ''; setTimeout(() => { el.hidden = true; }, 250); return; }
  el.classList.add('tourne'); el.style.transform = 'translate(-50%, 70px)';
  try {
    const r = await navigator.serviceWorker.getRegistration();
    if (r) await Promise.race([r.update(), new Promise(z => setTimeout(z, 1500))]);
    if (nouvelle || !r || r.installing || r.waiting) return location.reload();
  } catch (e) {}   // hors ligne : on réaffiche ce qui est sur le téléphone
  await (vue === 'projet' ? open(cur.id) : vue === 'profil' ? showProfil() : vue === 'laines' ? showLaines(true) : vue === 'boite' ? showOutils() : vue === 'guide' ? showGuide() : showList());
  el.classList.remove('tourne', 'pret'); el.style.transform = '';
  setTimeout(() => { el.hidden = true; }, 250);
}
/* Copie de la liste (bandeau, projets, barre du bas), posée sous la page d'un projet. */
function copieListe(y) {
  const t = $('top').cloneNode(true), l = $('list-view').cloneNode(true), b = $('tabbar').cloneNode(true);
  bandeauListe(t); t.removeAttribute('style'); l.hidden = b.hidden = false;
  b.querySelectorAll('button').forEach(x => x.classList.toggle('on', x.id === 'navProjets'));
  for (const id of ['pCherche', 'pTri']) l.querySelector('#' + id).value = $(id).value;
  return M.copier([t, l], b, y);
}
/* Copie de l'écran Outils, posée sous une page ouverte depuis cet onglet. */
let outilsY = 0;
function copieOutils() {
  const t = $('top').cloneNode(true), l = $('boite-view').cloneNode(true);
  t.className = 'home boite'; t.removeAttribute('style'); l.hidden = false;
  t.querySelector('#back').hidden = t.querySelector('#menu').hidden = true;
  t.querySelector('#title').textContent = 'Outils'; t.querySelector('#sub').textContent = '';
  const b = $('tabbar').cloneNode(true); b.style.visibility = 'hidden';   // la vraie barre reste affichée par-dessus
  return M.copier([t, l], b, outilsY);
}
/* Retour en glissant vers la droite n'importe où sur la page, ou avec la flèche :
 * la page suit le doigt, l'écran d'où elle vient est déjà visible dessous et avance avec elle.
 * Toute page ouverte par-dessus un onglet s'inscrit ici : `page` (son écran), `dessous` (la copie à montrer), `revenir`. */
const PAGES = {
  projet: {page: 'proj-view', revenir: () => showList(listeY), dessous() {
    const i = projetsVus.findIndex(p => p.id === cur.id);
    if (i < 0) projetsVus.push(cur); else projetsVus[i] = cur;
    remplirListe(); copieListe(listeY);
  }},
  guide: {page: 'guide-view', revenir: () => showOutils(outilsY), dessous: copieOutils},
};
let retourX = null, surPage = null;   // null : pas de retour en cours ; surPage : la page qui glisse
const enPage = () => [$(surPage.page), $('top')];
const etroit = () => innerWidth <= 720;   // sur grand écran la page ne couvre pas toute la largeur : retour simple
function retourSuit(x) {
  if (retourX === null) {
    surPage = PAGES[vue]; surPage.dessous(); document.body.classList.add('glisse');
  }
  retourX = Math.max(0, x);
  const p = Math.min(1, retourX / innerWidth), c = $('copie');
  enPage().forEach(el => { el.style.transform = `translateX(${retourX}px)`; });
  c.style.transform = `translateX(${(p - 1) * 25}%)`; c.lastElementChild.style.opacity = (1 - p) * .16;
}
function rangerPage() { retourX = null; document.body.classList.remove('glisse'); enPage().forEach(el => { el.style.transform = ''; }); }
let enRetour = false;   // la page finit de glisser : on n'accepte plus de geste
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
    if (ok) await surPage.revenir();
  } finally { rangerPage(); enRetour = false; }
  /* Le vrai écran est en place sous sa copie : on laisse ses photos s'afficher avant d'enlever la copie. */
  if (ok) await new Promise(r => setTimeout(r, 90));
  if ($('copie') === c) M.retirerCopie();
}
function retour() {
  if (enRetour) return;
  if (M.calme() || !etroit()) return PAGES[vue].revenir();
  retourSuit(0); return retourLache(true);
}
/* La page entre par la droite et recouvre l'écran d'où elle vient : le geste de retour, à l'envers. */
function entrerPage() { retourSuit(innerWidth); retourLache(false); }
let ouvert = null;   // carte projet ouverte (actions visibles)
function fermerSwipe() { if (ouvert) { ouvert.style.transform = ''; ouvert.closest('.swipe').classList.remove('ouvert'); ouvert = null; } }
/* Après un glissement, ignore le clic que le navigateur enverrait dans la foulée. Safari n'en envoie souvent aucun :
 * on n'attend pas plus longtemps, sinon c'est le toucher suivant qui serait perdu. */
function avalerClic(el) {
  const non = ev => { ev.stopPropagation(); ev.preventDefault(); };
  el.addEventListener('click', non, {once: true, capture: true});
  setTimeout(() => el.removeEventListener('click', non, {capture: true}), 80);
}
(() => {
  let g = null;   // geste en cours
  document.addEventListener('touchstart', e => {
    g = null;
    if (e.touches.length !== 1 || enRetour || !$('dlg').hidden || !$('viewer').hidden) return;
    const t = e.touches[0], carte = e.target.closest('.swipe .pcard');
    if (ouvert && !e.target.closest('.swipe.ouvert')) fermerSwipe();
    g = {x: t.clientX, y: t.clientY, dx: 0, dy: 0, sens: null, haut: window.scrollY <= 0, carte, v: vitesse(), bord: !!PAGES[vue] && etroit() && !e.target.closest('textarea,input,.filtres'), cible: e.target, base: carte && carte === ouvert ? -LARGE_ACTIONS : 0};
    g.v.note(0);
  }, {passive: true});
  document.addEventListener('touchmove', e => {
    if (!g) return;
    const t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y;
    g.v.note(dx);
    if (!g.sens) { if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return; g.sens = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v'; g.x0 = dx; }
    if (g.sens === 'v') {   // tirer vers le bas en haut de page : recharger
      if (!g.haut || dy <= 0 || !AUTONOME) return;
      e.preventDefault(); g.dy = dy; tirer(dy); return;
    }
    g.dx = dx - g.x0;   // on compte depuis le moment où le geste est reconnu : la page ne saute pas
    if (g.bord && (g.dx > 0 || retourX !== null)) {
      if (e.cancelable) e.preventDefault(); retourSuit(g.dx);
    } else if (g.carte) {
      if (e.cancelable) e.preventDefault();
      let x = g.base + g.dx;   // au-delà des boutons, ou vers la droite, la carte résiste
      if (x > 0) x *= .15; else if (x < -LARGE_ACTIONS) x = -LARGE_ACTIONS + (x + LARGE_ACTIONS) * .2;
      g.carte.closest('.swipe').classList.add('tire');
      g.carte.style.transition = 'none'; g.carte.style.transform = `translateX(${x}px)`;
    }
  }, {passive: false});
  const finir = annule => {
    if (g && g.sens === 'v' && g.dy) { const ok = !annule && g.dy > SEUIL_TIRER; g = null; return lacher(ok); }
    if (!g || g.sens !== 'h') { g = null; return; }
    const {dx, carte, bord, base, cible} = g, v = g.v.lire(); g = null;
    if (bord) {
      if (retourX === null) return;
      avalerClic(cible);
      retourLache(!annule && (v > .35 || (v > -.2 && dx > innerWidth * .33)), v);
      return;
    }
    if (!carte) return;
    carte.style.transition = ''; carte.closest('.swipe').classList.remove('tire');
    avalerClic(carte);
    /* Un petit coup vif décide ; sinon, un cinquième du chemin suffit dans un sens comme dans l'autre. */
    const ouvre = annule ? !!base : Math.abs(v) > .2 ? v < 0 : base ? dx < LARGE_ACTIONS / 5 : dx < -LARGE_ACTIONS / 5;
    if (ouvre) {
      if (ouvert && ouvert !== carte) fermerSwipe();
      carte.style.transform = `translateX(${-LARGE_ACTIONS}px)`; carte.closest('.swipe').classList.add('ouvert'); ouvert = carte;
    } else {
      carte.style.transform = ''; carte.closest('.swipe').classList.remove('ouvert');
      if (ouvert === carte) ouvert = null;
    }
  };
  document.addEventListener('touchend', () => finir(false));
  document.addEventListener('touchcancel', () => finir(true));
})();
$('ravImport').onclick = () => ravImporter();
$('new').onclick = async () => {
  const r = await ask({title: 'Nouveau projet', fields: [{label: 'Nom du projet', placeholder: 'ex. Pull torsadé'}],
    buttons: [{label: 'Créer', value: true, cls: 'primary'}, cancelBtn]});
  if (!r) return;
  const p = S.nouveauProjet(r[0].trim() || 'Projet sans nom');
  pFiltre = 'encours'; pDemande = $('pCherche').value = '';
  await S.saveProjet(p); S.persist(); open(p.id);
};

/* ---------- Vue projet ---------- */
/* `y` : hauteur à retrouver quand le projet se rouvre tout seul au démarrage. */
async function open(id, y = 0) {
  const p = await S.getProjet(id);
  if (!p) return showList();
  const avant = vue;
  if (avant !== 'projet') listeY = avant === 'liste' ? window.scrollY : 0;
  if (!projetsVus.length) projetsVus = await S.listProjets();   // ouvert directement : la liste doit être prête pour le retour
  cur = p;
  $('title').textContent = p.nom; $('statut').textContent = STATUTS[p.statut];
  montrer('projet');
  $('top').className = 'top'; $('sub').textContent = '';
  $('back').hidden = $('menu').hidden = false; $('back').setAttribute('aria-label', 'Retour aux projets');
  history.replaceState(null, '', '#p-' + id);
  render(); renderRavelry(); renderInfos(); renderNotes(); tab(false); startTick();
  window.scrollTo(0, y); keepAwake();
  if (avant === 'liste' && etroit() && !M.calme()) entrerPage();
  else if (avant && avant !== 'projet') M.arrive($('proj-view'), 0, 12, 340);
  await loadPhotos();
}
$('back').onclick = retour;

function render() {
  const p = cur, m = p.motif;
  $('rows').textContent = p.rangs;
  $('rowsLbl').textContent = mot(p.rangs, 'rang');
  $('motifBar').hidden = !m.parMotif;
  if (m.parMotif) $('motifBar').firstElementChild.style.width = Math.min(100, m.ligne / m.parMotif * 100) + '%';
  $('motif').textContent = 'Répétition ' + m.rep + (m.total ? ' sur ' + m.total : '');
  $('motifHint').textContent = m.parMotif ? `Rang ${m.ligne} sur ${m.parMotif} du motif` : 'Touche « Régler » pour le nombre de répétitions';
  renderTime();
}

$('rowPlus').onclick = () => {
  const p = cur, m = p.motif; p.rangs++;
  if (m.parMotif) { m.ligne++; if (m.ligne > m.parMotif) { m.ligne = 1; m.rep++; toast('Motif terminé, répétition ' + m.rep, true); } }
  if (m.total && m.rep > m.total) toast('Toutes les répétitions sont faites !', true);
  noterRang(); render(); save(); compter('r', 1);
  M.roule($('rows'), 1);
};
$('rowMinus').onclick = () => {
  const p = cur, m = p.motif; if (p.rangs <= 0) return;
  p.rangs--; compter('r', -1);
  if (m.parMotif) { m.ligne--; if (m.ligne < 1) { if (m.rep > 1) { m.rep--; m.ligne = m.parMotif; } else m.ligne = 1; } }
  noterRang(); render(); save(); M.roule($('rows'), -1);
};
$('motifPlus').onclick = () => { cur.motif.rep++; cur.motif.ligne = 1; noterRang(); render(); save(); M.roule($('motif'), 1); };
$('motifMinus').onclick = () => { if (cur.motif.rep > 1) { cur.motif.rep--; cur.motif.ligne = 1; noterRang(); render(); save(); M.roule($('motif'), -1); } };
M.sensible($('rowPlus'), $('rowMinus'), $('motifPlus'), $('motifMinus'), $('timeBtn'),
  $('navProjets'), $('navLaines'), $('navOutils'), $('navProfil'), $('pAjouter'), $('new'), $('ravImport'), $('lAjouter'), $('stashVoir'), $('tricotVoir'));
$('motifSet').onclick = async () => {
  const m = cur.motif;
  const r = await ask({title: 'Réglages du motif',
    text: 'Laisse « rangs par motif » à 0 pour avancer les répétitions à la main. Sinon, elles avancent toutes seules avec le compteur de rangs.',
    fields: [{label: 'Nombre de répétitions (0 = sans limite)', type: 'number', value: m.total},
      {label: 'Rangs par motif', type: 'number', value: m.parMotif},
      {label: 'Répétition en cours', type: 'number', value: m.rep}],
    buttons: [{label: 'Enregistrer', value: true, cls: 'primary'}, cancelBtn]});
  if (!r) return;
  const n = v => Math.max(0, parseInt(v, 10) || 0);
  m.total = n(r[0]); const pm = n(r[1]); if (pm !== m.parMotif) m.ligne = 1;
  m.parMotif = pm; m.rep = Math.max(1, n(r[2]) || 1);
  if (m.ligne > m.parMotif) m.ligne = 1;
  render(); save();
};

/* ---------- Chrono ---------- */
let tick = null;
const elapsed = p => p.temps.total + (p.temps.depuis ? Date.now() - p.temps.depuis : 0);
function renderTime() {
  if (!cur) return;
  $('time').textContent = fmtTime(elapsed(cur));
  const on = !!cur.temps.depuis;
  $('timeBtn').firstElementChild.textContent = on ? 'Pause' : (cur.temps.total ? 'Reprendre' : 'Démarrer');
  $('timeBtn').classList.toggle('on', on);
}
function startTick() { stopTick(); tick = setInterval(renderTime, 1000); }
function stopTick() { clearInterval(tick); tick = null; }
const nouvelId = () => crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);
const recalcTemps = t => { t.total = Math.max(0, t.journal.reduce((a, e) => a + e.ms, 0)); };
$('timeBtn').onclick = () => {
  const t = cur.temps;
  if (oublie(t)) return verifierOublis(cur, true);
  if (t.depuis) finirSeance(t, Date.now() - t.depuis);
  else { t.depuis = Date.now(); t.dernier = null; }
  renderTime(); save();
};
function finirSeance(t, ms) {
  if (ms >= 1000) t.journal.push({id: nouvelId(), debut: t.depuis, fin: t.depuis + ms, ms});
  t.depuis = t.dernier = null; recalcTemps(t);
}

/* ---------- Chrono oublié : il tourne, mais rien n'a été compté depuis 45 min ----------
 * iOS ne laisse pas la page prévenir quand elle est fermée : on pose la question au retour
 * (ouverture, retour au premier plan), ou au prochain toucher sur le compteur ou sur Pause. */
const OUBLI = 45 * 60000;
const oublie = t => !!t.depuis && Date.now() - Math.max(t.depuis, t.dernier || 0) >= OUBLI;
function noterRang() {
  const t = cur.temps;
  if (!t.depuis) return;
  if (oublie(t)) verifierOublis(cur); else t.dernier = Date.now();
}
function quand(t) {
  const hier = new Date(); hier.setDate(hier.getDate() - 1);
  const jour = new Date(t).toDateString();
  return (jour === new Date().toDateString() ? '' : jour === hier.toDateString() ? 'hier ' : 'le ' + new Date(t).toLocaleDateString('fr-FR', {day: 'numeric', month: 'short'}) + ' ') + 'à ' + fmtHeure(t);
}
const champsDuree = ms => { const m = Math.round(ms / 60000); return [{label: 'Heures', type: 'number', value: Math.floor(m / 60)}, {label: 'Minutes', type: 'number', value: m % 60}]; };
const lireDuree = r => (Math.max(0, parseInt(r[0], 10) || 0) * 60 + Math.max(0, parseInt(r[1], 10) || 0)) * 60000;
/* Pose la question pour un projet. Renvoie false si la feuille est fermée sans choix : le chrono continue, on redemandera. */
async function demanderOubli(p, pause) {
  const t = p.temps, tout = Date.now() - t.depuis, rang = t.dernier ? t.dernier - t.depuis : 0;
  const choix = await ask({title: 'Chrono oublié ?',
    text: `Le chrono de « ${p.nom} » tourne depuis ${fmtDur(tout)}. ` + (rang ? `Ton dernier rang compté : ${quand(t.dernier)}.` : `Il a démarré ${quand(t.depuis)}, et aucun rang n'a été compté depuis.`),
    buttons: [...(rang ? [{label: `M'arrêter au dernier rang (${fmtDur(rang)})`, value: 'rang', cls: 'primary'}] : []),
      {label: 'Choisir la durée', value: 'choisir', cls: rang ? '' : 'primary'},
      {label: `Tout garder (${fmtDur(tout)})`, value: 'tout'}]});
  if (!choix) return false;
  let ms = choix === 'rang' ? rang : Date.now() - t.depuis;
  if (choix === 'choisir') {
    const r = await ask({title: 'Combien de temps as-tu tricoté ?', text: 'Mets 0 pour ne rien compter.', fields: champsDuree(rang), buttons: [{label: 'Enregistrer', value: true, cls: 'primary'}, cancelBtn]});
    if (!r) return false;
    ms = Math.min(lireDuree(r), ms);   // jamais plus que ce que le chrono a compté
  }
  finirSeance(t, ms);
  /* Tout garder au retour : le tricot continue, dans une nouvelle séance. */
  const continuer = choix === 'tout' && !pause;
  if (continuer) t.depuis = Date.now();
  await S.saveProjet(p);
  toast(continuer ? 'Tout est gardé, le chrono continue' : ms ? 'Chrono arrêté, séance de ' + fmtDur(ms) : 'Chrono arrêté, rien n\'a été compté', true);
  return true;
}
let verif = null;   // question en cours
async function verifierOublis(seul, pause) {
  if (verif) { if (fermerDlg) fermerDlg(); await verif; }   // question restée ouverte en arrière-plan : on la repose avec les bonnes durées
  if (!$('dlg').hidden || !$('viewer').hidden) return;
  verif = (async () => {
    let change = false;
    for (const x of seul ? [seul] : await S.listProjets()) {
      const p = cur && cur.id === x.id ? cur : await S.getProjet(x.id);   // le projet ouvert est modifié sur place
      if (!p || !oublie(p.temps)) continue;
      if (!await demanderOubli(p, pause)) break;
      change = true;
    }
    if (!change) return;
    if (cur) renderTime(); else if (vue === 'liste') await showList(window.scrollY); else if (vue === 'profil') await showProfil();
  })().catch(() => {});
  await verif; verif = null;
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') verifierOublis(); });

/* ---------- Journal du temps : détail des séances, ajouts et retraits à la main ---------- */
const fmtDurS = ms => (ms < 0 ? '− ' : '') + (Math.abs(ms) < 60000 ? Math.round(Math.abs(ms) / 1000) + ' s' : fmtDur(Math.abs(ms)));
const fmtJourC = t => new Date(t).toLocaleDateString('fr-FR', {weekday: 'short', day: 'numeric', month: 'short'});
function htmlJournalTemps() {
  const t = cur.temps, L = [...t.journal].sort((a, b) => b.debut - a.debut);
  const ligne = e => {
    const quoi = e.avant ? 'Temps compté avant le journal'
      : e.manuel ? (e.ms < 0 ? 'Temps retiré à la main' : 'Temps ajouté à la main')
      : `${fmtHeure(e.debut)} → ${fmtHeure(e.fin)}`;
    return `<li><span class="tj-q"><b>${esc(fmtDurS(e.ms))}</b><span>${esc(quoi)}</span></span>
      <button class="link" data-pick="mod:${esc(e.id)}" aria-label="Modifier la durée : ${esc(fmtDurS(e.ms))}">Modifier</button>
      <button class="tj-x" data-pick="del:${esc(e.id)}" aria-label="Supprimer cette entrée">×</button></li>`;
  };
  let html = '', jour = '';
  for (const e of L) {
    const j = e.avant ? 'Avant' : fmtJourC(e.debut);
    if (j !== jour) { html += `${jour ? '</ul>' : ''}<h3 class="tj-j">${esc(j)}</h3><ul class="tj">`; jour = j; }
    html += ligne(e);
  }
  if (html) html += '</ul>';
  const enCours = t.depuis ? `<p class="tj-live">Chrono en marche depuis ${esc(fmtHeure(t.depuis))}</p>` : '';
  return `<div class="tj-tot"><span>${esc(fmtTime(elapsed(cur)))}</span><small>au total</small></div>${enCours}` +
    (html || '<p>Pas encore de séance. Lance le chrono, ou ajoute du temps à la main.</p>');
}
async function demanderDuree(titre, bouton) {
  const auj = new Date(), iso = `${auj.getFullYear()}-${String(auj.getMonth() + 1).padStart(2, '0')}-${String(auj.getDate()).padStart(2, '0')}`;
  const r = await ask({title: titre, fields: [{label: 'Heures', type: 'number', value: 0}, {label: 'Minutes', type: 'number', value: 30}, {label: 'Jour', type: 'date', value: iso}],
    buttons: [{label: bouton, value: true, cls: 'primary'}, cancelBtn]});
  if (!r) return null;
  const ms = ((parseInt(r[0], 10) || 0) * 60 + (parseInt(r[1], 10) || 0)) * 60000;
  if (ms <= 0) { toast('Indique une durée'); return null; }
  const [a, m, j] = (r[2] || iso).split('-').map(Number);
  const d = new Date(a, (m || 1) - 1, j || 1);
  const debut = (r[2] || iso) === iso ? Date.now() : d.setHours(12, 0, 0, 0);
  return {ms, debut};
}
async function showTemps() {
  for (;;) {
    const a = await ask({title: 'Temps passé', html: htmlJournalTemps(), buttons: [
      {label: '+ Ajouter du temps', value: 'plus', cls: 'primary'}, {label: '− Enlever du temps', value: 'moins'},
      ...(cur.temps.journal.length || cur.temps.depuis ? [{label: 'Remettre à zéro', value: 'zero', cls: 'danger'}] : [])]});
    if (!a) return;
    const t = cur.temps;
    if (a === 'plus' || a === 'moins') {
      const d = await demanderDuree(a === 'plus' ? 'Ajouter du temps' : 'Enlever du temps', a === 'plus' ? 'Ajouter' : 'Enlever');
      if (!d) continue;
      t.journal.push({id: nouvelId(), debut: d.debut, fin: null, ms: a === 'plus' ? d.ms : -d.ms, manuel: true});
      recalcTemps(t); renderTime(); await save(); toast(a === 'plus' ? fmtDur(d.ms) + ' ajoutées' : fmtDur(d.ms) + ' enlevées', true);
    } else if (a === 'zero') {
      if (await ask({title: 'Remettre le temps à zéro ?', text: 'Tout le journal du temps (' + fmtTime(elapsed(cur)) + ') sera effacé.', buttons: [{label: 'Remettre à zéro', value: true, cls: 'danger'}, cancelBtn]})) {
        cur.temps = {total: 0, depuis: null, journal: []}; renderTime(); await save(); toast('Temps remis à zéro', true);
      }
    } else if (a.startsWith('mod:')) {
      const e = t.journal.find(x => x.id === a.slice(4));
      if (!e) continue;
      const r = await ask({title: 'Modifier la durée', fields: champsDuree(Math.abs(e.ms)), buttons: [{label: 'Enregistrer', value: true, cls: 'primary'}, cancelBtn]});
      if (!r) continue;
      const ms = lireDuree(r);
      if (!ms) { toast('Indique une durée, ou supprime la ligne avec la croix'); continue; }
      e.ms = e.ms < 0 ? -ms : ms; if (e.fin) e.fin = e.debut + ms;
      recalcTemps(t); renderTime(); await save(); toast('Durée modifiée', true);
    } else if (a.startsWith('del:')) {
      const e = t.journal.find(x => x.id === a.slice(4));
      if (!e) continue;
      if (await ask({title: 'Supprimer cette entrée ?', text: fmtDurS(e.ms) + (e.avant ? ', temps compté avant le journal' : e.manuel ? '' : ', le ' + fmtJourC(e.debut)), buttons: [{label: 'Supprimer', value: true, cls: 'danger'}, cancelBtn]})) {
        t.journal = t.journal.filter(x => x !== e); recalcTemps(t); renderTime(); await save();
      }
    }
  }
}
$('timeOpen').onclick = showTemps;

/* ---------- Ravelry : lien, infos importées et connexion (ravelry.js) ---------- */
const R = window.Ravelry;
function renderRavelry() {
  const r = cur.ravelry, a = $('ravLink');
  a.hidden = !r.url;
  if (r.url) { a.href = r.url; a.textContent = 'Voir sur Ravelry ↗'; }
}
function renderInfos() {
  const r = cur.ravelry;
  const lignes = [['Modèle', r.modele], ['Laine', (r.laines || []).join(' · ')], ['Aiguilles', r.aiguilles], ['Taille', r.taille]].filter(l => l[1]);
  $('ravInfos').hidden = !lignes.length;
  $('ravInfos').innerHTML = '<dl>' + lignes.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('') + '</dl>';
}
async function editRavelry() {
  const r = await ask({title: 'Lien Ravelry',
    text: 'Colle l\'adresse de ce projet sur Ravelry (ex. https://www.ravelry.com/projects/ton-pseudo/pull-torsade). Laisse vide pour enlever le lien.',
    fields: [{label: 'Adresse Ravelry', type: 'url', value: cur.ravelry.url, placeholder: 'https://www.ravelry.com/projects/…'}],
    buttons: [{label: 'Enregistrer', value: true, cls: 'primary'}, cancelBtn]});
  if (!r) return;
  const url = r[0].trim();
  if (!url) { cur.ravelry = Object.assign(cur.ravelry, {url: '', user: '', permalink: ''}); }
  else {
    let u; try { u = new URL(/^https?:\/\//.test(url) ? url : 'https://' + url); } catch (e) { return toast('Cette adresse n\'est pas valide'); }
    if (!/(^|\.)ravelry\.com$/.test(u.hostname)) return toast('Ce n\'est pas une adresse Ravelry');
    const m = u.pathname.match(/\/projects\/([^/]+)\/([^/]+)/);
    cur.ravelry = Object.assign(cur.ravelry, {url: u.href, user: m ? decodeURIComponent(m[1]) : '', permalink: m ? decodeURIComponent(m[2]) : ''});
  }
  renderRavelry(); save(); toast(url ? 'Lien Ravelry enregistré' : 'Lien Ravelry enlevé', true);
}

/* Carte Ravelry du profil (les chiffres sont gardés sur le téléphone pour le hors ligne) */
const RAVPROFIL = 'tricot-ravelry-profil';
const lireProfil = () => { try { return JSON.parse(localStorage.getItem(RAVPROFIL)) || null; } catch (e) { return null; } };
function renderRavCard(projets) {
  $('ravCard').hidden = !R.pret;
  const on = R.connecte(), pr = on ? lireProfil() : null;
  const perdue = on ? null : R.perdue();   // code A : jamais reçu de jeton de renouvellement ; code B : renouvellement refusé
  $('ravNom').textContent = on ? R.pseudo() : 'Pas encore connecté·e';
  $('ravSous').textContent = on ? (pr && pr.nom ? pr.nom + (pr.lieu ? ' · ' + pr.lieu : '') : 'Membre de Ravelry') : perdue ? `Ravelry a coupé la connexion le ${new Date(perdue.t).toLocaleDateString('fr-FR', {day: 'numeric', month: 'long'})} à ${fmtHeure(perdue.t)} (code ${perdue.raison === 'sans-renouvellement' ? 'A' : 'B'}). Reconnecte ton compte pour la rétablir.` : 'Connecte ton compte pour importer tes projets (modèle, laine, aiguilles, photo).';
  $('ravChiffres').hidden = !on;
  if (pr && pr.projets != null) chiffre('ravNbProj', pr.projets, 'projet'); else $('ravNbProj').textContent = '–';
  if (pr && pr.amis != null) chiffre('ravNbAmis', pr.amis, 'ami'); else $('ravNbAmis').textContent = '–';
  if (projets) $('ravNbAppli').textContent = projets.filter(p => p.ravelry.id).length;
  const av = $('ravAvatar'), pelote = '<i class="ico yarn" aria-hidden="true"></i>';
  av.innerHTML = on && pr && pr.photo ? `<img src="${esc(pr.photo)}" alt="">` : pelote;
  const img = av.querySelector('img'); if (img) img.onerror = () => { av.innerHTML = pelote; };
  $('ravBtn').hidden = on;
  $('ravProfil').hidden = !on; if (on) $('ravProfil').href = 'https://www.ravelry.com/people/' + encodeURIComponent(R.pseudo());
  $('ravOut').hidden = !on;
}
/* Rafraîchit les infos du compte Ravelry au plus une fois par heure. */
async function majProfilRavelry(force) {
  if (!R.pret || !R.connecte() || navigator.onLine === false) return;
  const pr = lireProfil();
  if (!force && pr && Date.now() - pr.t < 3600000) return;
  try {
    const info = await R.profil();
    localStorage.setItem(RAVPROFIL, JSON.stringify(Object.assign(info, {t: Date.now()})));
    renderRavCard(vue === 'profil' ? await S.listProjets() : null);
  } catch (e) {}
}
function ravErreur(e) {
  if (e.code === 'cle') { renderRavCard(null); return toast(e.message || 'Reconnecte-toi à Ravelry'); }
  toast(e.message || 'Ravelry ne répond pas');
}
async function ravConnecter() {
  if (navigator.onLine === false) return toast('Il faut du réseau pour se connecter à Ravelry');
  if (!await ask({title: 'Se connecter avec Ravelry', text: 'Tu vas passer sur le site de Ravelry pour autoriser ton carnet de tricot, puis revenir ici. La connexion reste sur ce téléphone.',
    buttons: [{label: 'Continuer vers Ravelry', value: true, cls: 'primary'}, cancelBtn]})) return;
  try { await R.connecter(); } catch (e) { ravErreur(e); }
}
/* Liste de mes projets Ravelry à toucher ; renvoie l'id choisi ou null. */
/* Statut et date de début d'un projet Ravelry, en français */
function statutRav(nom) {
  if (!nom) return null;
  const k = nom.toLowerCase();
  if (k.includes('progress')) return {t: 'En cours', c: 'encours'};
  if (k.includes('finish')) return {t: 'Terminé', c: 'fini'};
  if (k.includes('hibernat')) return {t: 'En pause', c: 'pause'};
  if (k.includes('frog')) return {t: 'Détricoté', c: 'pause'};
  return {t: nom, c: 'pause'};
}
function dateRav(d) {
  const m = String(d || '').match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/);
  return m ? new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString('fr-FR', {day: 'numeric', month: 'short', year: 'numeric'}) : '';
}
async function ravChoisir(titre) {
  toast('Chargement de tes projets Ravelry…');
  let liste;
  try { liste = await R.projets(); } catch (e) { ravErreur(e); return null; }
  if (!liste.length) { toast('Aucun projet sur ton compte Ravelry'); return null; }
  const deja = new Set((await S.listProjets()).map(p => String(p.ravelry.id)));
  const html = `<ul class="ravlist">${liste.map(p => {
    const ph = p.first_photo && (p.first_photo.square_url || p.first_photo.small_url);
    const st = statutRav(p.status_name), debut = dateRav(p.started);
    return `<li><button data-pick="${esc(p.id)}"><span class="thumb">${ph ? `<img src="${esc(ph)}" alt="" loading="lazy">` : '<i class="ico yarn def" aria-hidden="true"></i>'}</span>
      <span class="ct"><strong>${esc(p.name)}</strong>
      ${deja.has(String(p.id)) ? '<span class="deja"><i aria-hidden="true">✓</i>Déjà dans ton carnet</span>' : ''}
      ${debut ? `<span>Commencé le ${esc(debut)}</span>` : ''}</span>
      ${st ? `<span class="pill ${st.c}">${esc(st.t)}</span>` : ''}</button></li>`;
  }).join('')}</ul>`;
  $('toast').classList.remove('on');
  const id = await ask({title: titre, html, buttons: [cancelBtn]});
  return id || null;
}
/* Copie les infos Ravelry dans un projet de l'appli (sans toucher aux compteurs). */
async function ravRemplir(p, info, avecNotes) {
  const ancien = p.ravelry.photo;
  const {nom, notes, ...garde} = info;
  /* Le statut suit Ravelry quand il a changé là-bas ; sinon on garde celui choisi ici. */
  if (garde.statut && garde.statut !== p.ravelry.statut) p.statut = S.statutDe(garde.statut);
  p.ravelry = Object.assign(p.ravelry, garde);
  if (avecNotes && notes && !p.notes.some(n => n.ravelry)) {
    p.notes.push({id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), t: Date.now(), rang: p.rangs, texte: 'Notes Ravelry :\n' + notes, ravelry: true});
  }
  if (info.photo && info.photo !== ancien && !(await S.listPhotos(p.id)).length) {
    const b = await R.photo(info.photo);
    const ok = b && await shrink(b, true);   // on ne garde que ce qui s'ouvre vraiment comme une image
    if (ok) await S.addPhoto(p.id, ok);
  }
  await S.saveProjet(p);
}
/* Import groupé : les projets Ravelry absents du carnet, rangés par statut et cochés d'avance. */
/* Case « Tout » d'un groupe : cochée, vide, ou un trait quand le choix est partiel. */
function cocherTout(t, g) { const n = g.filter(i => i.checked).length; t.checked = n === g.length; t.indeterminate = n > 0 && n < g.length; }
async function ravImporter() {
  toast('Chargement de tes projets Ravelry…');
  let liste;
  try { liste = await R.projets(); } catch (e) { return ravErreur(e); }
  const deja = new Set((await S.listProjets()).map(p => String(p.ravelry.id)));
  const total = liste.length; liste = liste.filter(p => !deja.has(String(p.id)));
  $('toast').classList.remove('on');
  if (!liste.length) return toast(total ? 'Tous tes projets Ravelry sont déjà dans ton carnet' : 'Aucun projet sur ton compte Ravelry');
  const groupes = Object.keys(STATUTS).map(k => [k, liste.filter(p => S.statutDe(p.status_name) === k)]).filter(g => g[1].length);
  feuille(`<h2>Importer de Ravelry</h2><p>Décoche ce que tu ne veux pas dans ton carnet.</p>${groupes.map(([k, ps]) => `<label class="igroupe"><h3>${PLURIEL[k]} <small>${ps.length}</small></h3>${ps.length > 1 ? `<span>Tout</span><input type="checkbox" data-tout="${k}" aria-label="${PLURIEL[k]} : tout cocher">` : ''}</label><ul class="choix">${ps.map(p => {
    const ph = p.first_photo && (p.first_photo.square_url || p.first_photo.small_url), d = dateRav(p.started);
    return `<li><label><span class="thumb">${ph ? `<img src="${esc(ph)}" alt="" loading="lazy">` : '<i class="ico yarn def" aria-hidden="true"></i>'}</span><span class="ct"><strong>${esc(p.name)}</strong>${d ? `<span>Commencé le ${esc(d)}</span>` : ''}</span><input type="checkbox" value="${esc(p.id)}" data-k="${k}" checked aria-label="${esc(p.name)}"></label></li>`;
  }).join('')}</ul>`).join('')}<div class="btns ibas"><button id="iOk" class="big primary"></button></div>`);
  const b = $('iOk'), cases = [...$('dlgBody').querySelectorAll('.choix input')], touts = [...$('dlgBody').querySelectorAll('[data-tout]')];
  const du = k => cases.filter(i => i.dataset.k === k);
  const maj = () => {
    const n = cases.filter(i => i.checked).length;
    b.disabled = !n; b.textContent = n ? `Importer ${n} ${mot(n, 'projet')}` : 'Rien à importer';
    touts.forEach(t => cocherTout(t, du(t.dataset.tout)));
  };
  cases.forEach(i => { i.onchange = maj; });
  touts.forEach(t => { t.onchange = () => { du(t.dataset.tout).forEach(i => { i.checked = t.checked; }); maj(); }; });
  maj();
  b.onclick = async () => {
    if (navigator.onLine === false) return toast('Il faut du réseau pour importer');
    const ids = cases.filter(i => i.checked).map(i => i.value), file = ids.slice(), venus = [];
    let fait = 0, erreur = null;
    [...cases, ...touts].forEach(i => { i.disabled = true; }); b.disabled = true; b.textContent = `Import… 0 sur ${ids.length}`;
    /* Trois à la fois, pour ne pas bousculer Ravelry. Un projet raté reste « à importer ». */
    await Promise.all([1, 2, 3].map(async () => {
      for (let id; (id = file.shift());) {
        try {
          const info = await R.projet(id), p = S.nouveauProjet(info.nom || info.modele || 'Projet Ravelry');
          await ravRemplir(p, info, true); venus.push(p);
        } catch (e) { erreur = e; if (e.code === 'cle' || e.code === 'reseau') file.length = 0; }
        b.textContent = `Import… ${++fait} sur ${ids.length}`;
      }
    }));
    if (venus.length) S.persist();
    fermerFeuille();
    if (!venus.length) return ravErreur(erreur);
    /* On montre ce qui vient d'arriver : le filtre du statut importé, ou tout s'il y en a plusieurs. */
    const st = new Set(venus.map(p => p.statut)); pFiltre = st.size === 1 ? [...st][0] : ''; pDemande = $('pCherche').value = '';
    await showList();
    toast(erreur ? `${venus.length} ${mot(venus.length, 'importé')} sur ${ids.length}, relance pour le reste` : `${venus.length} ${mot(venus.length, 'projet')} ${mot(venus.length, 'importé')}`, !erreur);
  };
}
async function ravRelier() {
  const id = await ravChoisir('Relier à un projet Ravelry');
  if (!id) return;
  try { toast('Chargement…'); await ravRemplir(cur, await R.projet(id), true); open(cur.id); toast('Projet relié à Ravelry', true); } catch (e) { ravErreur(e); }
}
async function ravMaj() {
  try { toast('Mise à jour…'); await ravRemplir(cur, await R.projet(cur.ravelry.id), false); open(cur.id); toast('Infos Ravelry à jour', true); } catch (e) { ravErreur(e); }
}
$('ravBtn').onclick = () => R.connecte() ? ravImporter() : ravConnecter();
$('ravOut').onclick = async () => {
  if (await ask({title: 'Se déconnecter de Ravelry ?', text: 'Les projets et les laines déjà importés restent dans ton carnet de tricot.', buttons: [{label: 'Se déconnecter', value: true, cls: 'danger'}, cancelBtn]})) {
    R.oublier(); localStorage.removeItem(RAVPROFIL); ecranLaines.oublierRavelry(); renderRavCard(await S.listProjets()); toast('Ravelry déconnecté', true); showProfil();
  }
};

/* ---------- Statut du projet ---------- */
$('statut').onclick = async () => {
  const c = await ask({title: 'Où en est ce projet ?', buttons: Object.entries(STATUTS).map(([k, t]) => ({label: t, value: k, cls: k === cur.statut ? 'coche' : ''}))});
  if (!c || c === cur.statut) return;
  if (c !== 'encours' && cur.temps.depuis) $('timeBtn').onclick();   // un projet arrêté ne garde pas son chrono en marche
  cur.statut = c; $('statut').textContent = STATUTS[c]; pFiltre = 'encours'; await save();
};

/* ---------- Menu du projet ---------- */
$('menu').onclick = async () => {
  const a = await ask({title: cur.nom, buttons: [
    {label: 'Journal de tricot', value: 'journal'},
    {label: 'Renommer', value: 'nom'}, {label: 'Corriger le nombre de rangs', value: 'rangs'},
    ...(R.pret && R.connecte() && cur.ravelry.id ? [{label: 'Mettre à jour depuis Ravelry', value: 'ravmaj'}] : []),
    {label: cur.ravelry.url ? 'Modifier le lien Ravelry' : 'Relier à Ravelry', value: 'rav'},
    {label: 'Temps passé et journal', value: 'temps'}, {label: 'Supprimer le projet', value: 'del', cls: 'danger'}]});
  if (a === 'journal') showJournal();
  else if (a === 'ravmaj') ravMaj();
  else if (a === 'rav') {
    if (!R.pret || !R.connecte()) return editRavelry();
    const c = await ask({title: 'Relier à Ravelry', buttons: [{label: 'Choisir dans mes projets Ravelry', value: 'liste', cls: 'primary'}, {label: 'Coller un lien', value: 'lien'}, cancelBtn]});
    if (c === 'liste') ravRelier(); else if (c === 'lien') editRavelry();
  }
  else if (a === 'nom') {
    const r = await ask({title: 'Renommer', fields: [{label: 'Nom du projet', value: cur.nom}], buttons: [{label: 'Enregistrer', value: true, cls: 'primary'}, cancelBtn]});
    if (r && r[0].trim()) { cur.nom = r[0].trim(); $('title').textContent = cur.nom; save(); }
  } else if (a === 'rangs') {
    const r = await ask({title: 'Nombre de rangs', fields: [{label: 'Rang actuel', type: 'number', value: cur.rangs}], buttons: [{label: 'Enregistrer', value: true, cls: 'primary'}, cancelBtn]});
    if (r) { cur.rangs = Math.max(0, parseInt(r[0], 10) || 0); render(); save(); }
  } else if (a === 'temps') { showTemps(); } else if (a === 'del') {
    if (await ask({title: 'Supprimer « ' + cur.nom + ' » ?', text: 'Le compteur, les notes et les photos de ce projet seront effacés pour de bon.', buttons: [{label: 'Supprimer', value: true, cls: 'danger'}, cancelBtn]})) {
      await S.deleteProjet(cur.id); localStorage.setItem(MODIF, Date.now()); showList();
    }
  }
};

/* ---------- Onglets ---------- */
function tab(photos) {
  $('tabNotes').classList.toggle('on', !photos); $('tabPhotos').classList.toggle('on', photos);
  $('tabNotes').setAttribute('aria-selected', !photos); $('tabPhotos').setAttribute('aria-selected', photos);
  $('notesPane').hidden = photos; $('photosPane').hidden = !photos;
}
const choisirTab = photos => {
  const avant = $('tabPhotos').classList.contains('on'); if (avant === photos) return;
  tab(photos);
  M.etiquette($(photos ? 'tabNotes' : 'tabPhotos'), $(photos ? 'tabPhotos' : 'tabNotes'));
  M.arrive($(photos ? 'photosPane' : 'notesPane'), photos ? 14 : -14);
};
$('tabNotes').onclick = () => choisirTab(false);
$('tabPhotos').onclick = () => choisirTab(true);

/* ---------- Notes ---------- */
function renderNotes() {
  $('notes').innerHTML = cur.notes.slice().reverse().map(n => `<li><div class="t"><span>${esc(fmtDate(n.t))} · rang ${n.rang}</span><button data-id="${esc(n.id)}">effacer</button></div><p>${esc(n.texte)}</p></li>`).join('');
  $('journalBtn').hidden = cur.notes.length === 0;
}
$('noteForm').onsubmit = e => {
  e.preventDefault();
  const texte = $('noteText').value.trim(); if (!texte) return;
  cur.notes.push({id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), t: Date.now(), rang: cur.rangs, texte});
  $('noteText').value = ''; $('noteText').blur(); renderNotes(); save();
};
$('notes').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (await ask({title: 'Effacer cette note ?', buttons: [{label: 'Effacer', value: true, cls: 'danger'}, cancelBtn]})) {
    cur.notes = cur.notes.filter(n => n.id !== b.dataset.id); renderNotes(); save();
  }
};

/* ---------- Journal de tricot (texte à copier-coller) ---------- */
function journal(p) {
  const L = [], m = p.motif, trait = '━━━━━━━━━━━━━━━━━━';
  L.push('🧶 ' + p.nom.toUpperCase(), 'Journal de tricot', trait);
  L.push('Commencé le ' + fmtJour(p.cree));
  L.push('Rangs tricotés : ' + p.rangs);
  const ms = elapsed(p); if (ms >= 60000) L.push('Temps de tricot : ' + fmtDur(ms));
  if (m.total || m.parMotif || m.rep > 1) {
    L.push('Motif : répétition ' + m.rep + (m.total ? ' sur ' + m.total : '') + (m.parMotif ? ` · ${m.parMotif} ${mot(m.parMotif, 'rang')} par motif` : ''));
  }
  if (p.ravelry.url) L.push('Ravelry : ' + p.ravelry.url);
  L.push(trait);
  const notes = p.notes.slice().sort((a, b) => a.t - b.t);
  if (!notes.length) L.push('', '(pas encore de notes)');
  let jour = '';
  for (const n of notes) {
    const j = fmtJour(n.t);
    if (j !== jour) { jour = j; L.push('', '◆ ' + j.charAt(0).toUpperCase() + j.slice(1)); }
    const tete = `  Rg ${n.rang} · `;
    const lignes = n.texte.split('\n');
    L.push(tete + lignes[0], ...lignes.slice(1).map(l => ' '.repeat(tete.length) + l));
  }
  L.push('', trait, 'Au rang ' + p.rangs + ' le ' + new Date().toLocaleDateString('fr-FR', {day: 'numeric', month: 'long', year: 'numeric'}));
  return L.join('\n');
}
function showJournal() {
  const txt = journal(cur);
  const btns = [{label: 'Copier le journal', cls: 'primary', act: () => copyText(txt)}];
  if (navigator.share) btns.push({label: 'Partager…', act: () => navigator.share({title: cur.nom, text: txt}).catch(() => {})});
  btns.push({label: 'Fermer', value: false});
  ask({title: 'Journal de tricot', html: `<pre class="journal">${esc(txt)}</pre>`, buttons: btns});
}
$('journalBtn').onclick = showJournal;

/* ---------- Photos ---------- */
async function loadPhotos() {
  urls.forEach(u => URL.revokeObjectURL(u)); urls = [];
  photoList = await S.listPhotos(cur.id);
  $('photos').innerHTML = photoList.map((ph, i) => { const u = URL.createObjectURL(ph.blob); urls.push(u); return `<button data-i="${i}" aria-label="Voir la photo"><img src="${u}" alt=""></button>`; }).join('');
  /* Une photo qui ne s'ouvre pas reste visible (et supprimable) sous forme de case « Photo illisible ». */
  $('photos').querySelectorAll('img').forEach(im => { im.onerror = () => { im.parentNode.classList.add('casse'); im.replaceWith(Object.assign(document.createElement('span'), {textContent: 'Photo illisible'})); }; });
  $('noPhotos').hidden = photoList.length > 0;
}
/* Réduit une image ; avec strict, renvoie null si ce n'est pas une image lisible. */
function shrink(file, strict, max = 1600) {
  return new Promise(res => {
    const img = new Image(), u = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u);
      c.toBlob(b => res(b || file), 'image/jpeg', 0.82);
    };
    img.onerror = () => { URL.revokeObjectURL(u); res(strict ? null : file); };
    img.src = u;
  });
}
$('photoInput').onchange = async e => {
  const files = [...e.target.files]; e.target.value = '';
  if (!files.length) return;
  toast('Enregistrement…');
  for (const f of files) await S.addPhoto(cur.id, await shrink(f));
  S.persist(); await save(); await loadPhotos(); toast(files.length > 1 ? files.length + ' photos ajoutées' : 'Photo ajoutée', true);
};
let viewing = null;
$('photos').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  viewing = photoList[+b.dataset.i];
  const im = b.querySelector('img');
  $('viewerImg').hidden = !im; $('viewerImg').src = im ? im.src : '';
  $('viewerMsg').hidden = !!im;
  $('viewer').hidden = false;
};
$('viewerClose').onclick = () => { $('viewer').hidden = true; viewing = null; };
$('viewerDel').onclick = async () => {
  if (!viewing) return;
  if (!await ask({title: 'Supprimer cette photo ?', text: 'Elle sera effacée de ce téléphone.', buttons: [{label: 'Supprimer', value: true, cls: 'danger'}, cancelBtn]})) return;
  try {
    await S.deletePhoto(viewing.id); localStorage.setItem(MODIF, Date.now()); $('viewer').hidden = true; viewing = null; await loadPhotos();
  } catch (e) { toast('La photo n\'a pas pu être supprimée'); }
};

/* ---------- Stats de tricot (sur ce téléphone, localStorage "tricot-stats") ----------
 * { jours: { "2026-12-21": { o: visites, r: rangs ajoutés } }, vu: dernière visite } */
const STATS = 'tricot-stats', SAUVE = 'tricot-sauvegarde', MODIF = 'tricot-modif', RAPPEL = 'tricot-rappel';
const lireStats = () => { try { return Object.assign({jours: {}, vu: 0}, JSON.parse(localStorage.getItem(STATS))); } catch (e) { return {jours: {}, vu: 0}; } };
const jourCle = d => { d = new Date(d); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function compter(cle, n) {
  const st = lireStats(), j = jourCle(Date.now()), d = st.jours[j] || (st.jours[j] = {o: 0, r: 0});
  d[cle] = Math.max(0, (d[cle] || 0) + n);
  localStorage.setItem(STATS, JSON.stringify(st));
}
/* Une visite = l'appli ouverte ou revenue au premier plan après 30 min d'absence. */
function noterVisite() {
  const st = lireStats();
  if (Date.now() - st.vu < 30 * 60000) { st.vu = Date.now(); localStorage.setItem(STATS, JSON.stringify(st)); return; }
  st.vu = Date.now(); localStorage.setItem(STATS, JSON.stringify(st)); compter('o', 1);
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { noterVisite(); if (vue === 'profil') renderStats(); }
  else { const st = lireStats(); st.vu = Date.now(); localStorage.setItem(STATS, JSON.stringify(st)); }
});
function serie(jours) {
  let n = 0; const d = new Date(); d.setHours(12);
  if (!jours[jourCle(d)]) d.setDate(d.getDate() - 1);   // la série tient encore si on n'est pas venu aujourd'hui
  while (jours[jourCle(d)]) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function record(jours) {
  const cles = Object.keys(jours).sort(); let best = 0, n = 0, prev = null;
  for (const k of cles) {
    const t = new Date(k + 'T12:00').getTime();
    n = prev && Math.round((t - prev) / 86400000) === 1 ? n + 1 : 1; prev = t; best = Math.max(best, n);
  }
  return best;
}
async function renderStats(projets) {
  projets = projets || await S.listProjets();
  const st = lireStats(), J = st.jours, n = serie(J);
  $('serie').textContent = n;
  $('serieLbl').textContent = mot(n, 'jour') + ' d\'affilée';
  $('serieTxt').textContent = !n ? 'Ouvre ton carnet aujourd\'hui pour gagner une pelote.'
    : 'Tu gagnes une pelote chaque jour où tu ouvres ton carnet.';
  const jl = ['D', 'L', 'M', 'M', 'J', 'V', 'S'], d = new Date(); d.setHours(12); d.setDate(d.getDate() - 6);
  const sem = [];
  for (let i = 0; i < 7; i++) { const k = jourCle(d), v = J[k]; sem.push({l: jl[d.getDay()], on: !!v, auj: i === 6}); d.setDate(d.getDate() + 1); }
  /* Un jour où le carnet a été ouvert = une pelote ; sinon, un rond vide. */
  $('semaine').innerHTML = sem.map(x => `<li class="${x.on ? 'on' : ''}${x.auj ? ' auj' : ''}"><span class="jour" role="img" aria-label="${x.on ? 'Jour compté' : 'Jour sans carnet'}">${x.on ? '<i class="ico yarn"></i>' : ''}</span><small>${x.l}</small></li>`).join('');
  $('stTemps').textContent = fmtDur(projets.reduce((a, p) => a + elapsed(p), 0));
  chiffre('stRangs', projets.reduce((a, p) => a + p.rangs, 0), 'rang');
  chiffre('stProjets', projets.length, 'projet');
}
/* Temps tricoté depuis un instant : les séances commencées après, chrono en cours compris.
 * Le temps d'avant le journal n'a pas de vraie date, il ne compte que dans le total. */
const tempsDepuis = (projets, t0) => Math.max(0, projets.reduce((a, {temps: t}) =>
  a + t.journal.reduce((b, e) => b + (!e.avant && e.debut >= t0 ? e.ms : 0), 0) + (t.depuis >= t0 ? Date.now() - t.depuis : 0), 0));
const TEINTES = {encours: '#fcaa67', pause: '#efc84f', fini: '#548687', detricote: '#6b4632'};
/* Le détail des stats, dans la même feuille que « Mon stash en chiffres ». */
async function detailStats() {
  const projets = await S.listProjets(), J = lireStats().jours, somme = (t, f) => t.reduce((a, x) => a + f(x), 0);
  const jour = new Date(); jour.setHours(0, 0, 0, 0);
  const sem = new Date(jour); sem.setDate(sem.getDate() - 6);
  const auj = J[jourCle(jour)] || {o: 0, r: 0}, sept = Object.keys(J).filter(k => k >= jourCle(sem)).map(k => J[k]);
  const n = serie(J), best = record(J), nbJours = Object.keys(J).length;
  const cases = t => `<div class="chiffres">${t.map(([v, l]) => `<div><b>${v}</b><small>${l}</small></div>`).join('')}</div>`;
  const rangs = v => [v, mot(v, 'rang')];
  const statuts = Object.keys(STATUTS).map(k => [k, projets.filter(p => p.statut === k).length]).filter(x => x[1]);
  /* Par projet : le temps ; tant qu'aucun chrono n'a tourné, les rangs. Les cinq premiers, puis le reste ensemble. */
  const T = somme(projets, elapsed), val = T ? elapsed : p => p.rangs, dire = v => T ? fmtDur(v) : `${v} ${mot(v, 'rang')}`;
  const tri = projets.map(p => ({nom: p.nom, v: val(p)})).filter(x => x.v >= (T ? 30000 : 1)).sort((a, b) => b.v - a.v), reste = tri.length > 6 ? tri.splice(5) : [];
  if (reste.length) tri.push({nom: `${reste.length} autres projets`, v: somme(reste, x => x.v)});
  const maxi = Math.max(...tri.map(x => x.v));
  feuille(`<h2>Mon tricot en chiffres</h2>${cases([[fmtDur(T), 'de tricot'], rangs(somme(projets, p => p.rangs)), [projets.length, mot(projets.length, 'projet')]])}
    <h3>Aujourd’hui</h3>${cases([[fmtDur(tempsDepuis(projets, +jour)), 'de tricot'], rangs(auj.r), [auj.o, mot(auj.o, 'visite')]])}
    <h3>Ces 7 derniers jours</h3>${cases([[fmtDur(tempsDepuis(projets, +sem)), 'de tricot'], rangs(somme(sept, d => d.r || 0)), [sept.length, mot(sept.length, 'jour') + ' de tricot']])}
    <h3>Jours de tricot</h3>${cases([[n, mot(n, 'jour') + ' d\'affilée'], [best, mot(best, 'jour') + ', ton record'], [nbJours, mot(nbJours, 'jour') + ' en tout']])}
    ${tri.length ? `<h3>${T ? 'Temps' : 'Rangs'} par projet</h3><ul class="barres">${tri.map(x => `<li><div><span>${esc(x.nom)}</span><b>${dire(x.v)}</b></div><span class="bar"><i style="width:${x.v / maxi * 100}%"></i></span></li>`).join('')}</ul>` : ''}
    ${statuts.length ? `<h3>Où en sont mes projets</h3><span class="bande" aria-hidden="true">${statuts.map(([k, v]) => `<i style="flex:${v};background:${TEINTES[k]}"></i>`).join('')}</span><ul class="legende">${statuts.map(([k, v]) => `<li><i style="background:${TEINTES[k]}"></i>${STATUTS[k]}<b>${v}</b></li>`).join('')}</ul>` : ''}
    <div class="btns" style="margin-top:22px"><button id="dFermer" class="big">Fermer</button></div>`);
  $('dFermer').onclick = fermerFeuille;
}
$('tricotVoir').onclick = detailStats;

/* ---------- Écran Laines (laines.js) ---------- */
const ecranLaines = window.creerLaines({$, esc, mot, toast, cocherTout, ask, cancelBtn, feuille, fermerFeuille, reduire: shrink, connecter: ravConnecter, ravErreur,
  noterModif: () => localStorage.setItem(MODIF, Date.now()), visible: () => vue === 'laines'});
async function showLaines(force) {
  cur = null; stopTick(); fermerSwipe(); masquerRappel();
  montrer('laines');
  $('title').textContent = 'Laines';
  $('sub').textContent = '';
  history.replaceState(null, '', '#laines');
  window.scrollTo(0, 0);
  await ecranLaines.afficher(force === true);
}

/* ---------- Écran Outils (outils.js) ---------- */
window.creerOutils({$, esc, toast, feuille, fermerFeuille, marque: M.marque, calme: M.calme, guide: () => showGuide()});
function showOutils(y = 0) {   // la vue s'appelle « boite » : la classe « outils » est déjà celle des barres de recherche
  cur = null; stopTick(); fermerSwipe(); masquerRappel();
  montrer('boite');
  $('title').textContent = 'Outils';
  $('sub').textContent = '';
  history.replaceState(null, '', '#outils');
  window.scrollTo(0, y);
}

/* ---------- Abréviations des patrons (techniques.js) ---------- */
const ecranGuide = window.creerTechniques({$, esc, derouler: M.derouler});
function showGuide() {
  const avant = vue;
  if (avant === 'boite') outilsY = window.scrollY;
  cur = null; stopTick(); fermerSwipe(); masquerRappel();
  montrer('guide');
  $('top').className = 'top'; $('back').hidden = false;
  $('back').setAttribute('aria-label', 'Retour aux outils');
  $('title').textContent = 'Liste des techniques';
  $('sub').textContent = '';
  history.replaceState(null, '', '#abreviations');
  ecranGuide.afficher();
  window.scrollTo(0, 0);
  if (avant === 'boite') { if (etroit() && !M.calme()) entrerPage(); else M.arrive($('guide-view'), 24); }
}

/* ---------- Écran Profil ---------- */
async function showProfil() {
  cur = null; stopTick(); fermerSwipe(); masquerRappel();
  montrer('profil');
  $('title').textContent = 'Mon profil';
  $('sub').textContent = '';
  history.replaceState(null, '', '#profil');
  const projets = await S.listProjets();
  renderRavCard(projets); renderStats(projets); renderSave(projets);
  window.scrollTo(0, 0);
  majProfilRavelry();
}

/* ---------- Sauvegarde : iCloud Drive sur iPhone/Mac, Google Drive sur Android, sinon fichier ---------- */
const appareil = (() => {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Macintosh/.test(ua)) return 'mac';
  if (/Android/.test(ua)) return 'android';
  return 'autre';
})();
const NUAGE = {ios: 'iCloud Drive', mac: 'iCloud Drive', android: 'Google Drive', autre: ''}[appareil];
const lireSauve = () => { try { return JSON.parse(localStorage.getItem(SAUVE)) || null; } catch (e) { return null; } };
const ilYa = t => {
  const j = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 86400000);
  return j <= 0 ? 'aujourd\'hui à ' + fmtHeure(t) : j === 1 ? 'hier à ' + fmtHeure(t) : `il y a ${j} jours (${new Date(t).toLocaleDateString('fr-FR', {day: 'numeric', month: 'long'})})`;
};
async function etatSauvegarde(projets) {
  projets = projets || await S.listProjets();
  const tout = [...projets, ...await S.listLaines()];
  const sv = lireSauve(), modif = Math.max(+localStorage.getItem(MODIF) || 0, ...tout.map(p => p.maj || 0));
  const rien = !tout.length;
  return {sv, rien, aJour: rien || (sv && modif <= sv.t), jours: sv ? (Date.now() - sv.t) / 86400000 : Infinity};
}
async function renderSave(projets) {
  const e = await etatSauvegarde(projets);
  $('saveEtat').className = 'etat ' + (e.aJour ? 'ok' : 'todo');
  $('saveTitre').textContent = e.rien ? 'Rien à sauvegarder pour l\'instant' : e.aJour ? 'Tout est à jour' : e.sv ? 'Des nouveautés à sauvegarder' : 'Jamais sauvegardé';
  $('saveDate').textContent = e.sv ? 'Dernière sauvegarde ' + ilYa(e.sv.t) + (e.sv.ou ? ' · ' + e.sv.ou : '') : 'Pas encore de sauvegarde sur ce téléphone';
  $('saveCloud').textContent = NUAGE ? 'Sauvegarder dans ' + NUAGE : 'Télécharger une sauvegarde';
  $('saveCloud').className = 'big ' + (e.aJour && !e.rien ? 'ghost' : 'primary') + (NUAGE ? ' nuage' : '');
  $('saveFichier').hidden = !NUAGE;
}
async function sauvegarder(ou) {
  // La sauvegarde iCloud remplace la précédente : un carnet vide ne doit pas l'écraser.
  if ((await etatSauvegarde()).rien) return toast('Rien à sauvegarder pour l\'instant');
  if (NUAGE && ou === 'nuage') {
    const etapes = appareil === 'android'
      ? 'Dans la feuille de partage, choisis « Drive », puis le dossier où ranger le fichier.'
      : 'Dans la feuille de partage, choisis « Enregistrer dans Fichiers », puis « iCloud Drive » (toujours le même dossier, « Tricot » par exemple). Si l\'iPhone dit que le fichier existe déjà, touche « Remplacer ».';
    if (!await ask({title: 'Sauvegarder dans ' + NUAGE, text: etapes, buttons: [{label: 'Continuer', value: true, cls: 'primary'}, cancelBtn]})) return;
  }
  toast('Préparation…');
  const data = await S.exportAll();
  data.stats = lireStats();
  // iCloud : toujours le même nom, pour remplacer la sauvegarde d'avant. Ailleurs : daté (Drive ne remplace pas).
  const d = new Date(), name = ou === 'nuage' && NUAGE === 'iCloud Drive' ? 'carnet-de-tricot.json' : `tricot-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
  const file = new File([JSON.stringify(data)], name, {type: 'application/json'});
  const fini = () => {
    localStorage.setItem(SAUVE, JSON.stringify({t: Date.now(), ou: ou === 'nuage' && NUAGE ? NUAGE : 'fichier'}));
    renderSave(); toast('Sauvegarde faite', true);
  };
  try {
    if (navigator.canShare && navigator.canShare({files: [file]})) { await navigator.share({files: [file], title: name}); return fini(); }
  } catch (e) { if (e.name === 'AbortError') return toast('Sauvegarde annulée'); }
  const u = URL.createObjectURL(file), l = document.createElement('a');
  l.href = u; l.download = name; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
  fini();
}
$('saveCloud').onclick = () => sauvegarder('nuage');
$('saveFichier').onclick = () => sauvegarder('fichier');
$('restore').onclick = () => {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (data.app !== 'tricot') throw 0;
      if (!await ask({title: 'Restaurer ?', text: `La sauvegarde${data.date ? ' du ' + new Date(data.date).toLocaleDateString('fr-FR', {day: 'numeric', month: 'long', year: 'numeric'}) + ' à ' + fmtHeure(data.date) : ''} contient ${data.projets.length} ${mot(data.projets.length, 'projet')} et ${(data.laines || []).length} ${mot((data.laines || []).length, 'laine')}. Ce qui est déjà dans ton carnet est mis à jour, le reste ne bouge pas.`, buttons: [{label: 'Restaurer', value: true, cls: 'primary'}, cancelBtn]})) return;
      await S.importAll(data); S.persist();
      if (data.stats && data.stats.jours) {   // on fusionne les stats sans perdre celles de ce téléphone
        const st = lireStats();
        for (const [k, v] of Object.entries(data.stats.jours)) { const a = st.jours[k] || {o: 0, r: 0}; st.jours[k] = {o: Math.max(a.o, v.o || 0), r: Math.max(a.r, v.r || 0)}; }
        localStorage.setItem(STATS, JSON.stringify(st));
      }
      localStorage.setItem(SAUVE, JSON.stringify({t: Date.now(), ou: 'restaurée'}));
      toast('Sauvegarde restaurée', true); showProfil();
    } catch (e) { toast('Ce fichier n\'est pas une sauvegarde valide'); }
  };
  inp.click();
};

/* ---------- Rappel hebdomadaire : un bandeau qui mène à la carte Sauvegarde ----------
 * Pas de vraie notification (il faudrait un serveur) : le rappel s'affiche à l'ouverture de l'appli,
 * au plus une fois tous les 3 jours, quand la dernière sauvegarde a plus de 7 jours et qu'il y a du nouveau. */
async function peutRappeler() {
  if (vue === 'projet') return;
  const e = await etatSauvegarde();
  if (e.aJour || e.jours < 7) return;
  if (!e.sv) { const plusVieux = Math.min(...[...await S.listProjets(), ...await S.listLaines()].map(p => p.cree || Date.now())); if (Date.now() - plusVieux < 2 * 86400000) return; }
  if (Date.now() - (+localStorage.getItem(RAPPEL) || 0) < 3 * 86400000) return;
  localStorage.setItem(RAPPEL, Date.now());
  $('rappelTxt').textContent = e.sv ? `Ta dernière sauvegarde date ${ilYa(e.sv.t).replace(/^il y a/, 'd\'il y a')}. Souhaites-tu en refaire une ?` : 'Tu n\'as encore jamais sauvegardé ton carnet. Souhaites-tu en faire une ?';
  $('rappel').hidden = false; requestAnimationFrame(() => $('rappel').classList.add('on'));
}
function masquerRappel() { $('rappel').classList.remove('on'); $('rappel').hidden = true; }
$('rappelNon').onclick = masquerRappel;
$('rappelOui').onclick = async () => {
  masquerRappel(); await showProfil();
  const c = $('saveCard'); c.scrollIntoView({behavior: 'smooth', block: 'center'});
  c.classList.remove('flash'); void c.offsetWidth; c.classList.add('flash');
};

/* ---------- Démarrage ---------- */
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
/* Le mini écran d'ouverture laisse la pelote finir de rouler, puis s'efface. Il n'attend jamais plus que le carnet lui-même. */
async function leverRideau() {
  const o = $('ouverture'); if (!o) return;
  if (o.getAnimations) await Promise.race([Promise.all(o.getAnimations({subtree: true}).map(a => a.finished)).catch(() => {}), new Promise(r => setTimeout(r, 1000))]);
  o.classList.add('fini');
  if (AUTONOME) recaler();
  await M.anime(o, [{opacity: 1}, {opacity: 0}], 220, {fill: 'forwards'});
  o.remove();
}
/* L'adresse dit où on était (rechargement) ; sinon, l'application a été relancée et on reprend le projet resté ouvert.
 * Pas au retour de Ravelry (?code=…) : la suite se passe sur le profil. */
const repris = lireOuvert(), adresse = location.hash.match(/^#p-(.+)$/);
const h = adresse ? adresse[1] : !location.hash && !/[?&](code|error)=/.test(location.search) ? repris.id : null;
noterVisite();
/* Retour de la page d'autorisation Ravelry (?code=…) */
R.finirConnexion().then(u => { if (u) { toast('Compte Ravelry connecté : ' + u, true); showProfil().then(() => majProfilRavelry(true)); } }, e => { toast(e.message); showList(); });
(h ? open(h, h === repris.id ? repris.y || 0 : 0).catch(() => showList()) : location.hash === '#profil' ? showProfil() : location.hash === '#laines' ? showLaines() : location.hash === '#outils' ? Promise.resolve(showOutils()) : location.hash === '#abreviations' ? Promise.resolve(showGuide()) : showList()).then(leverRideau).then(() => verifierOublis()).then(() => setTimeout(peutRappeler, 1500)).catch(() => { leverRideau(); $('empty').hidden = false; $('empty').textContent = 'Le stockage de ce navigateur est indisponible (navigation privée ?).'; });
keepAwake();
R.entretenir().then(() => { if (vue === 'profil' && !R.connecte()) renderRavCard(null); });
}
