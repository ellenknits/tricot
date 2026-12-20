{
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const S = window.Store;   // toute la lecture/écriture passe par store.js

/* ---------- Petits outils d'interface ---------- */
let toastT;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2200);
}
/* Fenêtre du bas. Un bouton avec `act` lance act() tout de suite (dans le geste) sans fermer. */
function ask({title = '', text = '', html = '', fields = [], buttons = [{label: 'OK', value: true, cls: 'primary'}]}) {
  return new Promise(res => {
    $('dlgBody').innerHTML = (title ? `<h2>${esc(title)}</h2>` : '') + (text ? `<p>${esc(text)}</p>` : '') + html +
      fields.map((f, i) => `<label for="f${i}">${esc(f.label)}</label><input id="f${i}" type="${f.type || 'text'}" ${f.type === 'number' ? 'inputmode="numeric" min="0"' : ''} value="${esc(f.value ?? '')}" placeholder="${esc(f.placeholder || '')}" autocomplete="off" autocapitalize="${f.type === 'url' ? 'off' : 'sentences'}">`).join('');
    $('dlgBtns').innerHTML = buttons.map((b, i) => `<button class="big ${b.cls || ''}" data-i="${i}">${esc(b.label)}</button>`).join('');
    $('dlg').hidden = false;
    const first = $('f0'); if (first) setTimeout(() => { first.focus(); first.select && first.select(); }, 50);
    const done = v => { $('dlg').hidden = true; $('dlgBtns').onclick = null; $('dlg').onkeydown = null; res(v); };
    const vals = () => fields.map((f, i) => $('f' + i).value);
    $('dlgBtns').onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      const bt = buttons[+b.dataset.i];
      if (bt.act) return bt.act();
      done(bt.value === false || bt.value == null ? null : (fields.length ? vals() : bt.value));
    };
    $('dlg').onkeydown = e => { if (e.key === 'Enter' && fields.length) { e.preventDefault(); done(vals()); } };
  });
}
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
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(() => toast('Copié !'), fallback);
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
let thumbs = [];     // URLs des couvertures de la liste
async function fillThumbs(projets) {
  for (const p of projets) {
    try {
      const ph = (await S.listPhotos(p.id)).sort((a, b) => a.t - b.t)[0];
      const el = document.querySelector(`[data-ph="${CSS.escape(p.id)}"]`);
      if (!ph || !el || cur) continue;
      const u = URL.createObjectURL(ph.blob); thumbs.push(u);
      const img = new Image(); img.alt = ''; img.src = u; el.prepend(img); el.querySelector('svg').remove();
    } catch (e) {}
  }
}
const save = () => S.saveProjet(cur);

/* ---------- Liste des projets ---------- */
async function showList() {
  cur = null; stopTick();
  const projets = await S.listProjets();
  projets.sort((a, b) => (b.maj || 0) - (a.maj || 0));
  $('title').textContent = 'Mes tricots';
  $('top').className = 'home';
  const total = projets.reduce((a, p) => a + elapsed(p), 0);
  $('sub').textContent = projets.length ? `${projets.length} projet${projets.length > 1 ? 's' : ''} · ${fmtDur(total)} de tricot au total` : 'Ton carnet de tricot';
  $('back').hidden = $('menu').hidden = true;
  $('proj-view').hidden = true; $('list-view').hidden = false;
  $('empty').hidden = projets.length > 0;
  thumbs.forEach(u => URL.revokeObjectURL(u)); thumbs = [];
  $('projects').innerHTML = projets.map(p => { const m = p.motif; return `<li><button class="pcard" data-id="${esc(p.id)}">
    <span class="thumb" data-ph="${esc(p.id)}"><svg viewBox="0 0 100 100" aria-hidden="true"><use href="#yarn"/></svg>${p.temps.depuis ? '<i class="live"></i>' : ''}</span>
    <span class="ct"><strong>${esc(p.nom)}</strong><span>Rang ${p.rangs}${m.parMotif ? ` · motif ${m.ligne}/${m.parMotif}` : ''}</span>
    <span>${fmtDur(elapsed(p))}${p.temps.depuis ? ' · chrono en marche' : ''}</span></span></button></li>`; }).join('');
  fillThumbs(projets);
  if (location.hash) history.replaceState(null, '', location.pathname);
  window.scrollTo(0, 0);
}
$('projects').onclick = e => { const b = e.target.closest('button'); if (b) open(b.dataset.id); };
$('new').onclick = async () => {
  const r = await ask({title: 'Nouveau projet', fields: [{label: 'Nom du projet', placeholder: 'ex. Pull torsadé'}],
    buttons: [{label: 'Créer', value: true, cls: 'primary'}, cancelBtn]});
  if (!r) return;
  const p = S.nouveauProjet(r[0].trim() || 'Projet sans nom');
  await S.saveProjet(p); S.persist(); open(p.id);
};

/* ---------- Vue projet ---------- */
async function open(id) {
  const p = await S.getProjet(id);
  if (!p) return showList();
  cur = p;
  $('title').textContent = p.nom;
  $('top').className = 'top'; $('sub').textContent = '';
  $('back').hidden = $('menu').hidden = false;
  $('list-view').hidden = true; $('proj-view').hidden = false;
  history.replaceState(null, '', '#p-' + id);
  render(); renderRavelry(); renderNotes(); await loadPhotos(); tab(false); startTick();
  window.scrollTo(0, 0); keepAwake();
}
$('back').onclick = showList;

function render() {
  const p = cur, m = p.motif;
  $('rows').textContent = p.rangs;
  $('rowsLbl').textContent = p.rangs > 1 ? 'rangs' : 'rang';
  $('motifBar').hidden = !m.parMotif;
  if (m.parMotif) $('motifBar').firstElementChild.style.width = Math.min(100, m.ligne / m.parMotif * 100) + '%';
  $('motif').textContent = 'Répétition ' + m.rep + (m.total ? ' sur ' + m.total : '');
  $('motifHint').textContent = m.parMotif ? `Rang ${m.ligne} sur ${m.parMotif} du motif` : 'Touche « réglages » pour le nombre de répétitions';
  renderTime();
}

$('rowPlus').onclick = () => {
  const p = cur, m = p.motif; p.rangs++;
  if (m.parMotif) { m.ligne++; if (m.ligne > m.parMotif) { m.ligne = 1; m.rep++; toast('Motif terminé, répétition ' + m.rep); } }
  if (m.total && m.rep > m.total) toast('Toutes les répétitions sont faites !');
  render(); save();
  const r = $('rows'); r.classList.remove('bump'); void r.offsetWidth; r.classList.add('bump');
};
$('rowMinus').onclick = () => {
  const p = cur, m = p.motif; if (p.rangs <= 0) return;
  p.rangs--;
  if (m.parMotif) { m.ligne--; if (m.ligne < 1) { if (m.rep > 1) { m.rep--; m.ligne = m.parMotif; } else m.ligne = 1; } }
  render(); save();
};
$('motifPlus').onclick = () => { cur.motif.rep++; cur.motif.ligne = 1; render(); save(); };
$('motifMinus').onclick = () => { if (cur.motif.rep > 1) { cur.motif.rep--; cur.motif.ligne = 1; render(); save(); } };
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
  $('timeBtn').textContent = on ? 'Pause' : (cur.temps.total ? 'Reprendre' : 'Démarrer');
  $('timeBtn').classList.toggle('on', on);
}
function startTick() { stopTick(); tick = setInterval(renderTime, 1000); }
function stopTick() { clearInterval(tick); tick = null; }
$('timeBtn').onclick = () => {
  const t = cur.temps;
  if (t.depuis) { t.total += Date.now() - t.depuis; t.depuis = null; } else t.depuis = Date.now();
  renderTime(); save();
};

/* ---------- Ravelry (lien seulement pour l'instant ; l'API viendra plus tard) ---------- */
function renderRavelry() {
  const r = cur.ravelry, a = $('ravLink');
  a.hidden = !r.url;
  if (r.url) { a.href = r.url; a.textContent = 'Voir sur Ravelry' + (r.permalink ? ' · ' + r.permalink.replace(/-/g, ' ') : '') + ' ↗'; }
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
  renderRavelry(); save(); toast(url ? 'Lien Ravelry enregistré' : 'Lien Ravelry enlevé');
}

/* ---------- Menu du projet ---------- */
$('menu').onclick = async () => {
  const a = await ask({title: cur.nom, buttons: [
    {label: 'Journal de tricot', value: 'journal', cls: 'primary'},
    {label: 'Renommer', value: 'nom'}, {label: 'Corriger le nombre de rangs', value: 'rangs'},
    {label: cur.ravelry.url ? 'Modifier le lien Ravelry' : 'Relier à Ravelry', value: 'rav'},
    {label: 'Remettre le chrono à zéro', value: 'chrono'}, {label: 'Supprimer le projet', value: 'del', cls: 'danger'}, cancelBtn]});
  if (a === 'journal') showJournal();
  else if (a === 'rav') editRavelry();
  else if (a === 'nom') {
    const r = await ask({title: 'Renommer', fields: [{label: 'Nom du projet', value: cur.nom}], buttons: [{label: 'Enregistrer', value: true, cls: 'primary'}, cancelBtn]});
    if (r && r[0].trim()) { cur.nom = r[0].trim(); $('title').textContent = cur.nom; save(); }
  } else if (a === 'rangs') {
    const r = await ask({title: 'Nombre de rangs', fields: [{label: 'Rang actuel', type: 'number', value: cur.rangs}], buttons: [{label: 'Enregistrer', value: true, cls: 'primary'}, cancelBtn]});
    if (r) { cur.rangs = Math.max(0, parseInt(r[0], 10) || 0); render(); save(); }
  } else if (a === 'chrono') {
    if (await ask({title: 'Remettre le chrono à zéro ?', text: 'Le temps enregistré (' + fmtTime(elapsed(cur)) + ') sera effacé.', buttons: [{label: 'Remettre à zéro', value: true, cls: 'danger'}, cancelBtn]})) {
      cur.temps = {total: 0, depuis: null}; renderTime(); save();
    }
  } else if (a === 'del') {
    if (await ask({title: 'Supprimer « ' + cur.nom + ' » ?', text: 'Le compteur, les notes et les photos de ce projet seront effacés pour de bon.', buttons: [{label: 'Supprimer', value: true, cls: 'danger'}, cancelBtn]})) {
      await S.deleteProjet(cur.id); toast('Projet supprimé'); showList();
    }
  }
};

/* ---------- Onglets ---------- */
function tab(photos) {
  $('tabNotes').classList.toggle('on', !photos); $('tabPhotos').classList.toggle('on', photos);
  $('tabNotes').setAttribute('aria-selected', !photos); $('tabPhotos').setAttribute('aria-selected', photos);
  $('notesPane').hidden = photos; $('photosPane').hidden = !photos;
}
$('tabNotes').onclick = () => tab(false);
$('tabPhotos').onclick = () => tab(true);

/* ---------- Notes ---------- */
function renderNotes() {
  $('notes').innerHTML = cur.notes.slice().reverse().map(n => `<li><div class="t"><span>${esc(fmtDate(n.t))} · rang ${n.rang}</span><button data-id="${esc(n.id)}">effacer</button></div><p>${esc(n.texte)}</p></li>`).join('');
  $('journalBtn').hidden = cur.notes.length === 0;
}
$('noteForm').onsubmit = e => {
  e.preventDefault();
  const texte = $('noteText').value.trim(); if (!texte) return;
  cur.notes.push({id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), t: Date.now(), rang: cur.rangs, texte});
  $('noteText').value = ''; $('noteText').blur(); renderNotes(); save(); toast('Note ajoutée');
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
    L.push('Motif : répétition ' + m.rep + (m.total ? ' sur ' + m.total : '') + (m.parMotif ? ` · ${m.parMotif} rangs par motif` : ''));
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
  $('noPhotos').hidden = photoList.length > 0;
}
function shrink(file) {
  return new Promise(res => {
    const img = new Image(), u = URL.createObjectURL(file);
    img.onload = () => {
      const max = 1600, k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u);
      c.toBlob(b => res(b || file), 'image/jpeg', 0.82);
    };
    img.onerror = () => { URL.revokeObjectURL(u); res(file); };
    img.src = u;
  });
}
$('photoInput').onchange = async e => {
  const files = [...e.target.files]; e.target.value = '';
  if (!files.length) return;
  toast('Enregistrement…');
  for (const f of files) await S.addPhoto(cur.id, await shrink(f));
  S.persist(); await save(); await loadPhotos(); toast(files.length > 1 ? files.length + ' photos ajoutées' : 'Photo ajoutée');
};
let viewing = null;
$('photos').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  viewing = photoList[+b.dataset.i];
  $('viewerImg').src = b.querySelector('img').src; $('viewer').hidden = false;
};
$('viewerClose').onclick = () => { $('viewer').hidden = true; viewing = null; };
$('viewerDel').onclick = async () => {
  if (!viewing) return;
  if (await ask({title: 'Supprimer cette photo ?', buttons: [{label: 'Supprimer', value: true, cls: 'danger'}, cancelBtn]})) {
    await S.deletePhoto(viewing.id); $('viewer').hidden = true; viewing = null; await loadPhotos();
  }
};

/* ---------- Sauvegarde / restauration (fichier) ---------- */
$('backup').onclick = async () => {
  const a = await ask({title: 'Tes données', text: 'Tout est rangé sur ce téléphone. Fais une sauvegarde de temps en temps (dans Fichiers ou iCloud Drive) pour ne rien perdre.',
    buttons: [{label: 'Créer une sauvegarde', value: 'exp', cls: 'primary'}, {label: 'Restaurer une sauvegarde', value: 'imp'}, cancelBtn]});
  if (a === 'exp') {
    toast('Préparation…');
    const data = await S.exportAll();
    const d = new Date(), name = `tricot-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
    const file = new File([JSON.stringify(data)], name, {type: 'application/json'});
    try {
      if (navigator.canShare && navigator.canShare({files: [file]})) { await navigator.share({files: [file], title: name}); return; }
    } catch (e) { if (e.name === 'AbortError') return; }
    const u = URL.createObjectURL(file), l = document.createElement('a');
    l.href = u; l.download = name; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
  } else if (a === 'imp') {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
    inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        if (data.app !== 'tricot') throw 0;
        if (!await ask({title: 'Restaurer ?', text: `${data.projets.length} projet(s) seront ajoutés ou remplacés. Les autres projets restent.`, buttons: [{label: 'Restaurer', value: true, cls: 'primary'}, cancelBtn]})) return;
        await S.importAll(data); S.persist(); toast('Sauvegarde restaurée'); showList();
      } catch (e) { toast('Ce fichier n\'est pas une sauvegarde valide'); }
    };
    inp.click();
  }
};

/* ---------- Démarrage ---------- */
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
const h = location.hash.match(/^#p-(.+)$/);
(h ? open(h[1]) : showList()).catch(() => { $('empty').hidden = false; $('empty').textContent = 'Le stockage de ce navigateur est indisponible (navigation privée ?).'; });
keepAwake();
}
