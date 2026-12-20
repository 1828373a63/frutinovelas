import { Router } from 'express';
import { get, all, run, now } from '../db.js';
import { requireUser, wrap, assertClean, notify, rateLimit } from '../security.js';
import { HttpError, bad, cleanText } from '../content.js';
import { seriesById, canSee, cards, SERIES_SELECT, VISIBLE, continueWatching } from '../queries.js';

const r = Router();

function visibleEpisode(req) {
  const e = get('SELECT * FROM episodes WHERE id=?', +req.params.id);
  const s = e && seriesById(e.series_id);
  if (!e || !s || !canSee(s, req.user) || (e.status !== 'published' && req.user?.id !== s.user_id)) throw new HttpError(404, 'Episodio no encontrado.');
  return { e, s };
}

// ---------- vistas (una por usuario cada 30 min; anónimos por IP en memoria) ----------
const anonViews = new Map();
r.post('/episodes/:id/view', wrap((req, res) => {
  const { e, s } = visibleEpisode(req);
  if (e.status !== 'published') return res.json({ counted: false });
  const t = now();
  let ok = true;
  if (req.user) {
    ok = !get('SELECT 1 FROM episode_views WHERE episode_id=? AND user_id=? AND at>?', e.id, req.user.id, t - 30 * 60e3);
  } else {
    const k = `${req.ip}:${e.id}`;
    ok = !(anonViews.get(k) > t - 30 * 60e3);
    if (ok) anonViews.set(k, t);
    if (anonViews.size > 5000) anonViews.clear();
  }
  if (ok && !(req.user && req.user.id === s.user_id)) {
    run('UPDATE episodes SET views=views+1 WHERE id=?', e.id);
    run('INSERT INTO episode_views(episode_id,user_id,at) VALUES(?,?,?)', e.id, req.user?.id ?? null, t);
  }
  res.json({ counted: ok });
}));

r.post('/episodes/:id/like', requireUser, wrap((req, res) => {
  const { e, s } = visibleEpisode(req);
  const had = get('SELECT 1 FROM likes WHERE user_id=? AND episode_id=?', req.user.id, e.id);
  if (had) run('DELETE FROM likes WHERE user_id=? AND episode_id=?', req.user.id, e.id);
  else {
    run('INSERT INTO likes(user_id,episode_id,at) VALUES(?,?,?)', req.user.id, e.id, now());
    if (s.user_id !== req.user.id) notify(s.user_id, 'like', `A ${req.user.display_name} le gustó "${e.title}"`, `#/e/${e.id}`);
  }
  res.json({ liked: !had, likes: get('SELECT COUNT(*) n FROM likes WHERE episode_id=?', e.id).n });
}));

// ---------- comentarios ----------
r.get('/episodes/:id/comments', wrap((req, res) => {
  const { e } = visibleEpisode(req);
  const rows = all(`SELECT c.id, c.text, c.created_at, u.username, u.display_name, u.avatar, u.avatar_fruit, u.accent, c.user_id
    FROM comments c JOIN users u ON u.id=c.user_id WHERE c.episode_id=? AND c.hidden=0 AND u.banned=0 ORDER BY c.created_at DESC LIMIT 100`, e.id);
  res.json({ comments: rows.map((c) => ({ ...c, mine: req.user?.id === c.user_id })) });
}));

r.post('/episodes/:id/comments', requireUser, rateLimit('cmt', 30, 600e3), wrap((req, res) => {
  const { e, s } = visibleEpisode(req);
  const text = cleanText(req.body.text, 400);
  if (!text) throw bad('Escribe un comentario.');
  assertClean(text, 'Tu comentario');
  const info = run('INSERT INTO comments(episode_id,user_id,text,created_at) VALUES(?,?,?,?)', e.id, req.user.id, text, now());
  if (s.user_id !== req.user.id) notify(s.user_id, 'comment', `${req.user.display_name} comentó en "${e.title}": ${text.slice(0, 60)}`, `#/e/${e.id}`);
  res.status(201).json({ id: info.lastInsertRowid });
}));

r.delete('/comments/:id', requireUser, wrap((req, res) => {
  const c = get('SELECT c.*, s.user_id AS owner FROM comments c JOIN episodes e ON e.id=c.episode_id JOIN series s ON s.id=e.series_id WHERE c.id=?', +req.params.id);
  if (!c) throw new HttpError(404, 'Comentario no encontrado.');
  if (![c.user_id, c.owner].includes(req.user.id) && req.user.role !== 'admin') throw new HttpError(403, 'No puedes borrar este comentario.');
  run('DELETE FROM comments WHERE id=?', c.id);
  res.json({ ok: true });
}));

// ---------- seguir / favoritos ----------
r.post('/series/:id/follow', requireUser, wrap((req, res) => {
  const s = seriesById(+req.params.id);
  if (!s || !canSee(s, req.user)) throw new HttpError(404, 'Serie no encontrada.');
  const had = get('SELECT 1 FROM series_follows WHERE user_id=? AND series_id=?', req.user.id, s.id);
  if (had) run('DELETE FROM series_follows WHERE user_id=? AND series_id=?', req.user.id, s.id);
  else {
    run('INSERT INTO series_follows(user_id,series_id,at) VALUES(?,?,?)', req.user.id, s.id, now());
    if (s.user_id !== req.user.id) notify(s.user_id, 'follow', `${req.user.display_name} sigue tu serie "${s.title}"`, `#/s/${s.id}`);
  }
  res.json({ following: !had, followers: get('SELECT COUNT(*) n FROM series_follows WHERE series_id=?', s.id).n });
}));

r.post('/series/:id/favorite', requireUser, wrap((req, res) => {
  const s = seriesById(+req.params.id);
  if (!s || !canSee(s, req.user)) throw new HttpError(404, 'Serie no encontrada.');
  const had = get('SELECT 1 FROM favorites WHERE user_id=? AND series_id=?', req.user.id, s.id);
  if (had) run('DELETE FROM favorites WHERE user_id=? AND series_id=?', req.user.id, s.id);
  else run('INSERT INTO favorites(user_id,series_id,at) VALUES(?,?,?)', req.user.id, s.id, now());
  res.json({ favorite: !had });
}));

r.get('/me/favorites', requireUser, (req, res) => {
  res.json({ series: cards(`${SERIES_SELECT} JOIN favorites f ON f.series_id=s.id WHERE f.user_id=? AND ${VISIBLE} ORDER BY f.at DESC`, req.user.id) });
});

r.get('/me/following', requireUser, (req, res) => {
  const series = cards(`${SERIES_SELECT} JOIN series_follows f ON f.series_id=s.id WHERE f.user_id=? AND ${VISIBLE} ORDER BY last_ep_at DESC`, req.user.id);
  const feed = all(`SELECT e.id, e.title, e.season, e.number, e.published_at, s.id series_id, s.title series_title, s.cover_fruit, s.cover_color, s.cover_img
    FROM episodes e JOIN series s ON s.id=e.series_id JOIN users u ON u.id=s.user_id
    WHERE e.status='published' AND e.hidden=0 AND ${VISIBLE} AND (s.id IN (SELECT series_id FROM series_follows WHERE user_id=?) OR s.user_id IN (SELECT followed_id FROM user_follows WHERE follower_id=?))
    ORDER BY e.published_at DESC LIMIT 30`, req.user.id, req.user.id);
  res.json({ series, feed });
});

// ---------- historial ----------
r.get('/me/history', requireUser, (req, res) => {
  const rows = all(`SELECT h.episode_id, h.series_id, h.scene, h.completed, h.updated_at, e.title ep_title, e.season, e.number,
      s.title, s.cover_fruit, s.cover_color, s.cover_img
    FROM history h JOIN episodes e ON e.id=h.episode_id JOIN series s ON s.id=h.series_id
    WHERE h.user_id=? AND e.status='published' AND s.status='published' ORDER BY h.updated_at DESC LIMIT 100`, req.user.id);
  res.json({ history: rows });
});
r.get('/me/continue', requireUser, (req, res) => res.json({ items: continueWatching(req.user) }));

r.post('/history', requireUser, wrap((req, res) => {
  const { e } = visibleEpisode({ ...req, params: { id: req.body.episode_id } });
  if (e.status !== 'published') return res.json({ ok: true });
  const scene = Math.max(0, parseInt(req.body.scene, 10) || 0);
  const done = req.body.completed ? 1 : 0;
  run(`INSERT INTO history(user_id,episode_id,series_id,scene,completed,updated_at) VALUES(?,?,?,?,?,?)
       ON CONFLICT(user_id,episode_id) DO UPDATE SET scene=excluded.scene, completed=MAX(history.completed, excluded.completed), updated_at=excluded.updated_at`,
    req.user.id, e.id, e.series_id, scene, done, now());
  res.json({ ok: true });
}));

r.delete('/me/history', requireUser, (req, res) => {
  run('DELETE FROM history WHERE user_id=?', req.user.id);
  res.json({ ok: true });
});

// ---------- listas personalizadas ----------
function ownList(req) {
  const l = get('SELECT * FROM lists WHERE id=?', +req.params.id);
  if (!l || l.user_id !== req.user.id) throw new HttpError(404, 'Lista no encontrada.');
  return l;
}
r.get('/lists', requireUser, (req, res) => {
  const lists = all(`SELECT l.id, l.name, (SELECT COUNT(*) FROM list_items i WHERE i.list_id=l.id) n FROM lists l WHERE l.user_id=? ORDER BY l.created_at DESC`, req.user.id);
  res.json({ lists });
});
r.post('/lists', requireUser, wrap((req, res) => {
  const name = cleanText(req.body.name, 40);
  if (!name) throw bad('Ponle un nombre a la lista.');
  assertClean(name, 'El nombre');
  if (get('SELECT COUNT(*) n FROM lists WHERE user_id=?', req.user.id).n >= 30) throw bad('Máximo 30 listas.');
  const info = run('INSERT INTO lists(user_id,name,created_at) VALUES(?,?,?)', req.user.id, name, now());
  res.status(201).json({ id: info.lastInsertRowid });
}));
r.get('/lists/:id', requireUser, (req, res) => {
  const l = ownList(req);
  res.json({ list: l, series: cards(`${SERIES_SELECT} JOIN list_items i ON i.series_id=s.id WHERE i.list_id=? AND ${VISIBLE} ORDER BY i.at DESC`, l.id) });
});
r.post('/lists/:id/items', requireUser, wrap((req, res) => {
  const l = ownList(req);
  const s = seriesById(+req.body.series_id);
  if (!s || !canSee(s, req.user)) throw new HttpError(404, 'Serie no encontrada.');
  run('INSERT OR IGNORE INTO list_items(list_id,series_id,at) VALUES(?,?,?)', l.id, s.id, now());
  res.status(201).json({ ok: true });
}));
r.delete('/lists/:id/items/:sid', requireUser, (req, res) => {
  const l = ownList(req);
  run('DELETE FROM list_items WHERE list_id=? AND series_id=?', l.id, +req.params.sid);
  res.json({ ok: true });
});
r.delete('/lists/:id', requireUser, (req, res) => {
  const l = ownList(req);
  run('DELETE FROM lists WHERE id=?', l.id);
  res.json({ ok: true });
});

// ---------- notificaciones ----------
r.get('/notifications', requireUser, (req, res) => {
  res.json({ notifications: all('SELECT id,type,text,link,read,created_at FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 60', req.user.id) });
});
r.post('/notifications/read', requireUser, (req, res) => {
  run('UPDATE notifications SET read=1 WHERE user_id=?', req.user.id);
  res.json({ ok: true });
});

// ---------- denuncias ----------
const TARGETS = { series: 'series', episode: 'episodes', comment: 'comments', user: 'users' };
r.post('/reports', requireUser, rateLimit('rep', 20, 3600e3), wrap((req, res) => {
  const type = req.body.target_type;
  const table = TARGETS[type];
  if (!table) throw bad('Tipo de denuncia no válido.');
  const id = +req.body.target_id;
  if (!get(`SELECT 1 FROM ${table} WHERE id=?`, id)) throw new HttpError(404, 'No se encontró lo que quieres denunciar.');
  const reason = cleanText(req.body.reason, 40);
  if (!reason) throw bad('Elige un motivo.');
  try {
    run('INSERT INTO reports(reporter_id,target_type,target_id,reason,detail,created_at) VALUES(?,?,?,?,?,?)', req.user.id, type, id, reason, cleanText(req.body.detail, 400), now());
  } catch {
    throw new HttpError(409, 'Ya denunciaste esto. Lo revisaremos.');
  }
  // Ocultado preventivo con 3 denunciantes distintos; un administrador lo revisa.
  const n = get("SELECT COUNT(DISTINCT reporter_id) n FROM reports WHERE target_type=? AND target_id=? AND status='open'", type, id).n;
  if (n >= 3 && table !== 'users') run(`UPDATE ${table} SET hidden=1 WHERE id=?`, id);
  res.status(201).json({ ok: true });
}));

export default r;
