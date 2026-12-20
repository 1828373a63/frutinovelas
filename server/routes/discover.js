import { Router } from 'express';
import { all, get } from '../db.js';
import { wrap } from '../security.js';
import { CATEGORIES, GENRES, FRUITS, SETTINGS, MUSIC, EMOTIONS, ACCESSORIES, PLANS, ACCENTS, cleanText } from '../content.js';
import {
  cards, SERIES_SELECT, VISIBLE, popularSeries, newestSeries, mostViewed, trending, recommended, continueWatching, latestEpisodes,
} from '../queries.js';

const r = Router();

r.get('/meta', (_req, res) => {
  res.json({ categories: CATEGORIES, genres: GENRES, fruits: FRUITS, settings: SETTINGS, music: MUSIC, emotions: EMOTIONS, accessories: ACCESSORIES, plans: PLANS, accents: ACCENTS });
});

r.get('/home', (req, res) => {
  const counts = Object.fromEntries(all(`SELECT s.category c, COUNT(*) n FROM series s JOIN users u ON u.id=s.user_id WHERE ${VISIBLE} GROUP BY s.category`).map((x) => [x.c, x.n]));
  res.json({
    continue: continueWatching(req.user),
    popular: popularSeries(12),
    latest: latestEpisodes(12),
    newest: newestSeries(12),
    recommended: recommended(req.user, 12),
    most_viewed: mostViewed(12),
    trending: trending(12),
    categories: CATEGORIES.map((c) => ({ ...c, count: counts[c.key] || 0 })),
  });
});

r.get('/series', (req, res) => {
  const cat = String(req.query.category || '');
  const sort = String(req.query.sort || 'popular');
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 24));
  const offset = Math.max(0, parseInt(req.query.offset, 10) || 0);
  const order = { popular: '(views + likes*5 + followers*10) DESC', new: 'last_ep_at DESC', views: 'views DESC' }[sort] || '(views + likes*5 + followers*10) DESC';
  const where = cat ? 'AND s.category=?' : '';
  const rows = cards(`${SERIES_SELECT} WHERE ${VISIBLE} ${where} ORDER BY ${order}, s.published_at DESC LIMIT ? OFFSET ?`, ...(cat ? [cat] : []), limit, offset);
  res.json({ series: rows });
});

// Búsqueda "inteligente": tokens sin acentos, sinónimos y ponderación por campo.
const SYN = {
  amor: ['romance', 'prohibido'], romantica: ['romance'], romantico: ['romance'], miedo: ['terror', 'misterio'], susto: ['terror'], fantasmas: ['terror'],
  risa: ['comedia'], gracioso: ['comedia'], divertida: ['comedia'], dinero: ['millonarias'], ricos: ['millonarias'], herencia: ['millonarias', 'traiciones'],
  colegio: ['escolares'], escuela: ['escolares'], instituto: ['escolares'], mafia: ['mafias'], gangsters: ['mafias'], traicion: ['traiciones'],
  familia: ['traiciones'], detective: ['misterio'], aventura: ['aventuras'], viaje: ['aventuras'],
};
const fold = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
r.get('/search', wrap((req, res) => {
  const q = cleanText(req.query.q, 80);
  if (q.length < 2) return res.json({ series: [], creators: [] });
  const tokens = [...new Set(fold(q).split(/[^a-z0-9ñ]+/).filter((t) => t.length >= 2))].slice(0, 6);
  const catHits = new Set();
  for (const t of tokens) {
    for (const c of CATEGORIES) if (fold(c.name).includes(t) || c.key.startsWith(t)) catHits.add(c.key);
    for (const k of Object.keys(SYN)) if (k.startsWith(t) && t.length >= 3) SYN[k].forEach((c) => catHits.add(c));
  }
  const pool = cards(`${SERIES_SELECT} WHERE ${VISIBLE} ORDER BY s.published_at DESC LIMIT 500`);
  const chars = all('SELECT series_id, name, fruit, personality FROM characters');
  const byS = new Map();
  for (const c of chars) { const a = byS.get(c.series_id) || []; a.push(fold(`${c.name} ${c.fruit} ${c.personality}`)); byS.set(c.series_id, a); }
  const scored = [];
  for (const s of pool) {
    const title = fold(s.title); const desc = fold(s.description); const tags = fold(s.tags.join(' ')); const who = fold(`${s.display_name} ${s.username}`);
    const cs = (byS.get(s.id) || []).join(' ');
    let score = 0;
    for (const t of tokens) {
      if (title.includes(t)) score += 10;
      if (tags.includes(t)) score += 6;
      if (cs.includes(t)) score += 5;
      if (who.includes(t)) score += 4;
      if (desc.includes(t)) score += 2;
    }
    if (catHits.has(s.category)) score += 5;
    if (score > 0) scored.push({ s, score: score + Math.log10(1 + s.views + s.likes) });
  }
  scored.sort((a, b) => b.score - a.score);
  const like = `%${tokens[0] || q}%`;
  const creators = all(`SELECT u.id, u.username, u.display_name, u.avatar, u.avatar_fruit, u.accent,
      (SELECT COUNT(*) FROM user_follows f WHERE f.followed_id=u.id) followers
    FROM users u WHERE u.banned=0 AND u.private_profile=0 AND (u.username LIKE ? OR u.display_name LIKE ?) AND EXISTS(SELECT 1 FROM series s WHERE s.user_id=u.id AND s.status='published')
    ORDER BY followers DESC LIMIT 8`, like, like);
  res.json({ series: scored.slice(0, 40).map((x) => x.s), creators });
}));

r.get('/creators/ranking', (req, res) => {
  const week = req.query.period === 'week' ? Date.now() - 7 * 864e5 : 0;
  const rows = all(`SELECT u.id, u.username, u.display_name, u.avatar, u.avatar_fruit, u.accent, u.plan,
      (SELECT COUNT(*) FROM user_follows f WHERE f.followed_id=u.id) followers,
      (SELECT COUNT(*) FROM series s WHERE s.user_id=u.id AND s.status='published' AND s.hidden=0 AND s.visibility='public') series_count,
      (SELECT COUNT(*) FROM episode_views v JOIN episodes e ON e.id=v.episode_id JOIN series s ON s.id=e.series_id WHERE s.user_id=u.id AND v.at>?) views,
      (SELECT COUNT(*) FROM likes l JOIN episodes e ON e.id=l.episode_id JOIN series s ON s.id=e.series_id WHERE s.user_id=u.id AND l.at>?) likes
    FROM users u WHERE u.banned=0 AND u.private_profile=0 AND EXISTS(SELECT 1 FROM series s WHERE s.user_id=u.id AND s.status='published' AND s.hidden=0 AND s.visibility='public')`, week, week);
  rows.forEach((x) => { x.score = x.views + x.likes * 5 + x.followers * 10; });
  rows.sort((a, b) => b.score - a.score);
  res.json({ creators: rows.slice(0, 30) });
});

r.get('/creators/discover', (req, res) => {
  const me = req.user?.id ?? 0;
  const rows = all(`SELECT u.id, u.username, u.display_name, u.avatar, u.avatar_fruit, u.accent,
      (SELECT COUNT(*) FROM user_follows f WHERE f.followed_id=u.id) followers,
      (SELECT COUNT(*) FROM series s WHERE s.user_id=u.id AND s.status='published' AND s.hidden=0 AND s.visibility='public') series_count,
      (SELECT MAX(s.published_at) FROM series s WHERE s.user_id=u.id AND s.status='published') last_at
    FROM users u WHERE u.banned=0 AND u.private_profile=0 AND u.id<>? AND u.id NOT IN (SELECT followed_id FROM user_follows WHERE follower_id=?)
      AND EXISTS(SELECT 1 FROM series s WHERE s.user_id=u.id AND s.status='published' AND s.hidden=0 AND s.visibility='public')
    ORDER BY last_at DESC LIMIT 20`, me, me);
  res.json({ creators: rows });
});

// Cola vertical de episodios para el reproductor (modo "Para ti" o "Siguiendo").
r.get('/feed', (req, res) => {
  const mode = req.query.mode === 'following' && req.user ? 'following' : 'foryou';
  let ids;
  if (mode === 'following') {
    ids = all(`SELECT e.id FROM episodes e JOIN series s ON s.id=e.series_id JOIN users u ON u.id=s.user_id
      WHERE e.status='published' AND e.hidden=0 AND ${VISIBLE} AND (s.id IN (SELECT series_id FROM series_follows WHERE user_id=?) OR s.user_id IN (SELECT followed_id FROM user_follows WHERE follower_id=?))
      ORDER BY e.published_at DESC LIMIT 40`, req.user.id, req.user.id).map((x) => x.id);
  } else {
    const recs = recommended(req.user, 15).map((s) => s.id);
    const out = [];
    for (const sid of recs) {
      const next = req.user
        ? get(`SELECT e.id FROM episodes e WHERE e.series_id=? AND e.status='published' AND e.hidden=0
            AND e.id NOT IN (SELECT episode_id FROM history WHERE user_id=? AND completed=1) ORDER BY e.season, e.number LIMIT 1`, sid, req.user.id)
        : get(`SELECT e.id FROM episodes e WHERE e.series_id=? AND e.status='published' AND e.hidden=0 ORDER BY e.season, e.number LIMIT 1`, sid);
      if (next) out.push(next.id);
    }
    ids = out;
  }
  res.json({ ids, mode });
});

export default r;
