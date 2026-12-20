import { Router } from 'express';
import { get, all, run, now } from '../db.js';
import { requireUser, requireAdmin, wrap, notify } from '../security.js';
import { HttpError, bad, PLANS } from '../content.js';

const r = Router();

// ---------- facturación (preparada, sin pasarela de pago conectada) ----------
r.get('/billing/plans', (_req, res) => {
  res.json({
    plans: PLANS,
    payments_enabled: false,
    note: 'Los pagos aún no están conectados. La estructura (planes, límites, derechos) ya funciona; falta integrar una pasarela (Stripe, Google Play Billing, App Store).',
  });
});
r.post('/billing/checkout', requireUser, wrap((req, res) => {
  // Solo para desarrollo/pruebas: activar con DEV_FREE_PREMIUM=1. En producción devuelve 501.
  if (process.env.DEV_FREE_PREMIUM !== '1') throw new HttpError(501, 'Los pagos todavía no están disponibles.');
  run("UPDATE users SET plan='premium', plan_until=? WHERE id=?", now() + 30 * 864e5, req.user.id);
  res.json({ ok: true, dev: true });
}));

// ---------- moderación / administración ----------
const TABLES = { series: 'series', episode: 'episodes', comment: 'comments', user: 'users' };

r.get('/admin/stats', requireUser, requireAdmin, (_req, res) => {
  const n = (sql) => get(sql).n;
  res.json({
    users: n('SELECT COUNT(*) n FROM users'), series: n("SELECT COUNT(*) n FROM series WHERE status='published'"),
    episodes: n("SELECT COUNT(*) n FROM episodes WHERE status='published'"), views: n('SELECT COALESCE(SUM(views),0) n FROM episodes'),
    open_reports: n("SELECT COUNT(*) n FROM reports WHERE status='open'"),
  });
});

r.get('/admin/reports', requireUser, requireAdmin, (_req, res) => {
  const rows = all(`SELECT target_type, target_id, COUNT(*) n, MIN(created_at) first_at, GROUP_CONCAT(DISTINCT reason) reasons
    FROM reports WHERE status='open' GROUP BY target_type, target_id ORDER BY n DESC, first_at ASC LIMIT 100`);
  const out = rows.map((x) => {
    let preview = '';
    if (x.target_type === 'series') preview = get('SELECT title t FROM series WHERE id=?', x.target_id)?.t;
    if (x.target_type === 'episode') preview = get('SELECT title t FROM episodes WHERE id=?', x.target_id)?.t;
    if (x.target_type === 'comment') preview = get('SELECT text t FROM comments WHERE id=?', x.target_id)?.t;
    if (x.target_type === 'user') preview = get('SELECT username t FROM users WHERE id=?', x.target_id)?.t;
    return { ...x, preview: preview || '(eliminado)' };
  });
  res.json({ reports: out });
});

// action: dismiss | hide | restore | remove | ban
r.post('/admin/reports/resolve', requireUser, requireAdmin, wrap((req, res) => {
  const { target_type: type, target_id: id, action } = req.body || {};
  const table = TABLES[type];
  if (!table) throw bad('Tipo no válido.');
  if (!['dismiss', 'hide', 'restore', 'remove', 'ban'].includes(action)) throw bad('Acción no válida.');
  const owner = type === 'series' ? get('SELECT user_id u FROM series WHERE id=?', id)?.u
    : type === 'episode' ? get('SELECT s.user_id u FROM episodes e JOIN series s ON s.id=e.series_id WHERE e.id=?', id)?.u
      : type === 'comment' ? get('SELECT user_id u FROM comments WHERE id=?', id)?.u : id;
  if (action === 'dismiss' || action === 'restore') { if (table !== 'users') run(`UPDATE ${table} SET hidden=0 WHERE id=?`, id); }
  if (action === 'hide' && table !== 'users') run(`UPDATE ${table} SET hidden=1 WHERE id=?`, id);
  if (action === 'remove') {
    if (type === 'series') run("UPDATE series SET status='removed', hidden=1 WHERE id=?", id);
    else if (type === 'user') throw bad('Para un usuario usa "ban".');
    else run(`DELETE FROM ${table} WHERE id=?`, id);
  }
  if (action === 'ban' && owner) run('UPDATE users SET banned=1 WHERE id=? AND role<>?', owner, 'admin');
  run("UPDATE reports SET status=? WHERE target_type=? AND target_id=? AND status='open'", action === 'dismiss' || action === 'restore' ? 'dismissed' : 'actioned', type, id);
  if (owner && ['hide', 'remove', 'ban'].includes(action) && action !== 'ban') notify(owner, 'moderation', 'Un contenido tuyo fue retirado por incumplir las normas de la comunidad.', '');
  res.json({ ok: true });
}));

r.post('/admin/users/:id/ban', requireUser, requireAdmin, (req, res) => {
  run('UPDATE users SET banned=? WHERE id=? AND role<>?', req.body.banned ? 1 : 0, +req.params.id, 'admin');
  res.json({ ok: true });
});

export default r;
