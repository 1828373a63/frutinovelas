// Escenarios ilustrados con perspectiva (punto de fuga central), profundidad, luces y sombras.
// Cada fondo es un SVG de 400x800 con capas: fondo lejano (desenfocado), ambiente, piso con reflejo,
// primer plano desenfocado, luz ambiental y viñeta. Los personajes se paran sobre el piso (y ≈ 410-800).
const W = 400, H = 800, VX = 200, HY = 410;
const a = (o) => Object.entries(o || {}).map(([k, v]) => `${k}="${v}"`).join(' ');
const rect = (x, y, w, h, f, o) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" ${a(o)}/>`;
const poly = (pts, f, o) => `<polygon points="${pts}" fill="${f}" ${a(o)}/>`;
const circ = (x, y, r, f, o) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${a(o)}/>`;
const ell = (x, y, rx, ry, f, o) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${f}" ${a(o)}/>`;
const line = (x1, y1, x2, y2, s, w = 1, o) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${s}" stroke-width="${w}" ${a(o)}/>`;
const path = (d, f, o) => `<path d="${d}" fill="${f}" ${a(o)}/>`;
const stroke = (d, s, w = 2, o) => `<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="round" ${a(o)}/>`;
const text = (x, y, s, f, t, o) => `<text x="${x}" y="${y}" font-size="${s}" fill="${f}" font-family="Nunito,Arial,sans-serif" font-weight="800" text-anchor="middle" ${a(o)}>${t}</text>`;
const g = (inner, o) => `<g ${a(o)}>${inner}</g>`;
const grad = (id, stops, dir = 'v') => `<linearGradient id="${id}" x1="0" y1="0" x2="${dir === 'v' ? 0 : 1}" y2="${dir === 'v' ? 1 : 0}">${stops.map(([o, c, op]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${op ?? 1}"/>`).join('')}</linearGradient>`;
const rgrad = (id, stops) => `<radialGradient id="${id}">${stops.map(([o, c, op]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${op ?? 1}"/>`).join('')}</radialGradient>`;
const F = (x) => `url(#${x})`;

// caja con volumen: frente + tapa + lateral (profundidad hacia el punto de fuga)
function box(x, y, w, h, col, top, side, d = 12) {
  const k = (VX - (x + w / 2)) * 0.05;
  return rect(x, y, w, h, col) + poly(`${x},${y} ${x + w},${y} ${x + w * 0.95 + k},${y - d} ${x + w * 0.05 + k},${y - d}`, top || col, { opacity: 0.9 })
    + (side ? poly(`${x + w},${y} ${x + w * 0.95 + k},${y - d} ${x + w * 0.95 + k},${y + h - d} ${x + w},${y + h}`, side) : '');
}

// habitación en perspectiva de un punto
function room({ wall = '#cfe', wall2, side = '#9bc', ceil = '#eee', floor = '#c98f55', floor2, kind = 'wood', trim = '#fff', cols = 8, bx0 = 70, bx1 = 330, by0 = 170 }) {
  const w2 = wall2 || wall;
  let s = grad('gw', [[0, wall], [1, w2]]) + grad('gs', [[0, side], [1, w2]], 'h');
  s = `<defs>${grad('gw', [[0, wall], [1, w2]])}${grad('gl', [[0, side], [1, side, 0.65]], 'h')}${grad('gc', [[0, ceil], [1, ceil, 0.7]])}<clipPath id="fl"><polygon points="0,${H} ${bx0},${HY} ${bx1},${HY} ${W},${H}"/></clipPath></defs>`;
  s += rect(0, 0, W, H, wall);
  s += poly(`${bx0},${by0} ${bx1},${by0} ${bx1},${HY} ${bx0},${HY}`, F('gw'));
  s += poly(`0,0 ${bx0},${by0} ${bx0},${HY} 0,${H}`, side) + poly(`0,0 ${bx0},${by0} ${bx0},${HY} 0,${H}`, '#000', { opacity: 0.18 });
  s += poly(`${W},0 ${bx1},${by0} ${bx1},${HY} ${W},${H}`, side) + poly(`${W},0 ${bx1},${by0} ${bx1},${HY} ${W},${H}`, '#000', { opacity: 0.1 });
  s += poly(`0,0 ${W},0 ${bx1},${by0} ${bx0},${by0}`, F('gc'));
  s += poly(`0,${H} ${bx0},${HY} ${bx1},${HY} ${W},${H}`, floor);
  let fg = '';
  const row = (t) => HY + t * (H - HY);
  const xAt = (xb, y) => VX + (xb - VX) * ((y - HY) / (H - HY));
  if (kind === 'wood') {
    for (let i = -6; i <= 14; i++) fg += line(VX, HY, i * 60 - 100, H + 40, '#000', 1.2, { opacity: 0.18 });
    for (let t of [0.12, 0.3, 0.55, 0.85]) fg += line(0, row(t), W, row(t), '#000', 1, { opacity: 0.08 });
  } else if (kind === 'checker' || kind === 'tile') {
    const ys = [0, 0.04, 0.1, 0.19, 0.31, 0.47, 0.67, 0.92, 1.25].map(row);
    const c2 = floor2 || '#fff';
    for (let j = 0; j < ys.length - 1; j++) for (let i = -4; i < cols + 4; i++) {
      if ((i + j) % 2) continue;
      const xb0 = (i - 2) * 90, xb1 = xb0 + 90;
      fg += poly(`${xAt(xb0, ys[j])},${ys[j]} ${xAt(xb1, ys[j])},${ys[j]} ${xAt(xb1, ys[j + 1])},${ys[j + 1]} ${xAt(xb0, ys[j + 1])},${ys[j + 1]}`, c2, { opacity: kind === 'tile' ? 0.35 : 0.9 });
    }
  } else if (kind === 'carpet') {
    for (let y = HY; y < H; y += 7) fg += line(0, y, W, y, '#000', 0.6, { opacity: 0.06 });
  }
  s += g(fg, { 'clip-path': 'url(#fl)' });
  // reflejo / brillo del piso y zócalos
  s += `<defs>${grad('gloss', [[0, '#fff', 0.38], [0.5, '#fff', 0.06], [1, '#fff', 0]])}</defs>` + poly(`0,${H} ${bx0},${HY} ${bx1},${HY} ${W},${H}`, F('gloss'));
  s += line(bx0, HY, bx1, HY, trim, 4) + line(0, H, bx0, HY, trim, 3, { opacity: 0.7 }) + line(W, H, bx1, HY, trim, 3, { opacity: 0.7 });
  s += line(bx0, by0, bx1, by0, trim, 3, { opacity: 0.8 });
  return s;
}

const windowPane = (x, y, w, h, sky = ['#7ec8ff', '#d7f1ff'], frame = '#fff', id = 'wp') => `<defs>${grad(id, [[0, sky[0]], [1, sky[1]]])}</defs>` + rect(x - 4, y - 4, w + 8, h + 8, frame) + rect(x, y, w, h, F(id))
  + circ(x + w * 0.7, y + h * 0.3, w * 0.12, '#fff', { opacity: 0.55, filter: 'url(#b3)' }) + ell(x + w * 0.3, y + h * 0.55, w * 0.25, h * 0.06, '#fff', { opacity: 0.8, filter: 'url(#b1)' })
  + rect(x + w / 2 - 1.5, y, 3, h, frame) + rect(x, y + h / 2 - 1.5, w, 3, frame);
const beam = (x1, x2, y, color = '#fff6c0', op = 0.35) => `<defs>${grad('bm' + x1, [[0, color, op], [1, color, 0]])}</defs>` + poly(`${x1},${y} ${x2},${y} ${x2 + (x2 - VX) * 1.4},${H} ${x1 + (x1 - VX) * 1.4},${H}`, F('bm' + x1), { filter: 'url(#b6)', 'clip-path': 'url(#fl)' });
const plant = (x, y, s = 1, pot = '#b5651d') => g(path('M-14,0 L14,0 L10,30 L-10,30Z', pot) + ell(0, 0, 14, 4, '#7a3f10') + [-40, -20, 0, 20, 40].map((r) => path('M0,0 C-' + (8 + Math.abs(r) / 5) + ',-30 ' + (r / 2) + ',-60 ' + r + ',-70 C' + (r / 2 + 10) + ',-40 8,-20 0,0Z', Math.abs(r) > 25 ? '#2e9d4a' : '#43c463')).join(''), { transform: `translate(${x} ${y}) scale(${s})` });
const lamp = (x, y, s = 1, glow = '#ffd36b') => g(circ(0, 0, 38, glow, { opacity: 0.35, filter: 'url(#b6)' }) + rect(-2, 0, 4, 60, '#555') + path('M-16,0 L16,0 L9,-22 L-9,-22Z', glow), { transform: `translate(${x} ${y}) scale(${s})` });
const picture = (x, y, w, h, c1, c2) => rect(x - 3, y - 3, w + 6, h + 6, '#b8862b') + rect(x, y, w, h, c1) + path(`M${x},${y + h} L${x + w * 0.35},${y + h * 0.35} L${x + w * 0.6},${y + h * 0.7} L${x + w * 0.8},${y + h * 0.5} L${x + w},${y + h}Z`, c2) + circ(x + w * 0.75, y + h * 0.25, w * 0.08, '#ffe27a');
const treeFar = (x, y, s, c) => g(rect(-4, 0, 8, 40, '#6b4a2b') + circ(0, -10, 34, c) + circ(-22, 8, 24, c) + circ(22, 8, 24, c) + circ(-8, -22, 22, '#fff', { opacity: 0.12 }), { transform: `translate(${x} ${y}) scale(${s})` });
const bldg = (x, y, w, h, c, win = '#ffe9a0', rows = 6, cols = 3, lit = 0.6) => {
  let s = rect(x, y, w, h, c) + rect(x, y, w, 5, '#fff', { opacity: 0.15 });
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) s += rect(x + 6 + i * (w - 12) / cols, y + 14 + j * (h - 24) / rows, (w - 12) / cols - 5, (h - 24) / rows - 7, ((i * 7 + j * 3) % 5) / 5 < lit ? win : '#2b3550', { opacity: 0.92 });
  return s;
};
const wallLight = (xs) => xs.map((x) => circ(x, 110, 26, '#ffe9a0', { opacity: 0.35, filter: 'url(#b3)' }) + circ(x, 110, 6, '#fff')).join('');

const SCENES = {
  colegio() {
    let s = room({ wall: '#8fd0ff', wall2: '#bfe6ff', side: '#79b9ea', ceil: '#f1f7ff', floor: '#d49a5c', trim: '#fff' });
    s += windowPane(12, 110, 38, 170, undefined, '#fff', 'w1');
    s += rect(100, 210, 200, 112, '#7a4b22') + `<defs>${grad('cb', [[0, '#2f7a56'], [1, '#1f5c40']])}</defs>` + rect(106, 216, 188, 100, F('cb'))
      + stroke('M120,245 q15,-14 30,0 t30,0', '#fff', 2.5, { opacity: 0.85 }) + text(200, 285, 22, '#fff', '2 + 2 = ?', { opacity: 0.9 }) + stroke('M240,300 l35,-8', '#fff', 2, { opacity: 0.6 }) + rect(112, 318, 176, 4, '#c9a066');
    s += circ(200, 190, 15, '#fff') + circ(200, 190, 15, 'none', { stroke: '#333', 'stroke-width': 3 }) + line(200, 190, 200, 180, '#333', 2) + line(200, 190, 208, 192, '#333', 2);
    s += rect(80, 215, 12, 20, '#ff6b81') + rect(310, 232, 14, 178, '#b97a3c') + [0, 1, 2, 3].map((i) => rect(312, 238 + i * 42, 10, 6, ['#e74c3c', '#f1c40f', '#3498db', '#2ecc71'][i]) + rect(312, 262 + i * 42, 10, 8, ['#8e44ad', '#e67e22', '#16a085', '#c0392b'][i])).join('');
    s += picture(112, 112, 52, 36, '#a7e3ff', '#59b56a') + picture(236, 112, 52, 36, '#ffe0a3', '#e0734f');
    // escritorio del profesor con globo
    s += box(135, 395, 130, 14, '#a8662d', '#c98a4e', '#7e4c20') + rect(145, 409, 8, 20, '#7e4c20') + rect(247, 409, 8, 20, '#7e4c20') + circ(235, 380, 12, '#4aa3df') + path('M227,378 q6,-8 12,0 q-2,8 -8,8z', '#5cc26f') + rect(234, 392, 2, 4, '#555');
    s += beam(20, 60, 160) + beam(340, 380, 160, '#fff0b8', 0.2);
    // pupitres en primer plano (desenfocados)
    const desk = (x, y, sc) => g(poly('0,0 130,0 118,-34 12,-34', '#e2a768') + rect(8, 0, 114, 14, '#b87333') + rect(14, 14, 6, 60, '#555') + rect(110, 14, 6, 60, '#555') + rect(30, 40, 70, 8, '#8a5a2b', { opacity: 0.7 }), { transform: `translate(${x} ${y}) scale(${sc})` });
    s += g(desk(-50, 700, 1.5) + desk(260, 720, 1.5), { filter: 'url(#b6)' }) + g(desk(-10, 520, 0.7) + desk(300, 520, 0.7), { filter: 'url(#b1)' });
    return s;
  },
  mansion() {
    let s = room({ wall: '#7a3b52', wall2: '#a35a72', side: '#5d2a3f', ceil: '#2d1a2a', floor: '#2b2230', floor2: '#efe6d5', kind: 'checker', trim: '#e2b64a', bx0: 60, bx1: 340, by0: 120 });
    // ventanal arqueado con luna
    s += `<defs>${grad('mw', [[0, '#1b2a6b'], [1, '#6b7fd6']])}</defs>` + path('M140,410 V240 a60,60 0 0 1 120,0 V410Z', '#e2b64a') + path('M148,410 V240 a52,52 0 0 1 104,0 V410Z', F('mw')) + circ(215, 215, 18, '#fff7c8') + circ(215, 215, 30, '#fff7c8', { opacity: 0.25, filter: 'url(#b3)' }) + rect(198, 190, 4, 220, '#e2b64a');
    // cortinas
    s += path('M110,130 H152 Q140,260 150,410 H102Z', '#c0394f') + path('M290,130 H248 Q260,260 250,410 H298Z', '#c0394f') + rect(100, 126, 200, 8, '#e2b64a');
    // columnas
    [78, 322].forEach((x) => { s += rect(x - 9, 130, 18, 280, '#f0e6d2') + rect(x - 13, 124, 26, 10, '#e2b64a') + rect(x - 13, 404, 26, 8, '#e2b64a') + rect(x - 9, 130, 5, 280, '#fff', { opacity: 0.3 }); });
    s += picture(88, 190, 36, 50, '#6b3a52', '#c9a14a') + picture(276, 190, 36, 50, '#3a4a6b', '#c9a14a');
    // araña de cristal
    s += g(circ(0, 18, 46, '#ffd88a', { opacity: 0.35, filter: 'url(#b6)' }) + rect(-1, -60, 2, 62, '#c9a14a') + path('M-34,20 Q0,0 34,20 L22,34 L-22,34Z', '#e2b64a') + [-26, -13, 0, 13, 26].map((x) => path(`M${x},34 l-4,12 l8,0z`, '#fff', { opacity: 0.9 }) + circ(x, 18, 3, '#fff9d6')).join(''), { transform: 'translate(200 125)' });
    // alfombra roja hacia el fondo
    s += poly(`170,${HY} 230,${HY} 310,${H} 90,${H}`, '#a2192e', { opacity: 0.9 }) + poly(`170,${HY} 175,${HY} 100,${H} 90,${H}`, '#e2b64a', { opacity: 0.7 }) + poly(`230,${HY} 225,${HY} 300,${H} 310,${H}`, '#e2b64a', { opacity: 0.7 });
    s += g(rect(-30, 0, 60, 300, '#f0e6d2') + rect(-36, -6, 72, 14, '#e2b64a'), { transform: 'translate(-8 520)', filter: 'url(#b6)' });
    return s;
  },
  cocina() {
    let s = room({ wall: '#ffe2a8', wall2: '#ffcb7e', side: '#f4b768', ceil: '#fff3dd', floor: '#8a5a33', trim: '#fff', bx0: 70, bx1: 330, by0: 160 });
    // azulejos del frente
    for (let j = 0; j < 7; j++) for (let i = 0; i < 12; i++) s += rect(86 + i * 19, 275 + j * 19, 17, 17, (i + j) % 2 ? '#8fd3d6' : '#b6e6e8', { opacity: 0.95 });
    s += box(70, 190, 260, 55, '#fff', '#eee', null, 8) + [0, 1, 2, 3].map((i) => rect(75 + i * 64, 195, 56, 45, '#e9eef5') + rect(120 + i * 64, 215, 8, 3, '#888')).join('');
    s += box(70, 352, 260, 58, '#e77f4d', '#f4d6a8', null, 14) + [0, 1, 2, 3].map((i) => rect(75 + i * 64, 366, 56, 40, '#d96a38') + circ(103 + i * 64, 370, 3, '#ffd')).join('') + rect(70, 340, 260, 12, '#f4e6c8');
    // estufa y olla con vapor
    s += rect(150, 330, 80, 14, '#444') + circ(172, 338, 9, '#222') + circ(208, 338, 9, '#222') + rect(163, 305, 38, 26, '#c9ccd4') + ell(182, 305, 20, 5, '#e1e4ea') + stroke('M175,298 q-8,-16 2,-30 q8,-14 -2,-30', '#fff', 5, { opacity: 0.55, filter: 'url(#b1)' }) + stroke('M190,298 q8,-16 -2,-30', '#fff', 4, { opacity: 0.45, filter: 'url(#b1)' });
    // campana y ventana
    s += path('M150,245 H230 L215,205 H165Z', '#aab3c2') + windowPane(260, 260, 54, 56, undefined, '#fff', 'w2');
    s += g(rect(-1, 0, 2, 50, '#444') + path('M-18,50 Q0,20 18,50Z', '#ffcc4d') + circ(0, 54, 30, '#ffe08a', { opacity: 0.35, filter: 'url(#b3)' }), { transform: 'translate(110 120)' }) + g(rect(-1, 0, 2, 50, '#444') + path('M-18,50 Q0,20 18,50Z', '#ffcc4d') + circ(0, 54, 30, '#ffe08a', { opacity: 0.35, filter: 'url(#b3)' }), { transform: 'translate(290 120)' });
    s += g(box(-30, 600, 140, 150, '#e77f4d', '#f4d6a8', null, 20), { filter: 'url(#b6)' }) + g(plant(360, 640, 1.5), { filter: 'url(#b6)' });
    return s;
  },
  calle() {
    let s = `<defs>${grad('sk', [[0, '#5aa9ff'], [0.7, '#ffd9a8'], [1, '#ffb878']])}${grad('rd', [[0, '#5a5f6e'], [1, '#2f333d']])}</defs>` + rect(0, 0, W, H, F('sk'));
    s += circ(290, 270, 44, '#fff3b0', { opacity: 0.9 }) + circ(290, 270, 90, '#fff3b0', { opacity: 0.25, filter: 'url(#b6)' });
    s += g(bldg(140, 220, 40, 190, '#6f86b5', '#ffe9a0', 8, 2) + bldg(185, 180, 46, 230, '#8197c4', '#ffe9a0', 10, 2) + bldg(235, 240, 40, 170, '#657aa8', '#ffe9a0', 7, 2), { filter: 'url(#b1)', opacity: 0.85 });
    // edificios laterales en perspectiva
    s += poly(`0,40 120,150 120,${HY + 10} 0,500`, '#d96b6b') + poly(`0,40 120,150 120,160 0,50`, '#fff', { opacity: 0.3 });
    for (let j = 0; j < 4; j++) for (let i = 0; i < 2; i++) s += poly(`${10 + i * 50},${110 + j * 90 - i * 22} ${50 + i * 50},${130 + j * 90 - i * 22 + 10} ${50 + i * 50},${185 + j * 90 - i * 22 + 10} ${10 + i * 50},${160 + j * 90 - i * 22}`, '#ffe9a0', { opacity: 0.9 });
    s += poly(`${W},60 280,150 280,${HY + 10} ${W},480`, '#5f8fd6') + poly(`${W},60 280,150 280,160 ${W},70`, '#fff', { opacity: 0.25 });
    for (let j = 0; j < 4; j++) for (let i = 0; i < 2; i++) s += poly(`${W - 10 - i * 50},${120 + j * 90 - i * 22} ${W - 50 - i * 50},${140 + j * 90 - i * 22 + 10} ${W - 50 - i * 50},${195 + j * 90 - i * 22 + 10} ${W - 10 - i * 50},${170 + j * 90 - i * 22}`, '#cfe8ff', { opacity: 0.9 });
    // calzadas y calle
    s += poly(`0,${H} 120,${HY} 280,${HY} ${W},${H}`, F('rd')) + poly(`0,${H} 120,${HY} 150,${HY} 50,${H}`, '#b9b2a3') + poly(`${W},${H} 280,${HY} 250,${HY} 350,${H}`, '#b9b2a3') + poly(`50,${H} 150,${HY} 155,${HY} 70,${H}`, '#fff', { opacity: 0.35 });
    for (let i = 0; i < 7; i++) { const t = (i / 7) ** 1.6; const y = HY + t * 390, y2 = y + 14 + t * 40; s += poly(`${VX - 1 - t * 6},${y} ${VX + 1 + t * 6},${y} ${VX + 2 + t * 10},${y2} ${VX - 2 - t * 10},${y2}`, '#ffe45e'); }
    s += `<defs>${grad('gloss2', [[0, '#ffb878', 0.4], [1, '#fff', 0]])}</defs>` + poly(`0,${H} 120,${HY} 280,${HY} ${W},${H}`, F('gloss2'));
    // postes y árboles
    const post = (x, y, sc) => g(rect(-2, 0, 4, 120, '#2e3340') + rect(-2, 0, 22, 4, '#2e3340') + circ(18, 8, 14, '#fff3a0', { opacity: 0.5, filter: 'url(#b3)' }) + circ(18, 6, 4, '#fff'), { transform: `translate(${x} ${y}) scale(${sc})` });
    s += post(105, 300, 0.9) + post(295, 300, -0.9).replace('scale(-0.9)', 'scale(-0.9 0.9)');
    s += g(treeFar(40, 520, 1.6, '#3f9d55') + treeFar(360, 540, 1.8, '#4fb064'), { filter: 'url(#b6)' });
    // auto
    s += g(rect(-30, -14, 60, 16, '#e63946', { rx: 6 }) + rect(-20, -26, 40, 14, '#c2303b', { rx: 5 }) + rect(-16, -24, 14, 9, '#bfe3ff') + rect(2, -24, 14, 9, '#bfe3ff') + circ(-18, 3, 6, '#222') + circ(18, 3, 6, '#222') + ell(0, 8, 30, 3, '#000', { opacity: 0.3 }), { transform: 'translate(165 430) scale(.55)', filter: 'url(#b1)' });
    return s;
  },
  playa() {
    let s = `<defs>${grad('sk', [[0, '#3fb4ff'], [1, '#d9f6ff']])}${grad('se', [[0, '#1ba7d6'], [1, '#6fe0e8']])}${grad('sd', [[0, '#f7e2a6'], [1, '#e8c77f']])}</defs>` + rect(0, 0, W, 330, F('sk'));
    s += circ(300, 190, 40, '#fff6b8') + circ(300, 190, 100, '#fff6b8', { opacity: 0.35, filter: 'url(#b6)' });
    s += ell(110, 120, 70, 16, '#fff', { opacity: 0.9, filter: 'url(#b1)' }) + ell(150, 130, 50, 12, '#fff', { opacity: 0.9, filter: 'url(#b1)' }) + ell(330, 90, 60, 12, '#fff', { opacity: 0.8, filter: 'url(#b1)' });
    s += rect(0, 300, W, 150, F('se')) + [0, 1, 2, 3, 4, 5, 6].map((i) => stroke(`M${i * 70 - 20},${315 + i * 14} q15,-7 30,0 t30,0`, '#fff', 2, { opacity: 0.55 })).join('') + stroke('M250,332 l12,-18 l12,18z', '#fff', 1) + path('M258,334 h30 l-6,8 h-18z', '#fff') + path('M273,334 v-26 l14,22z', '#ff6b6b');
    s += poly(`0,${H} 0,440 ${W},440 ${W},${H}`, F('sd')) + path(`M0,440 Q100,420 200,436 T400,430 V452 Q300,470 200,456 T0,462Z`, '#fff', { opacity: 0.85 }) + path(`M0,452 Q100,440 200,452 T400,448 V462 Q300,476 200,466 T0,470Z`, '#8fe6f0', { opacity: 0.8 });
    for (let i = 0; i < 40; i++) s += circ((i * 97) % 400, 480 + ((i * 53) % 300), 1.4, '#b58b4b', { opacity: 0.4 });
    const palm = (x, y, sc, flip = 1) => g(path('M0,0 Q10,-80 -6,-170 l10,0 Q22,-80 14,0Z', '#8a5a2b') + [-120, -80, -40, 0, 40, 80, 120].map((r) => path('M0,0 Q40,-34 90,-14 Q40,-12 0,6Z', '#2e9d4a', { transform: `translate(0 -172) rotate(${r - 20})` })).join('') + circ(-4, -166, 6, '#6b3f16') + circ(6, -164, 6, '#6b3f16'), { transform: `translate(${x} ${y}) scale(${sc * flip} ${sc})` });
    s += g(palm(40, 560, 1.6), { filter: 'url(#b3)' }) + palm(370, 480, 1, -1);
    s += g(rect(-2, 0, 4, 90, '#fff') + path('M-60,0 Q0,-60 60,0Z', '#ff5d73') + path('M-20,-14 Q0,-50 20,-14 Q10,0 0,0 Q-10,0 -20,-14Z', '#fff', { opacity: 0.7 }) + ell(0, 92, 50, 8, '#000', { opacity: 0.2 }), { transform: 'translate(90 440)', filter: 'url(#b1)' });
    s += g(ell(0, 0, 45, 14, '#ffd24d') + ell(0, 0, 45, 14, 'none', { stroke: '#e17f2b', 'stroke-width': 3 }), { transform: 'translate(320 690) rotate(-8)', filter: 'url(#b6)' });
    return s;
  },
  bosque() {
    let s = `<defs>${grad('sk', [[0, '#b6f0a8'], [1, '#effcd2']])}${grad('gr', [[0, '#5fae4c'], [1, '#2f6b2e']])}</defs>` + rect(0, 0, W, H, F('sk'));
    const layer = (y, col, sc, op, blur) => g([0, 1, 2, 3, 4, 5, 6].map((i) => treeFar(i * 70 - 10 + (y % 30), y + (i % 2) * 18, sc, col)).join(''), { opacity: op, filter: blur ? `url(#${blur})` : '' });
    s += layer(300, '#8fcf86', 1.2, 0.9, 'b3') + layer(350, '#5fb36c', 1.6, 0.95, 'b1') + layer(410, '#3f9a55', 2.1, 1);
    // rayos de luz
    s += `<defs>${grad('ray', [[0, '#fff7b8', 0.65], [1, '#fff7b8', 0]])}</defs>` + [90, 170, 260].map((x, i) => poly(`${x},0 ${x + 40},0 ${x + 130 + i * 30},${H * 0.8} ${x + 30},${H * 0.8}`, F('ray'), { filter: 'url(#b6)', opacity: 0.6 })).join('');
    s += poly(`0,${H} 0,${HY} ${W},${HY} ${W},${H}`, F('gr')) + poly(`150,${HY} 250,${HY} 360,${H} 40,${H}`, '#c89a62') + poly(`150,${HY} 250,${HY} 360,${H} 40,${H}`, '#fff', { opacity: 0.08 });
    for (let i = 0; i < 60; i++) s += path(`M${(i * 71) % 400},${420 + ((i * 47) % 380)} l2,-8 l2,8`, '#7fd36a', { opacity: 0.8 });
    s += [0, 1, 2, 3, 4, 5, 6, 7].map((i) => circ(40 + ((i * 53) % 320), 380 + ((i * 41) % 180), 3, '#fff9a8', { opacity: 0.9, filter: 'url(#b1)' })).join('');
    const mush = (x, y, sc) => g(rect(-4, 0, 8, 14, '#f3e9d2') + path('M-18,0 Q0,-30 18,0Z', '#e63946') + circ(-6, -9, 2.5, '#fff') + circ(5, -13, 2.5, '#fff'), { transform: `translate(${x} ${y}) scale(${sc})` });
    s += mush(70, 600, 1.2) + mush(335, 640, 1.6);
    s += g(rect(-26, -300, 52, 700, '#5a3a1c') + rect(-26, -300, 14, 700, '#000', { opacity: 0.25 }), { transform: 'translate(-6 400)', filter: 'url(#b6)' }) + g(rect(-26, -300, 52, 700, '#5a3a1c'), { transform: 'translate(410 400)', filter: 'url(#b6)' });
    s += rect(0, 380, W, 100, '#fff', { opacity: 0.12, filter: 'url(#b6)' });
    return s;
  },
  noche() {
    let s = `<defs>${grad('sk', [[0, '#080a2a'], [0.7, '#2a2a72'], [1, '#6b4a8c']])}${grad('rd', [[0, '#2a2c4a'], [1, '#12132a']])}</defs>` + rect(0, 0, W, H, F('sk'));
    for (let i = 0; i < 70; i++) s += circ((i * 83) % 400, (i * 37) % 300, i % 5 === 0 ? 1.8 : 1, '#fff', { opacity: 0.5 + (i % 4) * 0.12 });
    s += circ(110, 140, 46, '#fff6d0') + circ(95, 130, 8, '#e5dcb5') + circ(125, 155, 6, '#e5dcb5') + circ(110, 140, 110, '#cfd8ff', { opacity: 0.25, filter: 'url(#b6)' });
    s += g(bldg(0, 250, 70, 170, '#1f2550', '#ffd36b', 8, 3, 0.5) + bldg(70, 200, 60, 220, '#262e62', '#ffd36b', 10, 2, 0.55) + bldg(260, 220, 70, 200, '#242b5c', '#ffd36b', 9, 3, 0.5) + bldg(330, 270, 70, 150, '#1c2248', '#7fe3ff', 7, 3, 0.5) + bldg(190, 280, 60, 140, '#2c3470', '#ffd36b', 6, 2, 0.6), { filter: 'url(#b1)' });
    s += poly(`0,${H} 100,${HY} 300,${HY} ${W},${H}`, F('rd')) + poly(`0,${H} 100,${HY} 130,${HY} 40,${H}`, '#3b3e66') + poly(`${W},${H} 300,${HY} 270,${HY} 360,${H}`, '#3b3e66');
    for (let i = 0; i < 6; i++) { const t = (i / 6) ** 1.6; const y = HY + t * 390; s += rect(VX - 2 - t * 5, y, 4 + t * 10, 12 + t * 30, '#d8dcff', { opacity: 0.8 }); }
    const post = (x, y, sc) => g(circ(0, 0, 70, '#ffe28a', { opacity: 0.28, filter: 'url(#b6)' }) + rect(-3, 0, 6, 190, '#1b1d3a') + path('M-18,0 Q0,-18 18,0Z', '#1b1d3a') + ell(0, 2, 12, 4, '#fff7c0') + poly('-12,4 12,4 60,190 -60,190', '#ffe28a', { opacity: 0.12 }), { transform: `translate(${x} ${y}) scale(${sc})` });
    s += post(90, 250, 1) + post(310, 250, 1) + g(post(-10, 340, 1.8), { filter: 'url(#b3)' });
    s += poly(`0,${H} 100,${HY} 300,${HY} ${W},${H}`, '#9fb4ff', { opacity: 0.12 }) + ell(90, 640, 70, 10, '#ffe28a', { opacity: 0.2 }) + ell(320, 600, 60, 9, '#ffe28a', { opacity: 0.2 });
    return s;
  },
  fiesta() {
    let s = room({ wall: '#3b1b6e', wall2: '#6a2fa8', side: '#2a1250', ceil: '#14082e', floor: '#1b1033', floor2: '#ff3d81', kind: 'checker', trim: '#ff9ad0', cols: 8 });
    // pista con luces de colores
    const cols = ['#ff3d81', '#19c7ff', '#ffd23f', '#7cff6b'];
    s += `<defs>${rgrad('gl', [[0, '#fff', 0.8], [1, '#fff', 0]])}</defs>` + cols.map((c, i) => ell(60 + i * 95, 470 + (i % 2) * 90, 70, 26, c, { opacity: 0.35, filter: 'url(#b3)' })).join('');
    // bola disco y haces
    s += g(rect(-1, 0, 2, 110, '#aaa') + circ(0, 124, 32, '#cfd5e8') + [0, 1, 2, 3, 4].map((i) => path(`M${-30 + i * 14},${100 + i * 3} h12 v14 h-12z`, '#fff', { opacity: 0.55 })).join('') + circ(-10, 112, 8, '#fff', { opacity: 0.7 }) + circ(0, 124, 60, '#fff', { opacity: 0.22, filter: 'url(#b3)' }), { transform: 'translate(200 0)' });
    s += cols.map((c, i) => poly(`200,150 ${40 + i * 110},${HY + 160} ${90 + i * 110},${HY + 160}`, c, { opacity: 0.22, filter: 'url(#b3)' })).join('');
    for (let i = 0; i < 16; i++) s += circ(20 + i * 24, 70 + Math.sin(i / 2) * 14, 4, cols[i % 4]) + path(`M${20 + i * 24},${70 + Math.sin(i / 2) * 14} q12,10 24,${Math.sin((i + 1) / 2) * 14 - Math.sin(i / 2) * 14}`, 'none', { stroke: '#888', 'stroke-width': 1 });
    // parlantes y pantalla
    s += box(80, 300, 50, 110, '#1b1b2c', '#2d2d46', null) + circ(105, 335, 14, '#444') + circ(105, 335, 6, '#777') + circ(105, 380, 9, '#444') + box(270, 300, 50, 110, '#1b1b2c', '#2d2d46', null) + circ(295, 335, 14, '#444') + circ(295, 335, 6, '#777') + circ(295, 380, 9, '#444');
    s += rect(150, 250, 100, 56, '#0d0d1c') + text(200, 287, 22, '#19c7ff', 'PARTY!', { 'text-shadow': '0 0 8px #19c7ff' }) + rect(150, 250, 100, 56, 'none', { stroke: '#ff3d81', 'stroke-width': 3 });
    const balloon = (x, y, c, sc = 1) => g(ell(0, 0, 22, 28, c) + ell(-7, -10, 5, 8, '#fff', { opacity: 0.5 }) + path('M0,28 l-4,8 l8,0z', c) + stroke('M0,36 q-8,40 4,90', '#ddd', 1.2), { transform: `translate(${x} ${y}) scale(${sc})` });
    s += g(balloon(40, 560, '#ff3d81', 2) + balloon(370, 600, '#19c7ff', 2.2), { filter: 'url(#b6)' }) + balloon(60, 380, '#ffd23f', 0.9) + balloon(345, 360, '#7cff6b', 0.9);
    for (let i = 0; i < 40; i++) s += rect((i * 71) % 400, (i * 131) % 800, 5, 9, cols[i % 4], { opacity: 0.8, transform: `rotate(${(i * 37) % 180} ${(i * 71) % 400} ${(i * 131) % 800})` });
    return s;
  },
  oficina() {
    let s = room({ wall: '#dfe8f3', wall2: '#bcd0e6', side: '#a9bdd6', ceil: '#f5f8fc', floor: '#6d7a8e', kind: 'carpet', trim: '#fff', bx0: 70, bx1: 330, by0: 150 });
    // ventanal con ciudad
    s += `<defs>${grad('ow', [[0, '#69b6ff'], [1, '#f3e3c3']])}</defs>` + rect(95, 175, 210, 190, '#fff') + rect(100, 180, 200, 180, F('ow')) + bldg(105, 260, 36, 100, '#7e92b8', '#fff', 6, 2, 0.4) + bldg(150, 220, 42, 140, '#94a8cc', '#fff', 8, 2, 0.4) + bldg(205, 280, 34, 80, '#7388ad', '#fff', 5, 2, 0.4) + bldg(248, 240, 44, 120, '#8aa0c6', '#fff', 7, 2, 0.4)
      + [150, 200, 250].map((x) => rect(x, 180, 3, 180, '#fff')).join('') + poly('100,180 160,180 120,360 100,360', '#fff', { opacity: 0.22 });
    s += rect(100, 362, 200, 10, '#c8d3e2');
    // escritorios con monitores
    const desk = (x, y, sc) => g(box(0, 0, 130, 10, '#c79a62', '#e4bf8a', '#9d7442', 14) + rect(8, 10, 6, 40, '#555') + rect(116, 10, 6, 40, '#555') + rect(50, -34, 36, 26, '#1d2433') + rect(53, -31, 30, 20, '#69b6ff') + rect(65, -8, 6, 8, '#333') + rect(96, -10, 14, 10, '#fff') + circ(30, -6, 5, '#e74c3c'), { transform: `translate(${x} ${y}) scale(${sc})` });
    s += desk(30, 430, 0.9) + desk(250, 430, 0.9);
    s += plant(60, 400, 0.8) + plant(342, 400, 0.8, '#3a6ea5');
    s += [100, 200, 300].map((x) => rect(x - 25, 134, 50, 8, '#fff', { opacity: 0.95 }) + poly(`${x - 20},142 ${x + 20},142 ${x + 60},${HY + 120} ${x - 60},${HY + 120}`, '#fff', { opacity: 0.08, filter: 'url(#b3)' })).join('');
    s += g(desk(-60, 700, 1.9), { filter: 'url(#b6)' }) + g(desk(280, 720, 1.9), { filter: 'url(#b6)' });
    return s;
  },
  hospital() {
    let s = room({ wall: '#bfe9ee', wall2: '#9ad7e0', side: '#86c6d2', ceil: '#f4fbfc', floor: '#d7ecef', floor2: '#aedbe3', kind: 'tile', trim: '#ffffff', bx0: 70, bx1: 330, by0: 160 });
    s += rect(70, 330, 260, 80, '#7fc6d4', { opacity: 0.35 }) + rect(70, 326, 260, 5, '#fff');
    // cruz
    s += g(rect(-9, -26, 18, 52, '#e63946') + rect(-26, -9, 52, 18, '#e63946'), { transform: 'translate(200 215)' }) + circ(200, 215, 42, '#fff', { opacity: 0.25 });
    // cama con cortina
    s += box(215, 360, 100, 20, '#f7fbff', '#ffffff', '#cfe0ea', 18) + rect(215, 380, 100, 8, '#7a8da0') + rect(222, 388, 5, 22, '#555') + rect(303, 388, 5, 22, '#555') + rect(215, 340, 24, 24, '#fff') + rect(215, 340, 6, 70, '#8aa0b4');
    s += rect(80, 190, 110, 8, '#9bb0c4') + path('M80,198 h110 v120 q-14,10 -28,0 q-14,10 -27,0 q-14,10 -28,0 q-14,10 -27,0z', '#fff', { opacity: 0.55 });
    // monitor cardíaco
    s += rect(120, 280, 62, 48, '#1b2a3a') + rect(124, 284, 54, 34, '#0d1b13') + stroke('M126,302 h8 l4,-12 l6,24 l4,-12 h30', '#58ff9c', 2) + rect(146, 328, 10, 40, '#445') + ell(151, 372, 20, 5, '#445');
    s += beam(100, 160, 165, '#e8fbff', 0.3);
    s += g(rect(-3, 0, 6, 260, '#c5d3dc') + rect(-24, 255, 48, 6, '#c5d3dc') + path('M-14,10 h28 v60 q-14,12 -28,0z', '#e8f6ff', { opacity: 0.9 }) + rect(-2, 70, 4, 30, '#fff'), { transform: 'translate(40 520) scale(1.8)', filter: 'url(#b6)' });
    s += g(plant(360, 660, 1.6, '#d8e9ee'), { filter: 'url(#b6)' });
    return s;
  },
  mercado() {
    let s = `<defs>${grad('sk', [[0, '#5fb6ff'], [1, '#ffe7b0']])}${grad('cb', [[0, '#b68a5a'], [1, '#7c5a36']])}</defs>` + rect(0, 0, W, H, F('sk'));
    s += g(bldg(0, 120, 80, 290, '#e58b6d', '#fff1c4', 7, 2, 0.7) + bldg(320, 100, 80, 310, '#5ea1c9', '#fff1c4', 8, 2, 0.7) + bldg(110, 170, 70, 240, '#f2c36b', '#fff1c4', 6, 3, 0.7) + bldg(210, 150, 80, 260, '#a8c97f', '#fff1c4', 7, 3, 0.7), { filter: 'url(#b1)' });
    s += poly(`0,${H} 90,${HY} 310,${HY} ${W},${H}`, F('cb'));
    for (let i = 0; i < 9; i++) for (let j = 0; j < 12; j++) { const t = (j / 12) ** 1.7, y = HY + t * 390; s += ell(((i - 1) * 60 + 20 + (j % 2) * 30 - VX) * (0.3 + t * 0.7) + VX, y + 8, 26 * (0.3 + t * 0.7), 5 * (0.3 + t), '#000', { opacity: 0.11 }); }
    // puestos con toldos a rayas
    const stall = (x, y, sc, c1, c2, fruit) => g(rect(-60, -80, 6, 80, '#7a5a3a') + rect(54, -80, 6, 80, '#7a5a3a') + [0, 1, 2, 3, 4, 5].map((i) => path(`M${-64 + i * 21},-100 h21 l-4,26 q-6,8 -12,0 q-3,3 -5,0z`, i % 2 ? c1 : c2)).join('') + box(-62, -34, 124, 34, '#9a6b3a', '#c89558', null, 10)
      + [0, 1, 2, 3, 4, 5, 6, 7].map((i) => circ(-50 + i * 14, -42 + (i % 2) * 3, 8, fruit[i % fruit.length]) + circ(-52 + i * 14, -44 + (i % 2) * 3, 2, '#fff', { opacity: 0.5 })).join(''), { transform: `translate(${x} ${y}) scale(${sc})` });
    s += stall(110, 420, 0.8, '#fff', '#e63946', ['#e63946', '#ff9f1c', '#8fd14f']) + stall(290, 420, 0.8, '#fff', '#2a9d8f', ['#ffd23f', '#f77f00', '#e63946']);
    s += [60, 140, 220, 300, 360].map((x, i) => stroke(`M${x - 40},${90 + (i % 2) * 10} q40,24 80,0`, '#444', 1.2) + circ(x, 112 + (i % 2) * 8, 6, '#ffe28a') + circ(x, 112 + (i % 2) * 8, 16, '#ffe28a', { opacity: 0.35, filter: 'url(#b3)' })).join('');
    s += g(stall(60, 760, 2.4, '#fff', '#ff6b6b', ['#e63946', '#8fd14f', '#ffd23f']), { filter: 'url(#b6)' }) + g(box(300, 620, 120, 100, '#a47040', '#c89558', null, 20) + [0, 1, 2, 3].map((i) => circ(320 + i * 22, 612, 12, ['#f77f00', '#e63946'][i % 2])).join(''), { filter: 'url(#b6)' });
    return s;
  },
  embrujada() {
    let s = room({ wall: '#4a3a66', wall2: '#2e2444', side: '#2a2040', ceil: '#14101e', floor: '#2a2030', kind: 'wood', trim: '#6a5a82', bx0: 70, bx1: 330, by0: 150 });
    s += `<defs>${grad('hw', [[0, '#0e1240'], [1, '#4b4f9a']])}</defs>` + path('M150,410 V250 a50,50 0 0 1 100,0 V410Z', '#1a1228') + path('M156,404 V252 a44,44 0 0 1 88,0 V404Z', F('hw')) + circ(215, 232, 18, '#fffbd0') + circ(215, 232, 38, '#fffbd0', { opacity: 0.25, filter: 'url(#b3)' }) + rect(198, 205, 4, 200, '#1a1228') + rect(156, 330, 88, 4, '#1a1228') + path('M156,404 L190,350 L170,340 L156,360Z', '#1a1228', { opacity: 0.9 });
    // grietas, telarañas, cuadro
    s += stroke('M100,200 l14,22 l-8,14 l16,26', '#150f20', 2) + stroke('M300,230 l-12,20 l10,16', '#150f20', 2);
    s += path('M70,150 q40,12 56,50 q-34,-8 -56,-14z', '#fff', { opacity: 0.25 }) + stroke('M70,150 q30,24 56,50 M70,170 q26,10 40,36 M80,150 q10,28 36,48', '#fff', 0.8, { opacity: 0.4 });
    s += path('M330,150 q-40,12 -56,50 q34,-8 56,-14z', '#fff', { opacity: 0.25 }) + stroke('M330,150 q-30,24 -56,50 M330,170 q-26,10 -40,36', '#fff', 0.8, { opacity: 0.4 });
    s += rect(95, 250, 36, 50, '#8a6a2b') + rect(99, 254, 28, 42, '#3a2f4a') + circ(113, 270, 8, '#b9a3d6', { opacity: 0.8 }) + path('M101,296 q12,-22 24,0z', '#b9a3d6', { opacity: 0.6 });
    // velas
    const candle = (x, y, sc) => g(rect(-5, 0, 10, 26, '#f2e8c9') + path('M0,-14 q6,8 0,14 q-6,-6 0,-14', '#ffb347') + circ(0, -6, 24, '#ffb347', { opacity: 0.4, filter: 'url(#b3)' }), { transform: `translate(${x} ${y}) scale(${sc})` });
    s += box(250, 380, 60, 30, '#4a3320', '#6b4a2e', null, 10) + candle(268, 352, 1) + candle(292, 358, 0.8);
    s += `<defs>${grad('fog', [[0, '#b9a3d6', 0], [1, '#b9a3d6', 0.55]])}</defs>` + rect(0, 380, W, 200, F('fog'), { filter: 'url(#b6)' }) + ell(120, 470, 120, 22, '#d6c8ee', { opacity: 0.28, filter: 'url(#b6)' }) + ell(300, 520, 100, 18, '#d6c8ee', { opacity: 0.25, filter: 'url(#b6)' });
    s += g(path('M-30,0 q0,-60 30,-60 q30,0 30,60 q-8,-10 -15,0 q-8,10 -15,0 q-7,-10 -15,0z', '#e9e4ff', { opacity: 0.35 }) + circ(-9, -38, 4, '#222') + circ(9, -38, 4, '#222') + ell(0, -26, 4, 6, '#222'), { transform: 'translate(70 330)', filter: 'url(#b1)' });
    s += g(path('M-30,-100 q-30,60 -10,200 h60 q-6,-120 10,-200z', '#0d0a14'), { transform: 'translate(-6 520) scale(2)', filter: 'url(#b6)', opacity: 0.8 });
    return s;
  },
  tribunal() {
    let s = room({ wall: '#8b5a2e', wall2: '#b07a43', side: '#6b4220', ceil: '#3a2410', floor: '#3a2a1c', floor2: '#c8b48a', kind: 'checker', trim: '#e2c27a', bx0: 60, bx1: 340, by0: 130 });
    // paneles de madera
    for (let i = 0; i < 5; i++) s += rect(78 + i * 52, 150, 44, 250, '#a06b38', { opacity: 0.55 }) + rect(84 + i * 52, 160, 32, 230, '#000', { opacity: 0.08 });
    s += g(circ(0, 0, 34, '#e2c27a') + circ(0, 0, 28, '#8b5a2e') + path('M0,-18 v34 M-14,-10 h28 M-12,-10 l-6,16 h12z M12,-10 l-6,16 h12z', 'none', { stroke: '#e2c27a', 'stroke-width': 2.5 }), { transform: 'translate(200 180)' });
    // estrado del juez
    s += box(120, 330, 160, 80, '#5e3a1a', '#8b5a2e', '#3f2710', 16) + rect(130, 340, 140, 60, '#6d4522') + [0, 1, 2, 3].map((i) => rect(138 + i * 34, 346, 26, 48, '#7d5129')).join('');
    s += rect(150, 282, 100, 46, '#3a2410') + rect(156, 288, 88, 34, '#56351a') + circ(200, 268, 14, '#f0c8a0') + path('M182,330 q18,-34 36,0z', '#1b1b2a') + circ(200, 270, 16, '#222', { opacity: 0.0 });
    s += rect(215, 318, 22, 8, '#d6b274') + rect(224, 310, 4, 8, '#8a5a2b') + rect(246, 320, 14, 6, '#c9a14a');
    // banderas
    const flag = (x, c1, c2) => rect(x, 190, 4, 220, '#c9a14a') + path(`M${x + 4},196 h50 q-10,20 0,40 h-50z`, c1) + rect(x + 4, 212, 46, 8, c2, { opacity: 0.8 });
    s += flag(90, '#2a4a9a', '#fff') + flag(300, '#c0392b', '#fff');
    // columnas
    [78, 322].forEach((x) => { s += rect(x - 10, 130, 20, 280, '#e8dcc0') + rect(x - 14, 124, 28, 10, '#e2c27a') + rect(x - 10, 130, 5, 280, '#fff', { opacity: 0.3 }); });
    s += beam(110, 150, 145, '#fff0c0', 0.25);
    const bench = (x, y, sc) => g(box(0, 0, 150, 12, '#6d4522', '#8b5a2e', null, 14) + rect(0, -50, 150, 40, '#5e3a1a') + rect(8, 12, 8, 36, '#3f2710') + rect(134, 12, 8, 36, '#3f2710'), { transform: `translate(${x} ${y}) scale(${sc})` });
    s += g(bench(-70, 720, 2), { filter: 'url(#b6)' }) + g(bench(320, 740, 2), { filter: 'url(#b6)' });
    return s;
  },
  restaurante() {
    let s = room({ wall: '#7a2236', wall2: '#a63a52', side: '#5a1626', ceil: '#2a0e18', floor: '#4a2a1a', kind: 'wood', trim: '#d8a85a', bx0: 70, bx1: 330, by0: 150 });
    s += `<defs>${grad('rw', [[0, '#0f1440'], [1, '#6a4a8e']])}</defs>` + rect(105, 195, 190, 150, '#d8a85a') + rect(110, 200, 180, 140, F('rw')) + bldg(112, 270, 30, 70, '#2c3470', '#ffd36b', 5, 2, 0.7) + bldg(150, 240, 36, 100, '#222a60', '#ffd36b', 6, 2, 0.7) + bldg(196, 280, 30, 60, '#2c3470', '#ffd36b', 4, 2, 0.7) + bldg(236, 250, 50, 90, '#1f2656', '#ffd36b', 6, 3, 0.7) + [0, 1, 2, 3].map((i) => circ(130 + i * 45, 220 + (i % 2) * 20, 1.6, '#fff')).join('') + circ(262, 225, 10, '#fff7c8') + rect(198, 200, 4, 140, '#d8a85a');
    // estante de vinos
    s += rect(80, 260, 18, 150, '#4a2a1a') + [0, 1, 2, 3, 4].map((i) => rect(82, 268 + i * 28, 14, 6, '#7a1f2e') + rect(82, 282 + i * 28, 14, 6, '#e2c27a')).join('');
    // mesas con mantel, velas y copas
    const table = (x, y, sc, glow = true) => g(ell(0, 40, 54, 12, '#000', { opacity: 0.25 }) + rect(-4, 0, 8, 40, '#d8a85a') + ell(0, 0, 50, 14, '#fff8ee') + path('M-50,0 Q0,22 50,0 L44,30 Q0,44 -44,30Z', '#fff8ee', { opacity: 0.95 }) + path('M-50,0 Q0,22 50,0', 'none', { stroke: '#e2c27a', 'stroke-width': 2 }) + rect(-2, -22, 4, 22, '#f2e8c9') + path('M0,-34 q5,8 0,12 q-5,-4 0,-12', '#ffb347') + (glow ? circ(0, -26, 30, '#ffb347', { opacity: 0.4, filter: 'url(#b3)' }) : '') + circ(-24, -4, 4, '#c9e6ff', { opacity: 0.8 }) + circ(24, -4, 4, '#c9e6ff', { opacity: 0.8 }), { transform: `translate(${x} ${y}) scale(${sc})` });
    s += table(95, 440, 0.7) + table(305, 440, 0.7);
    [90, 200, 310].forEach((x) => { s += rect(x - 1, 0, 2, 80, '#2a1a0e') + path(`M${x - 22},96 Q${x},60 ${x + 22},96Z`, '#d8a85a') + circ(x, 100, 36, '#ffd88a', { opacity: 0.35, filter: 'url(#b3)' }) + circ(x, 96, 5, '#fff7c8'); });
    s += g(table(40, 700, 1.8), { filter: 'url(#b6)' }) + g(table(370, 720, 1.9), { filter: 'url(#b6)' });
    return s;
  },
  parque() {
    let s = `<defs>${grad('sk', [[0, '#4fb4ff'], [1, '#e6f9ff']])}${grad('gr', [[0, '#7fd35a'], [1, '#3f9a3a']])}</defs>` + rect(0, 0, W, H, F('sk'));
    s += circ(80, 120, 36, '#fff6b0') + circ(80, 120, 90, '#fff6b0', { opacity: 0.3, filter: 'url(#b6)' }) + ell(250, 100, 70, 16, '#fff', { opacity: 0.95, filter: 'url(#b1)' }) + ell(310, 125, 50, 12, '#fff', { opacity: 0.9, filter: 'url(#b1)' });
    s += g([0, 1, 2, 3, 4, 5].map((i) => treeFar(i * 80 - 10, 330 + (i % 2) * 14, 1.2, ['#6cc06a', '#58b05c'][i % 2])).join(''), { filter: 'url(#b3)', opacity: 0.9 });
    s += g([0, 1, 2, 3, 4].map((i) => treeFar(i * 100 + 10, 400, 1.9, ['#3f9a4a', '#4fae56'][i % 2])).join(''), { filter: 'url(#b1)' });
    s += poly(`0,${H} 0,${HY} ${W},${HY} ${W},${H}`, F('gr')) + poly(`170,${HY} 230,${HY} 340,${H} 60,${H}`, '#e4cf9a') + poly(`170,${HY} 175,${HY} 70,${H} 60,${H}`, '#fff', { opacity: 0.25 });
    for (let i = 0; i < 70; i++) { const px = (i * 61) % 400, py = 430 + ((i * 89) % 360); s += circ(px, py, 2.6, ['#ff6b9d', '#ffd23f', '#fff', '#b980ff'][i % 4], { opacity: 0.9 }); }
    // fuente
    s += g(ell(0, 10, 56, 14, '#7fd6f0') + ell(0, 0, 56, 14, '#b9c3cf') + ell(0, 4, 48, 10, '#59c3e6') + rect(-5, -34, 10, 34, '#b9c3cf') + ell(0, -34, 20, 6, '#b9c3cf') + stroke('M0,-40 q-30,-24 -34,16 M0,-40 q30,-24 34,16 M0,-40 v-18', '#cdf3ff', 3, { opacity: 0.9 }) + [0, 1, 2, 3, 4].map((i) => circ(-16 + i * 8, -50 + (i % 2) * 8, 2, '#fff')).join(''), { transform: 'translate(200 440)' });
    // banca y farola
    s += g(rect(0, 0, 90, 8, '#9a6a3a') + rect(0, -22, 90, 6, '#9a6a3a') + rect(0, -32, 90, 6, '#9a6a3a') + rect(6, 8, 6, 24, '#333') + rect(78, 8, 6, 24, '#333') + rect(6, -34, 5, 40, '#333') + rect(79, -34, 5, 40, '#333'), { transform: 'translate(18 470) scale(.9)' });
    s += g(rect(-2, 0, 4, 120, '#2e3340') + circ(0, -4, 12, '#fff3a0') + circ(0, -4, 30, '#fff3a0', { opacity: 0.3, filter: 'url(#b3)' }), { transform: 'translate(350 340)' });
    s += g(treeFar(-10, 780, 4.4, '#2f8f45') + treeFar(420, 760, 4, '#37a04d'), { filter: 'url(#b6)' });
    return s;
  },
  casa() {
    let s = room({ wall: '#f3dcc0', wall2: '#e8c8a2', side: '#d9b48a', ceil: '#fff8ef', floor: '#b98a58', trim: '#fff', bx0: 70, bx1: 330, by0: 150 });
    // ventanal con jardín
    s += `<defs>${grad('cw', [[0, '#69c3ff'], [0.6, '#cdeeff'], [1, '#6cc06a']])}</defs>` + rect(100, 185, 200, 190, '#3a3a44') + rect(106, 191, 188, 178, F('cw')) + treeFar(150, 345, 0.9, '#3f9a4a') + treeFar(250, 350, 0.8, '#4fae56') + rect(106, 335, 188, 34, '#6cc06a') + rect(196, 191, 4, 178, '#3a3a44') + poly('106,191 170,191 130,369 106,369', '#fff', { opacity: 0.2 });
    s += rect(90, 180, 8, 200, '#d9b48a') + path('M90,180 h14 q-6,100 0,200 h-14z', '#f7efe4', { opacity: 0.9 }) + path('M310,180 h-14 q6,100 0,200 h14z', '#f7efe4', { opacity: 0.9 });
    // sofá, alfombra, mesa y tele
    s += poly(`130,${HY + 70} 270,${HY + 70} 330,${H - 60} 70,${H - 60}`, '#2a9d8f', { opacity: 0.85 }) + poly(`130,${HY + 70} 270,${HY + 70} 330,${H - 60} 70,${H - 60}`, '#fff', { opacity: 0.06 });
    s += box(130, 360, 140, 50, '#5b6b8c', '#7c8db0', '#44536f', 12) + rect(130, 330, 140, 34, '#6b7ba0') + rect(124, 340, 14, 62, '#44536f') + rect(262, 340, 14, 62, '#44536f') + rect(150, 345, 28, 22, '#ffd23f') + rect(222, 345, 28, 22, '#ff6b81');
    s += box(160, 430, 80, 8, '#7a5230', '#a87440', null, 12) + rect(168, 438, 5, 18, '#5a3a1c') + rect(227, 438, 5, 18, '#5a3a1c') + circ(190, 422, 6, '#fff') + rect(206, 418, 18, 6, '#e63946');
    s += lamp(75, 330, 1, '#ffe28a') + lamp(325, 330, 1, '#ffe28a') + plant(50, 400, 1) + plant(352, 400, 1.1, '#3a6ea5');
    s += picture(92, 112, 40, 30, '#ffe0a3', '#e0734f') + picture(270, 112, 40, 30, '#a7e3ff', '#59b56a');
    s += beam(110, 190, 190, '#fff6c0', 0.38);
    s += g(plant(40, 720, 2.6), { filter: 'url(#b6)' }) + g(box(300, 660, 140, 110, '#5b6b8c', '#7c8db0', null, 22), { filter: 'url(#b6)' });
    return s;
  },
};

// capas comunes: luz ambiental, calidez, viñeta cinematográfica
const GRADE = {
  noche: ['#2b2a6a', 0.18], fiesta: ['#ff3d81', 0.1], embrujada: ['#5b3a8c', 0.2], restaurante: ['#ff8a3d', 0.16], mansion: ['#b33a5a', 0.1],
  calle: ['#ffb878', 0.15], playa: ['#ffd24d', 0.1], bosque: ['#fff59d', 0.1], parque: ['#fff59d', 0.1], mercado: ['#ffa94d', 0.12], cocina: ['#ffb347', 0.1], casa: ['#ffcf8a', 0.12],
  colegio: ['#fff1b8', 0.08], oficina: ['#9ec5ff', 0.08], hospital: ['#bfefff', 0.1], tribunal: ['#e2b46a', 0.12],
};

export const SCENE_KEYS = Object.keys(SCENES);

export function sceneSVG(setting) {
  const fn = SCENES[setting] || SCENES.parque;
  const [gc, go] = GRADE[setting] || GRADE.parque;
  const common = `<defs><filter id="b1" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="1.6"/></filter><filter id="b3" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="4"/></filter><filter id="b6" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="9"/></filter>`
    + `<radialGradient id="vig" cx=".5" cy=".5" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient>`
    + `<linearGradient id="amb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${gc}" stop-opacity="${go}"/><stop offset="1" stop-color="${gc}" stop-opacity="0"/></linearGradient>`
    + `<radialGradient id="spot" cx=".5" cy=".62" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>`;
  const body = fn();
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" class="scene-svg" aria-hidden="true">${common}${body}`
    + `<rect width="${W}" height="${H}" fill="url(#amb)"/><rect width="${W}" height="${H}" fill="url(#spot)"/>`
    + `<ellipse cx="200" cy="560" rx="150" ry="24" fill="#000" opacity=".18" filter="url(#b3)"/>`
    + `<rect width="${W}" height="${H}" fill="url(#vig)"/></svg>`;
}
