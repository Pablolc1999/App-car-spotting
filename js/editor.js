// Editor de fotos a pantalla completa: recortar/encuadrar, girar, pixelar y dibujar con pincel.
// openEditor(fuente, {title}) → Promise<HTMLCanvasElement | null>  (null = descartar la foto)
// La fuente puede ser un ImageBitmap, una <img> o un <canvas>. Trabaja a 2000 px como máximo.

const MAX = 2000, UNDO = 8;
const RATIOS = [['Libre', 0], ['Original', -1], ['4:3', 4 / 3], ['16:9', 16 / 9], ['1:1', 1], ['3:4', 3 / 4]];
const COLORS = [['Negro', '#000000'], ['Blanco', '#ffffff'], ['Rojo', '#ff2020']];
const ICON = {
  crop: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M6 2v14h14M2 6h14v14"/></svg>',
  pix: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M3 3h6v6H3zM15 3h6v6h-6zM9 9h6v6H9zM3 15h6v6H3zM15 15h6v6h-6z"/></svg>',
  draw: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 20l4-1L19 8l-3-3L5 16z"/><path d="M14 7l3 3"/></svg>',
  rot: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/></svg>',
  undo: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>',
};

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const copy = c => { const d = document.createElement('canvas'); d.width = c.width; d.height = c.height; d.getContext('2d').drawImage(c, 0, 0); return d; };

export function openEditor(src, { title = 'Editar foto' } = {}) {
  return new Promise(resolve => {
    // lienzo de trabajo
    const sw = src.width || src.naturalWidth, sh = src.height || src.naturalHeight;
    const s = Math.min(1, MAX / Math.max(sw, sh));
    let cv = document.createElement('canvas');
    cv.width = Math.round(sw * s); cv.height = Math.round(sh * s);
    cv.getContext('2d').drawImage(src, 0, 0, cv.width, cv.height);
    const origRatio = cv.width / cv.height;
    const history = [];
    let tool = 'pix', size = 40, color = COLORS[0][1], ratio = 0, crop = null, touched = false;

    // ---- interfaz
    const root = el('div', 'ed');
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', title);
    const top = el('div', 'ed-top');
    const bCancel = el('button', 'ghost', 'Descartar'); bCancel.type = 'button';
    const ttl = el('b', 'ed-title'); ttl.textContent = title;
    const bDone = el('button', 'add sk', '<span>Listo</span>'); bDone.type = 'button';
    top.append(bCancel, ttl, bDone);

    const stage = el('div', 'ed-stage');
    const view = el('canvas', 'ed-view');
    const box = el('div', 'ed-crop'); box.hidden = true;
    ['nw', 'ne', 'sw', 'se'].forEach(k => { const h = el('i', 'h ' + k); h.dataset.h = k; box.append(h); });
    const ring = el('div', 'ed-ring'); ring.hidden = true;
    const bFit = el('button', 'ed-fit', 'Ajustar'); bFit.type = 'button'; bFit.hidden = true;
    stage.append(view, box, ring, bFit);

    const tools = el('div', 'ed-tools');
    const tbtn = (k, label) => { const b = el('button', 'ed-t', `${ICON[k]}<span>${label}</span>`); b.type = 'button'; b.dataset.t = k; return b; };
    const bCrop = tbtn('crop', 'Recortar'), bPix = tbtn('pix', 'Pixelar'), bDraw = tbtn('draw', 'Dibujar');
    const bRot = tbtn('rot', 'Girar'), bUndo = tbtn('undo', 'Deshacer');
    tools.append(bCrop, bPix, bDraw, bRot, bUndo);

    const opts = el('div', 'ed-opts');
    // grosor
    const sizeRow = el('label', 'ed-size');
    sizeRow.innerHTML = '<span>Grosor</span>';
    const range = el('input'); range.type = 'range'; range.min = 6; range.max = 140; range.value = size; range.id = 'edSize';
    const dot = el('i', 'ed-dot');
    sizeRow.append(range, dot);
    // colores
    const colRow = el('div', 'ed-cols');
    COLORS.forEach(([n, c]) => { const b = el('button', 'ed-col'); b.type = 'button'; b.style.background = c; b.dataset.c = c; b.setAttribute('aria-label', n); colRow.append(b); });
    // proporciones de recorte
    const ratRow = el('div', 'ed-rats');
    RATIOS.forEach(([n, r]) => { const b = el('button', 'ed-rat', n); b.type = 'button'; b.dataset.r = r; ratRow.append(b); });
    const bApply = el('button', 'ed-apply', 'Aplicar recorte'); bApply.type = 'button';
    ratRow.append(bApply);
    opts.append(sizeRow, colRow, ratRow);

    root.append(top, stage, opts, tools);
    document.body.append(root);
    document.body.classList.add('ed-open');

    // ---- dibujo de la vista
    let scale = 1;                       // px de pantalla por px de imagen, sin zoom
    let zoom = 1, tx = 0, ty = 0;        // zoom con dos dedos / rueda
    const eff = () => scale * zoom;      // px de pantalla por px de imagen, con zoom
    function applyZoom() {
      const W = cv.width * scale, H = cv.height * scale;
      const lx = Math.max(0, (W * zoom - W) / 2) + (zoom > 1 ? 60 : 0), ly = Math.max(0, (H * zoom - H) / 2) + (zoom > 1 ? 60 : 0);
      tx = Math.min(lx, Math.max(-lx, tx)); ty = Math.min(ly, Math.max(-ly, ty));
      view.style.transform = `translate(${tx}px,${ty}px) scale(${zoom})`;
      bFit.hidden = zoom <= 1.01;
      placeCrop(); sizeDot();
    }
    // Cambia el zoom manteniendo fijo el punto de imagen que estaba bajo (ax, ay) y lo lleva a (bx, by).
    function zoomAt(z0, t0, ax, ay, z1, bx, by) {
      const sr = stage.getBoundingClientRect(), cx = sr.left + sr.width / 2, cy = sr.top + sr.height / 2;
      const px = (ax - cx - t0[0]) / z0, py = (ay - cy - t0[1]) / z0;
      zoom = Math.min(8, Math.max(1, z1));
      tx = bx - cx - zoom * px; ty = by - cy - zoom * py;
      if (zoom === 1) tx = ty = 0;
      applyZoom();
    }
    // Recalcula la escala base. Con keep=true conserva el zoom y el encuadre: al cambiar de
    // herramienta cambia la altura de las opciones y, con ella, el hueco de la foto.
    function layout(keep) {
      const r = stage.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const prev = scale;
      scale = Math.min(r.width / cv.width, r.height / cv.height);
      if (keep && prev) { tx *= scale / prev; ty *= scale / prev; } else { zoom = 1; tx = ty = 0; }
      view.style.width = cv.width * scale + 'px'; view.style.height = cv.height * scale + 'px';
      if (view.width !== cv.width || view.height !== cv.height) { view.width = cv.width; view.height = cv.height; }
      redraw();
      applyZoom();
    }
    const fit = () => layout(false);
    function redraw() { const g = view.getContext('2d'); g.clearRect(0, 0, view.width, view.height); g.drawImage(cv, 0, 0); }
    const ro = new ResizeObserver(() => layout(true)); ro.observe(stage);

    function push() { history.push(copy(cv)); if (history.length > UNDO) history.shift(); bUndo.disabled = false; }
    function undo() {
      if (!history.length) return;
      const same = history[history.length - 1].width === cv.width && history[history.length - 1].height === cv.height;
      cv = history.pop(); bUndo.disabled = !history.length;
      if (same) redraw(); else fit();      // deshacer un trazo no quita el zoom
      if (tool === 'crop') resetCrop();
    }
    bUndo.disabled = true;

    // ---- herramientas
    function setTool(t) {
      tool = t;
      [bCrop, bPix, bDraw].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.t === t)));
      sizeRow.hidden = t === 'crop'; colRow.hidden = t !== 'draw'; ratRow.hidden = t !== 'crop';
      box.hidden = t !== 'crop';
      if (t === 'crop') resetCrop();
      stage.dataset.tool = t;
    }
    function sizeDot() { const d = Math.max(6, size * eff()); dot.style.width = dot.style.height = d + 'px'; }
    range.addEventListener('input', () => { size = +range.value; sizeDot(); });
    colRow.addEventListener('click', e => { const b = e.target.closest('.ed-col'); if (!b) return; color = b.dataset.c; [...colRow.children].forEach(x => x.setAttribute('aria-pressed', String(x === b))); });
    colRow.firstChild.setAttribute('aria-pressed', 'true');

    bCrop.onclick = () => setTool('crop'); bPix.onclick = () => setTool('pix'); bDraw.onclick = () => setTool('draw');
    bUndo.onclick = undo;
    bRot.onclick = () => {
      push();
      const r = document.createElement('canvas'); r.width = cv.height; r.height = cv.width;
      const x = r.getContext('2d'); x.translate(r.width, 0); x.rotate(Math.PI / 2); x.drawImage(cv, 0, 0);
      cv = r; if (tool === 'crop') resetCrop(); fit();
    };

    // ---- pincel (pixelar / dibujar), coordenadas en px de imagen
    const toImg = e => { const r = view.getBoundingClientRect(), k = r.width / cv.width; return [(e.clientX - r.left) / k, (e.clientY - r.top) / k]; };
    let painting = false, last = null, pix = null;
    function pixelated() {
      const block = Math.max(8, Math.round(Math.max(cv.width, cv.height) / 70));
      const w = Math.max(1, Math.round(cv.width / block)), h = Math.max(1, Math.round(cv.height / block));
      const small = document.createElement('canvas'); small.width = w; small.height = h;
      small.getContext('2d').drawImage(cv, 0, 0, w, h);
      const big = document.createElement('canvas'); big.width = cv.width; big.height = cv.height;
      const g = big.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(small, 0, 0, cv.width, cv.height);
      return big;
    }
    function stroke(a, b) {
      const g = cv.getContext('2d');
      if (tool === 'draw') {
        g.strokeStyle = color; g.lineWidth = size; g.lineCap = g.lineJoin = 'round';
        g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
      } else {
        g.save(); g.beginPath();
        const dist = Math.hypot(b[0] - a[0], b[1] - a[1]), steps = Math.max(1, Math.ceil(dist / (size / 4)));
        for (let i = 0; i <= steps; i++) { const x = a[0] + (b[0] - a[0]) * i / steps, y = a[1] + (b[1] - a[1]) * i / steps; g.moveTo(x + size / 2, y); g.arc(x, y, size / 2, 0, Math.PI * 2); }
        g.clip(); g.drawImage(pix, 0, 0); g.restore();
      }
      redraw();
    }
    function showRing(e) {
      if (tool === 'crop') { ring.hidden = true; return; }
      const r = stage.getBoundingClientRect(), d = size * eff();
      ring.hidden = false; ring.style.width = ring.style.height = d + 'px';
      ring.style.left = e.clientX - r.left - d / 2 + 'px'; ring.style.top = e.clientY - r.top - d / 2 + 'px';
    }
    view.addEventListener('pointerdown', e => {
      if (tool === 'crop' || gesture) return;
      e.preventDefault(); try { view.setPointerCapture(e.pointerId); } catch (x) { /* */ }
      push(); painting = true; last = toImg(e);
      if (tool === 'pix') pix = pixelated();
      stroke(last, last); showRing(e);
    });
    view.addEventListener('pointermove', e => { if (gesture) return; showRing(e); if (!painting) return; const p = toImg(e); stroke(last, p); last = p; });
    const end = () => { painting = false; pix = null; };
    view.addEventListener('pointerup', end); view.addEventListener('pointercancel', end);
    view.addEventListener('pointerleave', () => { if (!painting) ring.hidden = true; });

    // ---- recorte (crop en px de imagen)
    function resetCrop() {
      const r = ratio === -1 ? origRatio : ratio;
      let w = cv.width, h = cv.height;
      if (r) { if (w / h > r) w = h * r; else h = w / r; }
      w *= 0.9; h *= 0.9;
      crop = { x: (cv.width - w) / 2, y: (cv.height - h) / 2, w, h };
      touched = ratio !== 0;
      placeCrop();
    }
    function placeCrop() {
      if (!crop) return;
      const vr = view.getBoundingClientRect(), sr = stage.getBoundingClientRect();
      const k = vr.width / cv.width;
      box.style.left = vr.left - sr.left + crop.x * k + 'px'; box.style.top = vr.top - sr.top + crop.y * k + 'px';
      box.style.width = crop.w * k + 'px'; box.style.height = crop.h * k + 'px';
    }
    ratRow.addEventListener('click', e => {
      const b = e.target.closest('.ed-rat'); if (!b) return;
      ratio = +b.dataset.r; [...ratRow.querySelectorAll('.ed-rat')].forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      resetCrop();
    });
    ratRow.querySelector('.ed-rat').setAttribute('aria-pressed', 'true');
    let drag = null;
    box.addEventListener('pointerdown', e => {
      if (gesture) return;
      e.preventDefault(); try { box.setPointerCapture(e.pointerId); } catch (x) { /* */ }
      drag = { h: e.target.dataset.h || 'move', x: e.clientX, y: e.clientY, c: { ...crop } };
    });
    box.addEventListener('pointermove', e => {
      if (!drag || gesture) return;
      const dx = (e.clientX - drag.x) / eff(), dy = (e.clientY - drag.y) / eff(), c = drag.c, W = cv.width, H = cv.height, m = 40;
      const r = ratio === -1 ? origRatio : ratio;
      let { x, y, w, h } = c;
      if (drag.h === 'move') {
        x = Math.min(Math.max(0, c.x + dx), W - c.w); y = Math.min(Math.max(0, c.y + dy), H - c.h);
      } else {
        const L = drag.h.includes('w'), Tp = drag.h.includes('n');
        let x2 = c.x + c.w, y2 = c.y + c.h;
        if (L) x = Math.min(Math.max(0, c.x + dx), x2 - m); else x2 = Math.max(Math.min(W, x2 + dx), c.x + m);
        if (Tp) y = Math.min(Math.max(0, c.y + dy), y2 - m); else y2 = Math.max(Math.min(H, y2 + dy), c.y + m);
        w = x2 - x; h = y2 - y;
        if (r) { // mantener proporción ajustando la altura
          h = w / r;
          if (Tp) y = y2 - h;
          if (y < 0 || y + h > H) { h = Tp ? y2 : H - y; w = h * r; if (L) x = x2 - w; if (Tp) y = y2 - h; }
        }
      }
      crop = { x, y, w, h }; touched = true; placeCrop();
    });
    const dragEnd = () => { drag = null; };
    box.addEventListener('pointerup', dragEnd); box.addEventListener('pointercancel', dragEnd);
    function applyCrop() {
      if (!crop) return;
      const x = Math.round(crop.x), y = Math.round(crop.y), w = Math.round(crop.w), h = Math.round(crop.h);
      if (x <= 0 && y <= 0 && w >= cv.width && h >= cv.height) return;
      push();
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d').drawImage(cv, x, y, w, h, 0, 0, w, h);
      cv = c; fit(); resetCrop(); touched = false;
    }
    bApply.onclick = applyCrop;

    // ---- zoom con dos dedos (y rueda del ratón)
    // Al apoyar el segundo dedo se anula el trazo que hubiera empezado el primero,
    // para que hacer zoom no pinte ni pixele la foto.
    const pts = new Map();
    let gesture = null;
    const two = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(b.x - a.x, b.y - a.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; };
    stage.addEventListener('pointerdown', e => {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size !== 2) return;
      if (painting) { cv = history.pop(); bUndo.disabled = !history.length; redraw(); painting = false; pix = null; }
      if (drag) { crop = drag.c; drag = null; placeCrop(); }
      ring.hidden = true;
      const g = two();
      gesture = { ...g, z0: zoom, t0: [tx, ty] };
    }, true);
    stage.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (!gesture || pts.size < 2) return;
      const g = two();
      zoomAt(gesture.z0, gesture.t0, gesture.mx, gesture.my, gesture.z0 * g.d / gesture.d, g.mx, g.my);
    }, true);
    const lift = e => { pts.delete(e.pointerId); if (pts.size === 0) gesture = null; };
    stage.addEventListener('pointerup', lift, true);
    stage.addEventListener('pointercancel', lift, true);
    stage.addEventListener('wheel', e => {
      e.preventDefault();
      zoomAt(zoom, [tx, ty], e.clientX, e.clientY, zoom * Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY);
    }, { passive: false });
    bFit.onclick = () => { zoom = 1; tx = ty = 0; applyZoom(); };

    // ---- cerrar
    function close(result) {
      ro.disconnect(); root.remove(); document.body.classList.remove('ed-open');
      document.removeEventListener('keydown', onKey);
      resolve(result);
    }
    function onKey(e) {
      if (e.key === 'Escape') { e.stopPropagation(); close(null); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
    }
    document.addEventListener('keydown', onKey);
    bCancel.onclick = () => close(null);
    bDone.onclick = () => { if (tool === 'crop' && touched) applyCrop(); close(cv); };

    setTool('pix');
    requestAnimationFrame(fit);
  });
}
