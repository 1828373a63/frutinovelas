import { Router } from 'express';
import { get, all, run, now } from '../db.js';
import { hashPassword, verifyPassword, signToken, requireUser, wrap, rateLimit, assertClean, notify } from '../security.js';
import { HttpError, bad, cleanText, cleanImage, cleanColor, FRUIT_KEYS, PLANS, ACCENTS } from '../content.js';
import { cards, SERIES_SELECT, VISIBLE } from '../queries.js';

const r = Router();

export function publicUser(u, { self = false } = {}) {
  const base = {
    id: u.id, username: u.username, display_name: u.display_name, bio: u.bio, avatar: u.avatar,
    avatar_fruit: u.avatar_fruit, accent: u.accent, plan: u.plan, role: u.role === 'admin' ? 'admin' : 'user', created_at: u.created_at,
  };
  if (!self) return base;
  return {
    ...base, email: u.email, autoplay: !!u.autoplay, theme: u.theme, private_profile: !!u.private_profile,
    plan_until: u.plan_until, limits: PLANS[u.plan] || PLANS.free,
    unread: get('SELECT COUNT(*) n FROM notifications WHERE user_id=? AND read=0', u.id).n,
  };
}

r.post('/auth/register', rateLimit('reg', 10, 3600e3), wrap((req, res) => {
  const username = cleanText(req.body.username, 20);
  const email = cleanText(req.body.email, 120).toLowerCase();
  const password = String(req.body.password || '');
  const display = cleanText(req.body.display_name || username, 40);
  if (!/^[a-zA-Z0-9_.]{3,20}$/.test(username)) throw bad('El usuario debe tener 3-20 caracteres: letras, números, _ o .');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw bad('Correo no válido.');
  if (password.length < 8) throw bad('La contraseña debe tener al menos 8 caracteres.');
  assertClean([username, display], 'El nombre');
  if (get('SELECT 1 FROM users WHERE username=?', username)) throw new HttpError(409, 'Ese nombre de usuario ya existe.');
  if (get('SELECT 1 FROM users WHERE email=?', email)) throw new HttpError(409, 'Ese correo ya está registrado.');
  const fruit = FRUIT_KEYS[Math.floor(Math.random() * FRUIT_KEYS.length)];
  const info = run('INSERT INTO users(username,email,pass_hash,display_name,avatar_fruit,created_at) VALUES(?,?,?,?,?,?)',
    username, email, hashPassword(password), display, fruit, now());
  const u = get('SELECT * FROM users WHERE id=?', info.lastInsertRowid);
  res.status(201).json({ token: signToken(u.id), user: publicUser(u, { self: true }) });
}));

r.post('/auth/login', rateLimit('login', 20, 900e3), wrap((req, res) => {
  const login = cleanText(req.body.login, 120);
  const u = get('SELECT * FROM users WHERE username=? OR email=?', login, login);
  if (!u || !verifyPassword(String(req.body.password || ''), u.pass_hash)) throw new HttpError(401, 'Usuario o contraseña incorrectos.');
  if (u.banned) throw new HttpError(403, 'Esta cuenta fue suspendida.');
  res.json({ token: signToken(u.id), user: publicUser(u, { self: true }) });
}));

r.get('/me', requireUser, (req, res) => res.json({ user: publicUser(req.user, { self: true }) }));

r.patch('/me', requireUser, wrap((req, res) => {
  const b = req.body || {};
  const u = req.user;
  const f = {};
  if (b.display_name !== undefined) { f.display_name = cleanText(b.display_name, 40); if (!f.display_name) throw bad('El nombre no puede estar vacío.'); }
  if (b.bio !== undefined) f.bio = cleanText(b.bio, 200);
  if (f.display_name || f.bio) assertClean([f.display_name, f.bio].filter(Boolean), 'Tu perfil');
  if (b.avatar !== undefined) f.avatar = cleanImage(b.avatar, 250000);
  if (b.avatar_fruit !== undefined && FRUIT_KEYS.includes(b.avatar_fruit)) f.avatar_fruit = b.avatar_fruit;
  if (b.autoplay !== undefined) f.autoplay = b.autoplay ? 1 : 0;
  if (b.theme !== undefined && ['auto', 'light', 'dark'].includes(b.theme)) f.theme = b.theme;
  if (b.private_profile !== undefined) f.private_profile = b.private_profile ? 1 : 0;
  if (b.accent !== undefined) {
    const c = cleanColor(b.accent);
    const idx = ACCENTS.indexOf(c);
    if (idx < 0) throw bad('Color no disponible.');
    if (idx >= (PLANS[u.plan] || PLANS.free).accents) throw new HttpError(402, 'Este color es de Premium.', { upgrade: true });
    f.accent = c;
  }
  const keys = Object.keys(f);
  if (keys.length) run(`UPDATE users SET ${keys.map((k) => `${k}=?`).join(',')} WHERE id=?`, ...keys.map((k) => f[k]), u.id);
  res.json({ user: publicUser(get('SELECT * FROM users WHERE id=?', u.id), { self: true }) });
}));

r.post('/me/password', requireUser, rateLimit('pw', 10, 900e3), wrap((req, res) => {
  if (!verifyPassword(String(req.body.current || ''), req.user.pass_hash)) throw new HttpError(401, 'La contraseña actual no es correcta.');
  const np = String(req.body.next || '');
  if (np.length < 8) throw bad('La nueva contraseña debe tener al menos 8 caracteres.');
  run('UPDATE users SET pass_hash=? WHERE id=?', hashPassword(np), req.user.id);
  res.json({ ok: true });
}));

r.delete('/me', requireUser, wrap((req, res) => {
  if (!verifyPassword(String(req.body.password || ''), req.user.pass_hash)) throw new HttpError(401, 'Contraseña incorrecta.');
  run('DELETE FROM users WHERE id=?', req.user.id);
  res.json({ ok: true });
}));

function profileStats(u) {
  return {
    followers: get('SELECT COUNT(*) n FROM user_follows WHERE followed_id=?', u.id).n,
    following: get('SELECT COUNT(*) n FROM user_follows WHERE follower_id=?', u.id).n,
    likes_received: get(`SELECT COUNT(*) n FROM likes l JOIN episodes e ON e.id=l.episode_id JOIN series s ON s.id=e.series_id WHERE s.user_id=?`, u.id).n,
    comments_received: get(`SELECT COUNT(*) n FROM comments c JOIN episodes e ON e.id=c.episode_id JOIN series s ON s.id=e.series_id WHERE s.user_id=? AND c.hidden=0`, u.id).n,
    views: get(`SELECT COALESCE(SUM(e.views),0) n FROM episodes e JOIN series s ON s.id=e.series_id WHERE s.user_id=?`, u.id).n,
  };
}

r.get('/users/:username', wrap((req, res) => {
  const u = get('SELECT * FROM users WHERE username=?', req.params.username);
  if (!u || u.banned) throw new HttpError(404, 'Usuario no encontrado.');
  const me = req.user;
  const own = me && me.id === u.id;
  const hidden = u.private_profile && !own && me?.role !== 'admin';
  const out = { user: publicUser(u), stats: profileStats(u), is_following: !!(me && get('SELECT 1 FROM user_follows WHERE follower_id=? AND followed_id=?', me.id, u.id)), own, private: !!hidden };
  if (!hidden) {
    out.series = own
      ? cards(`${SERIES_SELECT} WHERE s.user_id=? AND s.status<>'removed' ORDER BY s.updated_at DESC`, u.id)
      : cards(`${SERIES_SELECT} WHERE s.user_id=? AND ${VISIBLE} ORDER BY s.published_at DESC`, u.id);
    if (own) {
      out.favorites = cards(`${SERIES_SELECT} JOIN favorites f ON f.series_id=s.id WHERE f.user_id=? AND ${VISIBLE} ORDER BY f.at DESC`, u.id);
    }
  }
  res.json(out);
}));

r.post('/users/:username/follow', requireUser, wrap((req, res) => {
  const u = get('SELECT * FROM users WHERE username=?', req.params.username);
  if (!u) throw new HttpError(404, 'Usuario no encontrado.');
  if (u.id === req.user.id) throw bad('No puedes seguirte a ti mismo.');
  const had = get('SELECT 1 FROM user_follows WHERE follower_id=? AND followed_id=?', req.user.id, u.id);
  if (had) run('DELETE FROM user_follows WHERE follower_id=? AND followed_id=?', req.user.id, u.id);
  else {
    run('INSERT INTO user_follows(follower_id,followed_id,at) VALUES(?,?,?)', req.user.id, u.id, now());
    notify(u.id, 'follow', `${req.user.display_name} (@${req.user.username}) empezó a seguirte`, `#/u/${req.user.username}`);
  }
  res.json({ following: !had, followers: get('SELECT COUNT(*) n FROM user_follows WHERE followed_id=?', u.id).n });
}));

r.get('/users/:username/:kind(followers|following)', wrap((req, res) => {
  const u = get('SELECT * FROM users WHERE username=?', req.params.username);
  if (!u || u.banned) throw new HttpError(404, 'Usuario no encontrado.');
  if (u.private_profile && req.user?.id !== u.id) throw new HttpError(403, 'Perfil privado.');
  const col = req.params.kind === 'followers' ? ['follower_id', 'followed_id'] : ['followed_id', 'follower_id'];
  const rows = all(`SELECT x.id, x.username, x.display_name, x.avatar, x.avatar_fruit, x.accent FROM user_follows f JOIN users x ON x.id=f.${col[0]} WHERE f.${col[1]}=? AND x.banned=0 ORDER BY f.at DESC LIMIT 100`, u.id);
  res.json({ users: rows });
}));

export default r;
