import { api, session, loadMe, loadMeta, hasToken } from './api.js';
import { h, $, toast, empty, spinner } from './ui.js';
import { applyTheme } from './app-theme.js';
import { openPlayer, closePlayer } from './player.js';
import * as S from './screens.js';
import * as ST from './studio.js';

const view = $('#view');
const tabs = $('#tabs');

const TABS = [
  ['#/', '🏠', 'Inicio', (p) => p === '' || p === '/' || p.startsWith('/cat') || p.startsWith('/s/') || p.startsWith('/search')],
  ['#/watch', '▶️', 'Ver', (p) => p.startsWith('/watch')],
  ['#/create', '✨', 'Crear', (p) => p.startsWith('/create') || p.startsWith('/studio')],
  ['#/notifications', '🔔', 'Avisos', (p) => p.startsWith('/notifications')],
  ['#/me', '👤', 'Perfil', (p) => p.startsWith('/me') || p.startsWith('/u/') || p.startsWith('/settings') || p.startsWith('/library') || p.startsWith('/auth')],
];

function drawTabs(path) {
  tabs.replaceChildren(...TABS.map(([href, ic, label, match]) => {
    const on = match(path);
    const a = h('a.tab' + (on ? '.on' : ''), { href, 'aria-current': on ? 'page' : null }, h('span.tab-ic', {}, ic), h('small', {}, label));
    if (href === '#/notifications' && session.user?.unread) a.append(h('i.dot', {}, session.user.unread > 9 ? '9+' : session.user.unread));
    return a;
  }));
}
document.addEventListener('fn:badge', () => drawTabs(currentPath()));

const currentPath = () => (location.hash.slice(1).split('?')[0] || '/');

async function route() {
  const raw = location.hash.slice(1) || '/';
  const [path, qs] = raw.split('?');
  const params = new URLSearchParams(qs || '');
  const seg = path.split('/').filter(Boolean);
  view._cleanup?.(); view._cleanup = null;
  const onPlayer = seg[0] === 'e' || seg[0] === 'watch';
  if (!onPlayer) closePlayer();
  drawTabs(path);
  tabs.hidden = onPlayer;
  $('#app').classList.toggle('with-player', onPlayer);
  window.scrollTo(0, 0);

  try {
    switch (seg[0]) {
      case undefined: return await S.home(view);
      case 'auth': return S.auth(view);
      case 'search': return S.search(view, params);
      case 'cat': return await S.category(view, seg[1] || 'all');
      case 's': return await S.seriesPage(view, seg[1]);
      case 'u': return seg[2] ? await S.userList(view, seg[1], seg[2]) : await S.profile(view, seg[1]);
      case 'me': if (!session.user) return S.auth(view); return await S.profile(view, session.user.username);
      case 'notifications': return await S.notifications(view);
      case 'library': return await S.library(view);
      case 'list': return await S.listPage(view, seg[1]);
      case 'settings': return await S.settings(view);
      case 'premium': return await S.premium(view);
      case 'admin': return await S.admin(view);
      case 'create': return await ST.hub(view);
      case 'studio':
        if (seg[1] === 'ai') return await ST.aiWizard(view);
        if (seg[1] === 'series') return await ST.seriesEditor(view, seg[2]);
        if (seg[1] === 'episode') return await ST.episodeEditor(view, seg[2]);
        return await ST.hub(view);
      case 'e': {
        view.replaceChildren();
        return await openPlayer({ episodeId: +seg[1] });
      }
      case 'watch': {
        view.replaceChildren();
        const mode = seg[1] === 'following' ? 'following' : 'foryou';
        const f = await api(`/feed?mode=${mode}`);
        if (!f.ids.length) { closePlayer(); onPlayerEmpty(mode); return; }
        return await openPlayer({ episodeId: f.ids[0], queue: f.ids });
      }
      default: view.replaceChildren(empty('🤔', 'Página no encontrada', '', h('a.btn', { href: '#/' }, 'Ir al inicio')));
    }
  } catch (e) {
    view.replaceChildren(empty('😕', 'Algo salió mal', e.message, h('button.btn', { onclick: route }, 'Reintentar')));
  }
}

function onPlayerEmpty(mode) {
  tabs.hidden = false;
  $('#app').classList.remove('with-player');
  view.replaceChildren(empty('🍃', mode === 'following' ? 'No sigues ninguna serie aún' : 'Todavía no hay episodios', mode === 'following' ? 'Sigue series o creadores y verás aquí sus episodios.' : 'Cuando haya historias publicadas aparecerán aquí.', h('a.btn', { href: '#/' }, 'Explorar')));
}

window.addEventListener('hashchange', route);

async function boot() {
  applyTheme();
  try {
    await Promise.all([loadMeta(), loadMe()]);
  } catch (e) {
    view.replaceChildren(empty('📡', 'No se pudo conectar', e.message, h('button.btn', { onclick: () => location.reload() }, 'Reintentar')));
    return;
  }
  applyTheme();
  await route();
  if ('serviceWorker' in navigator && !window.Capacitor && location.protocol.startsWith('http')) navigator.serviceWorker.register('/sw.js').catch(() => {});
}
boot();
