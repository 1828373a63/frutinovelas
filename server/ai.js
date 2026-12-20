import { get, run } from './db.js';
import { HttpError, CATEGORY_KEYS, FRUIT_KEYS, SETTING_KEYS, MUSIC_KEYS, EMOTIONS, ACCESSORIES, PLANS } from './content.js';

// Proveedor de texto: API de Anthropic (Claude). Sin ANTHROPIC_API_KEY la IA responde 503 con un mensaje claro.
// Imágenes y voces: los personajes se dibujan como SVG paramétricos en el cliente y las voces usan síntesis del
// dispositivo (Web Speech). Para imágenes/voz generativas de un proveedor externo, ver ARQUITECTURA.md.
const BASE = process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com';
const MODEL = process.env.FRUTI_AI_MODEL || 'claude-sonnet-5-5';

export const aiConfigured = () => !!process.env.ANTHROPIC_API_KEY;

export function quota(user) {
  const day = new Date().toISOString().slice(0, 10);
  const limit = (PLANS[user.plan] || PLANS.free).ai_daily;
  const used = get('SELECT n FROM ai_usage WHERE user_id=? AND day=?', user.id, day)?.n || 0;
  return { day, limit, used, left: Math.max(0, limit - used) };
}
export function consume(user) {
  const q = quota(user);
  if (q.left <= 0) throw new HttpError(402, `Llegaste a tu límite diario de ${q.limit} generaciones con IA. Vuelve mañana o pásate a Premium.`, { upgrade: true });
  run(`INSERT INTO ai_usage(user_id,day,n) VALUES(?,?,1) ON CONFLICT(user_id,day) DO UPDATE SET n=n+1`, user.id, q.day);
  return q;
}
export function refund(user) {
  const day = new Date().toISOString().slice(0, 10);
  run('UPDATE ai_usage SET n=MAX(0,n-1) WHERE user_id=? AND day=?', user.id, day);
}

async function callClaude(system, user, maxTokens = 7000) {
  if (!aiConfigured()) throw new HttpError(503, 'La IA no está configurada en este servidor (falta ANTHROPIC_API_KEY).');
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 110000);
  let resp;
  try {
    resp = await fetch(`${BASE}/v1/messages`, {
      method: 'POST',
      signal: ctl.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: MODEL, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] }),
    });
  } catch (e) {
    throw new HttpError(502, e.name === 'AbortError' ? 'La IA tardó demasiado. Inténtalo de nuevo.' : 'No se pudo contactar con la IA.');
  } finally {
    clearTimeout(timer);
  }
  if (!resp.ok) {
    const t = await resp.text().catch(() => '');
    console.error('[ai] error', resp.status, t.slice(0, 300));
    throw new HttpError(502, resp.status === 429 ? 'La IA está saturada. Prueba en un minuto.' : 'La IA no pudo responder.');
  }
  const data = await resp.json();
  const text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
  return extractJson(text);
}

export function extractJson(text) {
  const a = text.indexOf('{');
  const b = text.lastIndexOf('}');
  if (a < 0 || b <= a) throw new HttpError(502, 'La IA devolvió un formato inesperado. Inténtalo de nuevo.');
  try { return JSON.parse(text.slice(a, b + 1)); } catch { throw new HttpError(502, 'La IA devolvió un formato inesperado. Inténtalo de nuevo.'); }
}

const RULES = `Eres guionista de "frutinovelas": telenovelas dramáticas, exageradas y divertidas donde los personajes son frutas.
Reglas: español neutro, tono juvenil. Contenido apto para adolescentes: sin sexo, sin violencia gráfica, sin drogas, sin autolesiones, sin insultos de odio, sin personas reales ni marcas. Los giros dramáticos (traiciones, secretos, celos) son bienvenidos.
Responde ÚNICAMENTE con un objeto JSON válido, sin texto antes ni después, sin markdown.`;

const SCENE_SPEC = `Cada escena: {"setting": uno de ${SETTING_KEYS.join('|')}, "music": uno de ${MUSIC_KEYS.join('|')}, "narration": "opcional, frase corta del narrador", "lines": [{"who": "nombre EXACTO de un personaje o null para narrador", "text": "máx 200 caracteres", "emotion": uno de ${EMOTIONS.join('|')}}]}`;

export async function generateSeries({ idea, genre, category, characters, episodes, scenes }) {
  const chars = characters.map((c) => `- ${c.name} (${c.fruit})${c.personality ? `: ${c.personality}` : ''}`).join('\n');
  const user = `Crea una frutinovela.
Idea del usuario: ${idea}
Género: ${genre}
Categoría sugerida: ${category} (valores válidos: ${CATEGORY_KEYS.join(', ')})
Personajes disponibles (usa SOLO estos nombres; si faltan personajes para la historia puedes añadir hasta 2 más):
${chars || '(ninguno: invéntalos)'}
Frutas válidas para personajes nuevos: ${FRUIT_KEYS.join(', ')}. Accesorios válidos: ${ACCESSORIES.join(', ')}.
Cantidad: ${episodes} episodio(s), ${scenes} escenas por episodio, 3 a 5 líneas por escena. Cada episodio termina con un gancho dramático.
${SCENE_SPEC}
Formato de salida:
{"title":"...","description":"máx 300 caracteres","category":"...","tags":["..."],
 "characters":[{"name":"...","fruit":"...","accessory":"...","personality":"...","pitch":0.5-2,"rate":0.7-1.4}],
 "episodes":[{"title":"...","synopsis":"...","scenes":[...]}]}
Los personajes con voz aguda usan pitch alto; los mayores o serios, pitch bajo.`;
  return callClaude(RULES, user, 7000 + episodes * 1200);
}

export async function generateCharacter({ description, fruit }) {
  const user = `Diseña un personaje de frutinovela a partir de esta descripción: ${description}
${fruit ? `Fruta base: ${fruit}.` : `Elige la fruta más adecuada de: ${FRUIT_KEYS.join(', ')}.`}
Accesorios válidos: ${ACCESSORIES.join(', ')}.
Salida: {"name":"nombre corto y gracioso","fruit":"...","accessory":"...","color":"#rrggbb","personality":"máx 150 caracteres","pitch":0.5-2,"rate":0.7-1.4}`;
  return callClaude(RULES, user, 600);
}

export async function rewriteScene({ series, characters, scene, instruction, prevSynopsis }) {
  const user = `Serie: "${series.title}" (${series.category}). ${series.description}
Personajes: ${characters.map((c) => `${c.name} (${c.fruit}${c.personality ? `, ${c.personality}` : ''})`).join('; ')}
${prevSynopsis ? `Contexto del episodio: ${prevSynopsis}` : ''}
Escena actual (JSON): ${JSON.stringify(scene)}
Instrucción del autor: ${instruction || 'Mejora los diálogos y hazlos más dramáticos y divertidos manteniendo la idea.'}
${SCENE_SPEC}
Devuelve SOLO: {"scene": {...}} con 3 a 6 líneas.`;
  return callClaude(RULES, user, 1500);
}

export async function generateEpisode({ series, characters, previous, idea, scenes }) {
  const user = `Continúa la serie "${series.title}" (${series.category}). ${series.description}
Personajes (usa SOLO estos nombres): ${characters.map((c) => `${c.name} (${c.fruit}${c.personality ? `, ${c.personality}` : ''})`).join('; ')}
Episodios anteriores (resumen): ${previous.map((e) => `T${e.season}E${e.number} ${e.title}: ${e.synopsis}`).join(' | ') || 'ninguno'}
${idea ? `Idea para el nuevo episodio: ${idea}` : 'Inventa el siguiente episodio con un giro inesperado.'}
Cantidad: ${scenes} escenas, 3 a 5 líneas por escena, termina con un gancho.
${SCENE_SPEC}
Salida: {"title":"...","synopsis":"...","scenes":[...]}`;
  return callClaude(RULES, user, 3500);
}
