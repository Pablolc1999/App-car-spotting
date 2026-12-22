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
  if (e?.code === '23505') return /username/i.test(m) ? 'Ese nombre de usuario ya está cogido.' : 'Ya tienes una solicitud o amistad con ese usuario.';
  if (e?.code === '23514' && /username/i.test(m)) return 'Nombre no válido: de 3 a 20 letras minúsculas, números, punto o guion bajo.';
  if (e?.code === 'PGRST202' || e?.code === 'PGRST205' || e?.code === '42P01' || /schema cache/i.test(m)) return 'Falta actualizar la base de datos: ejecuta otra vez supabase/schema.sql en el SQL Editor de Supabase.';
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

    async list(uid) { return ok(await sb.from('cars').select('*').eq('user_id', uid).order('created_at', { ascending: false })); },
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

    // ---- amigos
    async myProfile(uid) { return ok(await sb.from('profiles').select('id, username').eq('id', uid).maybeSingle()); },
    async setUsername(uid, username) { return ok(await sb.from('profiles').upsert({ id: uid, username }).select('id, username').single()); },
    async findUser(name) { return ok(await sb.rpc('find_profile', { name }))[0] || null; },
    // → { friends, incoming, outgoing }: cada elemento { req, uid, username }
    async friends(uid) {
      const rows = ok(await sb.from('friendships').select('id, requester, addressee, status, created_at').order('created_at', { ascending: false }));
      const ids = [...new Set(rows.map(r => r.requester === uid ? r.addressee : r.requester))];
      const names = {};
      if (ids.length) ok(await sb.from('profiles').select('id, username').in('id', ids)).forEach(p => { names[p.id] = p.username; });
      const out = { friends: [], incoming: [], outgoing: [] };
      for (const r of rows) {
        const other = r.requester === uid ? r.addressee : r.requester;
        const it = { req: r.id, uid: other, username: names[other] || '¿?' };
        if (r.status === 'accepted') out.friends.push(it);
        else (r.addressee === uid ? out.incoming : out.outgoing).push(it);
      }
      out.friends.sort((a, b) => a.username.localeCompare(b.username));
      return out;
    },
    // Coches de un amigo, sin coordenadas GPS (función friend_cars de schema.sql).
    async friendCars(uid) { return ok(await sb.rpc('friend_cars', { friend: uid })); },
    async requestFriend(uid) { ok(await sb.from('friendships').insert({ addressee: uid })); },
    async acceptFriend(req) { ok(await sb.rpc('accept_friend', { req })); },
    async removeFriend(req) { ok(await sb.from('friendships').delete().eq('id', req)); },
  };
}

export function demoApi() {
  let user = null, rows = [], profile = null;
  const people = [{ id: 'f1', username: 'marta_spots' }, { id: 'f2', username: 'dani.gt' }, { id: 'f3', username: 'lucia_rs' }];
  let links = [{ req: 'r1', uid: 'f1', st: 'ok' }, { req: 'r2', uid: 'f2', st: 'in' }];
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
        { id: crypto.randomUUID(), user_id: 'f1', brand: 'Lamborghini', model: 'Huracán STO', cv: 640, spotted_on: '2026-10-05', place: 'Marbella', lat: null, lon: null, units: 2000, special: false, classic: false, score: 62, notes: 'Azul Laufey con el alerón enorme.', photos: [], cover: null, created_at: t(70) },
        { id: crypto.randomUUID(), user_id: 'f1', brand: 'Porsche', model: 'Carrera GT', cv: 612, spotted_on: '2026-06-21', place: 'Madrid', lat: null, lon: null, units: 1270, special: false, classic: false, score: 65, notes: '', photos: [], cover: null, created_at: t(180) },
      ]; },
    async logout() { user = null; },
    async signup(email) { await this.login(email); return true; },
    async resetPassword() {},
    async changePassword() {},
    async list(uid) { return rows.filter(r => (r.user_id || user.uid) === uid).sort((a, b) => b.created_at.localeCompare(a.created_at)); },
    async insert(id, car) { const r = { id, ...pick(car), created_at: new Date().toISOString() }; rows.push(r); return r; },
    async update(id, car) { const r = rows.find(x => x.id === id); Object.assign(r, pick(car)); return r; },
    async remove(id) { rows = rows.filter(r => r.id !== id); },
    async upload(path, blob) { blobs[path] = URL.createObjectURL(blob); },
    async removeFiles(paths) { paths.forEach(p => delete blobs[p]); },
    async sign() {},
    forget() {},
    url: p => blobs[p] || '',

    // amigos de ejemplo: uno aceptado con coches, una solicitud recibida y usuarios que se pueden buscar
    async myProfile() { return profile; },
    async setUsername(uid, username) {
      if (!/^[a-z0-9_.]{3,20}$/.test(username)) throw new Error('Nombre no válido: de 3 a 20 letras minúsculas, números, punto o guion bajo.');
      if (people.some(p => p.username === username)) throw new Error('Ese nombre de usuario ya está cogido.');
      profile = { id: uid, username }; return profile;
    },
    async findUser(name) { return people.find(p => p.username === name.trim().toLowerCase()) || null; },
    async friends() {
      const by = id => people.find(p => p.id === id);
      const map = f => ({ req: f.req, uid: f.uid, username: by(f.uid).username });
      return { friends: links.filter(l => l.st === 'ok').map(map), incoming: links.filter(l => l.st === 'in').map(map), outgoing: links.filter(l => l.st === 'out').map(map) };
    },
    async friendCars(uid) {
      const coords = /^\s*-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?\s*$/;
      return (await this.list(uid)).map(({ lat, lon, ...c }) => ({ ...c, place: coords.test(c.place || '') ? null : c.place }));
    },
    async requestFriend(uid) { if (links.some(l => l.uid === uid)) throw new Error('Ya tienes una solicitud o amistad con ese usuario.'); links.push({ req: crypto.randomUUID(), uid, st: 'out' }); },
    async acceptFriend(req) { const l = links.find(x => x.req === req); if (l) l.st = 'ok'; },
    async removeFriend(req) { links = links.filter(l => l.req !== req); },
  };
}
