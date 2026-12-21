// Voces neuronales realistas (opcional). Se activa con una clave en el servidor:
//   AZURE_SPEECH_KEY + AZURE_SPEECH_REGION  (voces es-AR / es-MX / es-ES / es-CO; hay cupo gratuito mensual)
//   OPENAI_API_KEY                          (modelo gpt-4o-mini-tts, con indicaciones de emoción)
// Sin clave, la app usa las voces del dispositivo. El audio se guarda en disco para no pagar dos veces la misma línea.
import { Router } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { HttpError } from './content.js';
import { wrap, assertClean, rateLimit } from './security.js';

const env = () => process.env;
export function ttsProvider() {
  if (env().AZURE_SPEECH_KEY && env().AZURE_SPEECH_REGION) return 'azure';
  if (env().OPENAI_API_KEY) return 'openai';
  return null;
}

const AZURE_F = ['es-AR-ElenaNeural', 'es-MX-DaliaNeural', 'es-ES-ElviraNeural', 'es-CO-SalomeNeural', 'es-MX-LarissaNeural', 'es-ES-XimenaNeural'];
const AZURE_M = ['es-AR-TomasNeural', 'es-MX-JorgeNeural', 'es-ES-AlvaroNeural', 'es-CO-GonzaloNeural', 'es-MX-LibertoNeural', 'es-ES-ArnauNeural'];
const AZURE_N = 'es-MX-JorgeNeural';
const OAI_F = ['nova', 'shimmer', 'coral', 'sage'];
const OAI_M = ['onyx', 'echo', 'ash', 'alloy'];
const OAI_N = 'fable';

const hash = (s) => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const looksFemale = (name) => /(a|ia|ita|ina|ela|ora|iz|is|ys)$/i.test(String(name).trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '')) && !/^(luca|nikita|joshua)$/i.test(name);

// Emoción -> ajuste de tono/velocidad y descripción para el modelo.
const EMO = {
  happy: { p: 8, r: 8, d: 'alegre y animada' }, love: { p: 6, r: -6, d: 'dulce, enamorada y suave' }, sad: { p: -8, r: -14, d: 'triste, con la voz quebrada' },
  angry: { p: 4, r: 12, d: 'enojada, con firmeza y fuerza' }, shock: { p: 12, r: 10, d: 'sorprendida, casi gritando' }, scared: { p: 10, r: 14, d: 'asustada, temblorosa' },
  sly: { p: -6, r: -8, d: 'pícara y misteriosa' }, neutral: { p: 0, r: 0, d: 'natural, como en una telenovela' },
};

export function pickVoice(provider, who) {
  if (provider === 'azure') {
    if (!who) return AZURE_N;
    const pool = looksFemale(who) ? AZURE_F : AZURE_M;
    return pool[hash(who) % pool.length];
  }
  if (!who) return OAI_N;
  const pool = looksFemale(who) ? OAI_F : OAI_M;
  return pool[hash(who) % pool.length];
}

const esc = (t) => t.replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]));
const clampPct = (n, lim) => Math.max(-lim, Math.min(lim, Math.round(n)));

async function synthAzure({ text, voice, pitch, rate, emotion }) {
  const e = EMO[emotion] || EMO.neutral;
  const p = clampPct((pitch - 1) * 50 + e.p, 40), r = clampPct((rate - 1) * 100 + e.r, 40);
  const lang = voice.slice(0, 5);
  const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${lang}"><voice name="${voice}"><prosody pitch="${p >= 0 ? '+' : ''}${p}%" rate="${r >= 0 ? '+' : ''}${r}%">${esc(text)}</prosody></voice></speak>`;
  const url = env().AZURE_TTS_URL || `https://${env().AZURE_SPEECH_REGION}.tts.speech.microsoft.com/cognitiveservices/v1`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Ocp-Apim-Subscription-Key': env().AZURE_SPEECH_KEY, 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3', 'User-Agent': 'frutinovelas' },
    body: ssml,
    signal: AbortSignal.timeout(20000),
  });
  if (!resp.ok) throw new Error(`Azure TTS ${resp.status}`);
  return Buffer.from(await resp.arrayBuffer());
}

async function synthOpenAI({ text, voice, pitch, rate, emotion }) {
  const e = EMO[emotion] || EMO.neutral;
  const base = (env().OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const resp = await fetch(`${base}/audio/speech`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env().OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: env().OPENAI_TTS_MODEL || 'gpt-4o-mini-tts', voice, input: text, response_format: 'mp3',
      speed: Math.max(0.7, Math.min(1.4, rate * (1 + e.r / 200))),
      instructions: `Habla en español rioplatense neutro, como actor de voz de una telenovela animada. Tono ${e.d}. Interpretá la emoción con naturalidad${pitch > 1.15 ? ', con voz algo más aguda' : pitch < 0.9 ? ', con voz algo más grave' : ''}.`,
    }),
    signal: AbortSignal.timeout(30000),
  });
  if (!resp.ok) throw new Error(`OpenAI TTS ${resp.status}`);
  return Buffer.from(await resp.arrayBuffer());
}

const DIR = process.env.TTS_CACHE_DIR || path.join(process.env.DATA_DIR || os.tmpdir(), 'frutinovelas-tts');
let spent = { day: '', chars: 0 };
const budgetOk = (n) => {
  const day = new Date().toISOString().slice(0, 10);
  if (spent.day !== day) spent = { day, chars: 0 };
  const max = Number(process.env.TTS_DAILY_CHARS) || 200000;
  if (spent.chars + n > max) return false;
  spent.chars += n;
  return true;
};
const inflight = new Map();

export const ttsRouter = Router();
ttsRouter.get('/tts', rateLimit('tts', 90, 60e3), wrap(async (req, res) => {
  const provider = ttsProvider();
  if (!provider) throw new HttpError(503, 'Las voces realistas no están activadas en este servidor.');
  const text = String(req.query.text || '').trim().slice(0, 320);
  if (!text) throw new HttpError(400, 'Falta el texto.');
  assertClean(text);
  const who = String(req.query.who || '').slice(0, 40);
  const emotion = EMO[req.query.emotion] ? String(req.query.emotion) : 'neutral';
  const pitch = Math.max(0.5, Math.min(2, Number(req.query.pitch) || 1));
  const rate = Math.max(0.6, Math.min(1.5, Number(req.query.rate) || 1));
  const voice = pickVoice(provider, who);
  const key = crypto.createHash('sha1').update([provider, voice, pitch.toFixed(2), rate.toFixed(2), emotion, text].join('|')).digest('hex');
  const file = path.join(DIR, `${key}.mp3`);
  let buf;
  try { buf = fs.readFileSync(file); } catch { /* no está en caché */ }
  if (!buf) {
    if (!budgetOk(text.length)) throw new HttpError(429, 'Se alcanzó el límite diario de voces realistas.');
    if (!inflight.has(key)) {
      inflight.set(key, (provider === 'azure' ? synthAzure : synthOpenAI)({ text, voice, pitch, rate, emotion })
        .finally(() => setTimeout(() => inflight.delete(key), 0)));
    }
    try { buf = await inflight.get(key); } catch (e) { console.error('[tts]', e.message); throw new HttpError(502, 'No se pudo generar la voz.'); }
    try { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(file, buf); } catch { /* sin caché */ }
  }
  res.set({ 'Content-Type': 'audio/mpeg', 'Cache-Control': 'public, max-age=31536000, immutable', 'Content-Length': buf.length });
  res.send(buf);
}));
