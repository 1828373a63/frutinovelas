// Música original generada con WebAudio (sin archivos de terceros: no hay derechos de autor que gestionar)
// y voces con la síntesis de voz del dispositivo (Web Speech API).

const KEY_MUTE = 'fn_mute';
export const prefs = {
  get muted() { return localStorage.getItem(KEY_MUTE) === '1'; },
  set muted(v) { localStorage.setItem(KEY_MUTE, v ? '1' : '0'); },
};

const N = null;
const MOODS = {
  romance: { bpm: 76, wave: 'triangle', vol: 0.07, bars: [[60, 64, 67, 72, 67, 64, 67, 64], [57, 60, 64, 69, 64, 60, 64, 60], [53, 57, 60, 65, 60, 57, 60, 57], [55, 59, 62, 67, 62, 59, 62, 59]], bass: [36, 33, 29, 31] },
  drama: { bpm: 66, wave: 'sawtooth', vol: 0.035, bars: [[57, 60, 64, 60, 57, 60, 64, 69], [53, 57, 60, 57, 53, 57, 60, 65], [48, 52, 55, 52, 48, 52, 55, 60], [52, 56, 59, 56, 52, 56, 59, 64]], bass: [33, 29, 36, 28] },
  comedia: { bpm: 132, wave: 'square', vol: 0.03, bars: [[72, N, 76, N, 79, N, 76, N], [74, N, 77, N, 81, N, 77, N], [72, N, 76, N, 79, 76, 72, N], [71, N, 74, N, 79, N, 74, N]], bass: [48, 50, 48, 43] },
  suspenso: { bpm: 60, wave: 'sine', vol: 0.09, bars: [[45, N, N, N, 51, N, N, N], [45, N, N, N, N, N, 50, N]], bass: [33, 33] },
  accion: { bpm: 150, wave: 'sawtooth', vol: 0.03, bars: [[45, 45, 57, 45, 45, 57, 45, 60], [43, 43, 55, 43, 43, 55, 43, 58], [41, 41, 53, 41, 41, 53, 41, 56], [43, 43, 55, 43, 46, 58, 46, 59]], bass: [33, 31, 29, 31] },
  tranquila: { bpm: 60, wave: 'sine', vol: 0.09, bars: [[60, N, 64, N, 67, N, 64, N], [62, N, 65, N, 69, N, 65, N]], bass: [36, 38] },
  misterio: { bpm: 70, wave: 'triangle', vol: 0.07, bars: [[57, N, 60, N, 63, N, 60, N], [56, N, 59, N, 62, N, 59, N], [55, N, 58, N, 61, N, 58, N], [56, N, 59, N, 62, N, 59, N]], bass: [33, 32, 31, 32] },
};

let ctx;
let master;
let timer;
let cur = null;
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

function ensureCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 1;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function note(m, t, dur, wave, vol, dest) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = wave;
  o.frequency.value = mtof(m);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(dest);
  o.start(t);
  o.stop(t + dur + 0.05);
}

export const Music = {
  mood: null,
  play(mood) {
    if (mood === this.mood) return;
    this.stop();
    if (prefs.muted || !MOODS[mood]) { this.mood = mood; return; }
    if (!ensureCtx()) return;
    this.mood = mood;
    const M = MOODS[mood];
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.0001, ctx.currentTime);
    bus.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.8);
    bus.connect(master);
    cur = bus;
    const stepT = 60 / M.bpm / 2;
    let next = ctx.currentTime + 0.1;
    let step = 0;
    const tick = () => {
      while (next < ctx.currentTime + 0.3) {
        const bar = Math.floor(step / 8) % M.bars.length;
        const i = step % 8;
        const n = M.bars[bar][i];
        if (n !== null) note(n, next, stepT * 1.8, M.wave, M.vol, bus);
        if (i === 0) note(M.bass[bar % M.bass.length], next, stepT * 6, 'sine', M.vol * 1.6, bus);
        next += stepT;
        step++;
      }
    };
    tick();
    timer = setInterval(tick, 120);
  },
  stop() {
    clearInterval(timer);
    timer = null;
    if (cur && ctx) {
      const b = cur;
      b.gain.cancelScheduledValues(ctx.currentTime);
      b.gain.setValueAtTime(b.gain.value, ctx.currentTime);
      b.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.4);
      setTimeout(() => b.disconnect(), 600);
    }
    cur = null;
    this.mood = null;
  },
  unlock() { ensureCtx(); },
};

// ---------- voces ----------
const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
let voices = [];
function loadVoices() { voices = synth ? synth.getVoices() : []; }
if (synth) { loadVoices(); synth.addEventListener?.('voiceschanged', loadVoices); }


// ---- Voces neuronales del servidor (si el servidor tiene una clave de voz configurada) ----
const API = () => window.FN_API_BASE || '';
let cloudOn = false;
fetch(`${API()}/api/health`).then((r) => r.json()).then((j) => { cloudOn = !!j.tts; }).catch(() => {});
const blobs = new Map();
let curAudio = null;
function cloudURL(text, o) {
  const q = new URLSearchParams({ text, who: o.key && o.key !== 'narrador' ? o.key : '', emotion: o.emotion || 'neutral', pitch: String(o.pitch ?? 1), rate: String(o.rate ?? 1) });
  return `${API()}/api/tts?${q}`;
}
function cloudBlob(text, o) {
  const url = cloudURL(text, o);
  if (!blobs.has(url)) {
    const p = fetch(url).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.blob(); }).then((b) => URL.createObjectURL(b));
    p.catch(() => blobs.delete(url));
    blobs.set(url, p);
    if (blobs.size > 40) { const k = blobs.keys().next().value; blobs.get(k)?.then((u) => URL.revokeObjectURL(u), () => {}); blobs.delete(k); }
  }
  return blobs.get(url);
}
async function speakCloud(text, o) {
  const src = await cloudBlob(text, o);
  return new Promise((resolve) => {
    const a = new Audio(src);
    curAudio = a;
    let ended = false;
    const fin = (ok) => { if (!ended) { ended = true; if (curAudio === a) curAudio = null; resolve(ok); } };
    a.onloadedmetadata = () => { if (isFinite(a.duration)) o.onDuration?.(a.duration); };
    a.onended = () => fin(true);
    a.onerror = () => fin(false);
    a.onpause = () => { if (!a.ended) fin(false); };
    a.play().catch(() => fin(false));
  });
}

// En la app Android el WebView no trae voces: se usa el motor de voz nativo del teléfono (plugin Capacitor).
const NativeTTS = () => (window.Capacitor?.isNativePlatform?.() ? window.Capacitor?.Plugins?.TextToSpeech : null);

export const Voice = {
  get available() { return cloudOn || !!synth || !!NativeTTS(); },
  get cloud() { return cloudOn; },
  prefetch(text, o = {}) { if (cloudOn && !prefs.muted) cloudBlob(text, o).catch(() => {}); },
  list() { return voices.filter((v) => /^es/i.test(v.lang)).map((v) => v.name); },
  pick(name, key = '') {
    const es = voices.filter((v) => /^es/i.test(v.lang));
    if (name) { const v = voices.find((x) => x.name === name); if (v) return v; }
    const pool = es.length ? es : voices;
    if (!pool.length) return null;
    let hsh = 0;
    for (const c of String(key)) hsh = (hsh * 31 + c.charCodeAt(0)) >>> 0;
    return pool[hsh % pool.length];
  },
  // Devuelve una promesa que se cumple al terminar de hablar (o por tiempo máximo).
  async speak(text, opts = {}) {
    if (cloudOn && !prefs.muted) {
      try { if (await speakCloud(text, opts)) return true; } catch { /* sigue con la voz del dispositivo */ }
      if (prefs.muted) return false;
    }
    return this.speakDevice(text, opts);
  },
  speakDevice(text, { pitch = 1, rate = 1, voice = '', key = '' } = {}) {
    return new Promise((resolve) => {
      const N = NativeTTS();
      if ((!synth && !N) || prefs.muted) return resolve(false);
      let done = false;
      let guard = null;
      const fin = (ok) => { if (!done) { done = true; clearTimeout(guard); resolve(ok); } };
      if (N) {
        guard = setTimeout(() => fin(false), Math.max(5000, text.length * 200));
        const my = this._gen || 0;
        const run = (lang) => N.speak({ text, lang, rate: Math.min(1.5, Math.max(0.7, rate)), pitch: Math.min(1.8, Math.max(0.6, pitch)), volume: 1, category: 'playback' });
        Promise.resolve(N.stop?.()).catch(() => {}).then(() => run('es-US')).catch(() => (this._gen || 0) === my ? run('es-ES') : Promise.reject(new Error('cancelado'))).then(() => fin(true)).catch(() => fin(false));
        return;
      }
      const u = new SpeechSynthesisUtterance(text);
      const v = this.pick(voice, key);
      if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'es-ES';
      u.pitch = Math.min(2, Math.max(0.1, pitch));
      u.rate = Math.min(1.6, Math.max(0.6, rate));
      u.onend = () => fin(true);
      u.onerror = () => fin(false);
      guard = setTimeout(() => fin(false), Math.max(4000, text.length * 160));
      try { synth.cancel(); synth.speak(u); } catch { fin(false); }
    });
  },
  cancel() { this._gen = (this._gen || 0) + 1; try { curAudio?.pause(); curAudio = null; } catch { /* nada */ } try { synth?.cancel(); } catch { /* nada */ } try { Promise.resolve(NativeTTS()?.stop?.()).catch(() => {}); } catch { /* nada */ } },
};
