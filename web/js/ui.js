import { session, catName } from './api.js';
import { fruitSVG } from './fruits.js';

// h('div.clase#id', {onclick, attr}, ...hijos)
export function h(sel, props = {}, ...kids) {
  const m = /^([a-z0-9]+)?((?:[.#][\w-]+)*)$/i.exec(sel);
  const el = document.createElement(m?.[1] || 'div');
  for (const t of (m?.[2] || '').match(/[.#][\w-]+/g) || []) {
    if (t[0] === '.') el.classList.add(t.slice(1)); else el.id = t.slice(1);
  }
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className += ` ${v}`;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'value') el.value = v;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid === null || kid === undefined || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}
export const raw = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function fmt(n) {
  n = +n || 0;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1).replace('.0', '')} M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1).replace('.0', '')} k`;
  return String(n);
}
export function ago(ts) {
  const s = Math.max(1, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return 'ahora';
  const m = Math.floor(s / 60); if (m < 60) return `hace ${m} min`;
  const hr = Math.floor(m / 60); if (hr < 24) return `hace ${hr} h`;
  const d = Math.floor(hr / 24); if (d < 30) return `hace ${d} d`;
  return new Date(ts).toLocaleDateString('es');
}

// ---------- avisos ----------
let toastTimer;
export function toast(msg, kind = '') {
  let t = $('#toast');
  if (!t) { t = h('div#toast', { role: 'status', 'aria-live': 'polite' }); document.body.append(t); }
  t.className = `show ${kind}`;
  t.textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = ''; }, 3200);
}
export function errToast(e) { toast(e?.message || 'Algo salió mal.', 'err'); }

// ---------- hoja inferior / diálogo ----------
export function sheet(title, content, { onClose, full = false } = {}) {
  const back = h('div.sheet-back');
  const close = () => { back.classList.remove('in'); setTimeout(() => { back.remove(); onClose?.(); }, 180); };
  const box = h('div.sheet' + (full ? '.full' : ''), { role: 'dialog', 'aria-label': title },
    h('div.sheet-head', {}, h('b', {}, title), h('button.icon-btn', { 'aria-label': 'Cerrar', onclick: close }, '✕')),
    h('div.sheet-body', {}, content));
  back.append(box);
  back.addEventListener('click', (e) => { if (e.target === back) close(); });
  document.body.append(back);
  requestAnimationFrame(() => back.classList.add('in'));
  return { close, box };
}
export function confirmDialog(msg, okText = 'Aceptar', danger = false) {
  return new Promise((res) => {
    let done = false;
    const fin = (v) => { if (!done) { done = true; s.close(); res(v); } };
    const s = sheet('Confirmar', h('div', {}, h('p', {}, msg), h('div.row.end', {},
      h('button.btn.ghost', { onclick: () => fin(false) }, 'Cancelar'),
      h('button.btn' + (danger ? '.danger' : ''), { onclick: () => fin(true) }, okText))), { onClose: () => fin(false) });
  });
}

// ---------- piezas visuales ----------
export function avatar(u, size = 40) {
  const el = h('span.avatar', { style: { width: `${size}px`, height: `${size}px`, '--ac': u.accent || '#ff3d81' } });
  if (u.avatar) el.append(h('img', { src: u.avatar, alt: '', loading: 'lazy' }));
  else el.innerHTML = fruitSVG({ fruit: u.avatar_fruit || 'fresa', emotion: 'happy' });
  return el;
}
export function cover(s, cls = '') {
  const c = s.cover_color || '#ff3d81';
  const el = h('div.cover' + (cls ? `.${cls}` : ''), { style: { '--c': c } });
  if (s.cover_img) el.append(h('img', { src: s.cover_img, alt: '', loading: 'lazy' }));
  else el.innerHTML = fruitSVG({ fruit: s.cover_fruit || 'fresa', color: '', emotion: 'love' });
  return el;
}
export function seriesCard(s, { wide = false } = {}) {
  const cat = catName(s.category);
  return h('a.card' + (wide ? '.wide' : ''), { href: `#/s/${s.id}`, 'aria-label': s.title },
    cover(s),
    s.premium_only ? h('span.badge.prem', {}, '★ Exclusiva') : null,
    h('div.card-info', {},
      h('b.ellipsis', {}, s.title),
      h('span.muted.small.ellipsis', {}, `${cat.emoji} ${cat.name}`),
      h('span.muted.small', {}, `👁 ${fmt(s.views)} · ❤ ${fmt(s.likes)}`)));
}
export function rail(title, items, { more } = {}) {
  if (!items?.length) return null;
  return h('section.rail', {},
    h('div.rail-head', {}, h('h2', {}, title), more ? h('a.link', { href: more }, 'Ver todo') : null),
    h('div.rail-row', {}, items));
}
export function empty(emoji, title, text, action) {
  return h('div.empty', {}, h('div.empty-emoji', {}, emoji), h('b', {}, title), text ? h('p.muted', {}, text) : null, action || null);
}
export function spinner() { return h('div.spinner', { role: 'status', 'aria-label': 'Cargando' }, '🍓'); }

export function needLogin(msg = 'Inicia sesión para hacer esto.') {
  toast(msg);
  location.hash = '#/auth';
}
export const me = () => session.user;

// replaceChildren que ignora null/undefined/false (evita que aparezca el texto "null").
export const mount = (el, ...kids) => el.replaceChildren(...kids.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false));
