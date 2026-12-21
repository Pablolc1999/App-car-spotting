// Lector mínimo de EXIF para JPEG: fecha de captura y coordenadas GPS. Sin dependencias.
export function exif(buf) {
  const v = new DataView(buf);
  if (v.byteLength < 4 || v.getUint16(0) !== 0xFFD8) return {};
  let o = 2;
  while (o < v.byteLength - 10) {
    const m = v.getUint16(o);
    if ((m & 0xFF00) !== 0xFF00) break;
    const len = v.getUint16(o + 2);
    if (m === 0xFFE1 && v.getUint32(o + 4) === 0x45786966) return tiff(v, o + 10);
    if (m === 0xFFDA) break;
    o += 2 + len;
  }
  return {};
}

function tiff(v, t) {
  const le = v.getUint16(t) === 0x4949;
  const u16 = p => v.getUint16(t + p, le), u32 = p => v.getUint32(t + p, le);
  const ifd = p => { const n = u16(p), r = {}; for (let i = 0; i < n; i++) { const e = p + 2 + i * 12; r[u16(e)] = { count: u32(e + 4), off: e + 8 }; } return r; };
  const ascii = e => { const p = e.count > 4 ? u32(e.off) : e.off; let s = ''; for (let i = 0; i < e.count - 1; i++) s += String.fromCharCode(v.getUint8(t + p + i)); return s.trim(); };
  const rat = (e, i) => { const p = u32(e.off) + i * 8; const d = u32(p + 4); return d ? u32(p) / d : 0; };
  const r = {}, i0 = ifd(u32(4));
  if (i0[0x8769]) { const ex = ifd(u32(i0[0x8769].off)); const d = ex[0x9003] || ex[0x9004]; if (d) r.date = ascii(d); }
  if (!r.date && i0[0x0132]) r.date = ascii(i0[0x0132]);
  if (i0[0x8825]) {
    const g = ifd(u32(i0[0x8825].off));
    if (g[2] && g[4]) {
      const dms = e => rat(e, 0) + rat(e, 1) / 60 + rat(e, 2) / 3600;
      let la = dms(g[2]), lo = dms(g[4]);
      if (g[1] && ascii(g[1]) === 'S') la = -la;
      if (g[3] && ascii(g[3]) === 'W') lo = -lo;
      if (isFinite(la) && isFinite(lo) && (la || lo)) { r.lat = +la.toFixed(6); r.lon = +lo.toFixed(6); }
    }
  }
  if (r.date) { const m = r.date.match(/^(\d{4}):(\d{2}):(\d{2})/); r.date = m ? `${m[1]}-${m[2]}-${m[3]}` : undefined; }
  return r;
}

// Fecha y GPS del archivo original (antes de cualquier edición, que borra el EXIF).
export async function readMeta(file) {
  try { return exif(await file.arrayBuffer()); } catch (e) { return {}; }
}

// Decodifica la imagen (aplicando la orientación EXIF). null si el navegador no sabe leerla (p. ej. HEIC).
export async function decode(file) {
  try { return await createImageBitmap(file); } catch (e) { return null; }
}

// Reduce a 2000 px como máximo y codifica en JPEG.
export async function toJpeg(src) {
  const w0 = src.width || src.naturalWidth, h0 = src.height || src.naturalHeight;
  const s = Math.min(1, 2000 / Math.max(w0, h0));
  const c = document.createElement('canvas');
  c.width = Math.round(w0 * s); c.height = Math.round(h0 * s);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
}
