// Capa de datos. Dos implementaciones con la misma interfaz:
//  - supabaseApi: la real (auth + tabla "cars" + bucket "photos").
//  - demoApi: en memoria, para probar la interfaz con ?demo sin tocar Supabase.
import { SUPABASE_URL, SUPABASE_KEY, BUCKET } from './config.js';

const URL_TTL = 7 * 24 * 3600;            // validez de las URLs firmadas (s)
const URL_KEY = 'spotbook:urls';

export const isConfigured = () => !/TU-PROYECTO|TU-CLAVE/.test(SUPABASE_URL + SUPABASE_KEY);

const COLS = ['brand', 'model', 'cv', 'spotted_on', 'place', 'lat', 'lon', 'units', 'special', 'classic', 'score', 'notes', 'photos', 'cover'];
const pick = o => Object.fromEntries(COLS.map(k => [k, o[k] ?? (k === 'photos' ? [] : k === 'special' || k === 'classic' ? false : null)]));

function errMsg(e) {
  const m = e?.message || String(e || 'Error desconocido');
  if (/Invalid login credentials/i.test(m)) return 'Email o contraseña incorrectos.';
  if (/Email not confirmed/i.test(m)) return 'Aún no has confirmado tu email: abre el enlace que te enviamos.';
  if (/Signups not allowed|signup.*disabled/i.test(m)) return 'El registro está desactivado en Supabase (Authentication → Sign In / Providers).';
  if (/already registered|already exists/i.test(m)) return 'Ya existe una cuenta con ese email.';
  if (/Password should be|weak.?password/i.test(m)) return 'Contraseña demasiado débil: usa al menos 8 caracteres.';
  if (/rate limit|too many/i.test(m)) return 'Demasiados intentos o emails seguidos. Espera unos minutos.';
  if (/Unable to validate email|invalid.*email/i.test(m)) return 'El email no es válido.';
  if (/Error sending|sending.*email/i.test(m)) return 'Supabase no pudo enviar el email (revisa el servidor de correo del proyecto).';
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Sin conexión con el servidor.';
  if (/mime type|invalid_mime/i.test(m)) return 'Formato de imagen no admitido (usa JPEG, PNG o WebP).';
  if (/exceeded the maximum allowed size|Payload too large/i.test(m)) return 'La foto supera el tamaño máximo.';
  if (/row-level security|violates/i.test(m)) return 'Permiso denegado por la base de datos (revisa las políticas RLS).';
  return m;
}

export function supabaseApi() {
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  const store = () => sb.storage.from(BUCKET);
  let urls = {};
  try { urls = JSON.parse(localStorage.getItem(URL_KEY) || '{}'); } catch (e) { urls = {}; }
  const saveUrls = () => { try { localStorage.setItem(URL_KEY, JSON.stringify(urls)); } catch (e) { /* lleno */ } };
  const ok = ({ data, error }) => { if (error) throw new Error(errMsg(error)); return data; };

  return {
    demo: false,
    async session() { const { data } = await sb.auth.getSession(); return data.session ? { uid: data.session.user.id, email: data.session.user.email } : null; },
    onAuth(cb) { sb.auth.onAuthStateChange((ev, s) => setTimeout(() => cb(s ? { uid: s.user.id, email: s.user.email } : null, ev), 0)); },
    async login(email, password) { ok(await sb.auth.signInWithPassword({ email, password })); },
    // Devuelve true si la cuenta queda activa al momento, false si hay que confirmar el email.
    async signup(email, password, redirect) {
      const d = ok(await sb.auth.signUp({ email, password, options: { emailRedirectTo: redirect } }));
      return !!d.session;
    },
    async resetPassword(email, redirect) { ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: redirect })); },
    async logout() { await sb.auth.signOut(); urls = {}; saveUrls(); },
    async changePassword(password) { ok(await sb.auth.updateUser({ password })); },

    async list() { return ok(await sb.from('cars').select('*').order('created_at', { ascending: false })); },
    async insert(id, car) { return ok(await sb.from('cars').insert({ id, ...pick(car) }).select().single()); },
    async update(id, car) { return ok(await sb.from('cars').update(pick(car)).eq('id', id).select().single()); },
    async remove(id) { ok(await sb.from('cars').delete().eq('id', id)); },

    async upload(path, blob) {
      ok(await store().upload(path, blob, { contentType: blob.type || 'image/jpeg', cacheControl: '31536000', upsert: false }));
    },
    async removeFiles(paths) { if (paths.length) ok(await store().remove(paths)); paths.forEach(p => delete urls[p]); saveUrls(); },

    // Firma en bloque las rutas que no tengan URL válida al menos un día más.
    async sign(paths) {
      const now = Date.now() / 1000;
      const need = [...new Set(paths)].filter(p => !urls[p] || urls[p].exp < now + 86400);
      for (let i = 0; i < need.length; i += 100) {
        const data = ok(await store().createSignedUrls(need.slice(i, i + 100), URL_TTL));
        data.forEach(d => { if (d.signedUrl) urls[d.path] = { u: d.signedUrl, exp: now + URL_TTL }; });
      }
      if (need.length) saveUrls();
    },
    forget(p) { delete urls[p]; saveUrls(); },
    url: p => urls[p]?.u || '',
  };
}

export function demoApi() {
  let user = null, rows = [];
  const blobs = {};
  const t = d => new Date(Date.now() - d * 864e5).toISOString();
  return {
    demo: true,
    async session() { return user; },
    onAuth() {},
    async login(email) { user = { uid: 'demo', email: email || 'demo@spotbook' };
      rows = [
        { id: crypto.randomUUID(), brand: 'Ferrari', model: 'F40', cv: 478, spotted_on: '2026-08-12', place: 'Mónaco', lat: 43.7384, lon: 7.4246, units: 1315, special: false, classic: true, score: 71, notes: 'Rosso Corsa, sin alerón trasero cambiado.', photos: [], cover: null, created_at: t(120) },
        { id: crypto.randomUUID(), brand: 'Porsche', model: '911 GT3 RS (992)', cv: 525, spotted_on: '2026-11-02', place: 'Santiago de Compostela', lat: null, lon: null, units: 5000, special: true, classic: false, score: 64, notes: 'Verde Python con llantas en oro.', photos: [], cover: null, created_at: t(49) },
        { id: crypto.randomUUID(), brand: 'Volkswagen', model: 'Golf GTI', cv: 245, spotted_on: '2026-12-01', place: 'A Coruña', lat: null, lon: null, units: 2500000, special: false, classic: false, score: 13, notes: '', photos: [], cover: null, created_at: t(20) },
      ]; },
    async logout() { user = null; },
    async signup(email) { await this.login(email); return true; },
    async resetPassword() {},
    async changePassword() {},
    async list() { return rows.slice().sort((a, b) => b.created_at.localeCompare(a.created_at)); },
    async insert(id, car) { const r = { id, ...pick(car), created_at: new Date().toISOString() }; rows.push(r); return r; },
    async update(id, car) { const r = rows.find(x => x.id === id); Object.assign(r, pick(car)); return r; },
    async remove(id) { rows = rows.filter(r => r.id !== id); },
    async upload(path, blob) { blobs[path] = URL.createObjectURL(blob); },
    async removeFiles(paths) { paths.forEach(p => delete blobs[p]); },
    async sign() {},
    forget() {},
    url: p => blobs[p] || '',
  };
}
