import { api, session, setToken, loadMe, catName, ApiError } from './api.js';
import { mount, h, $, toast, errToast, sheet, confirmDialog, avatar, cover, seriesCard, rail, empty, spinner, fmt, ago, needLogin } from './ui.js';
import { fruitSVG } from './fruits.js';
import { applyTheme } from './app-theme.js';

const loading = (el) => { el.replaceChildren(h('div.center', {}, spinner())); };
const failed = (el, e, retry) => el.replaceChildren(empty('😕', 'No se pudo cargar', e.message, retry ? h('button.btn', { onclick: retry }, 'Reintentar') : null));
const hero = (title, sub) => h('header.page-head', {}, h('h1', {}, title), sub ? h('p.muted', {}, sub) : null);

// ---------- acceso ----------
export function auth(view) {
  let mode = 'login';
  const draw = () => {
    const f = h('form.stack.auth-form', { novalidate: true, onsubmit: async (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(f));
      try {
        const r = mode === 'login'
          ? await api('/auth/login', { method: 'POST', body: { login: d.login, password: d.password } })
          : await api('/auth/register', { method: 'POST', body: d });
        setToken(r.token); session.user = r.user; applyTheme();
        toast(mode === 'login' ? `¡Hola, ${r.user.display_name}! 🍓` : '¡Cuenta creada! Bienvenido 🎉');
        location.hash = '#/';
      } catch (er) { errToast(er); }
    } },
    mode === 'login' ? [
      h('label', {}, 'Usuario o correo', h('input', { name: 'login', autocomplete: 'username', required: true })),
      h('label', {}, 'Contraseña', h('input', { name: 'password', type: 'password', autocomplete: 'current-password', required: true })),
    ] : [
      h('label', {}, 'Nombre de usuario', h('input', { name: 'username', autocomplete: 'username', minlength: 3, maxlength: 20, required: true, placeholder: 'fresa_fan' })),
      h('label', {}, 'Nombre para mostrar', h('input', { name: 'display_name', maxlength: 40, placeholder: 'Fresa Fan' })),
      h('label', {}, 'Correo', h('input', { name: 'email', type: 'email', autocomplete: 'email', required: true })),
      h('label', {}, 'Contraseña (mín. 8)', h('input', { name: 'password', type: 'password', autocomplete: 'new-password', minlength: 8, required: true })),
      h('p.small.muted', {}, 'Al registrarte aceptas las normas de la comunidad: nada de contenido sexual, violento, de odio ni que infrinja derechos de autor.'),
    ],
    h('button.btn.lg', { type: 'submit' }, mode === 'login' ? 'Entrar' : 'Crear cuenta'));
    mount(view, h('div.auth', {}, h('div.auth-logo', { html: ['fresa', 'banana', 'sandia'].map((f, i) => fruitSVG({ fruit: f, emotion: ['happy', 'love', 'shock'][i] })).join('') }),
      h('h1', {}, 'Frutinovelas'), h('p.muted', {}, 'Mira, crea y comparte las novelas más jugosas.'),
      h('div.seg', {}, h('button', { class: mode === 'login' ? 'on' : '', onclick: () => { mode = 'login'; draw(); } }, 'Entrar'), h('button', { class: mode === 'register' ? 'on' : '', onclick: () => { mode = 'register'; draw(); } }, 'Registrarme')), f,
      h('a.link', { href: '#/' }, 'Seguir como invitado')));
  };
  draw();
}

// ---------- inicio ----------
export async function home(view) {
  loading(view);
  try {
    const d = await api('/home');
    const u = session.user;
    const resume = d.continue.map((c) => h('a.card.wide.resume', { href: `#/e/${c.resume_episode_id}` },
      cover(c), h('div.card-info', {}, h('b.ellipsis', {}, c.title), h('span.small.muted.ellipsis', {}, c.next ? `Siguiente: ${c.ep_title}` : `T${c.season}·E${c.number} — ${c.ep_title}`), h('span.small.link', {}, c.next ? '▶ Siguiente episodio' : `▶ Continuar (escena ${c.resume_scene + 1})`))));
    const latest = d.latest.map((e) => h('a.card.wide', { href: `#/e/${e.id}` }, cover(e), h('span.badge', {}, 'NUEVO'), h('div.card-info', {}, h('b.ellipsis', {}, e.series_title), h('span.small.muted.ellipsis', {}, `T${e.season}·E${e.number} ${e.title}`), h('span.small.muted', {}, ago(e.published_at)))));
    const empty0 = !d.popular.length;
    mount(view, 
      h('div.home-top', {}, h('div', {}, h('small.muted', {}, u ? `Hola, ${u.display_name}` : 'Bienvenido a'), h('h1.brand', {}, 'Frutinovelas')),
        h('a.icon-btn.lg', { href: '#/search', 'aria-label': 'Buscar' }, '🔍')),
      h('div.chips', {}, d.categories.map((c) => h('a.chip', { href: `#/cat/${c.key}` }, `${c.emoji} ${c.name}`))),
      !u ? h('div.promo', {}, h('div', {}, h('b', {}, '¡Crea tu propia frutinovela con IA!'), h('p.small', {}, 'Regístrate gratis, elige tus frutas y deja que la IA escriba el drama.')), h('a.btn', { href: '#/auth' }, 'Empezar')) : null,
      rail('Continuar viendo', resume),
      rail('Últimos estrenos', latest),
      rail('Populares', d.popular.map((s) => seriesCard(s)), { more: '#/cat/all' }),
      rail('Tendencias de la semana', d.trending.map((s) => seriesCard(s))),
      rail(u ? 'Recomendadas para ti' : 'Historias recomendadas', d.recommended.map((s) => seriesCard(s))),
      rail('Las más vistas', d.most_viewed.map((s) => seriesCard(s))),
      h('section.rail', {}, h('div.rail-head', {}, h('h2', {}, 'Categorías')),
        h('div.cat-grid', {}, d.categories.map((c) => h('a.cat-tile', { href: `#/cat/${c.key}` }, h('span.cat-emoji', {}, c.emoji), h('b', {}, c.name), h('small', {}, `${c.count} serie${c.count === 1 ? '' : 's'}`))))),
      empty0 ? empty('🍓', 'Aún no hay historias', 'Sé el primero en publicar una frutinovela.', h('a.btn', { href: '#/create' }, 'Crear')) : null);
  } catch (e) { failed(view, e, () => home(view)); }
}

export async function category(view, key) {
  loading(view);
  const sorts = [['popular', 'Populares'], ['new', 'Nuevas'], ['views', 'Más vistas']];
  let sort = 'popular';
  const body = h('div');
  const load = async () => {
    mount(body, h('div.center', {}, spinner()));
    try {
      const r = await api(`/series?sort=${sort}${key !== 'all' ? `&category=${key}` : ''}`);
      mount(body, r.series.length ? h('div.grid', {}, r.series.map((s) => seriesCard(s))) : empty('🍃', 'Todavía no hay series aquí', 'Publica la primera de esta categoría.', h('a.btn', { href: '#/create' }, 'Crear serie')));
    } catch (e) { failed(body, e, load); }
  };
  const c = key === 'all' ? { name: 'Todas las frutinovelas', emoji: '🍓' } : catName(key);
  const seg = h('div.seg', {}, sorts.map(([k, n]) => h('button', { class: k === sort ? 'on' : '', onclick: (e) => { sort = k; [...seg.children].forEach((b) => b.classList.remove('on')); e.target.classList.add('on'); load(); } }, n)));
  mount(view, hero(`${c.emoji} ${c.name}`), seg, body);
  load();
}

// ---------- búsqueda y descubrimiento ----------
export function search(view, params) {
  const input = h('input', { type: 'search', placeholder: 'Busca por título, personaje, tema o creador…', value: params.get('q') || '', 'aria-label': 'Buscar', autofocus: true });
  const out = h('div');
  let t;
  const run = async () => {
    const q = input.value.trim();
    history.replaceState(null, '', q ? `#/search?q=${encodeURIComponent(q)}` : '#/search');
    if (q.length < 2) return discover();
    mount(out, h('div.center', {}, spinner()));
    try {
      const r = await api(`/search?q=${encodeURIComponent(q)}`);
      mount(out, 
        r.creators.length ? rail('Creadores', r.creators.map((c) => creatorChip(c))) : null,
        r.series.length ? h('div.grid', {}, r.series.map((s) => seriesCard(s))) : empty('🔎', `Sin resultados para "${q}"`, 'Prueba con "amor", "terror", "colegio" o el nombre de un personaje.'));
    } catch (e) { failed(out, e, run); }
  };
  const discover = async () => {
    mount(out, h('div.center', {}, spinner()));
    try {
      const [rank, disc] = await Promise.all([api('/creators/ranking?period=week'), api('/creators/discover')]);
      mount(out, 
        h('div.chips', {}, (session.meta?.categories || []).map((c) => h('a.chip', { href: `#/cat/${c.key}` }, `${c.emoji} ${c.name}`))),
        h('section.rail', {}, h('div.rail-head', {}, h('h2', {}, '🏆 Ranking de creadores'), h('span.small.muted', {}, 'Esta semana')),
          rank.creators.length ? h('ol.rank', {}, rank.creators.slice(0, 10).map((c, i) => h('li', {}, h('a.rank-row', { href: `#/u/${c.username}` }, h('span.rank-n', {}, i + 1), avatar(c, 40), h('div.grow', {}, h('b', {}, c.display_name), h('small.muted', {}, `${c.series_count} serie${c.series_count === 1 ? '' : 's'} · ${fmt(c.followers)} seguidores`)), h('span.small', {}, `${fmt(c.score)} pts`))))) : h('p.muted', {}, 'Aún no hay creadores en el ranking.')),
        rail('Descubre nuevos creadores', disc.creators.map((c) => creatorChip(c))));
    } catch (e) { failed(out, e, discover); }
  };
  input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(run, 300); });
  mount(view, h('div.searchbar', {}, input), out);
  run();
}
const creatorChip = (c) => h('a.creator-chip', { href: `#/u/${c.username}` }, avatar(c, 56), h('b.ellipsis', {}, c.display_name), h('small.muted', {}, `${fmt(c.followers)} seg.`));

// ---------- detalle de serie ----------
export async function seriesPage(view, id) {
  loading(view);
  try {
    const d = await api(`/series/${id}`);
    const s = d.series;
    const cat = catName(s.category);
    const state = { following: d.following, favorite: d.favorite };
    const firstPlayable = d.episodes.find((e) => e.status === 'published');
    const followBtn = h('button.btn', { onclick: async () => {
      if (!session.user) return needLogin();
      try { const r = await api(`/series/${s.id}/follow`, { method: 'POST', body: {} }); state.following = r.following; paint(); toast(r.following ? 'Siguiendo 🔔' : 'Dejaste de seguir'); } catch (e) { errToast(e); }
    } });
    const favBtn = h('button.btn.ghost', { onclick: async () => {
      if (!session.user) return needLogin();
      try { const r = await api(`/series/${s.id}/favorite`, { method: 'POST', body: {} }); state.favorite = r.favorite; paint(); } catch (e) { errToast(e); }
    } });
    const paint = () => { followBtn.textContent = state.following ? '✓ Siguiendo' : '➕ Seguir'; followBtn.classList.toggle('ghost', state.following); favBtn.textContent = state.favorite ? '🔖 Guardada' : '🔖 Guardar'; };
    paint();
    const seasons = [...new Set(d.episodes.map((e) => e.season))];
    mount(view, 
      h('div.series-hero', { style: { '--c': s.cover_color } }, cover(s, 'big'),
        h('div.series-meta', {}, h('span.chip.sm', {}, `${cat.emoji} ${cat.name}`), s.status !== 'published' ? h('span.chip.sm.warn', {}, 'Borrador') : null, s.visibility !== 'public' ? h('span.chip.sm', {}, s.visibility === 'private' ? '🔒 Privada' : '🔗 No listada') : null, s.premium_only ? h('span.chip.sm.prem', {}, '★ Exclusiva') : null, s.ai_generated ? h('span.chip.sm', {}, '✨ Con IA') : null,
          h('h1', {}, s.title),
          h('a.creator-line', { href: `#/u/${s.username}` }, avatar(s, 28), h('span', {}, s.display_name)),
          h('p.muted', {}, s.description),
          h('div.stats', {}, h('span', {}, `👁 ${fmt(s.views)}`), h('span', {}, `❤ ${fmt(s.likes)}`), h('span', {}, `👥 ${fmt(s.followers)}`), h('span', {}, `🎬 ${d.episodes.length} ep.`)))),
      h('div.row.wrap', {}, firstPlayable ? h('a.btn.lg', { href: `#/e/${firstPlayable.id}` }, '▶ Ver ahora') : null, followBtn, favBtn,
        h('button.btn.ghost', { onclick: () => listPicker(s.id) }, '📋 Lista'),
        d.own ? h('a.btn.ghost', { href: `#/studio/series/${s.id}` }, '✏️ Editar') : h('button.btn.ghost', { onclick: () => reportSeries(s.id) }, '⚑')),
      h('section', {}, h('h2', {}, 'Personajes'), h('div.rail-row', {}, d.characters.map((c) => h('div.char-card', {}, h('div.char-pic.tall', { html: fruitSVG({ fruit: c.fruit, color: c.color, accessory: c.accessory, emotion: 'happy', full: true, seed: c.name }) }), h('b.ellipsis', {}, c.name), h('small.muted.ellipsis', {}, c.personality || ''))))),
      h('section', {}, h('h2', {}, 'Episodios'),
        d.episodes.length ? seasons.map((se) => h('div', {}, seasons.length > 1 ? h('h3.muted', {}, `Temporada ${se}`) : null,
          h('div.ep-list', {}, d.episodes.filter((e) => e.season === se).map((e) => h('a.ep-row', { href: e.status === 'published' ? `#/e/${e.id}` : `#/studio/episode/${e.id}` },
            h('span.ep-n', {}, e.number), h('div.grow', {}, h('b', {}, e.title), h('div.small.muted.clamp2', {}, e.synopsis || ''), e.status !== 'published' ? h('span.badge.inl', {}, 'Borrador') : h('span.small.muted', {}, `👁 ${fmt(e.views)} · ❤ ${fmt(e.likes)}`)),
            s.premium_only && e !== d.episodes[0] ? h('span', { title: 'Solo Premium' }, '🔒') : h('span.play', {}, '▶')))))) : empty('🎬', 'Sin episodios todavía', '')));
  } catch (e) { failed(view, e, () => seriesPage(view, id)); }
}

async function reportSeries(id) {
  if (!session.user) return needLogin('Inicia sesión para denunciar.');
  const s = sheet('Denunciar serie', h('div.stack', {}, ['Contenido sexual', 'Violencia', 'Odio o acoso', 'Spam o engaño', 'Derechos de autor', 'Otro'].map((r) => h('button.btn.ghost.block', { onclick: async () => {
    try { await api('/reports', { method: 'POST', body: { target_type: 'series', target_id: id, reason: r } }); toast('Denuncia enviada. ¡Gracias!'); } catch (e) { errToast(e); }
    s.close();
  } }, r))));
}

async function listPicker(seriesId) {
  if (!session.user) return needLogin();
  const body = h('div.stack', {}, spinner());
  const s = sheet('Agregar a una lista', body);
  const draw = async () => {
    try {
      const { lists } = await api('/lists');
      const input = h('input', { placeholder: 'Nueva lista (ej: Para llorar)', maxlength: 40 });
      mount(body, ...lists.map((l) => h('button.btn.ghost.block', { onclick: async () => { try { await api(`/lists/${l.id}/items`, { method: 'POST', body: { series_id: seriesId } }); toast(`Agregada a "${l.name}"`); s.close(); } catch (e) { errToast(e); } } }, `${l.name} (${l.n})`)),
        h('div.row', {}, input, h('button.btn', { onclick: async () => { if (!input.value.trim()) return; try { const r = await api('/lists', { method: 'POST', body: { name: input.value } }); await api(`/lists/${r.id}/items`, { method: 'POST', body: { series_id: seriesId } }); toast('Lista creada ✨'); s.close(); } catch (e) { errToast(e); } } }, 'Crear')));
    } catch (e) { mount(body, h('p', {}, e.message)); }
  };
  draw();
}

// ---------- perfil ----------
export async function profile(view, username) {
  loading(view);
  try {
    const d = await api(`/users/${username}`);
    const u = d.user;
    let following = d.is_following;
    const fb = h('button.btn', { onclick: async () => {
      if (!session.user) return needLogin();
      try { const r = await api(`/users/${u.username}/follow`, { method: 'POST', body: {} }); following = r.following; fcount.textContent = fmt(r.followers); paint(); } catch (e) { errToast(e); }
    } });
    const paint = () => { fb.textContent = following ? '✓ Siguiendo' : 'Seguir'; fb.classList.toggle('ghost', following); };
    paint();
    const fcount = h('b', {}, fmt(d.stats.followers));
    const tabs = ['Series', ...(d.own ? ['Favoritos'] : [])];
    let tab = 0;
    const body = h('div');
    const drawTab = () => {
      if (d.private) return mount(body, empty('🔒', 'Perfil privado', 'Este creador oculta sus series.'));
      const list = tab === 0 ? d.series : d.favorites;
      mount(body, list?.length ? h('div.grid', {}, list.map((s) => seriesCard(s))) : empty(tab === 0 ? '🎬' : '🔖', tab === 0 ? 'Aún no hay series' : 'Aún no guardaste series', d.own && tab === 0 ? 'Crea tu primera frutinovela con IA.' : '', d.own && tab === 0 ? h('a.btn', { href: '#/create' }, '✨ Crear') : null));
    };
    const tabBar = h('div.seg', {}, tabs.map((t, i) => h('button', { class: i === 0 ? 'on' : '', onclick: (e) => { tab = i; [...tabBar.children].forEach((b) => b.classList.remove('on')); e.target.classList.add('on'); drawTab(); } }, t)));
    mount(view, 
      h('div.profile-head', { style: { '--ac': u.accent } }, avatar(u, 92), h('h1', {}, u.display_name, u.plan === 'premium' ? h('span.badge-prem', { title: 'Premium' }, '★') : null), h('div.muted', {}, `@${u.username}`), u.bio ? h('p', {}, u.bio) : null,
        h('div.pstats', {}, h('a', { href: `#/u/${u.username}/followers` }, fcount, h('small', {}, 'Seguidores')), h('a', { href: `#/u/${u.username}/following` }, h('b', {}, fmt(d.stats.following)), h('small', {}, 'Siguiendo')), h('div', {}, h('b', {}, fmt(d.stats.likes_received)), h('small', {}, 'Me gusta')), h('div', {}, h('b', {}, fmt(d.stats.comments_received)), h('small', {}, 'Comentarios'))),
        d.own ? h('div.row.wrap.center', {}, h('a.btn', { href: '#/settings' }, '⚙️ Editar perfil'), h('a.btn.ghost', { href: '#/library' }, '📚 Mi biblioteca'), h('a.btn.ghost', { href: '#/create' }, '✨ Crear')) : h('div.row.center', {}, fb, h('button.btn.ghost', { onclick: async () => { if (!session.user) return needLogin(); const s = sheet('Denunciar perfil', h('div.stack', {}, ['Contenido inapropiado', 'Acoso', 'Suplantación', 'Spam'].map((r) => h('button.btn.ghost.block', { onclick: async () => { try { await api('/reports', { method: 'POST', body: { target_type: 'user', target_id: u.id, reason: r } }); toast('Denuncia enviada'); } catch (e) { errToast(e); } s.close(); } }, r)))); } }, '⚑'))),
      tabs.length > 1 ? tabBar : h('h2', {}, 'Frutinovelas'), body);
    drawTab();
  } catch (e) { failed(view, e, () => profile(view, username)); }
}

export async function userList(view, username, kind) {
  loading(view);
  try {
    const r = await api(`/users/${username}/${kind}`);
    mount(view, hero(kind === 'followers' ? 'Seguidores' : 'Siguiendo', `@${username}`),
      r.users.length ? h('div.stack', {}, r.users.map((c) => h('a.rank-row', { href: `#/u/${c.username}` }, avatar(c, 44), h('div.grow', {}, h('b', {}, c.display_name), h('small.muted', {}, `@${c.username}`))))) : empty('👥', 'Nadie por aquí todavía', ''));
  } catch (e) { failed(view, e); }
}

// ---------- notificaciones ----------
export async function notifications(view) {
  if (!session.user) return mount(view, empty('🔔', 'Tus avisos', 'Inicia sesión para recibir avisos de nuevos episodios.', h('a.btn', { href: '#/auth' }, 'Entrar')));
  loading(view);
  try {
    const r = await api('/notifications');
    const feed = await api('/me/following');
    mount(view, hero('Avisos', 'Nuevos episodios y actividad'),
      r.notifications.length ? h('div.stack', {}, r.notifications.map((n) => h('a.notif' + (n.read ? '' : '.unread'), { href: n.link || '#/notifications' }, h('span.notif-ic', {}, { episode: '🎬', like: '❤️', comment: '💬', follow: '👥', moderation: '🛡️' }[n.type] || '🔔'), h('div.grow', {}, h('div', {}, n.text), h('small.muted', {}, ago(n.created_at)))))) : empty('🔔', 'Sin avisos por ahora', 'Sigue series y creadores para enterarte de cada estreno.'),
      rail('Nuevos de lo que sigues', feed.feed.map((e) => h('a.card.wide', { href: `#/e/${e.id}` }, cover(e), h('div.card-info', {}, h('b.ellipsis', {}, e.series_title), h('span.small.muted.ellipsis', {}, e.title))))));
    if (r.notifications.some((n) => !n.read)) { await api('/notifications/read', { method: 'POST', body: {} }); session.user.unread = 0; document.dispatchEvent(new Event('fn:badge')); }
  } catch (e) { failed(view, e); }
}

// ---------- biblioteca ----------
export async function library(view) {
  if (!session.user) return mount(view, empty('📚', 'Tu biblioteca', 'Inicia sesión para ver favoritos, historial y listas.', h('a.btn', { href: '#/auth' }, 'Entrar')));
  loading(view);
  try {
    const [fav, hist, lists, fol] = await Promise.all([api('/me/favorites'), api('/me/history'), api('/lists'), api('/me/following')]);
    mount(view, hero('Mi biblioteca'),
      rail('🔖 Favoritos', fav.series.map((s) => seriesCard(s))),
      rail('👥 Series que sigo', fol.series.map((s) => seriesCard(s))),
      h('section.rail', {}, h('div.rail-head', {}, h('h2', {}, '📋 Mis listas')), lists.lists.length ? h('div.stack', {}, lists.lists.map((l) => h('a.rank-row', { href: `#/list/${l.id}` }, h('span.rank-n', {}, '📋'), h('div.grow', {}, h('b', {}, l.name), h('small.muted', {}, `${l.n} serie${l.n === 1 ? '' : 's'}`))))) : h('p.muted', {}, 'Crea listas desde la página de cualquier serie (botón "Lista").')),
      h('section.rail', {}, h('div.rail-head', {}, h('h2', {}, '🕘 Historial'), hist.history.length ? h('button.link', { onclick: async () => { if (await confirmDialog('¿Borrar todo tu historial?', 'Borrar', true)) { await api('/me/history', { method: 'DELETE' }); library(view); } } }, 'Borrar') : null),
        hist.history.length ? h('div.stack', {}, hist.history.slice(0, 30).map((x) => h('a.rank-row', { href: `#/e/${x.episode_id}` }, cover(x, 'mini'), h('div.grow', {}, h('b.ellipsis', {}, x.title), h('small.muted.ellipsis', {}, `T${x.season}·E${x.number} ${x.ep_title} · ${ago(x.updated_at)}`)), h('span.small', {}, x.completed ? '✓' : '…')))) : h('p.muted', {}, 'Aún no has visto nada.')));
  } catch (e) { failed(view, e, () => library(view)); }
}
export async function listPage(view, id) {
  loading(view);
  try {
    const r = await api(`/lists/${id}`);
    mount(view, hero(`📋 ${r.list.name}`), r.series.length ? h('div.grid', {}, r.series.map((s) => seriesCard(s))) : empty('📋', 'Lista vacía', 'Agrega series desde su página.'),
      h('button.btn.danger.ghost', { onclick: async () => { if (await confirmDialog('¿Eliminar esta lista?', 'Eliminar', true)) { await api(`/lists/${id}`, { method: 'DELETE' }); location.hash = '#/library'; } } }, 'Eliminar lista'));
  } catch (e) { failed(view, e); }
}

// ---------- ajustes ----------
function resizeImage(file, max = 256) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      res(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => rej(new Error('No se pudo leer la imagen.'));
    img.src = URL.createObjectURL(file);
  });
}
export { resizeImage };

export async function settings(view) {
  if (!session.user) return mount(view, empty('⚙️', 'Ajustes', 'Inicia sesión para editar tu perfil.', h('a.btn', { href: '#/auth' }, 'Entrar')));
  const u = session.user;
  const meta = session.meta;
  const patch = async (b, msg) => { try { const r = await api('/me', { method: 'PATCH', body: b }); session.user = r.user; applyTheme(); if (msg) toast(msg); return r.user; } catch (e) { errToast(e); return null; } };
  const name = h('input', { value: u.display_name, maxlength: 40 });
  const bio = h('textarea', { rows: 3, maxlength: 200, placeholder: 'Cuéntanos de ti…' }, u.bio);
  const av = h('div.avatar-pick', {}, avatar(u, 84));
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => { if (!file.files[0]) return; try { const d = await resizeImage(file.files[0]); const nu = await patch({ avatar: d }, 'Foto actualizada 📸'); if (nu) av.replaceChildren(avatar(nu, 84)); } catch (e) { errToast(e); } } });
  const limit = meta.plans[u.plan]?.accents || 4;
  mount(view, hero('Ajustes'),
    h('section.panel', {}, h('h3', {}, 'Perfil'), h('div.row', {}, av, h('div.stack.grow', {}, h('button.btn.ghost', { onclick: () => file.click() }, '📷 Subir foto'), u.avatar ? h('button.btn.ghost', { onclick: async () => { const nu = await patch({ avatar: '' }, 'Foto quitada'); if (nu) av.replaceChildren(avatar(nu, 84)); } }, 'Usar fruta') : null)), file,
      h('div.fruit-pick', {}, meta.fruits.map((f) => h('button.fp' + (u.avatar_fruit === f.key ? '.on' : ''), { 'aria-label': f.name, html: fruitSVG({ fruit: f.key, emotion: 'happy' }), onclick: async () => { const nu = await patch({ avatar_fruit: f.key, avatar: '' }, 'Avatar listo'); if (nu) av.replaceChildren(avatar(nu, 84)); } }))),
      h('label', {}, 'Nombre', name), h('label', {}, 'Biografía', bio),
      h('div', {}, h('b', {}, 'Color del perfil'), h('div.swatches', {}, meta.accents.map((c, i) => h('button.sw' + (u.accent === c ? '.on' : ''), { style: { background: c }, 'aria-label': c, onclick: async () => { if (i >= limit) { toast('Este color es de Premium ★'); return; } if (await patch({ accent: c }, 'Color cambiado')) settings(view); } }, i >= limit ? '🔒' : '')))),
      h('button.btn', { onclick: async () => { if (await patch({ display_name: name.value, bio: bio.value }, 'Perfil guardado ✅')) settings(view); } }, 'Guardar perfil')),
    h('section.panel', {}, h('h3', {}, 'Preferencias'),
      h('label.switch', {}, h('span', {}, 'Tema'), h('select', { onchange: (e) => patch({ theme: e.target.value }) }, [['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Oscuro']].map(([v, n]) => h('option', { value: v, selected: u.theme === v }, n)))),
      h('label.switch', {}, h('span', {}, 'Reproducción automática del siguiente episodio'), h('input', { type: 'checkbox', checked: u.autoplay, onchange: (e) => patch({ autoplay: e.target.checked }) })),
      h('label.switch', {}, h('span', {}, 'Perfil privado (oculta tus series y listas)'), h('input', { type: 'checkbox', checked: u.private_profile, onchange: (e) => patch({ private_profile: e.target.checked }) }))),
    h('section.panel', {}, h('h3', {}, 'Mi plan'), h('p', {}, u.plan === 'premium' ? '★ Premium activo' : 'Plan gratuito'), h('a.btn.ghost', { href: '#/premium' }, 'Ver planes')),
    h('section.panel', {}, h('h3', {}, 'Cuenta'), h('div.row.wrap', {},
      h('button.btn.ghost', { onclick: () => changePassword() }, 'Cambiar contraseña'),
      u.role === 'admin' ? h('a.btn.ghost', { href: '#/admin' }, '🛡️ Moderación') : null,
      h('button.btn.ghost', { onclick: () => { setToken(''); session.user = null; applyTheme(); toast('Sesión cerrada'); location.hash = '#/'; } }, 'Cerrar sesión'),
      h('button.btn.danger.ghost', { onclick: () => deleteAccount() }, 'Eliminar cuenta'))));
}
function changePassword() {
  const cur = h('input', { type: 'password', autocomplete: 'current-password' }); const nw = h('input', { type: 'password', autocomplete: 'new-password' });
  const s = sheet('Cambiar contraseña', h('div.stack', {}, h('label', {}, 'Actual', cur), h('label', {}, 'Nueva (mín. 8)', nw), h('button.btn', { onclick: async () => { try { await api('/me/password', { method: 'POST', body: { current: cur.value, next: nw.value } }); toast('Contraseña actualizada 🔐'); s.close(); } catch (e) { errToast(e); } } }, 'Guardar')));
}
function deleteAccount() {
  const pw = h('input', { type: 'password' });
  const s = sheet('Eliminar cuenta', h('div.stack', {}, h('p', {}, 'Se borrarán tu perfil, tus series, episodios y comentarios. No se puede deshacer.'), h('label', {}, 'Escribe tu contraseña', pw), h('button.btn.danger', { onclick: async () => { try { await api('/me', { method: 'DELETE', body: { password: pw.value } }); setToken(''); session.user = null; s.close(); toast('Cuenta eliminada'); location.hash = '#/'; } catch (e) { errToast(e); } } }, 'Eliminar para siempre')));
}

// ---------- premium ----------
export async function premium(view) {
  const r = await api('/billing/plans').catch(() => null);
  const u = session.user;
  const free = session.meta.plans.free; const prem = session.meta.plans.premium;
  mount(view, hero('★ Frutinovelas Premium', 'Más creatividad, más personalización'),
    h('div.plans', {}, h('div.plan', {}, h('h3', {}, 'Gratis'), h('ul', {}, h('li', {}, `${free.ai_daily} generaciones con IA al día`), h('li', {}, `Hasta ${free.ai_max_episodes} episodios por generación`), h('li', {}, `${free.max_series} series`), h('li', {}, `${free.accents} colores de perfil`), h('li', {}, 'Ver todo el contenido público'))),
      h('div.plan.hl', {}, h('h3', {}, 'Premium ★'), h('ul', {}, h('li', {}, `${prem.ai_daily} generaciones con IA al día`), h('li', {}, `Hasta ${prem.ai_max_episodes} episodios por generación`), h('li', {}, `${prem.max_series} series`), h('li', {}, `${prem.accents} colores de perfil y insignia ★`), h('li', {}, 'Series exclusivas para suscriptores (creadores)'), h('li', {}, 'Ver series exclusivas completas')),
        u?.plan === 'premium' ? h('b', {}, '✅ Tu plan actual') : h('button.btn.lg', { onclick: async () => { if (!u) return needLogin(); try { await api('/billing/checkout', { method: 'POST', body: {} }); await loadMe(); toast('¡Premium activado!'); premium(view); } catch (e) { toast(e.message); } } }, 'Suscribirme'))),
    r && !r.payments_enabled ? h('p.small.muted', {}, r.note) : null);
}

// ---------- administración ----------
export async function admin(view) {
  if (session.user?.role !== 'admin') return mount(view, empty('🛡️', 'Solo administradores', ''));
  loading(view);
  try {
    const [st, rp] = await Promise.all([api('/admin/stats'), api('/admin/reports')]);
    const act = async (r, action) => { try { await api('/admin/reports/resolve', { method: 'POST', body: { target_type: r.target_type, target_id: r.target_id, action } }); toast('Hecho'); admin(view); } catch (e) { errToast(e); } };
    mount(view, hero('🛡️ Moderación'),
      h('div.stats-grid', {}, Object.entries({ Usuarios: st.users, Series: st.series, Episodios: st.episodes, Vistas: st.views, 'Denuncias abiertas': st.open_reports }).map(([k, v]) => h('div.stat', {}, h('b', {}, fmt(v)), h('small', {}, k)))),
      h('h2', {}, 'Denuncias'),
      rp.reports.length ? h('div.stack', {}, rp.reports.map((r) => h('div.panel', {}, h('b', {}, `${r.target_type} #${r.target_id}: ${r.preview}`), h('div.small.muted', {}, `${r.n} denuncia(s) · ${r.reasons}`),
        h('div.row.wrap', {}, r.target_type !== 'user' ? h('a.btn.ghost.sm', { href: r.target_type === 'series' ? `#/s/${r.target_id}` : r.target_type === 'episode' ? `#/e/${r.target_id}` : '#/admin' }, 'Ver') : null,
          h('button.btn.ghost.sm', { onclick: () => act(r, 'dismiss') }, 'Descartar'), r.target_type !== 'user' ? h('button.btn.sm', { onclick: () => act(r, 'hide') }, 'Ocultar') : null,
          r.target_type !== 'user' ? h('button.btn.danger.sm', { onclick: () => act(r, 'remove') }, 'Eliminar') : null, h('button.btn.danger.sm', { onclick: () => act(r, 'ban') }, 'Suspender autor'))))) : empty('✅', 'Sin denuncias abiertas', ''));
  } catch (e) { failed(view, e); }
}
