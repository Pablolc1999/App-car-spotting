// Visor de fotos a pantalla completa: deslizar entre fotos, pellizcar o doble toque para ampliar,
// arrastrar para moverse por la foto ampliada y deslizar hacia abajo para cerrar.
const MAX = 5, DBL = 2.5;
const SVG = {
  x: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M5 5l14 14M19 5L5 19"/></svg>',
  l: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M15 5l-7 7 7 7"/></svg>',
  r: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M9 5l7 7-7 7"/></svg>',
};
let open = null;   // cierre del visor abierto

export function openViewer(srcs, start = 0, label = '') {
  if (open || !srcs.length) return;
  const n = srcs.length;
  let i = Math.min(Math.max(start, 0), n - 1);
  let z = { s: 1, x: 0, y: 0 };            // zoom de la foto actual (origen arriba a la izquierda)
  const pts = new Map();                    // punteros activos
  let g = null;                             // gesto en curso
  let lastTap = null;
  const back = document.activeElement;

  const root = document.createElement('div');
  root.className = 'vw';
  root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', label ? `Fotos de ${label}` : 'Fotos');
  root.innerHTML = `<div class="vw-top"><span class="vw-cnt" aria-live="polite"></span><button class="vw-x" type="button" aria-label="Cerrar">${SVG.x}</button></div>
    <div class="vw-stage"><div class="vw-strip">${srcs.map((s, k) => `<div class="vw-sl"><img src="${s.replace(/"/g, '&quot;')}" alt="${label ? label.replace(/"/g, '&quot;') + ', ' : ''}foto ${k + 1}" draggable="false" decoding="async"></div>`).join('')}</div>
    ${n > 1 ? `<button class="vw-nav p" type="button" aria-label="Foto anterior">${SVG.l}</button><button class="vw-nav n" type="button" aria-label="Foto siguiente">${SVG.r}</button>` : ''}</div>`;
  document.body.append(root);
  document.body.classList.add('vw-open');
  const stage = root.querySelector('.vw-stage'), strip = root.querySelector('.vw-strip');
  const imgs = [...root.querySelectorAll('.vw-sl img')], cnt = root.querySelector('.vw-cnt');
  const bP = root.querySelector('.vw-nav.p'), bN = root.querySelector('.vw-nav.n');

  const W = () => stage.clientWidth, H = () => stage.clientHeight;
  const img = () => imgs[i];
  // Tamaño en pantalla de la foto ajustada (object-fit: contain) y su margen dentro del hueco.
  function box() {
    const im = img(), w = W(), h = H();
    const k = im.naturalWidth ? Math.min(w / im.naturalWidth, h / im.naturalHeight) : 1;
    const cw = im.naturalWidth ? im.naturalWidth * k : w, ch = im.naturalHeight ? im.naturalHeight * k : h;
    return { cw, ch, ox: (w - cw) / 2, oy: (h - ch) / 2, w, h };
  }
  function clamp(t) {
    const b = box();
    t.s = Math.min(Math.max(t.s, 1), MAX);
    const ax = (size, view, off, pos) => {
      const sz = size * t.s, lo = pos + t.s * off;
      if (sz <= view) return (view - sz) / 2 - t.s * off;
      return Math.min(Math.max(lo, view - sz), 0) - t.s * off;
    };
    t.x = ax(b.cw, b.w, b.ox, t.x); t.y = ax(b.ch, b.h, b.oy, t.y);
    return t;
  }
  function paint(anim) {
    const im = img();
    im.style.transition = anim ? 'transform .22s ease-out' : 'none';
    im.style.transform = z.s === 1 && !z.x && !z.y ? '' : `translate(${z.x}px,${z.y}px) scale(${z.s})`;
    root.classList.toggle('zoomed', z.s > 1.01);
  }
  function zoomAt(px, py, s, anim) {
    const k = s / z.s;
    z = clamp({ s, x: px - (px - z.x) * k, y: py - (py - z.y) * k });
    paint(anim);
  }
  function place(dx = 0, anim = true, dy = 0) {
    strip.style.transition = anim ? 'transform .28s cubic-bezier(.2,.8,.2,1)' : 'none';
    strip.style.transform = `translate3d(${-i * W() + dx}px,${dy}px,0)`;
    root.style.setProperty('--vw-bg', String(1 - Math.min(Math.abs(dy) / 400, .6)));
  }
  function go(k) {
    k = Math.min(Math.max(k, 0), n - 1);
    if (k !== i) { z = { s: 1, x: 0, y: 0 }; paint(false); i = k; }
    place(0, true);
    cnt.textContent = n > 1 ? `${i + 1} / ${n}` : '';
    if (bP) { bP.hidden = i === 0; bN.hidden = i === n - 1; }
  }

  const rel = e => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function onDown(e) {
    if (e.target.closest('button')) return;
    stage.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, rel(e));
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      g = { t: 'pinch', d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], z0: { ...z } };
      place(0, true);
    } else if (pts.size === 1) {
      const p = rel(e);
      g = { t: 'down', p0: p, z0: { ...z }, t0: performance.now(), moved: false };
    }
  }
  function onMove(e) {
    if (!pts.has(e.pointerId)) return;
    const p = rel(e); pts.set(e.pointerId, p);
    if (!g) return;
    if (g.t === 'pinch' && pts.size >= 2) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const s = Math.min(Math.max(g.z0.s * d / g.d, .8), MAX), k = s / g.z0.s;
      z = { s, x: m[0] - (g.m[0] - g.z0.x) * k, y: m[1] - (g.m[1] - g.z0.y) * k };
      paint(false);
      return;
    }
    const dx = p[0] - g.p0[0], dy = p[1] - g.p0[1];
    if (!g.moved && Math.hypot(dx, dy) > 8) {
      g.moved = true;
      g.t = z.s > 1.01 ? 'pan' : Math.abs(dy) > Math.abs(dx) ? 'down-close' : 'swipe';
    }
    if (g.t === 'pan') { z = clamp({ s: z.s, x: g.z0.x + dx, y: g.z0.y + dy }); paint(false); }
    else if (g.t === 'swipe') { const edge = (i === 0 && dx > 0) || (i === n - 1 && dx < 0); place(edge ? dx / 3 : dx, false); }
    else if (g.t === 'down-close') place(0, false, Math.max(dy, 0));
  }
  function onUp(e) {
    if (!pts.has(e.pointerId)) return;
    const p = pts.get(e.pointerId);
    pts.delete(e.pointerId);
    if (!g) return;
    if (g.t === 'pinch') {
      if (pts.size === 1) {   // se queda un dedo: sigue moviendo la foto
        const q = [...pts.values()][0];
        g = { t: z.s > 1.01 ? 'pan' : 'swipe', p0: q, z0: { ...clamp({ ...z }) }, moved: true, t0: performance.now() };
        z = g.z0; paint(true);
        if (g.t === 'swipe') g.moved = false;
      } else { z = clamp({ ...z }); paint(true); g = null; }
      return;
    }
    const dx = p[0] - g.p0[0], dy = p[1] - g.p0[1], dt = performance.now() - g.t0;
    if (g.t === 'swipe') {
      const fast = Math.abs(dx) / Math.max(dt, 1) > .5 && Math.abs(dx) > 30;
      go(dx < -W() * .2 || (fast && dx < 0) ? i + 1 : dx > W() * .2 || (fast && dx > 0) ? i - 1 : i);
    } else if (g.t === 'down-close') {
      if (dy > 110 || (dy > 40 && dy / Math.max(dt, 1) > .5)) close(); else place(0, true);
    } else if (!g.moved && e.type === 'pointerup') {
      const now = performance.now();
      if (lastTap && now - lastTap.t < 320 && Math.hypot(p[0] - lastTap.p[0], p[1] - lastTap.p[1]) < 30) {
        if (z.s > 1.01) { z = { s: 1, x: 0, y: 0 }; paint(true); } else zoomAt(p[0], p[1], DBL, true);
        lastTap = null;
      } else lastTap = { t: now, p };
    }
    g = null;
  }
  function onWheel(e) {
    e.preventDefault();
    const [px, py] = rel(e);
    zoomAt(px, py, Math.min(Math.max(z.s * Math.exp(-e.deltaY / 300), 1), MAX), false);
  }
  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'ArrowLeft') go(i - 1);
    else if (e.key === 'ArrowRight') go(i + 1);
    else if (e.key === 'Tab') {   // el foco no sale del visor
      const f = [...root.querySelectorAll('button:not([hidden])')];
      const k = f.indexOf(document.activeElement);
      e.preventDefault(); f[(k + (e.shiftKey ? -1 : 1) + f.length) % f.length]?.focus();
    } else return;
    e.stopImmediatePropagation();
  }
  const onResize = () => { z = { s: 1, x: 0, y: 0 }; paint(false); place(0, false); };

  stage.addEventListener('pointerdown', onDown);
  stage.addEventListener('pointermove', onMove);
  stage.addEventListener('pointerup', onUp);
  stage.addEventListener('pointercancel', onUp);
  stage.addEventListener('wheel', onWheel, { passive: false });
  addEventListener('keydown', onKey, true);
  addEventListener('resize', onResize);
  root.querySelector('.vw-x').onclick = () => close();
  if (bP) { bP.onclick = () => go(i - 1); bN.onclick = () => go(i + 1); }

  // El botón «atrás» del móvil cierra el visor en vez de salir de la app.
  history.pushState({ vw: 1 }, '');
  const onPop = () => close(true);
  addEventListener('popstate', onPop);

  function close(fromPop) {
    if (open !== close) return;
    open = null;
    removeEventListener('keydown', onKey, true);
    removeEventListener('resize', onResize);
    removeEventListener('popstate', onPop);
    if (!fromPop && history.state?.vw) history.back();
    root.classList.add('out');
    document.body.classList.remove('vw-open');
    setTimeout(() => root.remove(), 180);
    back?.focus?.({ preventScroll: true });
  }
  open = close;

  go(i); place(0, false);
  root.querySelector('.vw-x').focus({ preventScroll: true });
  return close;
}
