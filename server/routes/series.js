import { Router } from 'express';
import { get, all, run, tx, now } from '../db.js';
import { requireUser, wrap, assertClean, notify } from '../security.js';
import {
  HttpError, bad, cleanText, cleanColor, cleanImage, cleanCharacter, sanitizeScenes, sceneTexts,
  CATEGORY_KEYS, FRUIT_KEYS, PLANS,
} from '../content.js';
import { seriesById, canSee, SERIES_SELECT, cards } from '../queries.js';

const r = Router();

export const charsOf = (seriesId) => all('SELECT * FROM characters WHERE series_id=? ORDER BY id', seriesId);
const parseScenes = (e) => { try { return JSON.parse(e.scenes || '[]'); } catch { return []; } };

function ownSeries(req) {
  const s = seriesById(+req.params.id);
  if (!s || s.status === 'removed') throw new HttpError(404, 'Serie no encontrada.');
  if (s.user_id !== req.user.id && req.user.role !== 'admin') throw new HttpError(403, 'Esta serie no es tuya.');
  return s;
}
function ownEpisode(req) {
  const e = get('SELECT * FROM episodes WHERE id=?', +req.params.id);
  if (!e) throw new HttpError(404, 'Episodio no encontrado.');
  const s = seriesById(e.series_id);
  if (!s || s.status === 'removed') throw new HttpError(404, 'Serie no encontrada.');
  if (s.user_id !== req.user.id && req.user.role !== 'admin') throw new HttpError(403, 'Este episodio no es tuyo.');
  return { e, s };
}

function seriesFields(b, user, existing) {
  const f = {};
  if (b.title !== undefined) { f.title = cleanText(b.title, 80); if (!f.title) throw bad('La serie necesita un título.'); }
  if (b.description !== undefined) f.description = cleanText(b.description, 600);
  if (b.category !== undefined) { if (!CATEGORY_KEYS.includes(b.category)) throw bad('Categoría no válida.'); f.category = b.category; }
  if (b.tags !== undefined) f.tags = JSON.stringify((Array.isArray(b.tags) ? b.tags : []).map((t) => cleanText(t, 20).toLowerCase()).filter(Boolean).slice(0, 8));
  if (b.cover_fruit !== undefined && FRUIT_KEYS.includes(b.cover_fruit)) f.cover_fruit = b.cover_fruit;
  if (b.cover_color !== undefined) f.cover_color = cleanColor(b.cover_color, '#ff3d81');
  if (b.cover_img !== undefined) f.cover_img = cleanImage(b.cover_img, 300000);
  if (b.visibility !== undefined) { if (!['public', 'unlisted', 'private'].includes(b.visibility)) throw bad('Privacidad no válida.'); f.visibility = b.visibility; }
  if (b.premium_only !== undefined) {
    const want = b.premium_only ? 1 : 0;
    if (want && !(PLANS[user.plan] || PLANS.free).exclusive && !(existing && existing.premium_only)) {
      throw new HttpError(402, 'El contenido exclusivo es una función Premium para creadores.', { upgrade: true });
    }
    f.premium_only = want;
  }
  const texts = [f.title, f.description, ...(f.tags ? JSON.parse(f.tags) : [])].filter(Boolean);
  if (texts.length) assertClean(texts, 'El título o la descripción');
  return f;
}

function saveCharacters(seriesId, list, { renameScenes = true } = {}) {
  const cleaned = (list || []).slice(0, 10).map(cleanCharacter);
  const names = new Set();
  for (const c of cleaned) {
    const k = c.name.toLowerCase();
    if (names.has(k)) throw bad(`El personaje "${c.name}" está repetido.`);
    names.add(k);
  }
  assertClean(cleaned.flatMap((c) => [c.name, c.personality]), 'Un personaje');
  const existing = charsOf(seriesId);
  const keepIds = new Set(cleaned.filter((c) => c.id).map((c) => c.id));
  const rename = new Map();
  for (const c of cleaned) {
    const old = c.id && existing.find((x) => x.id === c.id);
    if (old) {
      if (old.name !== c.name) rename.set(old.name, c.name);
      run('UPDATE characters SET name=?,fruit=?,color=?,accessory=?,personality=?,pitch=?,rate=?,voice=? WHERE id=?', c.name, c.fruit, c.color, c.accessory, c.personality, c.pitch, c.rate, c.voice, old.id);
    } else {
      run('INSERT INTO characters(series_id,name,fruit,color,accessory,personality,pitch,rate,voice) VALUES(?,?,?,?,?,?,?,?,?)', seriesId, c.name, c.fruit, c.color, c.accessory, c.personality, c.pitch, c.rate, c.voice);
    }
  }
  const removed = existing.filter((x) => !keepIds.has(x.id));
  for (const x of removed) run('DELETE FROM characters WHERE id=?', x.id);
  // Mantener escenas coherentes: renombres y personajes eliminados (pasan a narrador).
  if (renameScenes && (rename.size || removed.length)) {
    const gone = new Set(removed.map((x) => x.name));
    for (const e of all('SELECT id, scenes FROM episodes WHERE series_id=?', seriesId)) {
      let sc; try { sc = JSON.parse(e.scenes); } catch { continue; }
      for (const s of sc) {
        s.cast = (s.cast || []).map((n) => rename.get(n) || n).filter((n) => !gone.has(n));
        for (const l of s.lines || []) { if (rename.has(l.who)) l.who = rename.get(l.who); else if (gone.has(l.who)) l.who = null; }
      }
      run('UPDATE episodes SET scenes=? WHERE id=?', JSON.stringify(sc), e.id);
    }
  }
  return charsOf(seriesId);
}

function nextNumber(seriesId, season) {
  return (get('SELECT COALESCE(MAX(number),0) n FROM episodes WHERE series_id=? AND season=?', seriesId, season).n || 0) + 1;
}

export function createSeries(user, b, { ai = false } = {}) {
  const count = get("SELECT COUNT(*) n FROM series WHERE user_id=? AND status<>'removed'", user.id).n;
  const limit = (PLANS[user.plan] || PLANS.free).max_series;
  if (count >= limit) throw new HttpError(402, `Alcanzaste el límite de ${limit} series de tu plan.`, { upgrade: true });
  const f = seriesFields({ category: 'romance', ...b }, user);
  if (!f.title) throw bad('La serie necesita un título.');
  const t = now();
  return tx(() => {
    const info = run(`INSERT INTO series(user_id,title,description,category,tags,cover_fruit,cover_color,cover_img,visibility,premium_only,ai_generated,created_at,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`, user.id, f.title, f.description ?? '', f.category, f.tags ?? '[]', f.cover_fruit ?? 'fresa',
      f.cover_color ?? '#ff3d81', f.cover_img ?? '', f.visibility ?? 'public', f.premium_only ?? 0, ai ? 1 : 0, t, t);
    const id = info.lastInsertRowid;
    if (b.characters?.length) saveCharacters(id, b.characters, { renameScenes: false });
    return id;
  });
}

export function createEpisode(series, b) {
  const season = Math.max(1, Math.min(50, parseInt(b.season, 10) || 1));
  const names = new Set(charsOf(series.id).map((c) => c.name));
  const scenes = sanitizeScenes(b.scenes || [], names);
  const title = cleanText(b.title, 80) || `Episodio ${nextNumber(series.id, season)}`;
  const synopsis = cleanText(b.synopsis, 400);
  assertClean([title, synopsis, ...sceneTexts(scenes)], 'El episodio');
  const info = run('INSERT INTO episodes(series_id,season,number,title,synopsis,scenes,created_at) VALUES(?,?,?,?,?,?,?)',
    series.id, season, nextNumber(series.id, season), title, synopsis, JSON.stringify(scenes), now());
  run('UPDATE series SET updated_at=? WHERE id=?', now(), series.id);
  return +info.lastInsertRowid;
}

export function publishEpisode(series, ep, user) {
  const scenes = parseScenes(ep);
  if (!scenes.length) throw bad('Agrega al menos una escena antes de publicar.');
  if (scenes.some((s) => !s.lines.length && !s.narration)) throw bad('Hay escenas vacías: agrega diálogo o narración.');
  assertClean([series.title, series.description, ep.title, ep.synopsis, ...sceneTexts(scenes)], 'La historia');
  if (ep.status === 'published') return;
  const t = now();
  tx(() => {
    run("UPDATE episodes SET status='published', published_at=? WHERE id=?", t, ep.id);
    if (series.status !== 'published') run("UPDATE series SET status='published', published_at=?, updated_at=? WHERE id=?", t, t, series.id);
    else run('UPDATE series SET updated_at=? WHERE id=?', t, series.id);
  });
  if (series.visibility === 'public') {
    const targets = new Set([
      ...all('SELECT user_id id FROM series_follows WHERE series_id=?', series.id).map((x) => x.id),
      ...all('SELECT follower_id id FROM user_follows WHERE followed_id=?', series.user_id).map((x) => x.id),
    ]);
    targets.delete(user.id);
    for (const uid of targets) notify(uid, 'episode', `Nuevo episodio de "${series.title}": ${ep.title}`, `#/e/${ep.id}`);
  }
}

// ---------- series ----------
r.get('/series/mine', requireUser, (req, res) => {
  res.json({ series: cards(`${SERIES_SELECT} WHERE s.user_id=? AND s.status<>'removed' ORDER BY s.updated_at DESC`, req.user.id) });
});

r.post('/series', requireUser, wrap((req, res) => {
  const id = createSeries(req.user, req.body || {});
  res.status(201).json({ id });
}));

r.get('/series/:id', wrap((req, res) => {
  const s = seriesById(+req.params.id);
  if (!s || !canSee(s, req.user)) throw new HttpError(404, 'Serie no encontrada.');
  const own = !!req.user && (req.user.id === s.user_id || req.user.role === 'admin');
  const eps = all(`SELECT e.id, e.season, e.number, e.title, e.synopsis, e.status, e.views, e.published_at,
      (SELECT COUNT(*) FROM likes l WHERE l.episode_id=e.id) likes
    FROM episodes e WHERE e.series_id=? ${own ? '' : "AND e.status='published' AND e.hidden=0"} ORDER BY e.season, e.number`, s.id);
  const u = req.user;
  res.json({
    series: s,
    characters: charsOf(s.id),
    episodes: eps,
    own,
    following: !!(u && get('SELECT 1 FROM series_follows WHERE user_id=? AND series_id=?', u.id, s.id)),
    favorite: !!(u && get('SELECT 1 FROM favorites WHERE user_id=? AND series_id=?', u.id, s.id)),
    creator_followed: !!(u && get('SELECT 1 FROM user_follows WHERE follower_id=? AND followed_id=?', u.id, s.user_id)),
  });
}));

r.patch('/series/:id', requireUser, wrap((req, res) => {
  const s = ownSeries(req);
  const f = seriesFields(req.body || {}, req.user, s);
  const keys = Object.keys(f);
  if (keys.length) run(`UPDATE series SET ${keys.map((k) => `${k}=?`).join(',')}, updated_at=? WHERE id=?`, ...keys.map((k) => f[k]), now(), s.id);
  if (req.body.characters) saveCharacters(s.id, req.body.characters);
  res.json({ ok: true, characters: charsOf(s.id) });
}));

r.put('/series/:id/characters', requireUser, wrap((req, res) => {
  const s = ownSeries(req);
  const list = saveCharacters(s.id, req.body.characters || []);
  run('UPDATE series SET updated_at=? WHERE id=?', now(), s.id);
  res.json({ characters: list });
}));

r.delete('/series/:id', requireUser, wrap((req, res) => {
  const s = ownSeries(req);
  run('DELETE FROM series WHERE id=?', s.id);
  res.json({ ok: true });
}));

// ---------- episodios ----------
r.post('/series/:id/episodes', requireUser, wrap((req, res) => {
  const s = ownSeries(req);
  const id = createEpisode(s, req.body || {});
  if (req.body.publish) publishEpisode(s, get('SELECT * FROM episodes WHERE id=?', id), req.user);
  res.status(201).json({ id });
}));

r.get('/episodes/:id', wrap((req, res) => {
  const e = get('SELECT * FROM episodes WHERE id=?', +req.params.id);
  const s = e && seriesById(e.series_id);
  if (!e || !s || !canSee(s, req.user)) throw new HttpError(404, 'Episodio no encontrado.');
  const own = !!req.user && (req.user.id === s.user_id || req.user.role === 'admin');
  if (!own && (e.status !== 'published' || e.hidden)) throw new HttpError(404, 'Episodio no encontrado.');
  const u = req.user;
  const list = all(`SELECT id, season, number, title FROM episodes WHERE series_id=? ${own ? '' : "AND status='published' AND hidden=0"} ORDER BY season, number`, s.id);
  const idx = list.findIndex((x) => x.id === e.id);
  const first = list.find(() => true);
  const premiumOk = !!u && (u.plan === 'premium' || own);
  const locked = !!s.premium_only && !premiumOk && first && first.id !== e.id;
  const h = u && get('SELECT scene, completed FROM history WHERE user_id=? AND episode_id=?', u.id, e.id);
  res.json({
    episode: { id: e.id, season: e.season, number: e.number, title: e.title, synopsis: e.synopsis, status: e.status, views: e.views, published_at: e.published_at, scenes: locked ? [] : parseScenes(e) },
    series: s,
    characters: charsOf(s.id),
    prev: list[idx - 1] || null,
    next: list[idx + 1] || null,
    index: idx, total: list.length,
    locked: !!locked,
    state: {
      liked: !!(u && get('SELECT 1 FROM likes WHERE user_id=? AND episode_id=?', u.id, e.id)),
      likes: get('SELECT COUNT(*) n FROM likes WHERE episode_id=?', e.id).n,
      comments: get('SELECT COUNT(*) n FROM comments WHERE episode_id=? AND hidden=0', e.id).n,
      following: !!(u && get('SELECT 1 FROM series_follows WHERE user_id=? AND series_id=?', u.id, s.id)),
      favorite: !!(u && get('SELECT 1 FROM favorites WHERE user_id=? AND series_id=?', u.id, s.id)),
      resume_scene: h && !h.completed ? h.scene : 0,
    },
    own,
  });
}));

r.patch('/episodes/:id', requireUser, wrap((req, res) => {
  const { e, s } = ownEpisode(req);
  const b = req.body || {};
  const f = {};
  if (b.title !== undefined) { f.title = cleanText(b.title, 80); if (!f.title) throw bad('El episodio necesita un título.'); }
  if (b.synopsis !== undefined) f.synopsis = cleanText(b.synopsis, 400);
  if (b.season !== undefined) f.season = Math.max(1, Math.min(50, parseInt(b.season, 10) || 1));
  if (b.scenes !== undefined) {
    const sc = sanitizeScenes(b.scenes, new Set(charsOf(s.id).map((c) => c.name)));
    f.scenes = JSON.stringify(sc);
  }
  assertClean([f.title, f.synopsis, ...(f.scenes ? sceneTexts(JSON.parse(f.scenes)) : [])].filter(Boolean), 'El episodio');
  if (f.season && f.season !== e.season) f.number = nextNumber(s.id, f.season);
  if (e.status === 'published' && f.scenes && !JSON.parse(f.scenes).length) throw bad('Un episodio publicado necesita al menos una escena.');
  const keys = Object.keys(f);
  if (keys.length) run(`UPDATE episodes SET ${keys.map((k) => `${k}=?`).join(',')} WHERE id=?`, ...keys.map((k) => f[k]), e.id);
  run('UPDATE series SET updated_at=? WHERE id=?', now(), s.id);
  res.json({ ok: true });
}));

r.post('/episodes/:id/publish', requireUser, wrap((req, res) => {
  const { e, s } = ownEpisode(req);
  publishEpisode(s, e, req.user);
  res.json({ ok: true });
}));

r.post('/episodes/:id/unpublish', requireUser, wrap((req, res) => {
  const { e } = ownEpisode(req);
  run("UPDATE episodes SET status='draft' WHERE id=?", e.id);
  res.json({ ok: true });
}));

r.delete('/episodes/:id', requireUser, wrap((req, res) => {
  const { e } = ownEpisode(req);
  run('DELETE FROM episodes WHERE id=?', e.id);
  res.json({ ok: true });
}));

// Reordenar: body { order: [{id, season}] } en el orden deseado.
r.post('/series/:id/reorder', requireUser, wrap((req, res) => {
  const s = ownSeries(req);
  const order = Array.isArray(req.body.order) ? req.body.order : [];
  const mine = new Set(all('SELECT id FROM episodes WHERE series_id=?', s.id).map((x) => x.id));
  const counters = {};
  tx(() => {
    for (const o of order) {
      if (!mine.has(+o.id)) continue;
      const season = Math.max(1, Math.min(50, parseInt(o.season, 10) || 1));
      counters[season] = (counters[season] || 0) + 1;
      run('UPDATE episodes SET season=?, number=? WHERE id=?', season, counters[season], +o.id);
    }
  });
  res.json({ ok: true });
}));

export default r;
