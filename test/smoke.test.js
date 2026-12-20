// Prueba de punta a punta contra el servidor real (proceso hijo + base de datos temporal).
// La IA se prueba contra un servidor falso que imita la API de Anthropic (no se consume nada real).
import { spawn } from 'node:child_process';
import http from 'node:http';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 3200 + Math.floor(Math.random() * 500);
const MOCK = PORT + 1000;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fn-'));
const base = `http://localhost:${PORT}`;
let lastPrompt = '';
let aiMode = 'ok';

const mock = http.createServer((req, res) => {
  let b = '';
  req.on('data', (c) => (b += c));
  req.on('end', () => {
    const body = JSON.parse(b || '{}');
    lastPrompt = body.messages?.[0]?.content || '';
    if (aiMode === 'fail') { res.writeHead(500); return res.end('boom'); }
    let out;
    if (lastPrompt.includes('Diseña un personaje')) out = { name: 'Naranja Diva', fruit: 'naranja', accessory: 'gafas', color: '#ff9a1f', personality: 'Millonaria y caprichosa', pitch: 1.4, rate: 1.1 };
    else if (lastPrompt.includes('Escena actual')) out = { scene: { setting: 'mansion', music: 'drama', narration: '', lines: [{ who: 'Fresita', text: 'Nueva línea dramática.', emotion: 'angry' }, { who: 'Inventado', text: 'Yo no existo', emotion: 'xx' }] } };
    else if (lastPrompt.includes('Continúa la serie')) out = { title: 'El regreso', synopsis: 'Todo cambia.', scenes: [{ setting: 'calle', music: 'accion', lines: [{ who: 'Fresita', text: 'Volví.', emotion: 'sly' }] }] };
    else out = {
      title: 'Drama en el Mercado', description: 'Una historia jugosa.', category: 'romance', tags: ['amor'],
      characters: [{ name: 'Fresita', fruit: 'fresa', accessory: 'lazo', personality: 'dulce', pitch: 1.5, rate: 1 }, { name: 'Mango', fruit: 'mango', accessory: 'gafas', personality: 'misterioso', pitch: 0.8, rate: 1 }],
      episodes: [
        { title: 'Primer encuentro', synopsis: 'Se conocen.', scenes: [{ setting: 'mercado', music: 'romance', narration: 'Un día soleado.', lines: [{ who: 'Fresita', text: 'Hola, Mango.', emotion: 'happy' }, { who: 'Mango', text: 'Hola, Fresita.', emotion: 'love' }] }, { setting: 'noche', music: 'suspenso', lines: [{ who: null, text: 'Alguien los observaba.', emotion: 'neutral' }] }] },
        { title: 'Secretos', synopsis: 'Todo se revela.', scenes: [{ setting: 'mansion', music: 'drama', lines: [{ who: 'Mango', text: 'Debo confesarte algo.', emotion: 'sad' }] }] },
      ],
    };
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ content: [{ type: 'text', text: `Aquí tienes:\n${JSON.stringify(out)}` }] }));
  });
});
await new Promise((r) => mock.listen(MOCK, r));

const srv = spawn('node', ['server/index.js'], {
  env: { ...process.env, PORT: String(PORT), DB_PATH: path.join(dir, 't.db'), ADMIN_PASSWORD: 'admin-pass-123', ANTHROPIC_API_KEY: 'test', ANTHROPIC_BASE_URL: `http://localhost:${MOCK}`, DEV_FREE_PREMIUM: '1', JWT_SECRET: 'x'.repeat(32) },
  stdio: ['ignore', 'pipe', 'pipe'],
});
srv.stderr.on('data', () => {});
await new Promise((res, rej) => { srv.stdout.on('data', (d) => String(d).includes('Frutinovelas en') && res()); setTimeout(() => rej(new Error('servidor no arrancó')), 8000); });

let passed = 0;
async function call(method, p, body, token) {
  const r = await fetch(base + p, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let j = {}; try { j = await r.json(); } catch { /* */ }
  return { s: r.status, j };
}
const t = async (name, fn) => { try { await fn(); passed++; console.log('  ✓', name); } catch (e) { console.error('  ✗', name, '\n   ', e.message); process.exitCode = 1; } };

try {
  let A; let B; let admin; let seriesId; let epIds;
  await t('salud y metadatos', async () => {
    assert.equal((await call('GET', '/api/health')).j.ok, true);
    const m = (await call('GET', '/api/meta')).j;
    assert.equal(m.categories.length, 10); assert.ok(m.fruits.length >= 14);
  });
  await t('home trae contenido sembrado sin métricas inventadas', async () => {
    const h = (await call('GET', '/api/home')).j;
    assert.ok(h.popular.length >= 5); assert.ok(h.latest.length >= 5); assert.equal(h.popular[0].views, 0); assert.equal(h.categories.length, 10);
  });
  await t('registro, login y validaciones', async () => {
    assert.equal((await call('POST', '/api/auth/register', { username: 'a', email: 'x', password: '1' })).s, 400);
    const r = await call('POST', '/api/auth/register', { username: 'ana', email: 'ana@x.com', password: 'secreto123', display_name: 'Ana' });
    assert.equal(r.s, 201); A = r.j;
    assert.equal((await call('POST', '/api/auth/register', { username: 'ANA', email: 'otra@x.com', password: 'secreto123' })).s, 409);
    assert.equal((await call('POST', '/api/auth/login', { login: 'ana', password: 'mala' })).s, 401);
    assert.equal((await call('POST', '/api/auth/login', { login: 'ana@x.com', password: 'secreto123' })).s, 200);
    const b = await call('POST', '/api/auth/register', { username: 'beto', email: 'beto@x.com', password: 'secreto123' }); B = b.j;
    admin = (await call('POST', '/api/auth/login', { login: 'frutinovelas', password: 'admin-pass-123' })).j;
    assert.equal(admin.user.role, 'admin');
    assert.equal((await call('GET', '/api/me')).s, 401);
  });
  await t('moderación bloquea lenguaje no permitido', async () => {
    const r = await call('POST', '/api/series', { title: 'Contenido porno', category: 'romance' }, A.token);
    assert.equal(r.s, 422);
  });
  await t('IA: serie completa (con cuota) crea borrador con personajes y episodios', async () => {
    const r = await call('POST', '/api/ai/series', { idea: 'Fresita y Mango en el mercado', genre: 'romance', category: 'romance', characters: [{ name: 'Fresita', fruit: 'fresa', accessory: 'corona', pitch: 1.7 }], episodes: 5, scenes: 2 }, A.token);
    assert.equal(r.s, 201, JSON.stringify(r.j)); seriesId = r.j.series_id;
    assert.equal(r.j.episode_ids.length, 2);
    assert.ok(lastPrompt.includes('Fresita'));
    const s = (await call('GET', `/api/series/${seriesId}`, null, A.token)).j;
    assert.equal(s.characters.length, 2); assert.equal(s.characters.find((c) => c.name === 'Fresita').accessory, 'corona');
    assert.equal(s.series.status, 'draft'); epIds = s.episodes.map((e) => e.id);
    assert.equal((await call('GET', `/api/series/${seriesId}`, null, B.token)).s, 404, 'borrador no visible para otros');
    assert.equal((await call('GET', `/api/series/${seriesId}`)).s, 404);
  });
  await t('IA: límite del plan gratis (máx. 2 episodios) y cuota diaria', async () => {
    const st = (await call('GET', '/api/ai/status', null, A.token)).j;
    assert.equal(st.quota.used, 1); assert.equal(st.quota.limit, 5);
    aiMode = 'fail';
    const bad = await call('POST', '/api/ai/series', { idea: 'Una idea cualquiera larga' }, A.token);
    assert.equal(bad.s, 502);
    assert.equal((await call('GET', '/api/ai/status', null, A.token)).j.quota.used, 1, 'se devuelve la cuota si la IA falla');
    aiMode = 'ok';
  });
  await t('IA: personaje, reescritura de escena y siguiente episodio', async () => {
    const c = await call('POST', '/api/ai/character', { description: 'una naranja millonaria' }, A.token);
    assert.equal(c.j.character.fruit, 'naranja');
    const sc = await call('POST', '/api/ai/scene', { series_id: seriesId, scene: { setting: 'calle', lines: [{ who: 'Fresita', text: 'x' }] }, instruction: 'más drama' }, A.token);
    assert.equal(sc.j.scene.lines.length, 2); assert.equal(sc.j.scene.lines[1].who, null, 'personaje inventado pasa a narrador'); assert.equal(sc.j.scene.lines[1].emotion, 'neutral');
    const ep = await call('POST', '/api/ai/episode', { series_id: seriesId, idea: 'regreso' }, A.token);
    assert.equal(ep.s, 201); epIds.push(ep.j.episode_id);
    assert.equal((await call('POST', '/api/ai/scene', { series_id: seriesId, scene: {} }, B.token)).s, 403);
  });
  await t('IA: la cuota se agota y ofrece Premium', async () => {
    let last;
    for (let i = 0; i < 4; i++) last = await call('POST', '/api/ai/character', { description: 'una banana detective' }, A.token);
    assert.equal(last.s, 402); assert.equal(last.j.upgrade, true);
  });
  await t('editar y publicar episodio notifica a seguidores', async () => {
    await call('POST', `/api/users/ana/follow`, {}, B.token);
    const e = await call('PATCH', `/api/episodes/${epIds[0]}`, { title: 'Editado', scenes: [{ setting: 'playa', music: 'comedia', cast: ['Mango'], lines: [{ who: 'Mango', text: 'Hola mundo', emotion: 'happy' }] }] }, A.token);
    assert.equal(e.s, 200);
    assert.equal((await call('POST', `/api/episodes/${epIds[0]}/publish`, {}, B.token)).s, 403);
    assert.equal((await call('POST', `/api/episodes/${epIds[0]}/publish`, {}, A.token)).s, 200);
    const n = (await call('GET', '/api/notifications', null, B.token)).j.notifications;
    assert.ok(n.some((x) => x.type === 'episode' && x.text.includes('Editado')));
    const pub = (await call('GET', `/api/series/${seriesId}`)).j;
    assert.equal(pub.series.status, 'published'); assert.equal(pub.episodes.length, 1);
  });
  await t('ver episodio: vistas, likes, comentarios, seguir, favoritos, historial', async () => {
    const ep = (await call('GET', `/api/episodes/${epIds[0]}`, null, B.token)).j;
    assert.equal(ep.episode.scenes[0].lines[0].text, 'Hola mundo'); assert.equal(ep.next, null);
    assert.equal((await call('POST', `/api/episodes/${epIds[0]}/view`, {}, B.token)).j.counted, true);
    assert.equal((await call('POST', `/api/episodes/${epIds[0]}/view`, {}, B.token)).j.counted, false);
    assert.equal((await call('POST', `/api/episodes/${epIds[0]}/like`, {}, B.token)).j.likes, 1);
    assert.equal((await call('POST', `/api/episodes/${epIds[0]}/like`, {})).s, 401);
    assert.equal((await call('POST', `/api/episodes/${epIds[0]}/comments`, { text: '¡Me encantó!' }, B.token)).s, 201);
    assert.equal((await call('POST', `/api/episodes/${epIds[0]}/comments`, { text: 'eres un nazi' }, B.token)).s, 422);
    const cm = (await call('GET', `/api/episodes/${epIds[0]}/comments`, null, B.token)).j.comments; assert.equal(cm.length, 1); assert.equal(cm[0].mine, true);
    assert.equal((await call('POST', `/api/series/${seriesId}/follow`, {}, B.token)).j.following, true);
    assert.equal((await call('POST', `/api/series/${seriesId}/favorite`, {}, B.token)).j.favorite, true);
    await call('POST', '/api/history', { episode_id: epIds[0], scene: 0, completed: true }, B.token);
    assert.equal((await call('GET', '/api/me/history', null, B.token)).j.history.length, 1);
    assert.equal((await call('GET', '/api/me/favorites', null, B.token)).j.series.length, 1);
    const s = (await call('GET', `/api/series/${seriesId}`, null, B.token)).j.series; assert.equal(s.views, 1); assert.equal(s.likes, 1);
    const pf = (await call('GET', '/api/users/ana', null, B.token)).j; assert.equal(pf.stats.likes_received, 1); assert.equal(pf.stats.comments_received, 1); assert.equal(pf.stats.followers, 1);
    const own = await call('POST', `/api/episodes/${epIds[0]}/view`, {}, A.token); assert.equal(own.s, 200);
  });
  await t('continuar viendo, búsqueda, ranking, recomendaciones y feed', async () => {
    const h = (await call('GET', '/api/home', null, B.token)).j;
    assert.ok(h.recommended.length > 0);
    const q = (await call('GET', '/api/search?q=' + encodeURIComponent('amor prohibido'))).j; assert.ok(q.series.length > 0);
    const q2 = (await call('GET', '/api/search?q=colegio')).j; assert.equal(q2.series[0].title, 'Instituto Fruta Verde');
    const q3 = (await call('GET', '/api/search?q=banano')).j; assert.ok(q3.series.some((s) => s.title.includes('Banano')));
    const rk = (await call('GET', '/api/creators/ranking')).j.creators; assert.ok(rk.length >= 2);
    const f = (await call('GET', '/api/feed', null, B.token)).j; assert.ok(f.ids.length >= 5);
    assert.ok((await call('GET', '/api/creators/discover', null, B.token)).j.creators.length >= 1);
    assert.equal((await call('GET', '/api/series?category=terror')).j.series.length, 1);
  });
  await t('listas personalizadas', async () => {
    const l = (await call('POST', '/api/lists', { name: 'Para llorar' }, B.token)).j;
    assert.equal((await call('POST', `/api/lists/${l.id}/items`, { series_id: seriesId }, B.token)).s, 201);
    assert.equal((await call('GET', `/api/lists/${l.id}`, null, B.token)).j.series.length, 1);
    assert.equal((await call('GET', `/api/lists/${l.id}`, null, A.token)).s, 404);
  });
  await t('privacidad: serie privada y perfil privado', async () => {
    await call('PATCH', `/api/series/${seriesId}`, { visibility: 'private' }, A.token);
    assert.equal((await call('GET', `/api/series/${seriesId}`, null, B.token)).s, 404);
    assert.ok(!(await call('GET', '/api/home')).j.popular.some((s) => s.id === seriesId));
    await call('PATCH', `/api/series/${seriesId}`, { visibility: 'unlisted' }, A.token);
    assert.equal((await call('GET', `/api/series/${seriesId}`, null, B.token)).s, 200);
    assert.ok(!(await call('GET', '/api/home')).j.popular.some((s) => s.id === seriesId), 'no listada no aparece en inicio');
    await call('PATCH', `/api/series/${seriesId}`, { visibility: 'public' }, A.token);
    await call('PATCH', '/api/me', { private_profile: true }, A.token);
    assert.equal((await call('GET', '/api/users/ana', null, B.token)).j.private, true);
    await call('PATCH', '/api/me', { private_profile: false }, A.token);
  });
  await t('denuncias: ocultado automático con 3 denunciantes y revisión de admin', async () => {
    const mk = async (n) => (await call('POST', '/api/auth/register', { username: n, email: `${n}@x.com`, password: 'secreto123' })).j;
    const [r1, r2, r3] = [await mk('rep1'), await mk('rep2'), await mk('rep3')];
    for (const r of [r1, r2, r3]) assert.equal((await call('POST', '/api/reports', { target_type: 'series', target_id: seriesId, reason: 'Spam o engaño' }, r.token)).s, 201);
    assert.equal((await call('POST', '/api/reports', { target_type: 'series', target_id: seriesId, reason: 'Spam' }, r3.token)).s, 409);
    assert.equal((await call('GET', `/api/series/${seriesId}`)).s, 404, 'oculta al público');
    assert.equal((await call('GET', `/api/series/${seriesId}`, null, A.token)).s, 200, 'el autor aún la ve');
    assert.equal((await call('GET', '/api/admin/reports', null, A.token)).s, 403);
    const rp = (await call('GET', '/api/admin/reports', null, admin.token)).j.reports; assert.equal(rp[0].n, 3);
    assert.equal((await call('POST', '/api/admin/reports/resolve', { target_type: 'series', target_id: seriesId, action: 'dismiss' }, admin.token)).s, 200);
    assert.equal((await call('GET', `/api/series/${seriesId}`)).s, 200, 'restaurada');
  });
  await t('premium: contenido exclusivo requiere plan; pagos no están conectados', async () => {
    assert.equal((await call('PATCH', `/api/series/${seriesId}`, { premium_only: true }, B.token)).s, 403);
    const r = await call('PATCH', `/api/series/${seriesId}`, { premium_only: true }, A.token);
    assert.equal(r.s, 402); assert.equal(r.j.upgrade, true);
    assert.equal((await call('GET', '/api/billing/plans')).j.payments_enabled, false);
    await call('POST', '/api/billing/checkout', {}, A.token);
    assert.equal((await call('PATCH', `/api/series/${seriesId}`, { premium_only: true }, A.token)).s, 200);
    assert.equal((await call('PATCH', '/api/me', { accent: '#9b5de5' }, B.token)).s, 402);
    assert.equal((await call('PATCH', '/api/me', { accent: '#9b5de5' }, A.token)).s, 200);
    const e2 = epIds[1]; await call('POST', `/api/episodes/${e2}/publish`, {}, A.token);
    const locked = (await call('GET', `/api/episodes/${e2}`, null, B.token)).j; assert.equal(locked.locked, true); assert.equal(locked.episode.scenes.length, 0);
    assert.equal((await call('GET', `/api/episodes/${epIds[0]}`, null, B.token)).j.locked, false, 'el primer episodio es libre');
    assert.equal((await call('GET', `/api/episodes/${e2}`, null, A.token)).j.locked, false);
  });
  await t('personajes: renombrar actualiza las escenas; reordenar temporadas', async () => {
    const s = (await call('GET', `/api/series/${seriesId}`, null, A.token)).j;
    const chars = s.characters.map((c) => (c.name === 'Mango' ? { ...c, name: 'Mangazo' } : c));
    assert.equal((await call('PUT', `/api/series/${seriesId}/characters`, { characters: chars }, A.token)).s, 200);
    const ep = (await call('GET', `/api/episodes/${epIds[0]}`, null, A.token)).j.episode;
    assert.equal(ep.scenes[0].lines[0].who, 'Mangazo');
    const all = (await call('GET', `/api/series/${seriesId}`, null, A.token)).j.episodes;
    await call('POST', `/api/series/${seriesId}/reorder`, { order: [{ id: all[1].id, season: 1 }, { id: all[0].id, season: 2 }, ...all.slice(2).map((e) => ({ id: e.id, season: 2 }))] }, A.token);
    const after = (await call('GET', `/api/series/${seriesId}`, null, A.token)).j.episodes;
    assert.equal(after[0].id, all[1].id); assert.equal(after[1].season, 2);
  });
  await t('seguridad: no se puede editar lo ajeno, token manipulado, imágenes inválidas', async () => {
    assert.equal((await call('PATCH', `/api/series/${seriesId}`, { title: 'hack' }, B.token)).s, 403);
    assert.equal((await call('DELETE', `/api/series/${seriesId}`, null, B.token)).s, 403);
    assert.equal((await call('GET', '/api/me', null, A.token + 'x')).s, 401);
    assert.equal((await call('PATCH', '/api/me', { avatar: 'data:text/html;base64,AAAA' }, A.token)).s, 400);
    assert.equal((await call('PATCH', '/api/me', { bio: 'x'.repeat(500) }, A.token)).j.user.bio.length, 200);
  });
  await t('suspender autor oculta su contenido; borrar cuenta', async () => {
    await call('POST', '/api/admin/users/' + (A.user.id) + '/ban', { banned: true }, admin.token);
    assert.equal((await call('GET', '/api/me', null, A.token)).s, 401);
    assert.equal((await call('GET', `/api/series/${seriesId}`)).s, 404);
    assert.equal((await call('DELETE', '/api/me', { password: 'secreto123' }, B.token)).s, 200);
  });
  await t('el cliente estático se sirve', async () => {
    const r = await fetch(base + '/'); assert.equal(r.status, 200); assert.ok((await r.text()).includes('Frutinovelas'));
    assert.equal((await fetch(base + '/js/app.js')).status, 200);
    assert.equal((await fetch(base + '/manifest.webmanifest')).status, 200);
  });
} finally {
  srv.kill(); mock.close(); fs.rmSync(dir, { recursive: true, force: true });
  console.log(`\n${passed} pruebas OK${process.exitCode ? ' — HAY FALLOS' : ''}`);
}
