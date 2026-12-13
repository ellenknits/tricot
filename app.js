{
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

/* ---------- Stockage (IndexedDB) ---------- */
let dbp = null;
function db() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open('tricot', 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('projets', {keyPath: 'id'});
      d.createObjectStore('photos', {keyPath: 'id'}).createIndex('projet', 'projet');
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode);
    const s = t.objectStore(store);
    let out;
    const r = fn(s);
    if (r) r.onsuccess = () => { out = r.result; };
    t.oncomplete = () => res(out);
    t.onerror = t.onabort = () => rej(t.error);
  });
}
const getAll = store => tx(store, 'readonly', s => s.getAll());
const put = (store, v) => tx(store, 'readwrite', s => s.put(v));
const del = (store, k) => tx(store, 'readwrite', s => s.delete(k));
const photosOf = pid => tx('photos', 'readonly', s => s.index('projet').getAll(pid));

async function persist() {
  try { if (navigator.storage && navigator.storage.persist && !(await navigator.storage.persisted())) await navigator.storage.persist(); } catch (e) {}
}

/* ---------- Petits outils d'interface ---------- */
let toastT;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2200);
}
function ask({title = '', text = '', fields = [], buttons = [{label: 'OK', value: true, cls: 'primary'}]}) {
  return new Promise(res => {
    $('dlgBody').innerHTML = (title ? `<h2>${esc(title)}</h2>` : '') + (text ? `<p>${esc(text)}</p>` : '') +
      fields.map((f, i) => `<label for="f${i}">${esc(f.label)}</label><input id="f${i}" type="${f.type || 'text'}" ${f.type === 'number' ? 'inputmode="numeric" min="0"' : ''} value="${esc(f.value ?? '')}" placeholder="${esc(f.placeholder || '')}" autocomplete="off">`).join('');
    $('dlgBtns').innerHTML = buttons.map((b, i) => `<button class="big ${b.cls || ''}" data-i="${i}">${esc(b.label)}</button>`).join('');
    $('dlg').hidden = false;
    const first = $('f0'); if (first) setTimeout(() => { first.focus(); first.select && first.select(); }, 50);
    const done = v => { $('dlg').hidden = true; $('dlgBtns').onclick = null; $('dlg').onkeydown = null; res(v); };
    const vals = () => fields.map((f, i) => $('f' + i).value);
    $('dlgBtns').onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      const bt = buttons[+b.dataset.i];
      done(bt.value === false || bt.value == null ? null : (fields.length ? vals() : bt.value));
    };
    $('dlg').onkeydown = e => { if (e.key === 'Enter' && fields.length) { e.preventDefault(); done(vals()); } };
  });
}
const cancelBtn = {label: 'Annuler', value: false};
const fmtTime = ms => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const fmtDate = t => new Date(t).toLocaleString('fr-FR', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'});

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
let projets = [];
let cur = null;      // projet ouvert
let urls = [];       // URLs d'images à libérer
let photoList = [];

function blank(nom) {
  return {id: uid(), nom, rangs: 0, motif: {rep: 1, total: 0, parMotif: 0, ligne: 1}, notes: [],
    temps: {total: 0, depuis: null}, cree: Date.now(), maj: Date.now()};
}
async function save(p = cur) { p.maj = Date.now(); await put('projets', p); }

/* ---------- Liste des projets ---------- */
async function showList() {
  cur = null; stopTick();
  projets = (await getAll('projets')).sort((a, b) => b.maj - a.maj);
  $('title').textContent = 'Mes tricots';
  $('back').hidden = $('menu').hidden = true;
  $('proj-view').hidden = true; $('list-view').hidden = false;
  $('empty').hidden = projets.length > 0;
  $('projects').innerHTML = projets.map(p => `<li><button data-id="${esc(p.id)}">
    <span class="n">${esc(p.nom)}</span><span class="r">${p.rangs}</span>
    <span class="m">${p.temps.depuis ? 'Chrono en cours · ' : ''}${esc(fmtDate(p.maj))}</span></button></li>`).join('');
  if (location.hash) history.replaceState(null, '', location.pathname);
  window.scrollTo(0, 0);
}
$('projects').onclick = e => { const b = e.target.closest('button'); if (b) open(b.dataset.id); };
$('new').onclick = async () => {
  const r = await ask({title: 'Nouveau projet', fields: [{label: 'Nom du projet', placeholder: 'ex. Pull torsadé'}],
    buttons: [{label: 'Créer', value: true, cls: 'primary'}, cancelBtn]});
  if (!r) return;
  const nom = r[0].trim() || 'Projet sans nom';
  const p = blank(nom); await put('projets', p); persist(); open(p.id);
};

/* ---------- Vue projet ---------- */
async function open(id) {
  const p = (await getAll('projets')).find(x => x.id === id);
  if (!p) return showList();
  cur = p;
  $('title').textContent = p.nom;
  $('back').hidden = $('menu').hidden = false;
  $('list-view').hidden = true; $('proj-view').hidden = false;
  history.replaceState(null, '', '#p-' + id);
  render(); renderNotes(); await loadPhotos(); tab(false); startTick();
  window.scrollTo(0, 0); keepAwake();
}
$('back').onclick = showList;

function render() {
  const p = cur, m = p.motif;
  $('rows').textContent = p.rangs;
  $('motif').textContent = 'Répétition ' + m.rep + (m.total ? ' sur ' + m.total : '');
  $('motifHint').textContent = m.parMotif ? `Rang ${m.ligne} sur ${m.parMotif} du motif` : 'Touche « réglages » pour le nombre de répétitions';
  renderTime();
}

$('rowPlus').onclick = () => {
  const p = cur, m = p.motif; p.rangs++;
  if (m.parMotif) { m.ligne++; if (m.ligne > m.parMotif) { m.ligne = 1; m.rep++; toast('Motif terminé, répétition ' + m.rep); } }
  if (m.total && m.rep > m.total) toast('Toutes les répétitions sont faites !');
  render(); save();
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

/* ---------- Menu du projet ---------- */
$('menu').onclick = async () => {
  const a = await ask({title: cur.nom, buttons: [
    {label: 'Renommer', value: 'nom'}, {label: 'Corriger le nombre de rangs', value: 'rangs'},
    {label: 'Remettre le chrono à zéro', value: 'chrono'}, {label: 'Supprimer le projet', value: 'del', cls: 'danger'}, cancelBtn]});
  if (a === 'nom') {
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
      for (const ph of await photosOf(cur.id)) await del('photos', ph.id);
      await del('projets', cur.id); toast('Projet supprimé'); showList();
    }
  }
};

/* ---------- Onglets ---------- */
function tab(photos) {
  $('tabNotes').classList.toggle('on', !photos); $('tabPhotos').classList.toggle('on', photos);
  $('notesPane').hidden = photos; $('photosPane').hidden = !photos;
}
$('tabNotes').onclick = () => tab(false);
$('tabPhotos').onclick = () => tab(true);

/* ---------- Notes ---------- */
function renderNotes() {
  $('notes').innerHTML = cur.notes.slice().reverse().map(n => `<li><div class="t"><span>${esc(fmtDate(n.t))} · rang ${n.rang}</span><button data-id="${esc(n.id)}">effacer</button></div><p>${esc(n.texte)}</p></li>`).join('');
}
$('noteForm').onsubmit = e => {
  e.preventDefault();
  const texte = $('noteText').value.trim(); if (!texte) return;
  cur.notes.push({id: uid(), t: Date.now(), rang: cur.rangs, texte});
  $('noteText').value = ''; $('noteText').blur(); renderNotes(); save(); toast('Note ajoutée');
};
$('notes').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (await ask({title: 'Effacer cette note ?', buttons: [{label: 'Effacer', value: true, cls: 'danger'}, cancelBtn]})) {
    cur.notes = cur.notes.filter(n => n.id !== b.dataset.id); renderNotes(); save();
  }
};

/* ---------- Photos ---------- */
async function loadPhotos() {
  urls.forEach(u => URL.revokeObjectURL(u)); urls = [];
  photoList = (await photosOf(cur.id)).sort((a, b) => b.t - a.t);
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
  for (const f of files) await put('photos', {id: uid(), projet: cur.id, t: Date.now(), blob: await shrink(f)});
  persist(); await save(); await loadPhotos(); toast(files.length > 1 ? files.length + ' photos ajoutées' : 'Photo ajoutée');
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
    await del('photos', viewing.id); $('viewer').hidden = true; viewing = null; await loadPhotos();
  }
};

/* ---------- Sauvegarde / restauration ---------- */
const toData = b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });
const fromData = async d => (await fetch(d)).blob();
$('backup').onclick = async () => {
  const a = await ask({title: 'Tes données', text: 'Tout est rangé sur ce téléphone. Fais une sauvegarde de temps en temps (dans Fichiers ou iCloud Drive) pour ne rien perdre.',
    buttons: [{label: 'Créer une sauvegarde', value: 'exp', cls: 'primary'}, {label: 'Restaurer une sauvegarde', value: 'imp'}, cancelBtn]});
  if (a === 'exp') {
    toast('Préparation…');
    const ph = await getAll('photos');
    const data = {app: 'tricot', v: 1, date: Date.now(), projets: await getAll('projets'),
      photos: await Promise.all(ph.map(async p => ({id: p.id, projet: p.projet, t: p.t, data: await toData(p.blob)})))};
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
        for (const p of data.projets) await put('projets', p);
        for (const p of data.photos) await put('photos', {id: p.id, projet: p.projet, t: p.t, blob: await fromData(p.data)});
        persist(); toast('Sauvegarde restaurée'); showList();
      } catch (e) { toast('Ce fichier n\'est pas une sauvegarde valide'); }
    };
    inp.click();
  }
};

/* ---------- Démarrage ---------- */
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
const m = location.hash.match(/^#p-(.+)$/);
(m ? open(m[1]) : showList()).catch(() => { $('empty').hidden = false; $('empty').textContent = 'Le stockage de ce navigateur est indisponible (navigation privée ?).'; });
keepAwake();
}
