import { CAT, BRANDS, PRESETS, scoreOf, tierOf } from './catalog.js';
import { readMeta, decode, toJpeg } from './exif.js';
import { openEditor } from './editor.js';
import { openViewer } from './viewer.js';
import { supabaseApi, demoApi, isConfigured } from './api.js';

/* ---------- utilidades ---------- */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const fmtDate = s => { if (!s) return 'Sin fecha'; const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }); };
const fmtN = n => n ? Number(n).toLocaleString('es-ES') : '?';
const note = (t, ok) => { $('note').textContent = t || ''; $('note').classList.toggle('ok', !!ok); };

const I = {
  pin: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>',
  cal: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M7 2h2v2h6V2h2v2h3v18H4V4h3V2zm-1 8v10h12V10H6z"/></svg>',
  l: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M15 5l-7 7 7 7"/></svg>',
  r: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M9 5l7 7-7 7"/></svg>',
  star: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l3 7h7l-5.6 4.3L18.5 21 12 16.6 5.5 21l2.1-7.7L2 9h7z"/></svg>',
  pen: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M4 20l4-1L19 8l-3-3L5 16z"/></svg>',
  x: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M5 5l14 14M19 5L5 19"/></svg>',
};
const CAR = `<svg viewBox="0 0 420 150" aria-hidden="true"><ellipse cx="210" cy="132" rx="190" ry="9" fill="#000" opacity=".6"/><path d="M18 112l6-22 40-10c40-8 70-30 112-44 22-6 74-6 104 2 30 9 58 24 86 30l30 8c10 3 10 14 8 24l-4 12z" fill="#1a1a1f" stroke="#ff2020" stroke-width="3" stroke-linejoin="round"/><path d="M150 60c28-14 52-18 86-16l6 26h-120z M254 46c26 4 44 12 62 24l-56 2z" fill="#2c0b0d" stroke="#ff2020" stroke-width="2"/><path d="M24 98h70M300 92l70 6" stroke="#ff2020" stroke-width="2" opacity=".6"/><circle cx="96" cy="112" r="24" fill="#0b0b0d" stroke="#ff2020" stroke-width="3"/><circle cx="96" cy="112" r="10" fill="#ff2020"/><circle cx="322" cy="112" r="24" fill="#0b0b0d" stroke="#ff2020" stroke-width="3"/><circle cx="322" cy="112" r="10" fill="#ff2020"/></svg>`;

/* ---------- estado ---------- */
const DEMO = new URLSearchParams(location.search).has('demo');
// Enlaces de los emails de Supabase: vuelven con el resultado en el fragmento (#...).
const HASH = new URLSearchParams(location.hash.slice(1));
const RECOVERY = HASH.get('type') === 'recovery';
const LINK_ERROR = HASH.get('error_description');
const REDIRECT = location.origin + location.pathname;
const api = DEMO ? demoApi() : (isConfigured() && window.supabase ? supabaseApi() : null);
let me = null;               // {uid, email}
let cars = [];
let loaded = false;
let sortK = 'score', dir = -1;
let brandK = '';             // marca filtrada (normalizada) · '' = todas
let draft = null;            // borrador del formulario
let busy = 0;
let viewing = null;          // {uid, username, cars} mientras miras el garaje de un amigo
let profile;                 // undefined = sin cargar · null = aún sin nombre de usuario · {id, username}
let social = { friends: [], incoming: [], outgoing: [] };
const shown = () => viewing ? viewing.cars : cars;
const previews = {};         // ruta → objectURL de fotos recién subidas
const purl = p => previews[p] || api.url(p);
const cacheKey = () => 'spotbook:cars:' + me?.uid;

try { const s = JSON.parse(localStorage.getItem('spotbook:sort') || 'null'); if (s) { sortK = s.k; dir = s.d; } } catch (e) { /* */ }

/* ---------- feed ---------- */
function sorted() {
  const q = $('q').value.trim().toLowerCase();
  const list = shown().filter(c => (!brandK || norm(c.brand) === brandK) && (!q || [c.brand, c.model, c.place, c.notes].join(' ').toLowerCase().includes(q)));
  const val = c => sortK === 'score' ? (c.score ?? -1) : sortK === 'cv' ? (+c.cv || -1) : (c.spotted_on || '');
  return list.sort((a, b) => { const x = val(a), y = val(b); return (x < y ? -1 : x > y ? 1 : 0) * dir || (b.created_at || '').localeCompare(a.created_at || ''); });
}
const ordered = c => { const ph = (c.photos || []).slice(); if (c.cover && ph.includes(c.cover)) { ph.splice(ph.indexOf(c.cover), 1); ph.unshift(c.cover); } return ph; };

function cardHTML(c) {
  const [tn, tc] = tierOf(c.score);
  const ph = ordered(c);
  const imgs = ph.length
    ? ph.map((p, i) => `<img src="${esc(purl(p))}" alt="${esc(c.brand + ' ' + (c.model || ''))}, foto ${i + 1}" loading="lazy" decoding="async">`).join('')
    : `<div class="noimg">${CAR}</div>`;
  const place = c.place || (c.lat != null ? `${c.lat}, ${c.lon}` : 'Lugar sin indicar');
  const placeH = c.lat != null
    ? `<a href="https://www.google.com/maps?q=${encodeURIComponent(c.lat + ',' + c.lon)}" target="_blank" rel="noopener">${esc(place)}</a>`
    : esc(place);
  return `<article class="card" data-id="${esc(c.id)}" style="--tc:${tc}">
  <header class="ch"><div><small>${esc(c.brand)}</small><h2>${esc(c.model || c.brand)}</h2></div><span class="tier"><span>${esc(tn)}</span></span></header>
  <div class="gal"><div class="track">${imgs}</div>
    ${ph.length > 1 ? `<button class="nav p" type="button" aria-label="Foto anterior">${I.l}</button><button class="nav n" type="button" aria-label="Foto siguiente">${I.r}</button><span class="cnt">1 / ${ph.length}</span>` : ''}
  </div>
  <div class="info">
    <div class="stats">
      <div class="stat"><em>Potencia</em><strong>${c.cv ? esc(c.cv) : '–'}<small>CV</small></strong></div>
      <div class="stat"><em>Exclusividad</em><strong>${c.score ?? '–'}<small>/100</small></strong><div class="meter"><i style="width:${+c.score || 0}%"></i></div></div>
      <div class="stat u"><em>Unidades</em><strong>${esc(fmtN(c.units))}</strong></div>
    </div>
    <div class="meta"><span>${I.cal}${esc(fmtDate(c.spotted_on))}</span><span>${I.pin}${placeH}</span></div>
    ${c.notes ? `<p class="notes">${esc(c.notes)}</p>` : ''}
    ${viewing ? '' : '<div class="acts"><button class="ghost edit" type="button">Editar</button><button class="ghost del" type="button">Borrar</button></div>'}
  </div></article>`;
}

// Desplegable con las marcas del garaje que se está viendo y cuántos spots hay de cada una.
function drawBrands(all) {
  const by = new Map();
  for (const c of all) { const k = norm(c.brand), b = by.get(k); if (b) b.n++; else by.set(k, { name: c.brand, n: 1 }); }
  if (!by.has(brandK)) brandK = '';               // p. ej. se borró el último coche de esa marca
  const sel = $('brandF');
  const html = `<option value="">Todas las marcas</option>` + [...by].sort((a, b) => a[1].name.localeCompare(b[1].name, 'es'))
    .map(([k, b]) => `<option value="${esc(k)}">${esc(b.name)} (${b.n})</option>`).join('');
  if (sel._html !== html) { sel._html = html; sel.innerHTML = html; }   // no rehacerlo si está abierto y nada cambió
  sel.value = brandK;
  sel.hidden = by.size < 2;
  sel.classList.toggle('on', !!brandK);
}

function render() {
  const feed = $('feed'), top = feed.scrollTop;
  if (!loaded) return;
  const all = shown();
  drawBrands(all);
  const list = sorted();
  $('vbar').hidden = !viewing;
  if (viewing) $('vbarT').textContent = `Garaje de @${viewing.username}`;
  if (!all.length && viewing) {
    feed.innerHTML = `<div class="empty">${CAR}<h2>Garaje vacío</h2><p>@${esc(viewing.username)} aún no ha registrado ningún spot.</p></div>`;
  } else if (!all.length) {
    feed.innerHTML = `<div class="empty">${CAR}<h2>Tu garaje está vacío</h2><p>Registra el primer coche que te cruces: fotos, CV, dónde lo viste y cuánto de exclusivo es.</p><button class="add sk" type="button" data-new><span>+ Registrar primer spot</span></button></div>`;
  } else if (!list.length) {
    feed.innerHTML = `<div class="empty"><h2>Sin resultados</h2><p>Ningún spot${brandK ? ' de esta marca' : ''} coincide con la búsqueda.</p></div>`;
  } else feed.innerHTML = list.map(cardHTML).join('');
  feed.scrollTop = top;
  const top3 = all.filter(c => (c.score || 0) >= 70).length;
  const sum = `${all.length} spot${all.length === 1 ? '' : 's'} · ${top3} legendario${top3 === 1 ? '' : 's'} o más`;
  $('tally').textContent = viewing || all.length ? sum : 'Tu garaje de avistamientos';
  document.querySelectorAll('.sorts button').forEach(b => {
    const on = b.dataset.k === sortK;
    b.setAttribute('aria-pressed', on);
    b.querySelector('i').textContent = on ? (dir < 0 ? '↓' : '↑') : '';
  });
}

/* ---------- datos ---------- */
async function load() {
  try {
    const rows = await api.list(me.uid);
    await api.sign(rows.flatMap(r => r.photos || []));
    cars = rows; loaded = true;
    try { localStorage.setItem(cacheKey(), JSON.stringify(rows)); } catch (e) { /* */ }
    note('');
  } catch (e) {
    if (!loaded) {
      try { cars = JSON.parse(localStorage.getItem(cacheKey()) || '[]'); } catch (x) { cars = []; }
      loaded = true;
    }
    note((e.message || 'Error') + (cars.length ? ' Mostrando la última copia guardada en este dispositivo.' : ''));
  }
  render();
}

/* ---------- acceso ---------- */
function showGate(mode) {
  $('gate').classList.add('on');
  $('gLogin').hidden = mode !== 'login';
  $('gSetup').hidden = mode !== 'setup';
  if (mode !== 'login' && mode !== 'setup') return;
  loadHero();
  if (mode === 'login') { setMode('in'); setTimeout(() => $('lEmail').focus(), 50); }
}
async function enter(user) {
  if (me && me.uid === user.uid) return;
  me = user;
  $('gate').classList.remove('on');
  $('who').textContent = (DEMO ? 'Modo demo · ' : '') + (user.email || '');
  try { cars = JSON.parse(localStorage.getItem(cacheKey()) || '[]'); if (cars.length) { loaded = true; render(); } } catch (e) { /* */ }
  await load();
  nudgeUser();
  const d = storedDraft();
  if (d && hasContent(d) && !draft) { await openForm(null, d); note('Hemos recuperado el spot que tenías a medias.', true); setTimeout(() => note(''), 5000); }
}
let authMode = 'in';
const msg = (t, ok) => { $('lErr').textContent = t || ''; $('lErr').classList.toggle('ok', !!ok); };
function setMode(m) {
  authMode = m;
  const up = m === 'up', reset = m === 'reset';
  $('lTitle').textContent = up ? 'Crear cuenta' : reset ? 'Recuperar contraseña' : 'Entrar';
  $('lPassL').hidden = reset; $('lPass').required = !reset;
  $('lPass').autocomplete = up ? 'new-password' : 'current-password';
  $('lPass').minLength = up ? 8 : 6;
  $('lPass2L').hidden = !up; $('lPass2').required = up;
  $('lBtn').querySelector('span').textContent = up ? 'Crear mi garaje' : reset ? 'Enviar enlace' : 'Entrar al garaje';
  $('lSwap').innerHTML = m === 'in' ? '¿No tienes cuenta? <b>Crear cuenta</b>' : '¿Ya tienes cuenta? <b>Entrar</b>';
  $('lForgot').hidden = m !== 'in';
  msg('');
}
$('lSwap').onclick = () => setMode(authMode === 'in' ? 'up' : 'in');
$('lForgot').onclick = () => setMode('reset');
$('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const email = $('lEmail').value.trim(), pass = $('lPass').value;
  msg(''); $('lBtn').disabled = true;
  try {
    if (authMode === 'up') {
      if (pass.length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres.');
      if (pass !== $('lPass2').value) throw new Error('Las contraseñas no coinciden.');
      const active = await api.signup(email, pass, REDIRECT);
      $('lPass').value = $('lPass2').value = '';
      if (active) { const s = await api.session(); if (s) await enter(s); }
      else { setMode('in'); msg(`Cuenta creada. Te hemos enviado un email a ${email}: abre el enlace para activarla y después entra aquí.`, true); }
    } else if (authMode === 'reset') {
      await api.resetPassword(email, REDIRECT);
      setMode('in'); msg('Si hay una cuenta con ese email, te llegará un enlace para elegir una contraseña nueva.', true);
    } else {
      await api.login(email, pass);
      $('lPass').value = '';
      const s = await api.session();
      if (s) await enter(s);
    }
  } catch (err) { msg(err.message); }
  $('lBtn').disabled = false;
});
function askNewPassword(text) {
  $('nErr').textContent = text || ''; $('nErr').classList.toggle('ok', !!text);
  $('nPass').value = ''; $('ovPass').classList.add('on'); $('nPass').focus();
}

/* ---------- formulario ---------- */
const F = ['fBrand', 'fModel', 'fCv', 'fDate', 'fPlace', 'fUnits', 'fNotes'];
// Autocompletado propio (el <datalist> nativo no funciona bien en muchos móviles).
const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
let acFor = null, acItems = [], acSel = -1;
function acSuggest(input) {
  const q = norm(input.value);
  if (input.id === 'fBrand') {
    return BRANDS.filter(b => !q || norm(b).includes(q))
      .sort((a, b) => norm(b).startsWith(q) - norm(a).startsWith(q))
      .slice(0, 40).map(b => ({ main: b, sub: `${CAT.filter(c => c.b === b).length} modelos`, pick: () => { $('fBrand').value = b; } }));
  }
  const brand = norm($('fBrand').value);
  const known = BRANDS.some(b => norm(b) === brand);
  return CAT.filter(c => (!known || norm(c.b) === brand) && (!q || norm(c.m).includes(q) || norm(c.b + ' ' + c.m).includes(q)))
    .slice(0, 80).map(c => ({ main: known ? c.m : `${c.b} ${c.m}`, sub: `${c.cv} CV · ~${fmtN(c.u)} uds.`, pick: () => { $('fBrand').value = c.b; $('fModel').value = c.m; onModel(); } }));
}
function acShow(input) {
  acFor = input; acItems = acSuggest(input); acSel = -1;
  const list = $('acList');
  if (!acItems.length) return acHide();
  list.innerHTML = acItems.map((it, i) => `<button type="button" role="option" data-i="${i}" tabindex="-1"><b>${esc(it.main)}</b><small>${esc(it.sub)}</small></button>`).join('');
  input.parentElement.append(list);
  list.hidden = false; input.setAttribute('aria-expanded', 'true');
}
function acHide() {
  $('acList').hidden = true; acFor?.setAttribute('aria-expanded', 'false'); acFor = null; acItems = []; acSel = -1;
}
function acPick(i) {
  const it = acItems[i]; if (!it) return;
  const from = acFor; it.pick(); acHide();
  preview(); if (draft) draft.dirty = true; saveDraftSoon();
  if (from?.id === 'fBrand') setTimeout(() => $('fModel').focus(), 0);
}
for (const id of ['fBrand', 'fModel']) {
  const inp = $(id);
  inp.addEventListener('focus', () => acShow(inp));
  inp.addEventListener('input', () => acShow(inp));
  inp.addEventListener('blur', () => setTimeout(() => { if (acFor === inp && document.activeElement !== inp) acHide(); }, 150));
  inp.addEventListener('keydown', e => {
    if (acFor !== inp || $('acList').hidden) return;
    const btns = [...$('acList').children];
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); acSel = (acSel + (e.key === 'ArrowDown' ? 1 : -1) + btns.length) % btns.length;
      btns.forEach((b, k) => b.setAttribute('aria-selected', String(k === acSel))); btns[acSel].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter' && acSel >= 0) { e.preventDefault(); acPick(acSel); }
    else if (e.key === 'Escape') { e.stopPropagation(); acHide(); }
  });
}
$('acList').addEventListener('pointerdown', e => e.preventDefault());   // que el input no pierda el foco
$('acList').addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (b) acPick(+b.dataset.i); });

function catMatch() {
  const b = $('fBrand').value.trim().toLowerCase(), m = $('fModel').value.trim().toLowerCase();
  return CAT.find(c => c.m.toLowerCase() === m && (!b || c.b.toLowerCase() === b));
}
function onModel() {
  const c = catMatch();
  if (!c) { $('catMsg').textContent = 'Modelo fuera del catálogo: rellena CV y unidades a mano (o usa los atajos).'; $('catMsg').className = 'hint w'; return; }
  if (!$('fBrand').value.trim()) $('fBrand').value = c.b;
  $('fCv').value = c.cv; $('fUnits').value = c.u;
  $('catMsg').textContent = `Rellenado desde el catálogo: ${c.cv} CV, ~${fmtN(c.u)} unidades. Edítalo si conoces el dato exacto.`;
  $('catMsg').className = 'hint w ok';
  preview();
}
function preview() {
  const s = scoreOf(+$('fUnits').value, $('fSpecial').checked, $('fClassic').checked);
  const [tn, tc] = tierOf(s);
  $('prev').style.setProperty('--tc', tc);
  $('pScore').textContent = s ?? '–'; $('pTier').textContent = tn; $('pBar').style.width = (s || 0) + '%';
}
function thumbs(changed = true) {
  if (changed && draft) { draft.dirty = true; saveDraftSoon(); }
  $('thumbs').innerHTML = draft.photos.map(p => `<div class="th${p === draft.cover ? ' cv' : ''}" data-p="${esc(p)}"><img src="${esc(purl(p))}" alt=""><button type="button" class="st" aria-label="Usar como portada">${I.star}</button><button type="button" class="rm" aria-label="Quitar foto">${I.x}</button><button type="button" class="pe" aria-label="Editar foto">${I.pen}</button></div>`).join('')
    + `<label class="pick">+ Añadir fotos<input type="file" id="fFiles" accept="image/*" multiple></label>`;
}
/* ---------- borradores: el formulario se guarda solo en este dispositivo ---------- */
const draftKey = () => 'spotbook:draft:' + me?.uid;
function storedDraft() { try { return JSON.parse(localStorage.getItem(draftKey()) || 'null'); } catch (e) { return null; } }
function collect() {
  F.forEach(k => draft.v[k] = $(k).value);
  draft.v.fSpecial = $('fSpecial').checked; draft.v.fClassic = $('fClassic').checked;
  return draft;
}
function saveDraft() {
  if (!draft || !me) return;
  try {
    localStorage.setItem(draftKey(), JSON.stringify({ ...collect(), savedAt: Date.now() }));
    $('draftMsg').textContent = 'Borrador guardado';
  } catch (e) { $('draftMsg').textContent = ''; }
}
let draftTimer = 0;
function saveDraftSoon() { clearTimeout(draftTimer); draftTimer = setTimeout(saveDraft, 400); }
function clearDraft() { try { localStorage.removeItem(draftKey()); } catch (e) { /* */ } }
const draftName = d => [d.v?.fBrand, d.v?.fModel].filter(Boolean).join(' ') || 'coche sin nombre';
const hasContent = d => !!d.dirty && !!(d.photos?.length || ['fBrand', 'fModel', 'fCv', 'fPlace', 'fUnits', 'fNotes'].some(k => String(d.v?.[k] ?? '').trim()));

// Diálogo con varios botones; resuelve con la clave del botón pulsado (o null).
function ask(title, text, buttons) {
  return new Promise(res => {
    $('aTitle').textContent = title; $('aText').textContent = text;
    $('aBtns').innerHTML = buttons.map(([k, label, main]) => main ? `<button class="add sk" type="button" data-k="${k}"><span>${esc(label)}</span></button>` : `<button class="ghost" type="button" data-k="${k}">${esc(label)}</button>`).join('');
    const done = k => { $('ovAsk').classList.remove('on'); $('aBtns').onclick = null; $('ovAsk').onclick = null; res(k); };
    $('aBtns').onclick = e => { const b = e.target.closest('button'); if (b) done(b.dataset.k); };
    $('ovAsk').onclick = e => { if (e.target === $('ovAsk')) done(null); };
    $('ovAsk').classList.add('on');
    $('aBtns').querySelector('button')?.focus();
  });
}
async function discardStored(d) {
  clearDraft();
  if (d?.newPaths?.length) api.removeFiles(d.newPaths).catch(() => {});
}

// Abre el formulario para un coche nuevo (c = null) o existente, respetando un borrador pendiente.
async function startForm(c) {
  const d = storedDraft();
  if (d && hasContent(d)) {
    const same = c ? (!d.isNew && d.id === c.id) : d.isNew;
    if (same) return openForm(null, d);
    const k = await ask('Tienes un borrador sin guardar', `${d.isNew ? 'Nuevo spot' : 'Edición'}: ${draftName(d)}. ¿Qué quieres hacer?`,
      [['cancel', 'Cancelar'], ['drop', 'Descartarlo'], ['keep', 'Seguir con el borrador', true]]);
    if (k === 'keep') return openForm(null, d);
    if (k !== 'drop') return;
    await discardStored(d);
  } else if (d) clearDraft();
  openForm(c);
}

async function openForm(c, restored) {
  draft = restored || {
    id: c?.id || crypto.randomUUID(), isNew: !c, photos: [...(c?.photos || [])], cover: c?.cover || null, newPaths: [], removed: [],
    lat: c?.lat ?? null, lon: c?.lon ?? null, created_at: c?.created_at,
    v: c ? { fBrand: c.brand, fModel: c.model, fCv: c.cv, fDate: c.spotted_on, fPlace: c.place, fUnits: c.units, fNotes: c.notes, fSpecial: !!c.special, fClassic: !!c.classic } : { fDate: today() },
  };
  const v = draft.v;
  F.forEach(k => $(k).value = v[k] ?? '');
  $('fSpecial').checked = !!v.fSpecial; $('fClassic').checked = !!v.fClassic;
  $('fTitle').textContent = draft.isNew ? 'Nuevo spot' : 'Editar spot';
  $('catMsg').textContent = 'Escribe o elige de la lista para rellenar CV y unidades desde el catálogo.'; $('catMsg').className = 'hint w';
  $('upMsg').textContent = draft.lat != null ? `GPS: ${draft.lat}, ${draft.lon} (solo lo ves tú).` : 'Se leen la fecha y el GPS de la foto si los tiene. El GPS solo lo ves tú.';
  $('fErr').textContent = '';
  $('draftMsg').textContent = restored ? 'Borrador recuperado' : '';
  if (restored) { try { await api.sign(draft.photos); } catch (e) { /* se mostrarán al recargar */ } }
  thumbs(false); preview();
  $('ov').classList.add('on');
  if (!restored) setTimeout(() => $('fBrand').focus(), 50);
}
// how: 'saved' (guardado en la base de datos), 'discard' (descartar) o 'keep' (cerrar y conservar el borrador)
async function closeForm(how) {
  acHide();
  $('ov').classList.remove('on');
  const d = draft; draft = null; clearTimeout(draftTimer);
  if (!d) return;
  if (how === 'keep') {
    draft = d; saveDraft(); draft = null;
    if (hasContent(d)) { note('Borrador guardado. Lo recuperarás al pulsar "+ Nuevo spot".', true); setTimeout(() => note(''), 5000); }
    else clearDraft();
    return;
  }
  clearDraft();
  // Al descartar se borran las fotos subidas en esta edición; al guardar, las que se quitaron.
  const kill = how === 'saved' ? d.removed : d.newPaths;
  if (kill.length) api.removeFiles(kill).catch(() => {});
}
async function discardForm() {
  if (draft && hasContent(collect())) {
    const k = await ask('¿Descartar este spot?', 'Se perderán los datos y las fotos que hayas subido en esta edición.', [['no', 'Seguir editando'], ['yes', 'Descartar', true]]);
    if (k !== 'yes') return;
  }
  closeForm('discard');
}
async function uploadBlob(blob) {
  const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
  const path = `${me.uid}/${draft.id}/${crypto.randomUUID()}.${ext}`;
  await api.upload(path, blob);
  previews[path] = URL.createObjectURL(blob);
  draft.newPaths.push(path);
  return path;
}
async function addFiles(files) {
  if (!files.length) return;
  busy++; $('btnSave').disabled = true; $('fErr').textContent = '';
  let n = 0, skipped = 0, got = { date: false, gps: false };
  for (const f of files) {
    n++;
    try {
      const meta = await readMeta(f);            // EXIF del original, antes de editar
      const bmp = await decode(f);
      // Siempre se sube la versión redibujada: así el archivo no conserva el EXIF (GPS incluido).
      if (!bmp) throw new Error('este navegador no puede abrir ese formato. Prueba con JPEG o PNG.');
      $('upMsg').textContent = `Editando foto ${n} de ${files.length}…`;
      const out = await openEditor(bmp, { title: files.length > 1 ? `Foto ${n} de ${files.length}` : 'Editar foto' });
      bmp.close?.();
      if (!draft) return;                           // el formulario se cerró mientras se editaba
      if (!out) { skipped++; continue; }
      const blob = await toJpeg(out);
      $('upMsg').textContent = `Subiendo foto ${n} de ${files.length}…`;
      const path = await uploadBlob(blob);
      draft.photos.push(path);
      if (!draft.cover) draft.cover = path;
      if (meta.date && !got.date) { got.date = true; $('fDate').value = meta.date; }
      if (meta.lat != null && !got.gps) {
        got.gps = true; draft.lat = meta.lat; draft.lon = meta.lon;
      }
      thumbs();
    } catch (e) { $('fErr').textContent = `Foto ${n}: ${e.message}`; }
  }
  const bits = [got.date && 'fecha', got.gps && 'GPS'].filter(Boolean);
  $('upMsg').textContent = (bits.length ? `Leído de la foto: ${bits.join(' y ')}.` : 'Las fotos no traían fecha ni GPS.') + (got.gps ? ' El GPS solo lo ves tú; tus amigos verán lo que escribas en Lugar.' : '') + (skipped ? ` ${skipped} descartada${skipped > 1 ? 's' : ''}.` : '');
  busy--; $('btnSave').disabled = busy > 0;
}
// Reeditar una foto ya añadida: se sube la versión nueva y la antigua se borra al guardar.
async function editPhoto(p) {
  const img = new Image(); img.crossOrigin = 'anonymous'; img.src = purl(p);
  try { await img.decode(); } catch (e) { $('fErr').textContent = 'No se pudo abrir la foto para editarla.'; return; }
  const out = await openEditor(img, { title: 'Editar foto' });
  if (!out || !draft) return;
  busy++; $('btnSave').disabled = true; $('upMsg').textContent = 'Subiendo la foto editada…';
  try {
    const np = await uploadBlob(await toJpeg(out));
    draft.photos = draft.photos.map(x => x === p ? np : x);
    if (draft.cover === p) draft.cover = np;
    if (draft.newPaths.includes(p)) { draft.newPaths = draft.newPaths.filter(x => x !== p); api.removeFiles([p]).catch(() => {}); }
    else draft.removed.push(p);
    thumbs(); $('upMsg').textContent = 'Foto editada.';
  } catch (e) { $('fErr').textContent = 'No se pudo guardar la edición: ' + e.message; }
  busy--; $('btnSave').disabled = busy > 0;
}
async function save(e) {
  e.preventDefault();
  if (busy || !draft) return;
  const brand = $('fBrand').value.trim();
  if (!brand) { $('fBrand').focus(); return; }
  const units = Math.round(+$('fUnits').value) || null;
  const car = {
    brand, model: $('fModel').value.trim() || null, cv: Math.round(+$('fCv').value) || null,
    spotted_on: $('fDate').value || null, place: $('fPlace').value.trim() || null,
    lat: draft.lat, lon: draft.lon, units, special: $('fSpecial').checked, classic: $('fClassic').checked,
    score: scoreOf(units, $('fSpecial').checked, $('fClassic').checked), notes: $('fNotes').value.trim() || null,
    photos: draft.photos, cover: draft.photos.includes(draft.cover) ? draft.cover : (draft.photos[0] || null),
  };
  $('btnSave').disabled = true; $('fErr').textContent = '';
  try {
    const row = draft.isNew ? await api.insert(draft.id, car) : await api.update(draft.id, car);
    cars = cars.filter(c => c.id !== row.id).concat(row);
    await closeForm('saved');
    if (brandK && norm(row.brand) !== brandK) brandK = '';   // que el coche guardado no quede oculto
    render();
    try { localStorage.setItem(cacheKey(), JSON.stringify(cars)); } catch (x) { /* */ }
    api.sign(row.photos || []).catch(() => {});
  } catch (err) { $('fErr').textContent = 'No se pudo guardar: ' + err.message; }
  $('btnSave').disabled = false;
}

/* ---------- borrar ---------- */
let delId = null;
function askDel(id) {
  const c = cars.find(x => x.id === id); if (!c) return;
  delId = id;
  $('dText').textContent = `${c.brand} ${c.model || ''} · ${fmtDate(c.spotted_on)}. Se borrarán también sus ${c.photos?.length || 0} fotos.`;
  $('ovDel').classList.add('on'); $('dNo').focus();
}
async function doDel() {
  const c = cars.find(x => x.id === delId);
  $('ovDel').classList.remove('on');
  if (!c) return;
  try {
    await api.remove(c.id);
    cars = cars.filter(x => x.id !== c.id); render();
    try { localStorage.setItem(cacheKey(), JSON.stringify(cars)); } catch (x) { /* */ }
    api.removeFiles(c.photos || []).catch(() => {});
  } catch (e) { note('No se pudo borrar: ' + e.message); }
}

/* ---------- eventos ---------- */
const feed = $('feed');
$('btnAdd').onclick = () => { closeGarage(); startForm(null); };
document.querySelectorAll('.sorts button').forEach(b => b.onclick = () => {
  if (sortK === b.dataset.k) dir = -dir; else { sortK = b.dataset.k; dir = -1; }
  try { localStorage.setItem('spotbook:sort', JSON.stringify({ k: sortK, d: dir })); } catch (e) { /* */ }
  render(); feed.scrollTop = 0;
});
$('brandF').addEventListener('change', e => { brandK = e.target.value; render(); feed.scrollTop = 0; });
$('q').addEventListener('input', () => { render(); feed.scrollTop = 0; });
feed.addEventListener('click', e => {
  if (e.target.closest('[data-new]')) return startForm(null);
  const card = e.target.closest('.card'); if (!card) return;
  const id = card.dataset.id, tr = card.querySelector('.track');
  const nav = e.target.closest('.nav');
  if (nav) tr.scrollBy({ left: (nav.classList.contains('n') ? 1 : -1) * tr.clientWidth, behavior: 'smooth' });
  else if (e.target.tagName === 'IMG' && e.target.parentElement === tr) {
    const c = shown().find(x => x.id === id), list = [...tr.querySelectorAll('img')];
    openViewer(list.map(im => im.currentSrc || im.src), list.indexOf(e.target), c ? `${c.brand} ${c.model || ''}`.trim() : '');
  }
  else if (viewing) return;
  else if (e.target.closest('.edit')) startForm(cars.find(c => c.id === id));
  else if (e.target.closest('.del')) askDel(id);
});
feed.addEventListener('scroll', e => {
  const tr = e.target; if (!tr.classList || !tr.classList.contains('track')) return;
  const cnt = tr.parentElement.querySelector('.cnt'); if (!cnt) return;
  cnt.textContent = `${Math.round(tr.scrollLeft / tr.clientWidth) + 1} / ${tr.children.length}`;
}, true);
// Si una URL firmada caducó o falló, se pide otra una vez.
feed.addEventListener('error', async e => {
  const img = e.target; if (img.tagName !== 'IMG' || img.dataset.retry) return;
  img.dataset.retry = '1';
  const card = img.closest('.card'); const c = shown().find(x => x.id === card?.dataset.id); if (!c) return;
  const p = ordered(c)[[...img.parentElement.children].indexOf(img)];
  if (!p) return;
  api.forget(p);
  await api.sign([p]).catch(() => {});
  if (api.url(p)) img.src = api.url(p);
}, true);
addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if ($('menu').classList.contains('on')) return toggleMenu(false);
    if ($('ovDel').classList.contains('on')) return $('ovDel').classList.remove('on');
    if ($('ovPass').classList.contains('on')) return $('ovPass').classList.remove('on');
    if ($('ovAsk').classList.contains('on')) return $('ovAsk').click();
    if ($('ovUser').classList.contains('on')) return $('ovUser').classList.remove('on');
    if ($('ovFr').classList.contains('on')) return $('ovFr').classList.remove('on');
    if (draft) return closeForm('keep');
    if (viewing && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) closeGarage();
    return;
  }
  if (draft || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    const r = feed.getBoundingClientRect(), mid = r.top + r.height / 2;
    const card = [...feed.querySelectorAll('.card')].find(c => { const b = c.getBoundingClientRect(); return b.bottom > mid && b.top < mid; });
    const tr = card?.querySelector('.track');
    if (tr) { e.preventDefault(); tr.scrollBy({ left: (e.key === 'ArrowRight' ? 1 : -1) * tr.clientWidth, behavior: 'smooth' }); }
  }
});
$('form').addEventListener('submit', save);
$('btnCancel').onclick = discardForm;
$('ov').addEventListener('click', e => { if (e.target === $('ov')) closeForm('keep'); });
const touch = () => { if (draft) { draft.dirty = true; saveDraftSoon(); } };
$('form').addEventListener('input', touch);
$('form').addEventListener('change', touch);
$('dNo').onclick = () => $('ovDel').classList.remove('on');
$('dYes').onclick = doDel;
$('fModel').addEventListener('change', onModel);
$('fModel').addEventListener('input', () => { if (catMatch()) onModel(); });
['fUnits', 'fSpecial', 'fClassic'].forEach(k => $(k).addEventListener('input', preview));
$('presets').innerHTML = PRESETS.map(([l, v]) => `<button type="button" data-v="${v}">${l}</button>`).join('');
$('presets').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; $('fUnits').value = b.dataset.v; preview(); });
$('thumbs').addEventListener('change', e => { if (e.target.id === 'fFiles') { const fs = [...e.target.files]; e.target.value = ''; addFiles(fs); } });
$('thumbs').addEventListener('click', e => {
  const th = e.target.closest('.th'); if (!th) return;
  const p = th.dataset.p;
  if (e.target.closest('.st')) { draft.cover = p; thumbs(); }
  else if (e.target.closest('.pe')) editPhoto(p);
  else if (e.target.closest('.rm')) {
    draft.photos = draft.photos.filter(x => x !== p);
    if (draft.newPaths.includes(p)) { draft.newPaths = draft.newPaths.filter(x => x !== p); api.removeFiles([p]).catch(() => {}); }
    else draft.removed.push(p);
    if (draft.cover === p) draft.cover = draft.photos[0] || null;
    thumbs();
  }
});

// menú de cuenta
function toggleMenu(on) { $('menu').classList.toggle('on', on); $('btnMenu').setAttribute('aria-expanded', on); }
$('btnMenu').onclick = () => toggleMenu(!$('menu').classList.contains('on'));
document.addEventListener('click', e => { if (!e.target.closest('#menu,#btnMenu')) toggleMenu(false); });
$('mRefresh').onclick = () => { toggleMenu(false); load(); };
$('mOut').onclick = async () => {
  toggleMenu(false);
  try { localStorage.removeItem(cacheKey()); } catch (e) { /* */ }
  await api.logout(); signedOut();
};
$('mPass').onclick = () => { toggleMenu(false); askNewPassword(''); };
$('nNo').onclick = () => $('ovPass').classList.remove('on');
$('passForm').addEventListener('submit', async e => {
  e.preventDefault();
  try { await api.changePassword($('nPass').value); $('ovPass').classList.remove('on'); note('Contraseña cambiada.', true); setTimeout(() => note(''), 4000); }
  catch (err) { $('nErr').classList.remove('ok'); $('nErr').textContent = err.message; }
});
// al volver a la app (p. ej. desde otro dispositivo), refresca
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !me || draft) return;
  if (viewing) openGarage(viewing, true); else load();
  refreshSocial();
});

/* ---------- amigos ---------- */
function signedOut() {
  me = null; cars = []; loaded = false; viewing = null; profile = undefined; brandK = '';
  social = { friends: [], incoming: [], outgoing: [] }; badge();
  $('ovFr').classList.remove('on'); $('ovUser').classList.remove('on'); $('vbar').hidden = true;
  $('feed').innerHTML = ''; showGate('login');
}
function badge() {
  $('mUser').textContent = profile ? `Nombre de usuario: @${profile.username}` : 'Elegir nombre de usuario';
  const n = social.incoming.length;
  $('mFrN').textContent = n || ''; $('mFrN').hidden = !n;
  $('btnMenu').classList.toggle('dot', n > 0);
  $('btnMenu').setAttribute('aria-label', n ? `Cuenta (${n} solicitud${n > 1 ? 'es' : ''} de amistad)` : 'Cuenta');
}
// Devuelve el error si no se pudo cargar (p. ej. falta ejecutar el SQL nuevo).
async function refreshSocial() {
  if (!me) return null;
  try {
    if (profile === undefined) profile = await api.myProfile(me.uid);
    social = profile ? await api.friends(me.uid) : { friends: [], incoming: [], outgoing: [] };
    badge();
    return null;
  } catch (e) { return e; }
}
const frMsg = (t, ok) => { $('frErr').textContent = t || ''; $('frErr').classList.toggle('ok', !!ok); };
async function openFriends() {
  toggleMenu(false); frMsg('');
  $('frBody').innerHTML = '<p class="hint">Cargando…</p>';
  $('ovFr').classList.add('on');
  const err = await refreshSocial();
  if (err) { $('frBody').innerHTML = ''; return frMsg(err.message); }
  drawFriends();
}
function drawFriends() {
  const B = (a, t, pri) => `<button class="ghost sm${pri ? ' pri' : ''}" type="button" data-a="${a}">${t}</button>`;
  const sec = (title, items, btns, empty) => {
    if (!items.length && !empty) return '';
    return `<h4>${title}${items.length ? `<small>${items.length}</small>` : ''}</h4>` + (items.length
      ? `<ul class="frl">${items.map(it => `<li data-req="${esc(it.req)}" data-uid="${esc(it.uid)}" data-name="${esc(it.username)}"><b>@${esc(it.username)}</b><span>${btns}</span></li>`).join('')}</ul>`
      : `<p class="hint">${empty}</p>`);
  };
  if (!profile) {
    $('frBody').innerHTML = `<p class="hint frf">Para añadir amigos, elige primero tu nombre de usuario: es lo que tendrán que escribir para encontrarte. Puedes cambiarlo cuando quieras desde el menú de cuenta.</p>
      <div class="sfoot"><button class="add sk" type="button" data-a="editName"><span>Elegir nombre de usuario</span></button></div>`;
    return;
  }
  $('frBody').innerHTML = `<p class="frme">Tu usuario: <b>@${esc(profile.username)}</b><button class="lnk" type="button" data-a="editName">Cambiar</button></p>
    <form class="frf" id="frAdd"><label>Añadir amigo por su nombre de usuario<span class="frin"><i>@</i><input id="frAddI" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="21" placeholder="usuario"><button class="add sk" type="submit"><span>Enviar</span></button></span></label></form>
    ${sec('Solicitudes recibidas', social.incoming, B('accept', 'Aceptar', true) + B('reject', 'Rechazar'))}
    ${sec('Amigos', social.friends, B('view', 'Ver garaje', true) + B('unfriend', 'Eliminar'), 'Aún no tienes amigos. Pásales tu usuario o escribe el suyo arriba.')}
    ${sec('Solicitudes enviadas', social.outgoing, B('cancel', 'Cancelar'))}`;
}
const cleanName = v => v.trim().toLowerCase().replace(/^@/, '');
async function frRun(fn, okText) {
  frMsg('');
  $('frBody').querySelectorAll('button').forEach(b => b.disabled = true);
  try {
    await fn();
    const err = await refreshSocial(); if (err) throw err;
    drawFriends();
    if (okText) frMsg(okText, true);
  } catch (e) {
    $('frBody').querySelectorAll('button').forEach(b => b.disabled = false);
    frMsg(e.message);
  }
}
$('frBody').addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'frAdd') {
    const name = cleanName($('frAddI').value);
    if (!name) return;
    if (name === profile.username) return frMsg('Ese eres tú.');
    const known = [...social.friends, ...social.incoming, ...social.outgoing].find(x => x.username === name);
    if (social.friends.includes(known)) return frMsg(`@${name} ya es tu amigo.`);
    if (social.outgoing.includes(known)) return frMsg(`Ya le enviaste una solicitud a @${name}.`);
    if (social.incoming.includes(known)) return frRun(() => api.acceptFriend(known.req), `@${name} ya te la había enviado: ahora sois amigos.`);
    frRun(async () => {
      const u = await api.findUser(name);
      if (!u) throw new Error(`No hay ningún usuario @${name}. Revisa que esté bien escrito.`);
      await api.requestFriend(u.id);
    }, `Solicitud enviada a @${name}. Verás su garaje cuando la acepte.`);
  }
});
$('frBody').addEventListener('click', async e => {
  const b = e.target.closest('button[data-a]'); if (!b) return;
  const li = b.closest('li'), it = li && { req: li.dataset.req, uid: li.dataset.uid, username: li.dataset.name };
  switch (b.dataset.a) {
    case 'editName': return openUser();
    case 'accept': return frRun(() => api.acceptFriend(it.req), `Ahora tú y @${it.username} podéis ver vuestros garajes.`);
    case 'reject': return frRun(() => api.removeFriend(it.req));
    case 'cancel': return frRun(() => api.removeFriend(it.req));
    case 'view': return openGarage(it);
    case 'unfriend': {
      const k = await ask(`¿Eliminar a @${it.username}?`, 'Dejaréis de ver el garaje del otro. Podéis volver a añadiros cuando queráis.', [['no', 'Cancelar'], ['yes', 'Eliminar', true]]);
      if (k === 'yes') frRun(() => api.removeFriend(it.req), `@${it.username} ya no está en tus amigos.`);
    }
  }
});
$('frClose').onclick = () => $('ovFr').classList.remove('on');
$('ovFr').addEventListener('click', e => { if (e.target === $('ovFr')) $('ovFr').classList.remove('on'); });
$('mFriends').onclick = openFriends;

// Nombre de usuario: se elige y se cambia desde el menú de cuenta (y desde Amigos).
const uMsg = (t, ok) => { $('uErr').textContent = t || ''; $('uErr').classList.toggle('ok', !!ok); };
async function openUser() {
  toggleMenu(false); uMsg('');
  $('uText').textContent = 'Cargando…'; $('uName').value = ''; $('uBtn').disabled = true;
  $('ovUser').classList.add('on');
  const err = await refreshSocial();
  if (err) { $('uText').textContent = ''; return uMsg(err.message); }
  $('uBtn').disabled = false;
  $('uText').textContent = profile
    ? 'Tus amigos seguirán siéndolo; solo cambia el nombre con el que te buscan.'
    : 'Es lo que tendrán que escribir tus amigos para encontrarte. Podrás cambiarlo cuando quieras.';
  $('uName').value = profile?.username || '';
  setTimeout(() => $('uName').focus(), 50);
}
$('userForm').addEventListener('submit', async e => {
  e.preventDefault();
  const name = cleanName($('uName').value);
  if (!/^[a-z0-9_.]{3,20}$/.test(name)) return uMsg('Nombre no válido: de 3 a 20 letras minúsculas, números, punto o guion bajo.');
  if (name === profile?.username) { $('ovUser').classList.remove('on'); return; }
  uMsg(''); $('uBtn').disabled = true;
  try {
    profile = await api.setUsername(me.uid, name);
    try { localStorage.removeItem('spotbook:askUser:' + me.uid); } catch (x) { /* */ }
    await refreshSocial();
    $('ovUser').classList.remove('on');
    if ($('ovFr').classList.contains('on')) { drawFriends(); frMsg(`Listo: ahora eres @${name}.`, true); }
    else { note(`Listo: ahora eres @${name}.`, true); setTimeout(() => note(''), 4000); }
  } catch (err) { uMsg(err.message); }
  $('uBtn').disabled = false;
});
$('uNo').onclick = () => $('ovUser').classList.remove('on');
$('ovUser').addEventListener('click', e => { if (e.target === $('ovUser')) $('ovUser').classList.remove('on'); });
$('mUser').onclick = openUser;
// Cuentas sin nombre de usuario (p. ej. creadas antes de existir los amigos): aviso una vez por dispositivo.
async function nudgeUser() {
  const err = await refreshSocial();
  if (err || profile || draft) return;
  const k = 'spotbook:askUser:' + me.uid;
  try { if (localStorage.getItem(k)) return; localStorage.setItem(k, '1'); } catch (x) { return; }
  note('Elige tu nombre de usuario en el menú de cuenta (arriba a la derecha) para que tus amigos puedan encontrarte.', true);
  setTimeout(() => note(''), 9000);
}

async function openGarage(f, quiet) {
  $('ovFr').classList.remove('on');
  if (!quiet) note(`Cargando el garaje de @${f.username}…`, true);
  try {
    const rows = await api.friendCars(f.uid);
    await api.sign(rows.flatMap(r => r.photos || []));
    if (quiet && viewing?.uid !== f.uid) return;
    const fresh = viewing?.uid !== f.uid;
    viewing = { uid: f.uid, username: f.username, cars: rows };
    note('');
    if (fresh) { $('q').value = ''; brandK = ''; }
    render();
    if (fresh) feed.scrollTop = 0;
  } catch (e) { note('No se pudo abrir el garaje: ' + e.message); }
}
function closeGarage() {
  if (!viewing) return;
  viewing = null; $('q').value = ''; brandK = ''; render(); feed.scrollTop = 0;
}
$('vBack').onclick = closeGarage;

/* ---------- arranque ---------- */
$('gateCar').innerHTML = CAR;
// Coche 3D (se carga solo cuando se muestra la pantalla de acceso; si falla queda el dibujo plano)
let hero = null;
function loadHero() {
  if (hero) return;
  hero = import('./hero3d.js').then(m => { const h = m.mountHero($('gateCar')); if (h) $('spinHint').hidden = false; return h; }).catch(() => null);
}
// Botón de mostrar/ocultar contraseña
const EYE = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3l18 18M10.6 5.1A10.9 10.9 0 0 1 12 5c7 0 11 7 11 7a18 18 0 0 1-3.2 4.1M6.6 6.6C3.4 8.6 1 12 1 12s4 7 11 7c1.9 0 3.6-.5 5-1.3M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
document.querySelectorAll('input[type=password]').forEach(inp => {
  const wrap = document.createElement('span'); wrap.className = 'pw';
  inp.replaceWith(wrap); wrap.append(inp);
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'eye'; b.innerHTML = EYE;
  b.setAttribute('aria-label', 'Mostrar contraseña'); b.setAttribute('aria-pressed', 'false');
  b.onclick = () => {
    const show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    b.innerHTML = show ? EYE_OFF : EYE;
    b.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña');
    b.setAttribute('aria-pressed', String(show));
    inp.focus();
  };
  wrap.append(b);
});
if (DEMO) document.body.insertAdjacentHTML('beforeend', '<div class="demo">Modo demo: nada se guarda</div>');
if (!api) showGate('setup');
else {
  const s = await api.session();
  if (location.hash.length > 1 && /access_token|error|type=/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
  if (s) {
    await enter(s);
    if (RECOVERY) askNewPassword('Elige tu nueva contraseña.');
  } else {
    showGate('login');
    if (LINK_ERROR) msg('El enlace no es válido o ha caducado. Pide otro.');
  }
  api.onAuth((u, ev) => {
    if (u && (ev === 'SIGNED_IN' || ev === 'PASSWORD_RECOVERY')) {
      enter(u).then(() => { if (ev === 'PASSWORD_RECOVERY') askNewPassword('Elige tu nueva contraseña.'); });
    } else if (!u && me) signedOut();
  });
}

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => {});
}
