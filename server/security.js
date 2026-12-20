import crypto from 'node:crypto';
import { get, run, now } from './db.js';
import { HttpError } from './content.js';

// ---------- contraseñas ----------
export function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const h = crypto.scryptSync(pw, salt, 64);
  return `${salt.toString('hex')}:${h.toString('hex')}`;
}
export function verifyPassword(pw, stored) {
  const [s, h] = String(stored).split(':');
  if (!s || !h) return false;
  const calc = crypto.scryptSync(pw, Buffer.from(s, 'hex'), 64);
  const expected = Buffer.from(h, 'hex');
  return calc.length === expected.length && crypto.timingSafeEqual(calc, expected);
}

// ---------- tokens (HMAC, sin dependencias) ----------
let SECRET = process.env.JWT_SECRET;
if (!SECRET) {
  SECRET = crypto.randomBytes(32).toString('hex');
  if (process.env.NODE_ENV === 'production') console.warn('[aviso] JWT_SECRET no definido: las sesiones se invalidan al reiniciar.');
}
const b64 = (b) => Buffer.from(b).toString('base64url');
export function signToken(uid, days = 30) {
  const body = b64(JSON.stringify({ uid, exp: Date.now() + days * 864e5 }));
  const sig = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}
export function readToken(tok) {
  const [body, sig] = String(tok || '').split('.');
  if (!body || !sig) return null;
  const good = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(good);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString());
    return p.exp > Date.now() ? p : null;
  } catch {
    return null;
  }
}

// ---------- middleware ----------
export function loadUser(req, _res, next) {
  const h = req.headers.authorization || '';
  const p = h.startsWith('Bearer ') ? readToken(h.slice(7)) : null;
  if (p) {
    const u = get('SELECT * FROM users WHERE id=?', p.uid);
    if (u && !u.banned) {
      if (u.plan === 'premium' && u.plan_until && u.plan_until < now()) {
        run("UPDATE users SET plan='free', plan_until=NULL WHERE id=?", u.id);
        u.plan = 'free';
      }
      req.user = u;
    }
  }
  next();
}
export function requireUser(req, _res, next) {
  if (!req.user) return next(new HttpError(401, 'Inicia sesión para continuar.'));
  next();
}
export function requireAdmin(req, _res, next) {
  if (req.user?.role !== 'admin') return next(new HttpError(403, 'Solo administradores.'));
  next();
}
export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// ---------- límite de peticiones (memoria; para varias instancias usar Redis) ----------
const buckets = new Map();
export function rateLimit(key, max, windowMs) {
  return (req, _res, next) => {
    const k = `${key}:${req.ip}`;
    const t = Date.now();
    const b = buckets.get(k) || { n: 0, reset: t + windowMs };
    if (t > b.reset) { b.n = 0; b.reset = t + windowMs; }
    b.n++;
    buckets.set(k, b);
    if (b.n > max) return next(new HttpError(429, 'Demasiados intentos. Espera un momento.'));
    next();
  };
}
setInterval(() => { const t = Date.now(); for (const [k, b] of buckets) if (t > b.reset) buckets.delete(k); }, 60000).unref();

// ---------- moderación ----------
// Filtro básico por lista. Es un primer filtro: en producción conviene sumar un servicio
// de moderación externo (ver moderateExternal) y la revisión humana por denuncias.
const norm = (s) =>
  String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/@/g, 'a')
    .replace(/[^a-z\s]/g, ' ');
const BLOCKED = [
  'porno', 'pornografia', 'sexo explicito', 'desnudo', 'desnuda', 'violacion', 'violar', 'pedofil', 'pedofilia',
  'suicidate', 'matate', 'suicidio', 'autolesion', 'nazi', 'terrorista', 'bomba casera', 'asesinar a', 'drogas duras',
  'cocaina', 'heroina', 'negrata', 'maricon', 'sudaca', 'retrasado',
];
export function moderate(texts) {
  const list = Array.isArray(texts) ? texts : [texts];
  for (const t of list) {
    const n = ` ${norm(t).replace(/\s+/g, ' ')} `;
    for (const w of BLOCKED) if (n.includes(` ${w} `) || n.includes(` ${w}s `)) return { ok: false, word: w };
  }
  return { ok: true };
}
export function assertClean(texts, what = 'El contenido') {
  const r = moderate(texts);
  if (!r.ok) throw new HttpError(422, `${what} incumple las normas de la comunidad (se detectó lenguaje no permitido).`);
}
// Punto de extensión para un servicio de moderación externo.
export async function moderateExternal(_texts) { return { ok: true }; }

export function notify(userId, type, text, link = '') {
  run('INSERT INTO notifications(user_id,type,text,link,created_at) VALUES(?,?,?,?,?)', userId, type, text, link, now());
}
