import { get, all } from './db.js';

const WEEK = 7 * 864e5;

// Tarjeta de serie con métricas. Solo series visibles (publicadas, públicas, sin ocultar y con episodios).
export const SERIES_SELECT = `
SELECT s.id, s.title, s.description, s.category, s.tags, s.cover_fruit, s.cover_color, s.cover_img,
  s.visibility, s.status, s.hidden, s.premium_only, s.ai_generated, s.created_at, s.published_at, s.user_id,
  u.username, u.display_name, u.avatar, u.avatar_fruit, u.accent, u.banned AS author_banned,
  (SELECT COUNT(*) FROM episodes e WHERE e.series_id=s.id AND e.status='published' AND e.hidden=0) AS eps,
  (SELECT COALESCE(SUM(e.views),0) FROM episodes e WHERE e.series_id=s.id) AS views,
  (SELECT COUNT(*) FROM likes l JOIN episodes e ON e.id=l.episode_id WHERE e.series_id=s.id) AS likes,
  (SELECT COUNT(*) FROM series_follows f WHERE f.series_id=s.id) AS followers,
  (SELECT COALESCE(MAX(e.published_at),0) FROM episodes e WHERE e.series_id=s.id AND e.status='published') AS last_ep_at
FROM series s JOIN users u ON u.id=s.user_id`;

export const VISIBLE = `s.status='published' AND s.visibility='public' AND s.hidden=0 AND u.banned=0 AND
  EXISTS(SELECT 1 FROM episodes e WHERE e.series_id=s.id AND e.status='published' AND e.hidden=0)`;

export function shapeSeries(r) {
  if (!r) return r;
  let tags = [];
  try { tags = JSON.parse(r.tags || '[]'); } catch { /* vacío */ }
  return { ...r, tags, premium_only: !!r.premium_only, ai_generated: !!r.ai_generated };
}
export const cards = (sql, ...p) => all(sql, ...p).map(shapeSeries);

export function seriesById(id) {
  return shapeSeries(get(`${SERIES_SELECT} WHERE s.id=?`, id));
}
export function canSee(series, user) {
  if (!series || series.status === 'removed') return false;
  if (user && (user.id === series.user_id || user.role === 'admin')) return true;
  if (series.status !== 'published' || series.hidden || series.author_banned) return false;
  return series.visibility !== 'private';
}

export const popularScore = (r) => r.views + r.likes * 5 + r.followers * 10;

export function popularSeries(limit = 12) {
  return cards(`${SERIES_SELECT} WHERE ${VISIBLE}
    ORDER BY (views + likes*5 + followers*10) DESC, s.published_at DESC LIMIT ?`, limit);
}
export function newestSeries(limit = 12) {
  return cards(`${SERIES_SELECT} WHERE ${VISIBLE} ORDER BY last_ep_at DESC LIMIT ?`, limit);
}
export function mostViewed(limit = 12) {
  return cards(`${SERIES_SELECT} WHERE ${VISIBLE} ORDER BY views DESC, s.published_at DESC LIMIT ?`, limit);
}
export function trending(limit = 12) {
  return cards(`${SERIES_SELECT} WHERE ${VISIBLE}
    ORDER BY (SELECT COUNT(*) FROM episode_views v JOIN episodes e ON e.id=v.episode_id WHERE e.series_id=s.id AND v.at>?) DESC,
    s.published_at DESC LIMIT ?`, Date.now() - WEEK, limit);
}

// Recomendaciones: afinidad por categorías vistas/favoritas/seguidas + creadores seguidos + popularidad.
export function recommended(user, limit = 12) {
  if (!user) return popularSeries(limit);
  const catW = {};
  for (const r of all(`SELECT s.category c, COUNT(*) n FROM history h JOIN series s ON s.id=h.series_id WHERE h.user_id=? GROUP BY c`, user.id)) catW[r.c] = (catW[r.c] || 0) + r.n;
  for (const r of all(`SELECT s.category c, COUNT(*) n FROM favorites f JOIN series s ON s.id=f.series_id WHERE f.user_id=? GROUP BY c`, user.id)) catW[r.c] = (catW[r.c] || 0) + r.n * 3;
  for (const r of all(`SELECT s.category c, COUNT(*) n FROM series_follows f JOIN series s ON s.id=f.series_id WHERE f.user_id=? GROUP BY c`, user.id)) catW[r.c] = (catW[r.c] || 0) + r.n * 3;
  for (const r of all(`SELECT s.category c, COUNT(*) n FROM likes l JOIN episodes e ON e.id=l.episode_id JOIN series s ON s.id=e.series_id WHERE l.user_id=? GROUP BY c`, user.id)) catW[r.c] = (catW[r.c] || 0) + r.n * 2;
  const followedCreators = new Set(all('SELECT followed_id id FROM user_follows WHERE follower_id=?', user.id).map((r) => r.id));
  const seen = new Set(all('SELECT DISTINCT series_id id FROM history WHERE user_id=? AND completed=1', user.id).map((r) => r.id));
  const pool = cards(`${SERIES_SELECT} WHERE ${VISIBLE} AND s.user_id<>? ORDER BY s.published_at DESC LIMIT 200`, user.id);
  const maxPop = Math.max(1, ...pool.map(popularScore));
  const scored = pool.map((s) => ({
    s,
    score: (catW[s.category] || 0) * 3 + (followedCreators.has(s.user_id) ? 4 : 0) + (popularScore(s) / maxPop) * 3 - (seen.has(s.id) ? 5 : 0),
  }));
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((x) => x.s);
}

export function continueWatching(user, limit = 12) {
  if (!user) return [];
  const rows = all(`SELECT h.episode_id, h.series_id, h.scene, h.completed, h.updated_at, e.season, e.number, e.title AS ep_title,
      s.title, s.cover_fruit, s.cover_color, s.cover_img, s.category
    FROM history h JOIN episodes e ON e.id=h.episode_id JOIN series s ON s.id=h.series_id
    WHERE h.user_id=? AND e.status='published' AND e.hidden=0 AND s.status='published' AND s.hidden=0 AND h.updated_at=
      (SELECT MAX(h2.updated_at) FROM history h2 WHERE h2.user_id=h.user_id AND h2.series_id=h.series_id)
    ORDER BY h.updated_at DESC LIMIT ?`, user.id, limit);
  return rows.map((r) => {
    if (!r.completed) return { ...r, resume_episode_id: r.episode_id, resume_scene: r.scene };
    const nxt = get(`SELECT id FROM episodes WHERE series_id=? AND status='published' AND hidden=0 AND (season>? OR (season=? AND number>?)) ORDER BY season, number LIMIT 1`, r.series_id, r.season, r.season, r.number);
    return nxt ? { ...r, resume_episode_id: nxt.id, resume_scene: 0, next: true } : null;
  }).filter(Boolean);
}

export function latestEpisodes(limit = 12) {
  return all(`SELECT e.id, e.title, e.season, e.number, e.published_at, e.views, s.id AS series_id, s.title AS series_title, s.cover_fruit, s.cover_color, s.cover_img, s.category, u.display_name
    FROM episodes e JOIN series s ON s.id=e.series_id JOIN users u ON u.id=s.user_id
    WHERE e.status='published' AND e.hidden=0 AND ${VISIBLE}
    ORDER BY e.published_at DESC LIMIT ?`, limit);
}
