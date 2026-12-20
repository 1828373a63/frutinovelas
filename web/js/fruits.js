// Personajes: frutas dibujadas como SVG paramétrico (fruta + color + accesorio + emoción).
export const DEFAULT_COLOR = {
  fresa: '#ff3b5c', banana: '#ffd93b', manzana: '#e8262f', naranja: '#ff9a1f', sandia: '#ff4f6d', uva: '#8a4fd6', pina: '#ffc933',
  mango: '#ffa63d', durazno: '#ffb38a', cereza: '#c4122f', limon: '#f4e842', kiwi: '#7cc242', pera: '#b9d83f', coco: '#a9774d',
};

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, v + amt));
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, '0')).join('')}`;
}

// draw(c, d) devuelve el cuerpo; face = [x, y, escala]; top = y de la parte superior para accesorios.
const FRUITS = {
  fresa: { face: [100, 112, 1], top: 54, draw: (c, d) => `<path d="M100 186C38 142 26 92 48 66C68 44 90 54 100 70C110 54 132 44 152 66C174 92 162 142 100 186Z" fill="${c}"/>
    <path d="M100 68L78 44L92 54L100 34L108 54L122 44Z" fill="#3fae49"/>${[[60, 96], [140, 96], [72, 140], [128, 140], [100, 160], [58, 120], [142, 120]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="3" ry="5" fill="#ffe27a"/>`).join('')}` },
  banana: { face: [90, 124, 0.72], top: 40, draw: (c, d) => `<path d="M62 174C28 128 40 64 104 28C116 22 130 28 124 40C88 74 90 118 122 154C134 172 82 198 62 174Z" fill="${c}"/>
    <path d="M62 174C46 150 44 110 60 80" stroke="${d}" stroke-width="3" fill="none" opacity=".5"/><circle cx="123" cy="31" r="7" fill="#6b4a2b"/>` },
  manzana: { face: [100, 120, 1], top: 56, draw: (c, d) => `<path d="M100 60C60 36 20 70 30 120C38 166 75 186 100 172C125 186 162 166 170 120C180 70 140 36 100 60Z" fill="${c}"/>
    <path d="M100 62C100 50 104 40 112 32" stroke="#6b4a2b" stroke-width="6" stroke-linecap="round" fill="none"/><path d="M110 40C122 24 144 26 148 34C138 48 120 50 110 40Z" fill="#3fae49"/>
    <ellipse cx="55" cy="90" rx="9" ry="16" fill="#fff" opacity=".25" transform="rotate(20 55 90)"/>` },
  naranja: { face: [100, 114, 1], top: 32, draw: (c, d) => `<circle cx="100" cy="110" r="78" fill="${c}"/><path d="M104 34C112 20 134 18 140 28C132 42 114 44 104 34Z" fill="#3fae49"/>
    ${[[50, 80], [150, 82], [60, 150], [140, 150], [100, 168], [44, 118], [158, 120]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.6" fill="${d}" opacity=".6"/>`).join('')}<ellipse cx="62" cy="68" rx="10" ry="16" fill="#fff" opacity=".22" transform="rotate(35 62 68)"/>` },
  sandia: { face: [100, 122, 0.95], top: 80, draw: (c, d) => `<path d="M14 84A86 86 0 0 0 186 84Z" fill="#2e9e4f"/><path d="M26 88A74 74 0 0 0 174 88Z" fill="#e9f7c8"/><path d="M33 90A67 67 0 0 0 167 90Z" fill="${c}"/>
    ${[[52, 112], [148, 112], [70, 146], [130, 146], [100, 156], [84, 100], [116, 100]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="4" ry="7" fill="#2b1b17" transform="rotate(${x < 100 ? -20 : 20} ${x} ${y})"/>`).join('')}` },
  uva: { face: [100, 134, 0.8], top: 40, draw: (c, d) => `<circle cx="64" cy="96" r="34" fill="${d}"/><circle cx="136" cy="96" r="34" fill="${d}"/><circle cx="100" cy="76" r="34" fill="${shade(c, -10)}"/><circle cx="100" cy="136" r="48" fill="${c}"/>
    <path d="M100 44C100 30 104 22 114 16" stroke="#6b4a2b" stroke-width="6" stroke-linecap="round" fill="none"/><path d="M110 24C122 8 146 10 150 18C140 32 120 34 110 24Z" fill="#3fae49"/>
    <ellipse cx="72" cy="110" rx="8" ry="14" fill="#fff" opacity=".2" transform="rotate(25 72 110)"/>` },
  pina: { face: [100, 130, 0.92], top: 62, draw: (c, d) => `<path d="M100 66L76 14L92 38L100 4L108 38L124 14Z" fill="#3fae49"/><path d="M100 70L58 30L80 52L40 24L72 66Z" fill="#2e9e4f"/><path d="M100 70L142 30L120 52L160 24L128 66Z" fill="#2e9e4f"/>
    <ellipse cx="100" cy="128" rx="58" ry="66" fill="${c}"/>${[0, 1, 2, 3, 4].map((i) => `<path d="M${46 + i * 22} 70L${154 - i * 22 + 0} 190" stroke="${d}" stroke-width="2" opacity=".35"/>`).join('')}${[0, 1, 2, 3, 4].map((i) => `<path d="M${154 - i * 22} 70L${46 + i * 22} 190" stroke="${d}" stroke-width="2" opacity=".35"/>`).join('')}` },
  mango: { face: [100, 118, 0.95], top: 52, draw: (c, d) => `<ellipse cx="100" cy="118" rx="64" ry="74" fill="${c}" transform="rotate(-18 100 118)"/><ellipse cx="128" cy="96" rx="40" ry="56" fill="#e8543a" opacity=".35" transform="rotate(-18 128 96)"/>
    <path d="M106 48C116 30 142 28 150 38C140 54 118 58 106 48Z" fill="#3fae49"/><path d="M104 50C100 42 98 36 100 28" stroke="#6b4a2b" stroke-width="5" stroke-linecap="round" fill="none"/>` },
  durazno: { face: [100, 122, 1], top: 54, draw: (c, d) => `<path d="M100 54C48 40 22 96 36 138C50 178 90 186 100 178C110 186 150 178 164 138C178 96 152 40 100 54Z" fill="${c}"/><path d="M100 58C92 100 92 140 100 176" stroke="${d}" stroke-width="3" fill="none" opacity=".5"/>
    <ellipse cx="148" cy="100" rx="20" ry="36" fill="#ff6b6b" opacity=".3"/><path d="M104 54C116 34 140 32 148 40C138 58 116 62 104 54Z" fill="#3fae49"/>` },
  cereza: { face: [84, 138, 0.85], top: 90, draw: (c, d) => `<path d="M84 90C90 56 110 36 132 28M150 128C148 84 140 50 132 28" stroke="#4d8a2f" stroke-width="6" stroke-linecap="round" fill="none"/><path d="M134 30C146 10 172 12 178 22C168 38 146 40 134 30Z" fill="#3fae49"/>
    <circle cx="150" cy="158" r="34" fill="${d}"/><circle cx="84" cy="138" r="52" fill="${c}"/><ellipse cx="62" cy="112" rx="9" ry="15" fill="#fff" opacity=".3" transform="rotate(30 62 112)"/>` },
  limon: { face: [100, 112, 0.95], top: 66, draw: (c, d) => `<path d="M14 112C26 100 38 90 50 80C76 42 124 42 150 80C162 90 174 100 186 112C174 124 162 134 150 144C124 182 76 182 50 144C38 134 26 124 14 112Z" fill="${c}"/>
    <ellipse cx="68" cy="78" rx="10" ry="6" fill="#fff" opacity=".3" transform="rotate(-30 68 78)"/>${[[58, 140], [142, 142], [100, 168]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.4" fill="${d}" opacity=".5"/>`).join('')}` },
  kiwi: { face: [100, 112, 0.9], top: 36, draw: (c, d) => `<circle cx="100" cy="110" r="78" fill="#8a5a3c"/><circle cx="100" cy="110" r="68" fill="${c}"/><circle cx="100" cy="110" r="58" fill="${shade(c, 35)}"/>
    ${Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; return `<ellipse cx="${100 + Math.cos(a) * 52}" cy="${110 + Math.sin(a) * 52}" rx="2.6" ry="5" fill="#1c1c1c" transform="rotate(${(a * 180) / Math.PI + 90} ${100 + Math.cos(a) * 52} ${110 + Math.sin(a) * 52})"/>`; }).join('')}` },
  pera: { face: [100, 132, 0.92], top: 34, draw: (c, d) => `<path d="M100 30C84 30 80 56 72 76C44 96 30 132 44 162C58 190 142 190 156 162C170 132 156 96 128 76C120 56 116 30 100 30Z" fill="${c}"/>
    <path d="M100 32C100 22 102 14 110 8" stroke="#6b4a2b" stroke-width="6" stroke-linecap="round" fill="none"/><path d="M108 16C120 2 142 6 146 14C136 28 116 28 108 16Z" fill="#3fae49"/><ellipse cx="62" cy="130" rx="8" ry="16" fill="#fff" opacity=".25" transform="rotate(15 62 130)"/>` },
  coco: { face: [100, 118, 0.9], top: 36, draw: (c, d) => `<circle cx="100" cy="112" r="78" fill="${shade(c, -45)}"/>${Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * Math.PI * 2; return `<path d="M${100 + Math.cos(a) * 74} ${112 + Math.sin(a) * 74}l${Math.cos(a) * 9} ${Math.sin(a) * 9}" stroke="${shade(c, -70)}" stroke-width="3" stroke-linecap="round"/>`; }).join('')}
    <ellipse cx="100" cy="118" rx="56" ry="54" fill="${c}"/>` },
};

const INK = '#2a1a22';

function eyes(emotion, fx, fy, s, talking) {
  const ex = [fx - 22 * s, fx + 22 * s];
  const ey = fy - 8 * s;
  const white = (x, rx, ry) => `<ellipse cx="${x}" cy="${ey}" rx="${rx * s}" ry="${ry * s}" fill="#fff" stroke="${INK}" stroke-width="${1.5 * s}"/>`;
  const pup = (x, r, dx = 0, dy = 0) => `<circle cx="${x + dx * s}" cy="${ey + dy * s}" r="${r * s}" fill="${INK}"/><circle cx="${x + dx * s + 1.6 * s}" cy="${ey + dy * s - 1.8 * s}" r="${1.5 * s}" fill="#fff"/>`;
  const brow = (x1, y1, x2, y2) => `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${INK}" stroke-width="${4 * s}" stroke-linecap="round"/>`;
  const heart = (x) => `<path transform="translate(${x} ${ey + 2 * s}) scale(${1.3 * s})" d="M0 5C-11 -3 -10 -12 -4 -12C-1 -12 0 -9 0 -9C0 -9 1 -12 4 -12C10 -12 11 -3 0 5Z" fill="#ff2d6f"/>`;
  let out = '';
  for (let i = 0; i < 2; i++) {
    const x = ex[i];
    const left = i === 0;
    switch (emotion) {
      case 'happy': out += `<path d="M${x - 9 * s} ${ey + 3 * s}Q${x} ${ey - 11 * s} ${x + 9 * s} ${ey + 3 * s}" stroke="${INK}" stroke-width="${4 * s}" stroke-linecap="round" fill="none"/>`; break;
      case 'love': out += heart(x); break;
      case 'sad': out += white(x, 9, 11) + pup(x, 5, 0, 3) + (left ? brow(x - 10 * s, ey - 15 * s, x + 8 * s, ey - 22 * s) : brow(x - 8 * s, ey - 22 * s, x + 10 * s, ey - 15 * s)); break;
      case 'angry': out += white(x, 9, 9) + pup(x, 4.5, 0, 1) + (left ? brow(x - 11 * s, ey - 21 * s, x + 9 * s, ey - 11 * s) : brow(x - 9 * s, ey - 11 * s, x + 11 * s, ey - 21 * s)); break;
      case 'shock': out += white(x, 11, 14) + pup(x, 3); break;
      case 'scared': out += white(x, 10, 13) + pup(x, 3, left ? -2 : 2, 0) + (left ? brow(x - 10 * s, ey - 16 * s, x + 8 * s, ey - 23 * s) : brow(x - 8 * s, ey - 23 * s, x + 10 * s, ey - 16 * s)); break;
      case 'sly': out += white(x, 9, 7) + pup(x, 4.5, 3, 0) + `<path d="M${x - 11 * s} ${ey - 6 * s}L${x + 11 * s} ${ey - 4 * s}" stroke="${INK}" stroke-width="${4 * s}" stroke-linecap="round"/>`; break;
      default: out += white(x, 9, 11) + pup(x, 5.2);
    }
  }
  if (['neutral', 'happy', 'love', 'shock'].includes(emotion)) {
    const up = emotion === 'shock' ? 8 : emotion === 'happy' ? 4 : 0;
    for (const x of ex) out += `<path d="M${x - 10 * s} ${ey - (17 + up) * s}Q${x} ${ey - (24 + up) * s} ${x + 10 * s} ${ey - (17 + up) * s}" stroke="${INK}" stroke-width="${3.4 * s}" stroke-linecap="round" fill="none"/>`;
  }
  if (emotion === 'scared') out += `<path transform="translate(${fx + 44 * s} ${fy - 30 * s}) scale(${s})" d="M0 -10C6 0 8 6 0 10C-8 6 -6 0 0 -10Z" fill="#7fd0ff" stroke="#3d9bd8" stroke-width="1.5"/>`;
  return out;
}

function mouth(emotion, fx, fy, s, talking) {
  const y = fy + 22 * s;
  const w = (d, extra = '') => `<path d="${d}" transform="translate(${fx} ${y}) scale(${s})" ${extra}/>`;
  if (talking) {
    const ry = ['shock', 'scared'].includes(emotion) ? 11 : 8;
    return `<g class="mouth"><ellipse cx="${fx}" cy="${y + 2 * s}" rx="${(emotion === 'shock' ? 8 : 10) * s}" ry="${ry * s}" fill="#6e1630" stroke="${INK}" stroke-width="${2 * s}"/><ellipse cx="${fx}" cy="${y + 6 * s}" rx="${5 * s}" ry="${3 * s}" fill="#ff7c93"/></g>`;
  }
  const line = `fill="none" stroke="${INK}" stroke-width="${4 * s}" stroke-linecap="round"`;
  switch (emotion) {
    case 'happy': case 'love': return w('M-15 -3Q0 22 15 -3Z', `fill="#6e1630" stroke="${INK}" stroke-width="${3 * s}" stroke-linejoin="round"`);
    case 'sad': return w('M-11 7Q0 -5 11 7', line);
    case 'angry': return w('M-13 7Q0 -7 13 7', line);
    case 'shock': return `<ellipse cx="${fx}" cy="${y + 3 * s}" rx="${7 * s}" ry="${10 * s}" fill="#6e1630" stroke="${INK}" stroke-width="${2.5 * s}"/>`;
    case 'scared': return w('M-14 4Q-7 -3 0 4T14 4', line);
    case 'sly': return w('M-13 2Q4 11 14 -5', line);
    default: return w('M-10 0Q0 8 10 0', line);
  }
}

function accessory(acc, fx, fy, s, top, fruit) {
  const ex = [fx - 22 * s, fx + 22 * s];
  const ey = fy - 8 * s;
  const cx = FRUITS[fruit].face[0];
  switch (acc) {
    case 'corona': return `<path transform="translate(${cx} ${top + 6})" d="M-28 0L-30 -26L-14 -12L0 -32L14 -12L30 -26L28 0Z" fill="#ffd23f" stroke="#b8891a" stroke-width="3" stroke-linejoin="round"/><circle cx="${cx}" cy="${top - 18}" r="3.5" fill="#ff3d81"/>`;
    case 'gafas': return `<g fill="#14121a" stroke="#14121a" stroke-width="2"><rect x="${ex[0] - 16 * s}" y="${ey - 11 * s}" width="${32 * s}" height="${22 * s}" rx="${7 * s}" opacity=".92"/><rect x="${ex[1] - 16 * s}" y="${ey - 11 * s}" width="${32 * s}" height="${22 * s}" rx="${7 * s}" opacity=".92"/><path d="M${ex[0] + 16 * s} ${ey - 3 * s}L${ex[1] - 16 * s} ${ey - 3 * s}" stroke-width="${3 * s}"/></g><path d="M${ex[0] - 11 * s} ${ey - 6 * s}l${8 * s} ${-2 * s}" stroke="#fff" stroke-width="${2 * s}" opacity=".5"/>`;
    case 'lazo': return `<g transform="translate(${cx + 34} ${top + 14}) rotate(18)"><path d="M0 0L-24 -14L-24 14Z" fill="#ff6ec7" stroke="#c43a97" stroke-width="2"/><path d="M0 0L24 -14L24 14Z" fill="#ff6ec7" stroke="#c43a97" stroke-width="2"/><circle r="6" fill="#ff3d81" stroke="#c43a97" stroke-width="2"/></g>`;
    case 'sombrero': return `<g transform="translate(${cx} ${top + 8})"><ellipse cx="0" cy="0" rx="46" ry="9" fill="#1d1a24"/><rect x="-27" y="-38" width="54" height="40" rx="6" fill="#2a2634"/><rect x="-27" y="-14" width="54" height="9" fill="#ff3d81"/></g>`;
    case 'bigote': return `<path transform="translate(${fx} ${fy + 14 * s}) scale(${s})" d="M0 0C-8 -6 -22 -6 -28 2C-22 8 -14 4 0 6C14 4 22 8 28 2C22 -6 8 -6 0 0Z" fill="#3b2418"/>`;
    case 'cicatriz': return `<g stroke="#7a2d3a" stroke-width="${3.5 * s}" stroke-linecap="round"><path d="M${fx + 24 * s} ${fy - 24 * s}L${fx + 38 * s} ${fy + 12 * s}"/><path d="M${fx + 24 * s} ${fy - 10 * s}l${14 * s} ${-2 * s}M${fx + 29 * s} ${fy + 2 * s}l${14 * s} ${-2 * s}" stroke-width="${2.5 * s}"/></g>`;
    case 'diadema': return `<path d="M${cx - 44} ${top + 30}Q${cx} ${top - 26} ${cx + 44} ${top + 30}" stroke="#ff6ec7" stroke-width="7" fill="none" stroke-linecap="round"/><circle cx="${cx}" cy="${top - 6}" r="5" fill="#fff" stroke="#ff6ec7" stroke-width="2"/>`;
    default: return '';
  }
}

// ---- realismo: sombreado interno (volumen) aplicado con un filtro SVG ----
let uid = 0;
const filterDef = (id) => `<filter id="${id}" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB">
<feGaussianBlur in="SourceAlpha" stdDeviation="5" result="bl"/>
<feOffset in="bl" dx="-5" dy="-7" result="o1"/><feComposite in="SourceAlpha" in2="o1" operator="out" result="r1"/>
<feFlood flood-color="#1a0010" flood-opacity=".32"/><feComposite in2="r1" operator="in" result="shade"/>
<feOffset in="bl" dx="6" dy="8" result="o2"/><feComposite in="SourceAlpha" in2="o2" operator="out" result="r2"/>
<feFlood flood-color="#ffffff" flood-opacity=".42"/><feComposite in2="r2" operator="in" result="light"/>
<feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="shade"/><feMergeNode in="light"/></feMerge></filter>`;

const hash = (str) => { let h = 7; for (const c of String(str)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const SHIRTS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316', '#64748b', '#0ea5e9', '#84cc16', '#e11d48'];
const PANTS = ['#1f2937', '#374151', '#1e3a8a', '#7c2d12', '#065f46', '#4c1d95', '#3f3f46'];
const SHOES = ['#111827', '#7f1d1d', '#f3f4f6', '#78350f'];
const STYLES = ['hoodie', 'uniforme', 'delantal', 'chaqueta', 'traje', 'vestido'];

// Ángulo "hacia afuera" de cada brazo y doblez del codo según la emoción (grados).
const POSES = {
  neutral: [8, 8], happy: [135, 35], sad: [3, 3], angry: [42, 42], shock: [150, 150], love: [-12, -12], scared: [125, 125], sly: [14, -26],
};
const BEND = { neutral: 10, happy: 30, sad: 5, angry: 75, shock: 25, love: 95, scared: 40, sly: 22 };

// Estilo de ropa según la personalidad (accesorio) del personaje.
function outfit(seed, fruit, acc) {
  const n = hash(`${seed}|${fruit}`);
  const pick = { corona: n % 2 ? 'vestido' : 'traje', gafas: 'chaqueta', sombrero: 'traje', lazo: 'vestido', bigote: 'delantal', diadema: 'uniforme', cicatriz: 'chaqueta' }[acc];
  return { style: pick || STYLES[(n >>> 9) % STYLES.length], shirt: SHIRTS[n % SHIRTS.length], pants: PANTS[(n >>> 3) % PANTS.length], shoes: SHOES[(n >>> 6) % SHOES.length], accent: SHIRTS[(n >>> 12) % SHIRTS.length], skirt: (n >>> 5) % 2 === 0 };
}

// Mano con cinco dedos (cuatro dedos + pulgar), con el pulgar hacia el cuerpo.
function handSVG(skin, dk, side) {
  const fing = [[-6.2, 10, -13], [-2.1, 13, -4], [2.1, 13.5, 4], [6.2, 10.5, 13]].map(([x, len, a]) => `<rect x="-2.2" y="0" width="4.4" height="${len}" rx="2.2" transform="translate(${x} 12) rotate(${a})" fill="${skin}" stroke="${dk}" stroke-width=".7"/>`).join('');
  const t = side === 'l' ? 1 : -1;
  return `<g><rect x="-8.5" y="-3" width="17" height="19" rx="7" fill="${skin}" stroke="${dk}" stroke-width=".7"/>${fing}<rect x="-2.4" y="0" width="4.8" height="11" rx="2.4" transform="translate(${t * 8.4} 5) rotate(${t * -38})" fill="${skin}" stroke="${dk}" stroke-width=".7"/><ellipse cx="${-t * 2}" cy="3" rx="3" ry="4" fill="#fff" opacity=".25"/></g>`;
}

function humanBody({ style, shirt, pants, shoes, accent, skirt, skin, emotion, talking, f, g }) {
  const [la, ra] = POSES[emotion] || POSES.neutral;
  const bend = BEND[emotion] ?? 10;
  const dk = shade(skin, -45);
  const jacket = shade(shirt, -45);
  const sleeveColor = { hoodie: shirt, traje: '#1e293b', vestido: null, chaqueta: shade(shirt, -25), uniforme: '#f8fafc', delantal: shirt }[style];
  const long = ['hoodie', 'traje', 'chaqueta'].includes(style);
  const sc = style === 'traje' ? '#1e293b' : style === 'chaqueta' ? shade(shirt, -25) : shirt;
  const ov = (d) => `<path d="${d}" fill="url(#${g})"/>`;
  const arm = (x, ang, side, cls) => {
    const b = (side === 'l' ? -1 : 1) * bend;
    const up = long ? sc : sleeveColor || skin;
    const fore = long ? sc : skin;
    return `<g class="arm ${cls}" style="transform:translate(${x}px,148px) rotate(${ang}deg);--a:${ang}deg" filter="url(#${f})">
<rect x="-10" y="-8" width="20" height="62" rx="10" fill="${up}"/><rect x="-10" y="-8" width="20" height="62" rx="10" fill="url(#${g})"/>
<g transform="translate(0 50) rotate(${b})"><rect x="-8.2" y="-6" width="16.4" height="52" rx="8" fill="${fore}"/><rect x="-8.2" y="-6" width="16.4" height="52" rx="8" fill="url(#${g})"/>
${long ? `<rect x="-9" y="36" width="18" height="8" rx="4" fill="${shade(sc, -22)}"/>` : ''}
<g transform="translate(0 44)">${handSVG(skin, dk, side)}</g></g></g>`;
  };
  // piernas / falda
  const isSkirt = style === 'vestido' || (style === 'uniforme' && skirt);
  const trouser = style === 'traje' ? '#1e293b' : style === 'chaqueta' ? '#2f4a7a' : pants;
  const legL = 'M63 232H98L95 335H67Z', legR = 'M102 232H137L133 335H105Z';
  const shoe = (x, dir) => `<g><ellipse cx="${x + dir * 5}" cy="344" rx="21" ry="10" fill="${shoes}"/><ellipse cx="${x + dir * 5}" cy="350" rx="21" ry="4" fill="#f1f5f9" opacity=".9"/><ellipse cx="${x + dir * 9}" cy="340" rx="8" ry="2.6" fill="#fff" opacity=".35"/></g>`;
  const heels = (x) => `<path d="M${x - 14} 336h26l4 8h-8l-2 6h-5l-1-6h-14z" fill="${shoes}"/>`;
  let lower;
  if (isSkirt) {
    const sk = style === 'vestido' ? shirt : '#7a1f3a';
    const socks = style === 'uniforme' ? `<rect x="68" y="305" width="26" height="30" rx="8" fill="#f8fafc"/><rect x="106" y="305" width="26" height="30" rx="8" fill="#f8fafc"/>` : '';
    lower = `<g filter="url(#${f})"><path d="${legL}" fill="${skin}"/><path d="${legR}" fill="${skin}"/>${ov(legL)}${ov(legR)}${socks}
${style === 'vestido' ? heels(80) + heels(120) : shoe(80, -1) + shoe(120, 1)}
<path d="M60 230L140 230L156 296Q100 310 44 296Z" fill="${sk}"/>${style === 'uniforme' ? `<path d="M60 250H146M56 270H150M80 230L72 300M120 230L128 300" stroke="#e8c14a" stroke-width="2" opacity=".55"/>` : ''}<path d="M60 230L140 230L156 296Q100 310 44 296Z" fill="url(#${g})"/></g>`;
  } else {
    lower = `<g filter="url(#${f})"><path d="${legL}" fill="${trouser}"/><path d="${legR}" fill="${trouser}"/>${ov(legL)}${ov(legR)}
<path d="M80 236L78 330M120 236L122 330" stroke="#000" stroke-width="1.5" opacity=".12"/><path d="M67 318H95M105 318H133" stroke="#000" stroke-width="3" opacity=".12"/>${shoe(80, -1)}${shoe(120, 1)}</g>`;
  }
  // torso
  const torsoD = 'M52 142Q100 122 148 142Q145 190 139 236Q100 248 61 236Q55 190 52 142Z';
  let up;
  switch (style) {
    case 'traje': up = `<path d="${torsoD}" fill="#1e293b"/><path d="M80 134L100 238L120 134Q100 144 80 134Z" fill="#f8fafc"/><path d="M92 140L108 140L112 150L100 156L88 150Z" fill="${accent}"/><path d="M96 154L104 154L108 214L100 224L92 214Z" fill="${accent}"/><path d="M80 134L100 190L72 232L62 160Z" fill="#334155"/><path d="M120 134L100 190L128 232L138 160Z" fill="#334155"/><rect x="122" y="176" width="14" height="4" rx="2" fill="#f8fafc"/><circle cx="100" cy="226" r="2.6" fill="#0f172a"/>`; break;
    case 'vestido': up = `<path d="${torsoD}" fill="${shirt}"/><path d="M78 132Q100 160 122 132Q100 142 78 132Z" fill="${skin}"/><rect x="58" y="206" width="84" height="12" rx="5" fill="${accent}"/><path d="M100 212L84 202L84 224ZM100 212L116 202L116 224Z" fill="${accent}"/><circle cx="100" cy="212" r="5" fill="${shade(accent, 30)}"/>`; break;
    case 'chaqueta': up = `<path d="${torsoD}" fill="#f8fafc"/><path d="M84 134Q100 150 116 134L112 236H88Z" fill="${shirt}" opacity=".95"/><path d="M52 142Q100 122 84 136L88 238Q70 240 61 236Q55 190 52 142Z" fill="${shade(shirt, -25)}"/><path d="M148 142Q100 122 116 136L112 238Q130 240 139 236Q145 190 148 142Z" fill="${shade(shirt, -25)}"/><path d="M88 150V238M112 150V238" stroke="#fff" stroke-width="1.6" opacity=".5"/><rect x="60" y="210" width="20" height="4" rx="2" fill="#000" opacity=".22"/>`; break;
    case 'uniforme': up = `<path d="${torsoD}" fill="#f8fafc"/><path d="M62 144Q100 160 138 144L139 236Q100 248 61 236Z" fill="${shirt}" opacity=".95"/><path d="M80 134L100 176L120 134Q100 146 80 134Z" fill="#f8fafc"/><path d="M96 148L104 148L106 190L100 200L94 190Z" fill="#c1121f"/><circle cx="100" cy="150" r="3" fill="#c1121f"/>`; break;
    case 'delantal': up = `<path d="${torsoD}" fill="${shirt}"/><path d="M76 150L124 150L134 238Q100 250 66 238Z" fill="#fff7e6"/><path d="M76 150Q100 130 124 150M76 150L72 136M124 150L128 136" fill="none" stroke="#fff7e6" stroke-width="5"/><rect x="84" y="200" width="32" height="22" rx="5" fill="#f2dcb0"/><path d="M80 134Q100 148 120 134Q100 142 80 134Z" fill="${shade(shirt, -30)}"/>`; break;
    default: up = `<path d="${torsoD}" fill="${shirt}"/><path d="M70 136Q100 112 130 136Q100 152 70 136Z" fill="${shade(shirt, -30)}"/><path d="M72 208Q100 198 128 208L134 238Q100 250 66 238Z" fill="${shade(shirt, -20)}"/><path d="M92 146V174M108 146V174" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".85"/>`;
  }
  const belt = ['hoodie', 'chaqueta', 'uniforme', 'delantal'].includes(style) && !isSkirt ? '' : '';
  const torso = `<g filter="url(#${f})"><rect x="90" y="104" width="20" height="36" rx="8" fill="${skin}"/><rect x="90" y="104" width="20" height="36" rx="8" fill="#000" opacity=".14"/>${up}${ov(torsoD)}${belt}</g>`;
  return `${lower}${arm(58, la, 'l', 'arm-l')}${torso}${arm(142, -ra, 'r', `arm-r${talking ? ' talk' : ''}`)}`;
}

export function fruitSVG({ fruit = 'fresa', color = '', accessory: acc = 'none', emotion = 'neutral', talking = false, cls = '', full = false, seed = '' } = {}) {
  const f = FRUITS[fruit] || FRUITS.fresa;
  const base = color || DEFAULT_COLOR[fruit] || '#ff3b5c';
  const d = shade(base, -38);
  const [fx, fy, s] = f.face;
  const id = `fx${++uid}`;
  const cheeks = ['happy', 'love', 'shock'].includes(emotion) || emotion === 'neutral'
    ? `<circle cx="${fx - 38 * s}" cy="${fy + 12 * s}" r="${8 * s}" fill="#ff7a9c" opacity=".35"/><circle cx="${fx + 38 * s}" cy="${fy + 12 * s}" r="${8 * s}" fill="#ff7a9c" opacity=".35"/>` : '';
  const headCore = `<g class="body" filter="url(#${id})">${f.draw(base, d)}</g>${cheeks}<g class="face">${eyes(emotion, fx, fy, s, talking)}${mouth(emotion, fx, fy, s, talking)}</g>${accessory(acc, fx, fy, s, f.top, fruit)}`;
  if (!full) {
    return `<svg class="fruit ${cls} ${talking ? 'talking' : ''}" viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${fruit}"><defs>${filterDef(id)}</defs>
<ellipse cx="100" cy="192" rx="50" ry="6" fill="#000" opacity=".18"/>${headCore}</svg>`;
  }
  const o = outfit(seed || fruit, fruit, acc);
  const skin = shade(base, 34);
  const g = `${id}g`;
  return `<svg class="fruit full ${cls} ${talking ? 'talking' : ''}" viewBox="0 0 200 365" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${fruit}"><defs>${filterDef(id)}<linearGradient id="${g}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></linearGradient></defs>
<ellipse cx="100" cy="353" rx="68" ry="9" fill="#000" opacity=".24"/>
<g class="person">${humanBody({ ...o, skin, emotion, talking, f: id, g })}
<g class="head" transform="translate(28 -2) scale(.72)">${headCore}</g></g></svg>`;
}

export function fruitIcon(fruit, color) {
  return fruitSVG({ fruit, color, emotion: 'happy', cls: 'icon' });
}
