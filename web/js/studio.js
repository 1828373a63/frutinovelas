import { api, session, catName } from './api.js';
import { mount, h, toast, errToast, sheet, confirmDialog, cover, empty, spinner, seriesCard, needLogin, fmt } from './ui.js';
import { fruitSVG } from './fruits.js';
import { Voice } from './audio.js';
import { openPlayer, closePlayer } from './player.js';
import { resizeImage } from './screens.js';

const loginGate = (view, what) => mount(view, empty('✨', what, 'Necesitas una cuenta para crear y publicar.', h('a.btn', { href: '#/auth' }, 'Entrar o registrarme')));
const opt = (list, val, label = (x) => x.name, key = (x) => x.key) => list.map((x) => h('option', { value: key(x), selected: key(x) === val }, label(x)));
const sel = (cls, list, val, onchange, label, key) => h(`select${cls}`, { onchange: (e) => onchange(e.target.value) }, opt(list, val, label, key));
const meta = () => session.meta;

// ---------- hub de creación ----------
export async function hub(view) {
  if (!session.user) return loginGate(view, 'Crea tu frutinovela');
  mount(view, h('div.center', {}, spinner()));
  try {
    const [mine, st] = await Promise.all([api('/series/mine'), api('/ai/status')]);
    mount(view, 
      h('header.page-head', {}, h('h1', {}, 'Estudio'), h('p.muted', {}, 'Escribe, edita y publica tus historias')),
      h('div.create-grid', {},
        h('a.create-tile.ai', { href: '#/studio/ai' }, h('span', {}, '✨'), h('b', {}, 'Crear con IA'), h('small', {}, st.configured ? `Te quedan ${st.quota.left} de ${st.quota.limit} generaciones hoy` : 'La IA no está activada en este servidor')),
        h('button.create-tile', { onclick: newManual }, h('span', {}, '✍️'), h('b', {}, 'Crear desde cero'), h('small', {}, 'Escribe tú mismo cada escena'))),
      h('h2', {}, 'Mis series'),
      mine.series.length ? h('div.stack', {}, mine.series.map((s) => h('a.rank-row', { href: `#/studio/series/${s.id}` }, cover(s, 'mini'), h('div.grow', {}, h('b.ellipsis', {}, s.title), h('small.muted', {}, `${s.eps} publicado${s.eps === 1 ? '' : 's'} · ${s.status === 'published' ? (s.visibility === 'public' ? 'Pública' : s.visibility === 'private' ? 'Privada' : 'No listada') : 'Borrador'}`)), h('span.link', {}, 'Editar')))) : empty('🍓', 'Aún no tienes series', 'Empieza con la IA: solo necesitas una idea.'));
  } catch (e) { mount(view, empty('😕', 'No se pudo cargar', e.message)); }
}

function newManual() {
  const title = h('input', { placeholder: 'Título de tu frutinovela', maxlength: 80 });
  const cat = sel('', meta().categories, 'romance', () => {}, (c) => `${c.emoji} ${c.name}`);
  const s = sheet('Nueva serie', h('div.stack', {}, h('label', {}, 'Título', title), h('label', {}, 'Categoría', cat),
    h('button.btn.lg', { onclick: async () => {
      try {
        const f = meta().fruits[0];
        const r = await api('/series', { method: 'POST', body: { title: title.value, category: cat.value, cover_fruit: f.key, characters: [{ name: 'Fresita', fruit: 'fresa', accessory: 'lazo', pitch: 1.5 }, { name: 'Bananito', fruit: 'banana', pitch: 0.9 }] } });
        s.close(); location.hash = `#/studio/series/${r.id}`;
      } catch (e) { errToast(e); }
    } }, 'Crear y editar')));
}

// ---------- asistente de IA ----------
export async function aiWizard(view) {
  if (!session.user) return loginGate(view, 'Crea con IA');
  const M = meta();
  const st = await api('/ai/status').catch(() => null);
  const lim = M.plans[session.user.plan] || M.plans.free;
  const state = { genre: 'romance', category: 'romance', chars: [], episodes: 1, scenes: 3 };
  const idea = h('textarea', { rows: 4, maxlength: 800, placeholder: 'Ej: Fresita descubre que su prometido, el apuesto Mango, es en secreto el jefe de la mafia de los aguacates…' });
  const charBox = h('div.char-chips');
  const paintChars = () => {
    charBox.replaceChildren(...state.chars.map((c, i) => h('div.cc', {}, h('div.cc-pic', { html: fruitSVG({ fruit: c.fruit, color: c.color, accessory: c.accessory, emotion: 'happy' }) }), h('b', {}, c.name),
      h('button.icon-btn', { 'aria-label': 'Editar', onclick: () => characterEditor(c, (nc) => { state.chars[i] = nc; paintChars(); }) }, '✏️'),
      h('button.icon-btn', { 'aria-label': 'Quitar', onclick: () => { state.chars.splice(i, 1); paintChars(); } }, '✕'))));
  };
  const addFruit = (f) => {
    if (state.chars.length >= 8) return toast('Máximo 8 personajes');
    const base = f.name; let n = base; let k = 2;
    while (state.chars.some((c) => c.name === n)) n = `${base} ${k++}`;
    state.chars.push({ name: n, fruit: f.key, accessory: 'none', color: '', personality: '', pitch: 1, rate: 1 });
    paintChars();
  };
  const out = h('div');
  const go = h('button.btn.lg.block', { onclick: async () => {
    if (idea.value.trim().length < 10) return toast('Cuéntame tu idea con un poco más de detalle ✍️');
    go.disabled = true;
    mount(out, h('div.generating', {}, h('div.gen-fruits', { html: ['fresa', 'banana', 'sandia'].map((f) => fruitSVG({ fruit: f, emotion: 'shock', talking: true })).join('') }), h('b', {}, 'La IA está escribiendo tu telenovela…'), h('p.muted.small', {}, 'Puede tardar hasta un minuto. No cierres esta pantalla.')));
    try {
      const r = await api('/ai/series', { method: 'POST', body: { idea: idea.value, genre: state.genre, category: state.category, characters: state.chars, episodes: state.episodes, scenes: state.scenes } });
      toast('¡Tu frutinovela está lista! Revísala y publícala 🎉');
      location.hash = `#/studio/series/${r.series_id}`;
    } catch (e) {
      go.disabled = false; mount(out, ); errToast(e);
      if (e.data?.upgrade) location.hash = '#/premium';
    }
  } }, '✨ Generar frutinovela');

  mount(view, 
    h('header.page-head', {}, h('h1', {}, '✨ Crear con IA'), h('p.muted', {}, st?.configured ? `Generaciones de hoy: ${st.quota.left} de ${st.quota.limit}` : '⚠️ La IA no está configurada en este servidor.')),
    h('section.panel', {}, h('h3', {}, '1. Tu idea'), idea),
    h('section.panel', {}, h('h3', {}, '2. Género'), h('div.chips.wrapchips', {}, M.genres.map((g) => h('button.chip' + (g === state.genre ? '.on' : ''), { onclick: (e) => { state.genre = g; [...e.target.parentNode.children].forEach((c) => c.classList.remove('on')); e.target.classList.add('on'); } }, g[0].toUpperCase() + g.slice(1))))),
    h('section.panel', {}, h('h3', {}, 'Categoría'), sel('', M.categories, state.category, (v) => { state.category = v; }, (c) => `${c.emoji} ${c.name}`)),
    h('section.panel', {}, h('h3', {}, '3. Personajes'), h('p.small.muted', {}, 'Toca una fruta para añadirla. Si no eliges ninguna, la IA inventa los personajes.'),
      h('div.fruit-pick', {}, M.fruits.map((f) => h('button.fp', { 'aria-label': `Añadir ${f.name}`, html: fruitSVG({ fruit: f.key, emotion: 'happy' }), onclick: () => addFruit(f) }))),
      charBox,
      h('button.btn.ghost', { onclick: () => aiCharacter((c) => { state.chars.push(c); paintChars(); }) }, '🪄 Crear personaje personalizado con IA'),
      h('button.btn.ghost', { onclick: () => characterEditor({ name: '', fruit: 'fresa', accessory: 'none', color: '', personality: '', pitch: 1, rate: 1 }, (c) => { state.chars.push(c); paintChars(); }) }, '🎨 Diseñar personaje a mano')),
    h('section.panel', {}, h('h3', {}, '4. Tamaño'),
      h('label', {}, `Episodios a generar (máx. ${lim.ai_max_episodes} en tu plan)`, h('input', { type: 'range', min: 1, max: lim.ai_max_episodes, value: 1, oninput: (e) => { state.episodes = +e.target.value; e.target.nextSibling.textContent = state.episodes; } }), h('output', {}, '1')),
      h('label', {}, 'Escenas por episodio', h('input', { type: 'range', min: 2, max: 6, value: 3, oninput: (e) => { state.scenes = +e.target.value; e.target.nextSibling.textContent = state.scenes; } }), h('output', {}, '3'))),
    go, out);
}

function aiCharacter(done) {
  const desc = h('textarea', { rows: 3, maxlength: 300, placeholder: 'Ej: una naranja millonaria, caprichosa, que siempre usa gafas oscuras' });
  const s = sheet('Personaje con IA', h('div.stack', {}, desc, h('button.btn', { onclick: async (e) => {
    e.target.disabled = true; e.target.textContent = 'Creando…';
    try { const r = await api('/ai/character', { method: 'POST', body: { description: desc.value } }); s.close(); characterEditor(r.character, done); toast('¡Personaje creado! Ajústalo si quieres.'); } catch (er) { e.target.disabled = false; e.target.textContent = 'Crear personaje'; errToast(er); }
  } }, 'Crear personaje')));
}

// ---------- editor de personaje (apariencia + voz) ----------
export function characterEditor(c0, onSave) {
  const M = meta();
  const c = { ...c0 };
  const pic = h('div.char-pic.big.tall');
  let name;
  const draw = () => { pic.innerHTML = fruitSVG({ fruit: c.fruit, color: c.color, accessory: c.accessory, emotion: 'happy', full: true, seed: name.value || c.name || 'x' }); };
  name = h('input', { value: c.name, maxlength: 24, placeholder: 'Nombre del personaje', oninput: () => draw() });
  const pers = h('textarea', { rows: 2, maxlength: 200, placeholder: 'Personalidad (ej: dulce pero traicionera)' }, c.personality || '');
  const voices = Voice.list();
  const pitch = h('input', { type: 'range', min: 0.5, max: 2, step: 0.05, value: c.pitch ?? 1 });
  const rate = h('input', { type: 'range', min: 0.6, max: 1.5, step: 0.05, value: c.rate ?? 1 });
  const voice = h('select', {}, h('option', { value: '' }, 'Automática'), ...voices.map((v) => h('option', { value: v, selected: v === c.voice }, v)));
  const color = h('input', { type: 'color', value: c.color || M.fruits.find((f) => f.key === c.fruit)?.color || '#ff3b5c', oninput: (e) => { c.color = e.target.value; draw(); } });
  const s = sheet(c0.name ? 'Editar personaje' : 'Nuevo personaje', h('div.stack', {}, pic,
    h('label', {}, 'Nombre', name),
    h('div.fruit-pick.sm', {}, M.fruits.map((f) => h('button.fp' + (c.fruit === f.key ? '.on' : ''), { 'aria-label': f.name, html: fruitSVG({ fruit: f.key, emotion: 'happy' }), onclick: (e) => { c.fruit = f.key; c.color = ''; color.value = f.color; [...e.currentTarget.parentNode.children].forEach((b) => b.classList.remove('on')); e.currentTarget.classList.add('on'); draw(); } }))),
    h('div.row', {}, h('label.grow', {}, 'Accesorio', sel('', M.accessories.map((a) => ({ key: a, name: a === 'none' ? 'Ninguno' : a[0].toUpperCase() + a.slice(1) })), c.accessory, (v) => { c.accessory = v; draw(); })), h('label', {}, 'Color', color)),
    h('label', {}, 'Personalidad', pers),
    h('h4', {}, '🎙️ Voz'), h('label', {}, 'Tono (grave ↔ agudo)', pitch), h('label', {}, 'Velocidad', rate),
    Voice.available ? h('label', {}, 'Voz del dispositivo', voice) : h('p.small.muted', {}, 'Este dispositivo no tiene síntesis de voz.'),
    Voice.available ? h('button.btn.ghost', { onclick: () => Voice.speak(`Hola, soy ${name.value || 'una fruta'} y esta es mi voz.`, { pitch: +pitch.value, rate: +rate.value, voice: voice.value, key: name.value }) }, '▶ Probar voz') : null,
    h('button.btn.lg', { onclick: () => {
      if (!name.value.trim()) return toast('Ponle un nombre');
      Voice.cancel();
      onSave({ ...c, name: name.value.trim(), personality: pers.value, pitch: +pitch.value, rate: +rate.value, voice: voice.value });
      s.close();
    } }, 'Guardar personaje')));
  draw();
}

// ---------- editor de serie ----------
export async function seriesEditor(view, id) {
  if (!session.user) return loginGate(view, 'Editor');
  mount(view, h('div.center', {}, spinner()));
  let d;
  try { d = await api(`/series/${id}`); } catch (e) { return mount(view, empty('😕', 'No se pudo abrir', e.message)); }
  if (!d.own) return mount(view, empty('🔒', 'Esta serie no es tuya', '', h('a.btn', { href: `#/s/${id}` }, 'Ver serie')));
  const M = meta();
  const s = { ...d.series };
  const reload = () => seriesEditor(view, id);
  const save = async (patch, msg = 'Guardado ✅') => { try { await api(`/series/${id}`, { method: 'PATCH', body: patch }); if (msg) toast(msg); return true; } catch (e) { errToast(e); if (e.data?.upgrade) location.hash = '#/premium'; return false; } };
  const title = h('input', { value: s.title, maxlength: 80 });
  const desc = h('textarea', { rows: 3, maxlength: 600 }, s.description);
  const tags = h('input', { value: s.tags.join(', '), placeholder: 'amor, mercado, drama' });
  const coverBox = h('div.cover-edit', {}, cover(s, 'big'));
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => { try { s.cover_img = await resizeImage(file.files[0], 600); coverBox.replaceChildren(cover(s, 'big')); } catch (e) { errToast(e); } } });
  const saveMeta = async () => {
    const ok = await save({ title: title.value, description: desc.value, category: s.category, tags: tags.value.split(',').map((t) => t.trim()).filter(Boolean), cover_fruit: s.cover_fruit, cover_color: s.cover_color, cover_img: s.cover_img, visibility: s.visibility, premium_only: s.premium_only });
    if (ok) reload();
  };
  const chars = d.characters;
  const saveChars = async (list) => { try { await api(`/series/${id}/characters`, { method: 'PUT', body: { characters: list } }); toast('Personajes guardados ✅'); reload(); } catch (e) { errToast(e); } };
  const eps = d.episodes;

  const moveEp = async (i, dir) => {
    const arr = eps.map((e) => ({ id: e.id, season: e.season }));
    const j = i + dir; if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    try { await api(`/series/${id}/reorder`, { method: 'POST', body: { order: arr } }); reload(); } catch (e) { errToast(e); }
  };
  const seasonEp = async (e) => {
    const arr = eps.map((x) => ({ id: x.id, season: x.id === e.id ? e.season + 1 : x.season }));
    arr.sort((a, b) => a.season - b.season);
    try { await api(`/series/${id}/reorder`, { method: 'POST', body: { order: arr } }); reload(); } catch (er) { errToast(er); }
  };

  mount(view, 
    h('header.page-head', {}, h('a.link', { href: '#/create' }, '← Estudio'), h('h1', {}, 'Editar serie'), h('span.chip.sm' + (s.status === 'published' ? '' : '.warn'), {}, s.status === 'published' ? 'Publicada' : 'Borrador')),
    h('section.panel', {}, h('h3', {}, 'Portada y datos'), coverBox,
      h('div.fruit-pick.sm', {}, M.fruits.map((f) => h('button.fp' + (s.cover_fruit === f.key ? '.on' : ''), { 'aria-label': f.name, html: fruitSVG({ fruit: f.key, emotion: 'love' }), onclick: () => { s.cover_fruit = f.key; s.cover_img = ''; s.cover_color = f.color; coverBox.replaceChildren(cover(s, 'big')); } }))),
      h('div.row', {}, h('label', {}, 'Color', h('input', { type: 'color', value: s.cover_color, oninput: (e) => { s.cover_color = e.target.value; coverBox.replaceChildren(cover(s, 'big')); } })), h('button.btn.ghost', { onclick: () => file.click() }, '🖼 Subir portada'), s.cover_img ? h('button.btn.ghost', { onclick: () => { s.cover_img = ''; coverBox.replaceChildren(cover(s, 'big')); } }, 'Quitar') : null), file,
      h('label', {}, 'Título', title), h('label', {}, 'Descripción', desc),
      h('label', {}, 'Categoría', sel('', M.categories, s.category, (v) => { s.category = v; }, (c) => `${c.emoji} ${c.name}`)), h('label', {}, 'Etiquetas (separadas por coma)', tags),
      h('label', {}, 'Privacidad', sel('', [{ key: 'public', name: '🌍 Pública' }, { key: 'unlisted', name: '🔗 No listada (solo con enlace)' }, { key: 'private', name: '🔒 Privada (solo tú)' }], s.visibility, (v) => { s.visibility = v; })),
      h('label.switch', {}, h('span', {}, '★ Contenido exclusivo (solo el 1.º episodio es gratis; requiere Premium)'), h('input', { type: 'checkbox', checked: s.premium_only, onchange: (e) => { s.premium_only = e.target.checked; } })),
      h('button.btn', { onclick: saveMeta }, 'Guardar datos')),
    h('section.panel', {}, h('div.rail-head', {}, h('h3', {}, 'Personajes'), h('button.btn.sm', { onclick: () => characterEditor({ name: '', fruit: 'fresa', accessory: 'none', color: '', personality: '', pitch: 1, rate: 1 }, (c) => saveChars([...chars, c])) }, '+ Añadir')),
      h('div.stack', {}, chars.map((c, i) => h('div.char-row', {}, h('div.char-pic', { html: fruitSVG({ fruit: c.fruit, color: c.color, accessory: c.accessory, emotion: 'happy' }) }), h('div.grow', {}, h('b', {}, c.name), h('div.small.muted.clamp2', {}, c.personality || 'Sin descripción')),
        h('button.icon-btn', { 'aria-label': 'Editar', onclick: () => characterEditor(c, (nc) => saveChars(chars.map((x, j) => (j === i ? { ...nc, id: c.id } : x)))) }, '✏️'),
        h('button.icon-btn', { 'aria-label': 'Quitar', onclick: async () => { if (await confirmDialog(`¿Quitar a ${c.name}? Sus líneas pasarán al narrador.`, 'Quitar', true)) saveChars(chars.filter((_, j) => j !== i)); } }, '🗑'))))),
    h('section.panel', {}, h('div.rail-head', {}, h('h3', {}, 'Episodios'), h('div.row', {}, h('button.btn.sm.ghost', { onclick: () => aiEpisode(id, chars, reload) }, '✨ Con IA'), h('button.btn.sm', { onclick: () => newEpisode(id, s, chars, eps) }, '+ Nuevo'))),
      eps.length ? h('div.stack', {}, eps.map((e, i) => h('div.ep-edit', {}, h('div.ep-edit-top', {}, h('span.ep-n', {}, `T${e.season}·${e.number}`), h('div.grow', {}, h('b', {}, e.title), h('div.small.muted', {}, e.status === 'published' ? `Publicado · 👁 ${fmt(e.views)}` : 'Borrador')),
        h('button.icon-btn', { 'aria-label': 'Subir', disabled: i === 0, onclick: () => moveEp(i, -1) }, '↑'), h('button.icon-btn', { 'aria-label': 'Bajar', disabled: i === eps.length - 1, onclick: () => moveEp(i, 1) }, '↓')),
        h('div.row.wrap', {}, h('a.btn.sm', { href: `#/studio/episode/${e.id}` }, '✏️ Editar'),
          h('button.btn.sm.ghost', { onclick: async () => { try { await api(`/episodes/${e.id}/${e.status === 'published' ? 'unpublish' : 'publish'}`, { method: 'POST', body: {} }); toast(e.status === 'published' ? 'Episodio oculto (borrador)' : '¡Episodio publicado! 🎉'); reload(); } catch (er) { errToast(er); } } }, e.status === 'published' ? 'Despublicar' : '🚀 Publicar'),
          h('button.btn.sm.ghost', { onclick: () => seasonEp(e) }, '→ Temp. +1'),
          h('button.btn.sm.danger.ghost', { onclick: async () => { if (await confirmDialog(`¿Eliminar "${e.title}"?`, 'Eliminar', true)) { await api(`/episodes/${e.id}`, { method: 'DELETE' }); reload(); } } }, 'Eliminar'))))) : empty('🎬', 'Sin episodios', 'Añade uno a mano o genéralo con IA.')),
    h('div.row.wrap', {}, h('a.btn.ghost', { href: `#/s/${id}` }, '👁 Ver como público'), h('button.btn.danger.ghost', { onclick: async () => { if (await confirmDialog('¿Eliminar esta serie y todos sus episodios?', 'Eliminar', true)) { await api(`/series/${id}`, { method: 'DELETE' }); toast('Serie eliminada'); location.hash = '#/create'; } } }, 'Eliminar serie')));
}

function newEpisode(seriesId, s, chars, eps) {
  const title = h('input', { placeholder: 'Título del episodio', maxlength: 80 });
  const season = h('input', { type: 'number', min: 1, max: 50, value: eps.length ? eps[eps.length - 1].season : 1 });
  const sh = sheet('Nuevo episodio', h('div.stack', {}, h('label', {}, 'Título', title), h('label', {}, 'Temporada', season), h('button.btn.lg', { onclick: async () => {
    try {
      const r = await api(`/series/${seriesId}/episodes`, { method: 'POST', body: { title: title.value, season: +season.value, scenes: [{ setting: 'calle', music: 'tranquila', narration: '', cast: chars.slice(0, 2).map((c) => c.name), lines: [{ who: chars[0]?.name || null, text: 'Escribe aquí el primer diálogo…', emotion: 'neutral' }] }] } });
      sh.close(); location.hash = `#/studio/episode/${r.id}`;
    } catch (e) { errToast(e); }
  } }, 'Crear y editar')));
}
function aiEpisode(seriesId, chars, done) {
  if (!chars.length) return toast('Añade al menos un personaje primero');
  const idea = h('textarea', { rows: 3, maxlength: 500, placeholder: 'Opcional: ¿qué debería pasar? (si lo dejas vacío, la IA propone un giro)' });
  const sc = h('input', { type: 'number', min: 2, max: 6, value: 3 });
  const s = sheet('Siguiente episodio con IA', h('div.stack', {}, idea, h('label', {}, 'Escenas', sc), h('button.btn.lg', { onclick: async (e) => {
    e.target.disabled = true; e.target.textContent = 'Escribiendo…';
    try { await api('/ai/episode', { method: 'POST', body: { series_id: seriesId, idea: idea.value, scenes: +sc.value } }); s.close(); toast('Episodio creado como borrador ✨'); done(); } catch (er) { e.target.disabled = false; e.target.textContent = 'Generar episodio'; errToast(er); if (er.data?.upgrade) location.hash = '#/premium'; }
  } }, 'Generar episodio')));
}

// ---------- editor de episodio ----------
export async function episodeEditor(view, id) {
  if (!session.user) return loginGate(view, 'Editor');
  mount(view, h('div.center', {}, spinner()));
  let d;
  try { d = await api(`/episodes/${id}`); } catch (e) { return mount(view, empty('😕', 'No se pudo abrir', e.message)); }
  if (!d.own) return mount(view, empty('🔒', 'Este episodio no es tuyo', ''));
  const M = meta();
  const ep = d.episode; const series = d.series; const chars = d.characters;
  const names = chars.map((c) => c.name);
  const scenes = JSON.parse(JSON.stringify(ep.scenes));
  let dirty = false;
  const mark = () => { dirty = true; saveBtn.classList.add('pulse'); };
  const title = h('input', { value: ep.title, maxlength: 80, oninput: mark });
  const syn = h('textarea', { rows: 2, maxlength: 400, oninput: mark }, ep.synopsis);
  const list = h('div.stack');
  const saveBtn = h('button.btn', { onclick: () => save() }, '💾 Guardar');
  const payload = () => ({ title: title.value, synopsis: syn.value, scenes });
  const save = async (quiet) => {
    try { await api(`/episodes/${id}`, { method: 'PATCH', body: payload() }); dirty = false; saveBtn.classList.remove('pulse'); if (!quiet) toast('Guardado ✅'); return true; } catch (e) { errToast(e); return false; }
  };
  const move = (arr, i, dir) => { const j = i + dir; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; mark(); paint(); };
  const whoOpts = (v) => [h('option', { value: '', selected: !v }, '🎙️ Narrador'), ...names.map((n) => h('option', { value: n, selected: n === v }, n))];

  const sceneCard = (sc, si) => {
    const lines = h('div.stack');
    const paintLines = () => lines.replaceChildren(...sc.lines.map((l, li) => h('div.line', {},
      h('div.line-top', {}, h('select', { onchange: (e) => { l.who = e.target.value || null; mark(); } }, whoOpts(l.who)),
        h('select', { onchange: (e) => { l.emotion = e.target.value; mark(); } }, M.emotions.map((x) => h('option', { value: x, selected: x === l.emotion }, { neutral: '😐 Normal', happy: '😄 Feliz', sad: '😢 Triste', angry: '😠 Enojado', shock: '😱 Sorpresa', love: '😍 Enamorado', scared: '😨 Miedo', sly: '😏 Pícaro' }[x]))),
        h('button.icon-btn', { 'aria-label': 'Subir línea', onclick: () => { move(sc.lines, li, -1); } }, '↑'), h('button.icon-btn', { 'aria-label': 'Bajar línea', onclick: () => { move(sc.lines, li, 1); } }, '↓'),
        h('button.icon-btn', { 'aria-label': 'Borrar línea', onclick: () => { sc.lines.splice(li, 1); mark(); paintLines(); } }, '🗑')),
      h('textarea', { rows: 2, maxlength: 300, value: l.text, placeholder: 'Diálogo…', oninput: (e) => { l.text = e.target.value; mark(); } }))));
    paintLines();
    const castBox = h('div.chips.wrapchips', {}, names.map((n) => h('button.chip.sm' + (sc.cast?.includes(n) ? '.on' : ''), { onclick: (e) => { sc.cast = sc.cast || []; const k = sc.cast.indexOf(n); if (k >= 0) sc.cast.splice(k, 1); else if (sc.cast.length < 4) sc.cast.push(n); else return toast('Máximo 4 personajes en pantalla'); e.target.classList.toggle('on'); mark(); } }, n)));
    return h('section.panel.scene', {}, h('div.rail-head', {}, h('h3', {}, `Escena ${si + 1}`), h('div.row', {}, h('button.icon-btn', { 'aria-label': 'Subir escena', onclick: () => move(scenes, si, -1) }, '↑'), h('button.icon-btn', { 'aria-label': 'Bajar escena', onclick: () => move(scenes, si, 1) }, '↓'),
      h('button.icon-btn', { 'aria-label': 'Duplicar', onclick: () => { scenes.splice(si + 1, 0, JSON.parse(JSON.stringify(sc))); mark(); paint(); } }, '⧉'),
      h('button.icon-btn', { 'aria-label': 'Borrar escena', onclick: async () => { if (scenes.length < 2) return toast('Un episodio necesita al menos una escena'); if (await confirmDialog('¿Borrar esta escena?', 'Borrar', true)) { scenes.splice(si, 1); mark(); paint(); } } }, '🗑'))),
    h('div.row', {}, h('label.grow', {}, 'Escenario', sel('', M.settings, sc.setting, (v) => { sc.setting = v; mark(); }, (x) => `${x.emoji} ${x.name}`)), h('label.grow', {}, '🎵 Música', sel('', M.music, sc.music, (v) => { sc.music = v; mark(); }))),
    h('label', {}, 'Narración (opcional)', h('input', { value: sc.narration || '', maxlength: 300, oninput: (e) => { sc.narration = e.target.value; mark(); } })),
    h('div', {}, h('small.muted', {}, 'En pantalla (además de quienes hablan)'), castBox),
    lines,
    h('div.row.wrap', {}, h('button.btn.sm.ghost', { onclick: () => { sc.lines.push({ who: names[0] || null, text: '', emotion: 'neutral' }); mark(); paintLines(); } }, '+ Línea'), h('button.btn.sm.ghost', { onclick: () => aiScene(sc, si) }, '✨ Reescribir con IA')));
  };

  const aiScene = (sc) => {
    const ins = h('textarea', { rows: 2, maxlength: 300, placeholder: 'Ej: haz que discutan más fuerte y que Bruno confiese su secreto' });
    const s = sheet('Reescribir escena con IA', h('div.stack', {}, h('p.small.muted', {}, 'Primero guardamos tus cambios. La IA propondrá nuevos diálogos y tú decides si los usas.'), ins, h('button.btn.lg', { onclick: async (e) => {
      e.target.disabled = true; e.target.textContent = 'Escribiendo…';
      try {
        if (!(await save(true))) throw new Error('No se pudo guardar antes de generar.');
        const r = await api('/ai/scene', { method: 'POST', body: { series_id: series.id, scene: sc, instruction: ins.value, synopsis: syn.value } });
        s.close();
        const keep = await confirmDialog(`La IA propone ${r.scene.lines.length} líneas nuevas. ¿Reemplazar la escena actual?\n\n${r.scene.lines.slice(0, 3).map((l) => `${l.who || 'Narrador'}: ${l.text}`).join('\n')}…`, 'Reemplazar');
        if (keep) { Object.assign(sc, r.scene); mark(); paint(); }
      } catch (er) { e.target.disabled = false; e.target.textContent = 'Generar'; errToast(er); if (er.data?.upgrade) location.hash = '#/premium'; }
    } }, 'Generar')));
  };

  const paint = () => list.replaceChildren(...scenes.map(sceneCard), h('button.btn.ghost.block', { onclick: () => { scenes.push({ setting: scenes.at(-1)?.setting || 'calle', music: 'tranquila', narration: '', cast: [], lines: [{ who: names[0] || null, text: '', emotion: 'neutral' }] }); mark(); paint(); } }, '+ Añadir escena'));
  paint();

  mount(view, 
    h('header.page-head', {}, h('a.link', { href: `#/studio/series/${series.id}` }, `← ${series.title}`), h('h1', {}, `T${ep.season}·E${ep.number}`), h('span.chip.sm' + (ep.status === 'published' ? '' : '.warn'), {}, ep.status === 'published' ? 'Publicado' : 'Borrador')),
    h('section.panel', {}, h('label', {}, 'Título', title), h('label', {}, 'Sinopsis', syn), h('p.small.muted', {}, 'Los subtítulos se generan solos desde tus diálogos; cada espectador puede activarlos o no.')),
    list,
    h('div.sticky-actions', {}, saveBtn,
      h('button.btn.ghost', { onclick: () => {
        const clean = scenes.filter((s) => s.lines.some((l) => l.text.trim()) || s.narration?.trim()).map((s) => ({ ...s, lines: s.lines.filter((l) => l.text.trim()) }));
        if (!clean.length) return toast('Escribe algún diálogo para previsualizar');
        openPlayer({ preview: { episode: { ...ep, title: title.value, synopsis: syn.value, scenes: clean }, series, characters: chars }, onExit: closePlayer });
      } }, '▶ Previsualizar'),
      h('button.btn', { onclick: async () => {
        if (!(await save(true))) return;
        try { await api(`/episodes/${id}/publish`, { method: 'POST', body: {} }); toast('¡Publicado! 🎉'); location.hash = `#/s/${series.id}`; } catch (e) { errToast(e); }
      } }, ep.status === 'published' ? '🚀 Guardar y mantener' : '🚀 Publicar')));
  window.onbeforeunload = () => (dirty ? 'Tienes cambios sin guardar' : undefined);
  view._cleanup = () => { window.onbeforeunload = null; };
}
