import { Router } from 'express';
import { get, all } from '../db.js';
import { requireUser, wrap, assertClean, rateLimit } from '../security.js';
import {
  HttpError, bad, cleanText, cleanCharacter, cleanColor, sanitizeScenes, sceneTexts, CATEGORY_KEYS, GENRES, FRUIT_KEYS, PLANS,
} from '../content.js';
import * as ai from '../ai.js';
import { createSeries, createEpisode, charsOf } from './series.js';
import { seriesById } from '../queries.js';

const r = Router();

r.get('/ai/status', requireUser, (req, res) => {
  res.json({ configured: ai.aiConfigured(), quota: ai.quota(req.user), limits: PLANS[req.user.plan] || PLANS.free });
});

// Ejecuta una generación descontando cuota; si falla, devuelve la cuota.
async function metered(user, fn) {
  if (!ai.aiConfigured()) throw new HttpError(503, 'La IA no está configurada en este servidor (falta ANTHROPIC_API_KEY).');
  ai.consume(user);
  try { return await fn(); } catch (e) { ai.refund(user); throw e; }
}

function ownSeries(req, id) {
  const s = seriesById(+id);
  if (!s || s.status === 'removed') throw new HttpError(404, 'Serie no encontrada.');
  if (s.user_id !== req.user.id) throw new HttpError(403, 'Esta serie no es tuya.');
  return s;
}

// Serie completa: crea borrador con personajes y episodios.
r.post('/ai/series', requireUser, rateLimit('ai', 20, 600e3), wrap(async (req, res) => {
  const idea = cleanText(req.body.idea, 800);
  if (idea.length < 10) throw bad('Cuéntame tu idea con un poco más de detalle (mínimo 10 caracteres).');
  const genre = GENRES.includes(req.body.genre) ? req.body.genre : 'romance';
  const category = CATEGORY_KEYS.includes(req.body.category) ? req.body.category : 'romance';
  const lim = PLANS[req.user.plan] || PLANS.free;
  const episodes = Math.min(lim.ai_max_episodes, Math.max(1, parseInt(req.body.episodes, 10) || 1));
  const scenes = Math.min(6, Math.max(2, parseInt(req.body.scenes, 10) || 3));
  const chars = (Array.isArray(req.body.characters) ? req.body.characters : []).slice(0, 8).map(cleanCharacter);
  assertClean([idea, ...chars.flatMap((c) => [c.name, c.personality])], 'Tu idea');

  const out = await metered(req.user, async () => {
    const raw = await ai.generateSeries({ idea, genre, category, characters: chars, episodes, scenes });
    // Personajes: los del usuario (conservan voz/color) + los nuevos que sugiera la IA.
    const byName = new Map(chars.map((c) => [c.name.toLowerCase(), c]));
    for (const c of (Array.isArray(raw.characters) ? raw.characters : []).slice(0, 10)) {
      if (!c?.name) continue;
      const k = String(c.name).toLowerCase();
      if (byName.has(k)) {
        const mine = byName.get(k);
        if (!mine.personality && c.personality) mine.personality = cleanText(c.personality, 200);
        if (!mine.pitch || mine.pitch === 1) mine.pitch = cleanCharacter({ ...mine, pitch: c.pitch }).pitch;
      } else if (byName.size < 10) {
        byName.set(k, cleanCharacter(c));
      }
    }
    const finalChars = [...byName.values()].map((c) => ({ ...c, id: null }));
    if (!finalChars.length) throw new HttpError(502, 'La IA no creó personajes. Inténtalo de nuevo.');
    const names = new Set(finalChars.map((c) => c.name));
    const eps = (Array.isArray(raw.episodes) ? raw.episodes : []).slice(0, episodes).map((e) => ({
      title: cleanText(e.title, 80), synopsis: cleanText(e.synopsis, 400), scenes: sanitizeScenes(e.scenes || [], names),
    })).filter((e) => e.scenes.length && e.scenes.every((s) => s.lines.length || s.narration));
    if (!eps.length) throw new HttpError(502, 'La IA no generó episodios válidos. Inténtalo de nuevo.');
    const meta = {
      title: cleanText(raw.title, 80) || 'Mi frutinovela', description: cleanText(raw.description, 600),
      category: CATEGORY_KEYS.includes(raw.category) ? raw.category : category,
      tags: Array.isArray(raw.tags) ? raw.tags : [],
      cover_fruit: finalChars[0].fruit, cover_color: cleanColor(finalChars[0].color, '#ff3d81'),
    };
    assertClean([meta.title, meta.description, ...eps.flatMap((e) => [e.title, e.synopsis, ...sceneTexts(e.scenes)])], 'El texto generado');
    return { meta, finalChars, eps };
  });

  const id = createSeries(req.user, { ...out.meta, characters: out.finalChars }, { ai: true });
  const series = seriesById(id);
  const epIds = out.eps.map((e) => createEpisode(series, e));
  res.status(201).json({ series_id: id, episode_ids: epIds, quota: ai.quota(req.user) });
}));

// Personaje personalizado a partir de una descripción.
r.post('/ai/character', requireUser, rateLimit('ai', 30, 600e3), wrap(async (req, res) => {
  const description = cleanText(req.body.description, 300);
  if (description.length < 5) throw bad('Describe a tu personaje (ej: "una fresa millonaria y caprichosa").');
  assertClean(description, 'La descripción');
  const fruit = FRUIT_KEYS.includes(req.body.fruit) ? req.body.fruit : '';
  const raw = await metered(req.user, () => ai.generateCharacter({ description, fruit }));
  const c = cleanCharacter({ ...raw, fruit: fruit || raw.fruit });
  assertClean([c.name, c.personality], 'El personaje');
  res.json({ character: c, quota: ai.quota(req.user) });
}));

// Reescribe una escena (no la guarda: el editor decide).
r.post('/ai/scene', requireUser, rateLimit('ai', 40, 600e3), wrap(async (req, res) => {
  const s = ownSeries(req, req.body.series_id);
  const characters = charsOf(s.id);
  const names = new Set(characters.map((c) => c.name));
  const scene = sanitizeScenes([req.body.scene || {}], names)[0];
  const instruction = cleanText(req.body.instruction, 300);
  assertClean(instruction || 'x', 'La instrucción');
  const raw = await metered(req.user, () => ai.rewriteScene({ series: s, characters, scene, instruction, prevSynopsis: cleanText(req.body.synopsis, 300) }));
  const out = sanitizeScenes([raw.scene || raw], names)[0];
  if (!out || !out.lines.length) throw new HttpError(502, 'La IA no devolvió una escena válida. Inténtalo de nuevo.');
  assertClean(sceneTexts([out]), 'El texto generado');
  res.json({ scene: out, quota: ai.quota(req.user) });
}));

// Siguiente episodio de una serie existente.
r.post('/ai/episode', requireUser, rateLimit('ai', 20, 600e3), wrap(async (req, res) => {
  const s = ownSeries(req, req.body.series_id);
  const characters = charsOf(s.id);
  if (!characters.length) throw bad('Agrega personajes a la serie primero.');
  const idea = cleanText(req.body.idea, 500);
  assertClean(idea || 'x', 'La idea');
  const previous = all('SELECT season, number, title, synopsis FROM episodes WHERE series_id=? ORDER BY season, number DESC LIMIT 5', s.id).reverse();
  const scenes = Math.min(6, Math.max(2, parseInt(req.body.scenes, 10) || 3));
  const names = new Set(characters.map((c) => c.name));
  const ep = await metered(req.user, async () => {
    const raw = await ai.generateEpisode({ series: s, characters, previous, idea, scenes });
    const sc = sanitizeScenes(raw.scenes || [], names);
    if (!sc.length) throw new HttpError(502, 'La IA no generó escenas válidas. Inténtalo de nuevo.');
    const e = { title: cleanText(raw.title, 80), synopsis: cleanText(raw.synopsis, 400), season: previous.at(-1)?.season || 1, scenes: sc };
    assertClean([e.title, e.synopsis, ...sceneTexts(sc)], 'El texto generado');
    return e;
  });
  const id = createEpisode(s, ep);
  res.status(201).json({ episode_id: id, quota: ai.quota(req.user) });
}));

export default r;
