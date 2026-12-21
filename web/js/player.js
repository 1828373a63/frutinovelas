import { api, session, ApiError } from './api.js';
import { h, $, toast, errToast, sheet, avatar, fmt, ago, needLogin, empty, spinner } from './ui.js';
import { fruitSVG } from './fruits.js';
import { Music, Voice, prefs } from './audio.js';
import { sceneSVG } from './scenes.js';

const SETTING_DECOR = {
  colegio: '🏫 📚 ✏️', mansion: '🏰 🕯️ 🖼️', cocina: '🍳 🥄 🔥', calle: '🌆 🚗 🏙️', playa: '🏖️ 🌴 🌊', bosque: '🌲 🍃 🦉',
  noche: '🌙 ⭐ 🦇', fiesta: '🎉 🎈 🪩', oficina: '🏢 💼 🖥️', hospital: '🏥 💉 🩺', mercado: '🛒 🧺 🏷️', embrujada: '🏚️ 🕸️ 👻',
  tribunal: '⚖️ 🔨 📜', restaurante: '🍽️ 🍷 🕯️',
};
const EMO_ICON = { neutral: '', happy: '😄', sad: '😢', angry: '😠', shock: '😱', love: '😍', scared: '😨', sly: '😏' };

let current = null;

export function closePlayer() {
  current?.destroy();
  current = null;
}

// opts: { episodeId, queue: [ids], preview: {episode, series, characters}, onExit }
export async function openPlayer(opts) {
  closePlayer();
  const root = h('div.player', { tabindex: '0' });
  document.body.append(root);
  document.body.classList.add('no-scroll');
  const P = new Player(root, opts);
  current = P;
  await P.load(opts.episodeId);
}

class Player {
  constructor(root, opts) {
    this.root = root;
    this.opts = opts;
    this.queue = opts.queue || null;
    this.run = 0;
    this.si = 0;
    this.li = 0;
    this.paused = true;
    this.started = false;
    this.ccOn = localStorage.getItem('fn_cc') !== '0';
    this.destroyed = false;
    this.keys = (e) => {
      if (e.target.closest?.('input,textarea,select')) return;
      if (e.key === 'ArrowDown') this.step(1);
      else if (e.key === 'ArrowUp') this.step(-1);
      else if (e.key === ' ') { e.preventDefault(); this.toggle(); }
      else if (e.key === 'Escape') this.exit();
    };
    document.addEventListener('keydown', this.keys);
    this.wheelAt = 0;
    root.addEventListener('wheel', (e) => {
      if (e.target.closest('.sheet,.sheet-back')) return;
      if (Date.now() - this.wheelAt < 800 || Math.abs(e.deltaY) < 40) return;
      this.wheelAt = Date.now();
      this.step(e.deltaY > 0 ? 1 : -1);
    }, { passive: true });
    let y0 = null; let x0 = 0;
    root.addEventListener('touchstart', (e) => { y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; }, { passive: true });
    root.addEventListener('touchend', (e) => {
      if (y0 === null) return;
      const dy = e.changedTouches[0].clientY - y0; const dx = e.changedTouches[0].clientX - x0;
      y0 = null;
      if (Math.abs(dy) > 70 && Math.abs(dy) > Math.abs(dx) * 1.5 && !e.target.closest('.p-rail,.p-bottom,.p-top,.sheet')) this.step(dy < 0 ? 1 : -1);
    }, { passive: true });
  }

  destroy() {
    this.destroyed = true;
    this.run++;
    document.removeEventListener('keydown', this.keys);
    clearTimeout(this.countdown);
    Voice.cancel();
    Music.stop();
    this.root.remove();
    document.body.classList.remove('no-scroll');
  }

  exit() {
    if (this.opts.onExit) this.opts.onExit();
    else if (history.length > 1) history.back();
    else location.hash = '#/';
  }

  async load(id) {
    this.run++;
    Voice.cancel();
    Music.stop();
    clearTimeout(this.countdown);
    this.root.replaceChildren(h('div.p-loading', {}, spinner()));
    try {
      if (this.opts.preview) {
        const pv = this.opts.preview;
        this.data = { episode: pv.episode, series: pv.series, characters: pv.characters, prev: null, next: null, state: { liked: false, likes: 0, comments: 0, resume_scene: 0 }, own: true, preview: true };
      } else {
        this.data = await api(`/episodes/${id}`);
      }
    } catch (e) {
      this.root.replaceChildren(h('div.p-error', {}, empty('😕', 'No pudimos abrir este episodio', e.message, h('button.btn', { onclick: () => this.exit() }, 'Volver'))));
      return;
    }
    this.id = this.data.episode.id;
    this.scenes = this.data.episode.scenes || [];
    this.chars = new Map(this.data.characters.map((c) => [c.name, c]));
    this.si = 0; this.li = 0; this.started = false; this.paused = true; this.viewed = false;
    this.build();
    if (!this.opts.preview && this.id) history.replaceState(null, '', `#/e/${this.id}`);
  }

  // ---- navegación entre episodios ----
  step(dir) {
    if (this.opts.preview) return;
    if (this.queue) {
      const i = this.queue.indexOf(this.id) + dir;
      if (i >= 0 && i < this.queue.length) this.load(this.queue[i]); else toast(dir > 0 ? 'Ya viste todo por ahora ✨' : 'Este es el primero');
      return;
    }
    const t = dir > 0 ? this.data.next : this.data.prev;
    if (t) this.load(t.id); else toast(dir > 0 ? 'Es el último episodio disponible' : 'Es el primer episodio');
  }
  hasNext() { return this.queue ? this.queue.indexOf(this.id) < this.queue.length - 1 : !!this.data.next; }
  nextId() { return this.queue ? this.queue[this.queue.indexOf(this.id) + 1] : this.data.next?.id; }

  // ---- interfaz ----
  build() {
    const { episode: ep, series: s, state: st } = this.data;
    const u = session.user;
    const prev = !this.opts.preview;
    this.bg = h('div.p-bg');
    this.decor = h('div.p-decor');
    this.stage = h('div.p-stage');
    this.bubble = h('div.p-bubble');
    this.sub = h('div.p-sub');
    this.fx = h('div.p-fx', { 'aria-hidden': 'true' });
    this.flash = h('div.p-flash', { 'aria-hidden': 'true' });
    this.progress = h('div.p-progress', {}, this.scenes.map(() => h('i', {}, h('b'))));
    this.ccBtn = h('button.p-btn', { 'aria-label': 'Subtítulos', onclick: () => { this.ccOn = !this.ccOn; localStorage.setItem('fn_cc', this.ccOn ? '1' : '0'); this.applyCC(); } }, 'CC');
    this.muteBtn = h('button.p-btn', { 'aria-label': 'Sonido', onclick: () => { prefs.muted = !prefs.muted; if (prefs.muted) { Voice.cancel(); Music.stop(); } else if (!this.paused) this.resumeLine(); this.muteBtn.textContent = prefs.muted ? '🔇' : '🔊'; } }, prefs.muted ? '🔇' : '🔊');
    this.playBtn = h('button.p-btn.big', { 'aria-label': 'Pausar o reanudar', onclick: () => this.toggle() }, '▶');

    this.likeBtn = this.railBtn('❤', fmt(st.likes), () => this.like(), st.liked);
    this.cmtBtn = this.railBtn('💬', fmt(st.comments), () => this.comments());
    this.favBtn = this.railBtn('🔖', 'Guardar', () => this.favorite(), st.favorite);
    this.rail = h('div.p-rail', {},
      prev ? h('a.p-creator', { href: `#/u/${s.username}`, 'aria-label': `Perfil de ${s.display_name}` }, avatar(s, 46)) : null,
      prev ? this.likeBtn : null,
      prev ? this.cmtBtn : null,
      prev ? this.favBtn : null,
      prev ? this.railBtn('➕', st.following ? 'Siguiendo' : 'Seguir', () => this.followSeries(), st.following, 'followBtn') : null,
      this.railBtn('🎭', 'Personajes', () => this.charactersSheet()),
      prev ? this.railBtn('↗', 'Compartir', () => this.share()) : null,
      prev ? this.railBtn('⚑', 'Denunciar', () => this.report()) : null);

    const nav = this.opts.preview ? null : h('div.p-nav', {},
      h('button.p-btn', { 'aria-label': 'Episodio anterior', disabled: !(this.queue ? this.queue.indexOf(this.id) > 0 : this.data.prev), onclick: () => this.step(-1) }, '⏮'),
      this.playBtn,
      h('button.p-btn', { 'aria-label': 'Episodio siguiente', disabled: !this.hasNext(), onclick: () => this.step(1) }, '⏭'));
    if (this.opts.preview) this.playBtn.classList.add('solo');

    this.overlay = h('div.p-overlay');
    this.root.replaceChildren(
      this.bg, this.decor, this.progress,
      h('div.p-top', {}, h('button.p-btn', { 'aria-label': 'Cerrar', onclick: () => this.exit() }, '←'),
        h('div.p-title', {}, h('b.ellipsis', {}, s.title), h('span.small.ellipsis', {}, `T${ep.season}·E${ep.number} — ${ep.title}`)),
        this.ccBtn, this.muteBtn),
      this.stage, this.fx, this.flash, this.bubble, this.sub, this.rail,
      h('div.p-bottom', {}, nav || h('div', {}, this.playBtn)),
      h('div.p-tap', { onclick: () => this.toggle(), 'aria-hidden': 'true' }),
      this.overlay);
    this.applyCC();

    if (this.data.locked) { this.showLocked(); return; }
    if (!this.scenes.length) { this.overlay.replaceChildren(empty('🎬', 'Este episodio aún no tiene escenas', '', h('button.btn', { onclick: () => this.exit() }, 'Volver'))); this.overlay.classList.add('on'); return; }
    this.paintScene(this.opts.preview ? 0 : st.resume_scene || 0, true);
    this.showStart(st.resume_scene || 0);
  }

  railBtn(icon, label, fn, on = false, id = '') {
    const b = h('button.p-act' + (on ? '.on' : ''), { onclick: fn, 'aria-label': label }, h('span.ic', {}, icon), h('small', {}, label));
    if (id) this[id] = b;
    return b;
  }

  applyCC() { this.root.classList.toggle('no-cc', !this.ccOn); this.ccBtn.classList.toggle('off', !this.ccOn); }

  showStart(resume) {
    const { episode: ep, series: s } = this.data;
    this.overlay.className = 'p-overlay on';
    this.overlay.replaceChildren(h('div.p-card', {},
      h('div.p-card-ep', {}, `Temporada ${ep.season} · Episodio ${ep.number}`),
      h('h2', {}, ep.title), h('p.muted', {}, ep.synopsis || s.description),
      h('button.btn.lg', { onclick: (e) => { e.stopPropagation(); this.begin(resume); } }, resume > 0 ? `▶ Continuar (escena ${resume + 1})` : '▶ Empezar'),
      resume > 0 ? h('button.btn.ghost', { onclick: (e) => { e.stopPropagation(); this.begin(0); } }, 'Ver desde el inicio') : null,
      !Voice.available ? h('p.small.muted', {}, 'Tu navegador no tiene voces: verás subtítulos con tiempo de lectura.') : null));
  }

  showLocked() {
    this.overlay.className = 'p-overlay on';
    this.overlay.replaceChildren(h('div.p-card', {}, h('div.p-lock', {}, '🔒'), h('h2', {}, 'Episodio exclusivo'),
      h('p.muted', {}, 'El creador reservó este episodio para suscriptores Premium. El primer episodio siempre es gratis.'),
      h('a.btn.lg', { href: '#/premium' }, 'Ver Premium'), h('button.btn.ghost', { onclick: () => this.exit() }, 'Volver')));
  }

  begin(from) {
    Music.unlock();
    this.overlay.className = 'p-overlay';
    this.started = true;
    this.si = from; this.li = 0;
    this.paintScene(this.si, true);
    this.paused = false;
    this.go();
    if (!this.opts.preview && !this.viewed) { this.viewed = true; api(`/episodes/${this.id}/view`, { method: 'POST', body: {} }).catch(() => {}); }
  }

  toggle() {
    if (!this.started || this.data.locked || !this.scenes.length) return;
    if (this.overlay.classList.contains('end')) return;
    if (this.paused) { this.paused = false; this.overlay.className = 'p-overlay'; this.playBtn.textContent = '⏸'; this.go(); } else this.pause();
  }
  pause() {
    this.paused = true; this.run++; Voice.cancel(); Music.stop(); (this._k || []).forEach(clearTimeout);
    this.playBtn.textContent = '▶';
    this.overlay.className = 'p-overlay on paused';
    this.overlay.replaceChildren(h('div.p-pause', {}, '⏸', h('small', {}, 'Toca para seguir')));
  }
  resumeLine() { this.run++; this.go(); }

  // ---- escena ----
  paintScene(si, fresh) {
    const sc = this.scenes[si];
    if (!sc) return;
    this.cam = ((this.cam ?? -1) + 1) % 4;
    this.bg.className = `p-bg set-${sc.setting} cam-${this.cam}`;
    this.decor.className = `p-decor cam-${this.cam}`;
    this.stage.className = 'p-stage';
    this.fx.replaceChildren();
    if (this.started) { this.flash.className = 'p-flash'; void this.flash.offsetWidth; this.flash.className = `p-flash go t${this.cam % 2}`; }
    if (this.bg.dataset.s !== sc.setting) { this.bg.innerHTML = sceneSVG(sc.setting); this.bg.dataset.s = sc.setting; }
    this.decor.textContent = '';
    const cast = [...new Set([...(sc.cast || []), ...sc.lines.map((l) => l.who).filter(Boolean)])].slice(0, 4);
    this.stage.replaceChildren(...cast.map((n, i) => {
      const c = this.chars.get(n);
      return h(`figure.p-char.enter-${i % 2 ? 'r' : 'l'}`, { 'data-name': n, style: { '--n': cast.length, '--i': i } }, h('div.p-fruit', { html: c ? fruitSVG({ fruit: c.fruit, color: c.color, accessory: c.accessory, full: true, seed: n }) : '' }), h('figcaption', {}, n));
    }));
    clearTimeout(this._enter);
    this._enter = setTimeout(() => this.stage.querySelectorAll('.p-char').forEach((f) => f.classList.remove('enter-l', 'enter-r')), 1100);
    this.progress.querySelectorAll('i').forEach((el, i) => { el.className = i < si ? 'done' : i === si ? 'cur' : ''; });
    this.bubble.textContent = ''; this.sub.textContent = '';
    this.bubble.className = 'p-bubble';
    if (fresh) Music.play(sc.music || 'tranquila'); else if (this.started) Music.play(sc.music || 'tranquila');
    if (sc.music === 'ninguna') Music.stop();
  }

  paintChar(name, emotion, talking) {
    const c = this.chars.get(name);
    if (!c) return;
    const fig = this.stage.querySelector(`[data-name="${CSS.escape(name)}"] .p-fruit`);
    if (fig) fig.innerHTML = fruitSVG({ fruit: c.fruit, color: c.color, accessory: c.accessory, emotion, talking, full: true, seed: name });
  }

  wait(ms, my) { return new Promise((r) => { const t = setTimeout(r, ms); this._t = () => { clearTimeout(t); r(); }; }).then(() => my === this.run); }

  async go() {
    const my = ++this.run;
    this.playBtn.textContent = '⏸';
    while (this.si < this.scenes.length) {
      const sc = this.scenes[this.si];
      if (my !== this.run) return;
      if (this.li === 0) {
        this.paintScene(this.si, false);
        if (sc.narration) {
          this.showText(null, sc.narration, 'neutral');
          await this.say(sc.narration, null, my, 'neutral');
          if (my !== this.run) return;
        }
      }
      while (this.li < sc.lines.length) {
        const l = sc.lines[this.li];
        const c = l.who ? this.chars.get(l.who) : null;
        this.showText(l.who, l.text, l.emotion);
        if (l.who) { this.stage.querySelectorAll('.p-char').forEach((f) => f.classList.toggle('speaking', f.dataset.name === l.who)); this.paintChar(l.who, l.emotion, true); }
        const nx = sc.lines[this.li + 1];
        if (nx) Voice.prefetch(nx.text, this.vopts(nx.who ? this.chars.get(nx.who) : null, nx.emotion));
        await this.say(l.text, c, my, l.emotion);
        if (my !== this.run) return;
        if (l.who) this.paintChar(l.who, l.emotion, false);
        await this.wait(350, my);
        if (my !== this.run) return;
        this.li++;
      }
      this.stage.querySelectorAll('.p-char').forEach((f) => f.classList.remove('speaking'));
      this.si++; this.li = 0;
      this.saveProgress(false);
    }
    if (my === this.run) this.finish();
  }

  vopts(c, emotion) { return { pitch: c?.pitch ?? 0.95, rate: c?.rate ?? 1, voice: c?.voice, key: c?.name || 'narrador', emotion: emotion || 'neutral' }; }

  async say(text, c, my, emotion = 'neutral') {
    const reading = Math.max(1800, text.length * 62);
    if (prefs.muted || !Voice.available) return this.wait(reading, my);
    const t0 = Date.now();
    const ok = await Voice.speak(text, { ...this.vopts(c, emotion), onDuration: (d) => this.karaokeSync(d) });
    if (my !== this.run) return false;
    if (!ok && Date.now() - t0 < 600) return this.wait(reading, my);
    return true;
  }

  showText(who, text, emotion) {
    const c = who ? this.chars.get(who) : null;
    this.bubble.className = `p-bubble on ${who ? '' : 'narr'}`;
    const words = String(text).split(/\s+/).filter(Boolean);
    const spans = words.map((w) => h('span.w', {}, w));
    const txt = h('span.txt', {});
    spans.forEach((sp, i) => { if (i) txt.append(' '); txt.append(sp); });
    this.bubble.replaceChildren(who ? h('b.who', {}, `${who} ${EMO_ICON[emotion] || ''}`) : h('b.who', {}, '🎙️ Narrador'), txt);
    this.bubble.style.setProperty('--bc', c?.color || '#ffffff');
    this.sub.textContent = who ? `${who}: ${text}` : text;
    this.bubble.classList.remove('pop'); void this.bubble.offsetWidth; this.bubble.classList.add('pop');
    this._spans = spans;
    this.karaoke(spans, String(text).length);
    this.effects(emotion, !!who);
  }

  // Con voz real se ajusta el subtitulado a la duración exacta del audio.
  karaokeSync(sec) {
    if (!this._spans?.length) return;
    this._spans.forEach((sp) => { sp.className = 'w'; });
    this.karaoke(this._spans, (sec * 1000) / 60 * 0.97);
  }

  // Subtítulos estilo TikTok: la palabra que se dice se ilumina.
  karaoke(spans, len) {
    (this._k || []).forEach(clearTimeout);
    this._k = [];
    const total = Math.max(900, len * 60);
    const weights = spans.map((sp) => sp.textContent.length + 2);
    const sum = weights.reduce((a, b) => a + b, 0);
    let t = 0;
    spans.forEach((sp, i) => {
      this._k.push(setTimeout(() => { if (i) spans[i - 1].className = 'w done'; sp.className = 'w on'; }, t));
      t += (weights[i] / sum) * total;
    });
  }

  // Golpe de cámara, temblor, destello y emojis flotando según la emoción.
  effects(emotion, speaking) {
    const st = this.stage;
    st.classList.remove('punch', 'shake', 'zoomhit');
    void st.offsetWidth;
    const hit = { shock: 'zoomhit', angry: 'shake', scared: 'shake' }[emotion];
    st.classList.add(hit || 'punch');
    if (emotion === 'shock' || emotion === 'angry') { this.flash.className = 'p-flash'; void this.flash.offsetWidth; this.flash.className = `p-flash go hit ${emotion}`; }
    const set = { love: ['💖', '❤️', '💕', '😍'], happy: ['✨', '😄', '🎉', '⭐'], sad: ['💧', '😢', '💧'], angry: ['💢', '🔥', '😠'], shock: ['‼️', '😱', '⚡'], scared: ['😨', '💦', '👻'], sly: ['😏', '🕶️', '✨'], neutral: speaking ? ['✨'] : ['🎙️'] }[emotion] || ['✨'];
    const n = emotion === 'neutral' ? 2 : 7;
    for (let i = 0; i < n; i++) {
      const e = h('span.p-emo', { style: { left: `${8 + Math.random() * 78}%`, '--dx': `${(Math.random() - 0.5) * 90}px`, '--s': `${0.9 + Math.random() * 1.3}`, animationDelay: `${i * 90}ms` } }, set[i % set.length]);
      this.fx.append(e);
      setTimeout(() => e.remove(), 2600);
    }
  }

  saveProgress(done) {
    if (this.opts.preview || !session.user) return;
    api('/history', { method: 'POST', body: { episode_id: this.id, scene: done ? 0 : Math.min(this.si, this.scenes.length - 1), completed: done } }).catch(() => {});
  }

  finish() {
    this.progress.querySelectorAll('i').forEach((el) => { el.className = 'done'; });
    Music.stop();
    this.saveProgress(true);
    this.playBtn.textContent = '↻';
    const auto = session.user ? session.user.autoplay : localStorage.getItem('fn_autoplay') !== '0';
    const nid = this.opts.preview ? null : this.nextId();
    this.overlay.className = 'p-overlay on end';
    const box = h('div.p-card', {}, h('div.p-end-emoji', {}, nid ? '🍿' : '🎬'), h('h2', {}, this.opts.preview ? 'Fin de la vista previa' : nid ? '¡Fin del episodio!' : '¡Fin por ahora!'),
      !this.opts.preview && !nid ? h('p.muted', {}, 'Sigue la serie para enterarte del próximo episodio.') : null,
      nid ? h('button.btn.lg', { onclick: () => this.load(nid) }, 'Siguiente episodio ▶') : null,
      h('button.btn.ghost', { onclick: () => { this.overlay.className = 'p-overlay'; this.begin(0); } }, '↻ Ver de nuevo'),
      this.opts.preview ? h('button.btn', { onclick: () => this.exit() }, 'Volver al editor') : h('button.btn.ghost', { onclick: () => this.exit() }, 'Salir'));
    this.overlay.replaceChildren(box);
    if (nid && auto) {
      let n = 5;
      const cd = h('p.small.muted', {}, `Siguiente en ${n}…`);
      box.insertBefore(cd, box.querySelector('.btn'));
      this.countdown = setInterval(() => { n--; if (n <= 0) { clearInterval(this.countdown); this.load(nid); } else cd.textContent = `Siguiente en ${n}…`; }, 1000);
    }
  }

  // ---- acciones sociales ----
  async like() {
    if (!session.user) return needLogin('Inicia sesión para dar me gusta.');
    try {
      const r = await api(`/episodes/${this.id}/like`, { method: 'POST', body: {} });
      this.likeBtn.classList.toggle('on', r.liked); this.likeBtn.querySelector('small').textContent = fmt(r.likes);
      if (r.liked) { this.likeBtn.classList.add('pulse'); setTimeout(() => this.likeBtn.classList.remove('pulse'), 600); }
    } catch (e) { errToast(e); }
  }
  async favorite() {
    if (!session.user) return needLogin('Inicia sesión para guardar series.');
    try {
      const r = await api(`/series/${this.data.series.id}/favorite`, { method: 'POST', body: {} });
      this.favBtn.classList.toggle('on', r.favorite); toast(r.favorite ? 'Guardada en favoritos 🔖' : 'Quitada de favoritos');
    } catch (e) { errToast(e); }
  }
  async followSeries() {
    if (!session.user) return needLogin('Inicia sesión para seguir series.');
    try {
      const r = await api(`/series/${this.data.series.id}/follow`, { method: 'POST', body: {} });
      this.followBtn.classList.toggle('on', r.following); this.followBtn.querySelector('small').textContent = r.following ? 'Siguiendo' : 'Seguir';
      toast(r.following ? 'Te avisaremos de nuevos episodios 🔔' : 'Dejaste de seguir la serie');
    } catch (e) { errToast(e); }
  }
  async share() {
    const url = `${location.origin}/#/e/${this.id}`;
    const data = { title: this.data.series.title, text: `Mira "${this.data.episode.title}" en Frutinovelas 🍓`, url };
    try {
      if (navigator.share) await navigator.share(data);
      else { await navigator.clipboard.writeText(url); toast('Enlace copiado 🔗'); }
    } catch (e) { if (e.name !== 'AbortError') { toast(url); } }
  }
  report() {
    if (!session.user) return needLogin('Inicia sesión para denunciar.');
    const reasons = ['Contenido sexual', 'Violencia', 'Odio o acoso', 'Spam o engaño', 'Derechos de autor', 'Otro'];
    const s = sheet('Denunciar episodio', h('div.stack', {}, h('p.muted', {}, 'Revisamos cada denuncia. Gracias por cuidar la comunidad.'),
      ...reasons.map((r) => h('button.btn.ghost.block', { onclick: async () => {
        try { await api('/reports', { method: 'POST', body: { target_type: 'episode', target_id: this.id, reason: r } }); toast('Denuncia enviada. ¡Gracias!'); s.close(); } catch (e) { errToast(e); s.close(); }
      } }, r))));
  }
  charactersSheet() {
    const list = this.data.characters;
    sheet('Personajes', list.length ? h('div.stack', {}, list.map((c) => h('div.char-row', {}, h('div.char-pic', { html: fruitSVG({ fruit: c.fruit, color: c.color, accessory: c.accessory, emotion: 'happy' }) }),
      h('div', {}, h('b', {}, c.name), h('div.small.muted', {}, c.personality || 'Sin descripción'))))) : empty('🍓', 'Sin personajes', ''), { full: false });
  }
  async comments() {
    const list = h('div.cmt-list', {}, spinner());
    const input = h('input', { type: 'text', placeholder: session.user ? 'Escribe un comentario…' : 'Inicia sesión para comentar', maxlength: 400, disabled: !session.user });
    const del = async (c) => { try { await api(`/comments/${c.id}`, { method: 'DELETE' }); reload(); } catch (e) { errToast(e); } };
    const rep = async (c) => {
      if (!session.user) return needLogin();
      try { await api('/reports', { method: 'POST', body: { target_type: 'comment', target_id: c.id, reason: 'Comentario inapropiado' } }); toast('Denuncia enviada'); } catch (e) { errToast(e); }
    };
    const row = (c) => h('div.cmt', {}, avatar(c, 34),
      h('div.cmt-body', {}, h('b', {}, `@${c.username}`, h('span.muted.small', {}, ` · ${ago(c.created_at)}`)), h('div', {}, c.text)),
      (c.mine || this.data.own)
        ? h('button.icon-btn', { 'aria-label': 'Borrar', onclick: () => del(c) }, '🗑')
        : h('button.icon-btn', { 'aria-label': 'Denunciar', onclick: () => rep(c) }, '⚑'));
    const reload = async () => {
      try {
        const r = await api(`/episodes/${this.id}/comments`);
        this.cmtBtn.querySelector('small').textContent = fmt(r.comments.length);
        list.replaceChildren(...(r.comments.length ? r.comments.map(row) : [empty('💬', 'Sé el primero en comentar', '')]));
      } catch (e) { list.replaceChildren(h('p.muted', {}, e.message)); }
    };
    const send = async () => {
      const text = input.value.trim();
      if (!text) return;
      try { await api(`/episodes/${this.id}/comments`, { method: 'POST', body: { text } }); input.value = ''; reload(); } catch (e) { errToast(e); }
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
    sheet('Comentarios', h('div.cmt-wrap', {}, list, h('div.cmt-form', {}, input, h('button.btn', { disabled: !session.user, onclick: send }, 'Enviar'))), { full: true });
    reload();
  }
}
