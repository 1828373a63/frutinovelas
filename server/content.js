// Catálogos y validadores compartidos por rutas, IA y seed.

export class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}
export const bad = (m, extra) => new HttpError(400, m, extra);

export const CATEGORIES = [
  { key: 'romance', name: 'Romance entre frutas', emoji: '💘' },
  { key: 'millonarias', name: 'Frutas millonarias', emoji: '💎' },
  { key: 'traiciones', name: 'Traiciones familiares', emoji: '🗡️' },
  { key: 'prohibido', name: 'Amor prohibido', emoji: '🚫' },
  { key: 'escolares', name: 'Frutas escolares', emoji: '🎒' },
  { key: 'mafias', name: 'Mafias de frutas', emoji: '🕶️' },
  { key: 'misterio', name: 'Misterios', emoji: '🔍' },
  { key: 'comedia', name: 'Comedia', emoji: '😂' },
  { key: 'terror', name: 'Terror ligero', emoji: '👻' },
  { key: 'aventuras', name: 'Aventuras', emoji: '🧭' },
];
export const GENRES = ['romance', 'drama', 'comedia', 'terror ligero', 'misterio', 'acción', 'traición'];
export const FRUITS = [
  ['fresa', 'Fresa', '#ff3b5c'], ['banana', 'Banana', '#ffd93b'], ['manzana', 'Manzana', '#e8262f'],
  ['naranja', 'Naranja', '#ff9a1f'], ['sandia', 'Sandía', '#ff4f6d'], ['uva', 'Uva', '#8a4fd6'],
  ['pina', 'Piña', '#ffc933'], ['mango', 'Mango', '#ffa63d'], ['durazno', 'Durazno', '#ffb38a'],
  ['cereza', 'Cereza', '#c4122f'], ['limon', 'Limón', '#f4e842'], ['kiwi', 'Kiwi', '#7cc242'],
  ['pera', 'Pera', '#b9d83f'], ['coco', 'Coco', '#8a5a3c'],
].map(([key, name, color]) => ({ key, name, color }));
export const FRUIT_KEYS = FRUITS.map((f) => f.key);
export const SETTINGS = [
  ['colegio', 'Colegio', '🏫'], ['mansion', 'Mansión', '🏰'], ['cocina', 'Cocina', '🍳'], ['calle', 'Calle', '🌆'],
  ['playa', 'Playa', '🏖️'], ['bosque', 'Bosque', '🌲'], ['noche', 'Noche', '🌙'], ['fiesta', 'Fiesta', '🎉'],
  ['oficina', 'Oficina', '🏢'], ['hospital', 'Hospital', '🏥'], ['mercado', 'Mercado', '🛒'],
  ['embrujada', 'Casa embrujada', '🏚️'], ['tribunal', 'Tribunal', '⚖️'], ['restaurante', 'Restaurante', '🍽️'],
  ['parque', 'Parque', '🌳'], ['casa', 'Casa moderna', '🏠'],
].map(([key, name, emoji]) => ({ key, name, emoji }));
export const SETTING_KEYS = SETTINGS.map((s) => s.key);
export const MUSIC = [
  ['romance', 'Romántica'], ['drama', 'Dramática'], ['comedia', 'Divertida'], ['suspenso', 'Suspenso'],
  ['accion', 'Acción'], ['tranquila', 'Tranquila'], ['misterio', 'Misterio'], ['ninguna', 'Sin música'],
].map(([key, name]) => ({ key, name }));
export const MUSIC_KEYS = MUSIC.map((m) => m.key);
export const EMOTIONS = ['neutral', 'happy', 'sad', 'angry', 'shock', 'love', 'scared', 'sly'];
export const ACCESSORIES = ['none', 'corona', 'gafas', 'lazo', 'sombrero', 'bigote', 'cicatriz', 'diadema'];
export const CATEGORY_KEYS = CATEGORIES.map((c) => c.key);

export const PLANS = {
  free: { name: 'Gratis', ai_daily: 5, ai_max_episodes: 2, max_series: 5, accents: 4, exclusive: false },
  premium: { name: 'Premium', ai_daily: 60, ai_max_episodes: 6, max_series: 100, accents: 12, exclusive: true },
};
export const ACCENTS = ['#ff3d81', '#7c4dff', '#00c2a8', '#ff9a1f', '#2d9cff', '#ff5252', '#c6f432', '#ff6ec7', '#00e5ff', '#ffd23f', '#9b5de5', '#f15bb5'];

export function cleanText(s, max) {
  return String(s ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u202a-\u202e]/g, '')
    .trim()
    .slice(0, max);
}

export function cleanColor(c, fallback = '') {
  return /^#[0-9a-fA-F]{6}$/.test(String(c || '')) ? String(c).toLowerCase() : fallback;
}

export function cleanImage(dataUrl, maxBytes = 320000) {
  if (!dataUrl) return '';
  const s = String(dataUrl);
  if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s)) throw bad('Imagen no válida (usa JPG, PNG o WebP).');
  if (s.length > maxBytes * 1.37) throw bad('La imagen es demasiado pesada.');
  return s;
}

export function cleanCharacter(c) {
  const name = cleanText(c.name, 24);
  if (!name) throw bad('Cada personaje necesita un nombre.');
  const fruit = FRUIT_KEYS.includes(c.fruit) ? c.fruit : 'fresa';
  const num = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : d);
  return {
    id: c.id ? +c.id : null,
    name,
    fruit,
    color: cleanColor(c.color),
    accessory: ACCESSORIES.includes(c.accessory) ? c.accessory : 'none',
    personality: cleanText(c.personality, 200),
    pitch: num(c.pitch, 0.5, 2, 1),
    rate: num(c.rate, 0.6, 1.5, 1),
    voice: cleanText(c.voice, 80),
  };
}

export function sanitizeScenes(scenes, charNames) {
  if (!Array.isArray(scenes)) throw bad('Las escenas deben ser una lista.');
  if (scenes.length > 14) throw bad('Máximo 14 escenas por episodio.');
  const names = charNames instanceof Set ? charNames : new Set(charNames);
  return scenes.map((sc) => ({
    setting: SETTING_KEYS.includes(sc?.setting) ? sc.setting : 'calle',
    music: MUSIC_KEYS.includes(sc?.music) ? sc.music : 'tranquila',
    narration: cleanText(sc?.narration, 300),
    cast: (Array.isArray(sc?.cast) ? sc.cast : []).filter((n) => names.has(n)).slice(0, 4),
    lines: (Array.isArray(sc?.lines) ? sc.lines : [])
      .slice(0, 14)
      .map((l) => ({
        who: l?.who && names.has(l.who) ? l.who : null,
        text: cleanText(l?.text, 300),
        emotion: EMOTIONS.includes(l?.emotion) ? l.emotion : 'neutral',
      }))
      .filter((l) => l.text),
  }));
}

export function sceneTexts(scenes) {
  return scenes.flatMap((s) => [s.narration, ...s.lines.map((l) => l.text)]).filter(Boolean);
}
