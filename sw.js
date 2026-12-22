// Service worker de Spotbook: hace la app instalable y permite abrirla sin conexión.
// Sube VERSION cuando cambies archivos de la app para forzar la actualización.
const VERSION = 'v13';
const SHELL = `shell-${VERSION}`, FONTS = 'fonts', IMGS = 'photos';
const FILES = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/api.js', 'js/catalog.js', 'js/exif.js', 'js/config.js',
  'vendor/supabase-2.119.2.js', 'js/hero3d.js', 'js/editor.js', 'js/viewer.js', 'vendor/three-r187.min.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
const MAX_IMGS = 400;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('shell-') && k !== SHELL).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Archivos de la app: primero red (para recibir cambios), si no hay conexión, caché.
  if (url.origin === location.origin) {
    // cache: 'no-cache' obliga a preguntar al servidor si hay versión nueva (GitHub Pages deja cachear 10 min).
    e.respondWith(fetch(req, { cache: 'no-cache' }).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(SHELL).then(c => c.put(req, copy)); }
      return res;
    }).catch(async () => (await caches.match(req, { ignoreSearch: true })) ||
      (req.mode === 'navigate' ? caches.match('index.html') : Response.error())));
    return;
  }

  // Tipografías de Google: caché y actualización en segundo plano.
  if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(caches.open(FONTS).then(async c => {
      const hit = await c.match(req);
      const net = fetch(req).then(res => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }

  // Fotos de Supabase (URLs firmadas): caché por ruta, ignorando el token, para no
  // volver a descargarlas y verlas sin conexión.
  if (url.pathname.includes('/storage/v1/object/sign/')) {
    const key = url.origin + url.pathname;
    e.respondWith(caches.open(IMGS).then(async c => {
      const hit = await c.match(key);
      if (hit) return hit;
      let res;
      try { res = await fetch(req.url, { mode: 'cors', credentials: 'omit' }); } catch (err) { res = await fetch(req); }
      if (res.ok) {
        await c.put(key, res.clone());
        c.keys().then(ks => { if (ks.length > MAX_IMGS) ks.slice(0, ks.length - MAX_IMGS).forEach(k => c.delete(k)); });
      }
      return res;
    }));
  }
  // Resto (API de Supabase, login…): directo a la red.
});
