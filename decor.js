// Детали под стиль: плитка и сантехника ванной, картины, лампы, ковры, посуда и текстиль.
// Всё это украшения: в план и в проверку норм они не попадают, поэтому на полу стоят только мелочи.
import * as THREE from 'three';
import { seeded, shade, texture, grain, floorTexture, outline, raise, tub, box, cyl, puff } from './scene.js';

const lightness = hex => new THREE.Color(hex).getHSL({}).l;
const std = (color, roughness, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

// ---------- LED-подсветка ----------
/** Лента как в жизни: ровный свет длиной len вдоль dir, от точки from в сторону to. */
function wash(g, from, to, dir, len, led, k = 1) {
  if (!led.traced && !led.evening) return; // днём в быстрой картинке хватает свечения, вечером лента правда освещает комнату
  const deep = led.traced ? 0.05 : 0.36, light = new THREE.RectAreaLight(led.color, led.power * k * 0.05 / deep, len, deep), a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
  const back = a.clone().sub(b).normalize(), along = new THREE.Vector3(...dir).normalize();
  light.position.copy(a); if (!led.traced) light.position.addScaledVector(back, 0.22); // мягче: у самой стены отдельные проходы давали бы пятна
  light.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(a, b, back.clone().cross(along)));
  light.userData.led = true; // расчёт света не путает её с окном
  g.add(light);
}
const line = (g, w, h, d, x, y, z, led) => { box(g, w, h, d, x, y, z, led.mat, 0).castShadow = false; };
/** Свечение для быстрой картинки, усиливает свет того, на что падает: далеко от края предмета сходит на нет. near(x, y): расстояние до края в метрах. */
function halo(g, w, h, reach, near, led, x, y, z, floor) {
  if (led.traced) return;
  const n = 128, c = document.createElement('canvas');
  c.width = c.height = n;
  const ctx = c.getContext('2d'), img = ctx.createImageData(n, n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const v = 255 * Math.max(0, 1 - near(((i + 0.5) / n - 0.5) * w, (0.5 - (j + 0.5) / n) * h) / reach) ** 2.4;
    img.data.set([v, v, v, 255], (j * n + i) * 4);
  }
  ctx.putImageData(img, 0, 0);
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(led.color).multiplyScalar(led.halo), map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, userData: { halo: true },
    blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  if (floor) p.rotation.x = -Math.PI / 2;
  p.position.set(x, y, z);
  p.userData.halo = true;
  p.isLine = true; // так проход с тенями в углах его пропускает, а рисуется он как обычная плоскость
  g.add(p);
}
/** Свечение вокруг прямоугольника или овала w x h. */
function haloAround(g, oval, w, h, reach, led, x, y, z, floor) {
  const near = (px, py) => {
    if (!oval) return Math.hypot(Math.max(0, Math.abs(px) - w / 2), Math.max(0, Math.abs(py) - h / 2));
    const k = Math.hypot(px / (w / 2), py / (h / 2));
    return k > 1 ? Math.hypot(px, py) * (1 - 1 / k) : 0;
  };
  halo(g, w + 2 * reach, h + 2 * reach, reach, near, led, x, y, z, floor);
}
/** Лента под потолком: свет стекает по стене. */
export function ledCove(g, len, y, m) {
  if (!m.led) return;
  line(g, len, 0.016, 0.016, 0, y, 0.05, m.led);
  halo(g, len, 0.75, 0.75, (px, py) => 0.375 - py, { ...m.led, halo: m.led.halo * 0.5 }, 0, y - 0.375, 0.034);
  wash(g, [0, y - 0.01, 0.14], [0, y - 0.4, 0], [1, 0, 0], len, m.led);
}
/** Подсветка под мебелью: ровный свет на полу вокруг. sides: спереди (f), слева (l), справа (r), сзади (b). */
export function ledUnder(g, w, d, y, m, sides = 'flr') {
  if (!m.low) return;
  const h = Math.max(0.045, y - 0.014);
  if (!sides.includes('x')) haloAround(g, false, w - 0.1, d - 0.1, 0.42, m.low, 0, 0.026, 0, true);
  if (sides.includes('f')) { line(g, w - 0.06, 0.012, 0.012, 0, y - 0.012, d / 2 - 0.02, m.low); wash(g, [0, h, d / 2 - 0.015], [0, 0, d / 2 + 0.2], [1, 0, 0], w - 0.06, m.low, 0.8); }
  if (sides.includes('b')) wash(g, [0, h, -d / 2 + 0.015], [0, 0, -d / 2 - 0.2], [1, 0, 0], w - 0.06, m.low, 0.8);
  for (const [k, s] of [['l', -1], ['r', 1]]) if (sides.includes(k)) { line(g, 0.012, 0.012, d - 0.06, s * (w / 2 - 0.02), y - 0.012, 0, m.low); wash(g, [s * (w / 2 - 0.015), h, 0], [s * (w / 2 + 0.2), 0, 0], [0, 0, 1], d - 0.06, m.low, 0.8); }
}
/** Лента под навесными шкафами: светит на фартук и столешницу. */
export function ledShelf(g, w, y, z, m) {
  if (!m.low) return false;
  line(g, w, 0.012, 0.02, 0, y, z, m.low);
  halo(g, w + 0.5, 0.54, 0.54, (px, py) => Math.hypot(0.27 - py, Math.max(0, Math.abs(px) - w / 2)), m.low, 0, y - 0.27, z - 0.178); // к краям свет гаснет мягко
  wash(g, [0, y - 0.005, z], [0, y - 0.4, z - 0.12], [1, 0, 0], w, m.low);
  return true;
}
/** Лента под полкой стеллажа: y — низ доски, gap — высота до следующей доски вниз, d — глубина. */
export function ledBoard(g, w, d, y, gap, m) {
  if (!m.low) return;
  const soft = { ...m.low, halo: m.low.halo * 0.55 }, back = { ...m.low, halo: m.low.halo * 1.7 };
  line(g, w, 0.012, 0.012, 0, y - 0.006, d / 2, m.low);
  halo(g, w, gap, gap * 1.5, (px, py) => gap / 2 - py, back, 0, y - gap / 2, -d / 2 - 0.004); // стена за полкой
  halo(g, w, gap, gap, (px, py) => gap / 2 - py, soft, 0, y - gap / 2, d / 2 - 0.035); // корешки книг
  wash(g, [0, y - 0.014, d / 2 - 0.03], [0, y - gap, -d / 6], [1, 0, 0], w, m.low, 0.8);
}
/** Цветной контур за экраном телевизора. */
export function ledScreen(g, w, h, y, z, m) {
  if (!m.led) return;
  line(g, w + 0.05, h + 0.05, 0.012, 0, y - 0.025, z, m.led);
  const zz = z + 0.06, Y = y + h / 2;
  haloAround(g, false, w, h, 0.42, m.led, 0, Y, z + 0.007);
  for (const s of [-1, 1]) { wash(g, [s * (w / 2 + 0.03), Y, zz], [s * (w / 2 + 0.3), Y, z - 0.02], [0, 1, 0], h, m.led, 0.8); wash(g, [0, Y + s * (h / 2 + 0.03), zz], [0, Y + s * (h / 2 + 0.3), z - 0.02], [1, 0, 0], w, m.led, 0.8); }
}
function ledMirror(g, kind, w, h, x, y, z, m) {
  if (!m.led) return;
  mirrorShape(g, kind, w + 0.07, h + 0.07, x, y - 0.035, z - 0.012, m, m.led.mat, 0.05);
  const round = kind === 'round', a = (round ? Math.min(w, h) : w) / 2 + 0.04, b = round ? a : h / 2 + 0.04, Y = y + h / 2;
  haloAround(g, round || kind === 'oval', a * 2, b * 2, 0.4, m.led, x, Y, z - 0.004);
  if (round || kind === 'oval') for (let i = 0; i < 8; i++) {
    const q = i * Math.PI / 4 + Math.PI / 8, c = Math.cos(q), s = Math.sin(q);
    wash(g, [x + c * a, Y + s * b, z + 0.05], [x + c * (a + 0.26), Y + s * (b + 0.26), z - 0.03], [-s, c, 0], 0.77 * (a + b) / 2, m.led, 0.8);
  } else for (const s of [-1, 1]) {
    wash(g, [x + s * a, Y, z + 0.05], [x + s * (a + 0.26), Y, z - 0.03], [0, 1, 0], b * 2, m.led, 0.8);
    wash(g, [x, Y + s * b, z + 0.05], [x, Y + s * (b + 0.26), z - 0.03], [1, 0, 0], a * 2, m.led, 0.8);
  }
}

// ---------- плитка ----------
const SHINE = { marble: 0.14, zellige: 0.12, cement: 0.75, terrazzo: 0.32, woodtile: 0.6, large: 0.35, checker: 0.18, pattern: 0.4, hex: 0.4 };
const GRID = { large: [2, 2], medium: [2, 4], small: [6, 12], stacked: [20, 6], zellige: [12, 12] };
/** Рисует что угодно так, чтобы картинка повторялась без шва. */
const wrap = (g, s, draw) => { for (const x of [-s, 0, s]) for (const y of [-s, 0, s]) { g.save(); g.translate(x, y); draw(); g.restore(); } };

function vein(g, s, rnd, color, width, alpha) {
  let x = rnd() * s, y = rnd() * s, a = 0.8 + (rnd() - 0.5) * 0.5;
  const pts = [[x, y]];
  for (let i = 0; i < 16; i++) { a += (rnd() - 0.5) * 0.9 + (0.8 - a) * 0.35; x += Math.cos(a) * s * 0.06; y += Math.sin(a) * s * 0.06; pts.push([x, y]); }
  const wide = pts.map(() => width * (0.35 + rnd()));
  wrap(g, s, () => {
    g.strokeStyle = color; g.lineCap = g.lineJoin = 'round';
    for (const [k, fade] of [[7, 0.1], [3, 0.2], [1, 1]]) for (let i = 1; i < pts.length; i++) {
      g.globalAlpha = alpha * fade; g.lineWidth = wide[i] * k;
      const m = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], from = i > 1 ? m(pts[i - 2], pts[i - 1]) : pts[0], to = m(pts[i - 1], pts[i]);
      g.beginPath(); g.moveTo(...from); g.quadraticCurveTo(...pts[i - 1], ...to); g.stroke();
    }
    g.globalAlpha = 1;
  });
}
function star(g, x, y, r, inner, n = 8) {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n, q = i % 2 ? inner : r; g.lineTo(x + q * Math.cos(a), y + q * Math.sin(a)); }
  g.closePath(); g.fill();
}
const joint = color => shade(color, lightness(color) < 0.3 ? 0.09 : -0.12);

const PATTERNS = {
  marble: [2.4, 2048, (g, s, rnd, color, second, gold) => {
    const dark = lightness(color) < 0.45, line = gold || (dark ? '#e6ddcd' : shade(color, -0.32));
    g.fillStyle = color; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 70; i++) {
      const x = rnd() * s, y = rnd() * s, r = s * (0.05 + rnd() * 0.14), tone = shade(color, (rnd() - 0.5) * (dark ? 0.1 : 0.09));
      wrap(g, s, () => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, tone + '66'); gr.addColorStop(1, tone + '00'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); });
    }
    for (let i = 0; i < 6; i++) vein(g, s, rnd, line, 4.5, dark ? 0.55 : 0.45);
    for (let i = 0; i < 16; i++) vein(g, s, rnd, line, 1.1, dark ? 0.3 : 0.26);
    g.fillStyle = joint(color); // плиты 120 x 120 см, шов почти не виден
    for (const k of [0, 0.5]) { g.fillRect(k * s, 0, 3, s); g.fillRect(0, k * s, s, 3); }
  }],
  subway: [1.2, 1024, (g, s, rnd, color) => {
    const w = s / 6, h = s / 12;
    g.fillStyle = joint(color); g.fillRect(0, 0, s, s);
    for (let r = 0; r < 12; r++) for (let c = 0; c < 6; c++) {
      g.fillStyle = shade(color, (rnd() - 0.5) * 0.05);
      const x = c * w + (r % 2) * w / 2;
      for (const q of [x, x - s]) g.fillRect(q + 2, r * h + 2, w - 4, h - 4);
    }
  }],
  terrazzo: [1.2, 1024, (g, s, rnd, color, second) => {
    g.fillStyle = color; g.fillRect(0, 0, s, s);
    const chips = [shade(color, -0.22), shade(color, 0.12), shade(color, -0.4), second || shade(color, -0.1), '#8f8a80'];
    for (let i = 0; i < 900; i++) {
      const x = rnd() * s, y = rnd() * s, r = 3 + rnd() ** 3 * 17, n = 5 + (rnd() * 3 | 0), a0 = rnd() * 7, k = Array.from({ length: n }, () => 0.6 + rnd() * 0.5);
      g.fillStyle = chips[(rnd() * chips.length) | 0];
      wrap(g, s, () => { g.beginPath(); k.forEach((q, j) => g.lineTo(x + r * q * Math.cos(a0 + j * 2 * Math.PI / n), y + r * q * Math.sin(a0 + j * 2 * Math.PI / n))); g.fill(); });
    }
  }],
  checker: [1.2, 1024, (g, s, rnd, color, second) => {
    const n = 4, w = s / n;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const base = (r + c) % 2 ? second || shade(color, -0.45) : color;
      g.save(); g.beginPath(); g.rect(c * w, r * w, w, w); g.clip();
      g.fillStyle = base; g.fillRect(c * w, r * w, w, w);
      g.translate(c * w, r * w);
      for (let i = 0; i < 4; i++) vein(g, w, rnd, lightness(base) < 0.45 ? '#e6ddcd' : shade(base, -0.3), 1.4, 0.32);
      g.restore();
      g.strokeStyle = '#00000030'; g.lineWidth = 2; g.strokeRect(c * w, r * w, w, w);
    }
  }],
  hex: [1.2, 1024, (g, s, rnd, color) => {
    const cols = 10, rows = 12, w = s / cols, h = s / rows, r = h / 1.5;
    g.fillStyle = joint(color); g.fillRect(0, 0, s, s);
    for (let i = 0; i <= rows; i++) for (let c = 0; c <= cols; c++) {
      const x = c * w + (i % 2) * w / 2, y = i * h, id = (i % rows) * 41 + (c % cols) * 7 + 3;
      g.fillStyle = shade(color, ((id * 7919) % 101 / 101 - 0.5) * 0.12);
      g.beginPath();
      for (const [dx, dy] of [[0, -r], [w / 2, -r / 2], [w / 2, r / 2], [0, r], [-w / 2, r / 2], [-w / 2, -r / 2]]) g.lineTo(x + dx * 0.95, y + dy * 0.95);
      g.fill();
    }
  }],
  pattern: [1.2, 1024, (g, s, rnd, color, second) => {
    const n = 6, w = s / n, ink = second || shade(color, lightness(color) < 0.5 ? 0.4 : -0.35), soft = shade(color, lightness(color) < 0.5 ? 0.12 : -0.1);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const x = (c + 0.5) * w, y = (r + 0.5) * w;
      g.fillStyle = shade(color, (rnd() - 0.5) * 0.04); g.fillRect(c * w, r * w, w, w);
      g.fillStyle = ink; star(g, x, y, w * 0.47, w * 0.28);
      g.fillStyle = color; star(g, x, y, w * 0.38, w * 0.22);
      g.fillStyle = soft; star(g, x, y, w * 0.25, w * 0.13);
      g.fillStyle = ink; star(g, x, y, w * 0.1, w * 0.06);
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        g.beginPath(); g.moveTo(x + a * w / 2, y + b * w / 2); g.lineTo(x + a * w * 0.27, y + b * w / 2); g.lineTo(x + a * w / 2, y + b * w * 0.27); g.fill();
      }
      g.strokeStyle = '#0000002a'; g.lineWidth = 2; g.strokeRect(c * w, r * w, w, w);
    }
  }],
  woodtile: [1.2, 1024, (g, s, rnd, color) => {
    const n = 8, w = s / n;
    g.translate(s, 0); g.rotate(Math.PI / 2); // доски стоят вертикально
    for (let i = 0; i < n; i++) grain(g, -4, i * w, s + 8, w, seeded(i * 97 + 5), color);
  }],
};
function grid(color, kind) {
  const [cols, rows] = GRID[kind] || GRID.medium, vary = kind === 'zellige' ? Math.min(0.15, lightness(color) * 0.45) : 0.035;
  return texture(1024, (g, s, rnd) => {
    const w = s / cols, h = s / rows;
    g.fillStyle = joint(color); g.fillRect(0, 0, s, s);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      g.fillStyle = shade(color, (rnd() - 0.5) * vary);
      g.fillRect(c * w + 2, r * h + 2, w - 4, h - 4);
      if (kind !== 'zellige') continue; // ручная глазурь: неровный блик на каждой плитке
      const gr = g.createLinearGradient(c * w, r * h, (c + rnd()) * w, (r + 1) * h);
      gr.addColorStop(0, `rgba(255,255,255,${rnd() * 0.16})`); gr.addColorStop(1, `rgba(0,0,0,${rnd() * 0.14})`);
      g.fillStyle = gr; g.fillRect(c * w + 2, r * h + 2, w - 4, h - 4);
    }
  }, 1.2);
}
export function tile(color, kind = 'medium', second, gold) {
  const p = PATTERNS[kind];
  const map = kind === 'cement' ? floorTexture('concrete', color) : p ? texture(p[1], (g, s, rnd) => p[2](g, s, rnd, color, second, gold), p[0]) : grid(color, kind);
  // Шов чуть утоплен: тот же рисунок, серая плитка и тёмный шов
  const flat = ['cement', 'terrazzo', 'marble', 'checker', 'pattern'].includes(kind);
  const bump = flat ? null : p ? texture(p[1], (g, s, rnd) => p[2](g, s, rnd, '#9a9a9a', '#9a9a9a'), p[0]) : grid('#9a9a9a', kind);
  if (bump) bump.colorSpace = THREE.NoColorSpace;
  return std('#fff', SHINE[kind] ?? 0.2, 0, { map, ...(bump && { bumpMap: bump, bumpScale: kind === 'zellige' ? 3 : 1.5 }) });
}

// ---------- картинка на поверхности: одна на весь предмет ----------
function picture(w, h, draw) {
  const c = document.createElement('canvas'), k = 900 / Math.max(w, h);
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  draw(c.getContext('2d'), c.width, c.height, seeded(19));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
const speckle = (g, w, h, rnd, n = 9000) => { for (let i = 0; i < n; i++) { g.fillStyle = rnd() > 0.5 ? '#ffffff14' : '#00000014'; g.fillRect(rnd() * w, rnd() * h, 2, 2); } };

// ---------- ковры ----------
function medallion(g, w, h, rnd, base, a, b) {
  const field = base, dark = shade(base, lightness(base) < 0.35 ? 0.3 : -0.28);
  g.fillStyle = dark; g.fillRect(0, 0, w, h);
  const frame = (k, color) => { g.fillStyle = color; g.fillRect(k, k, w - 2 * k, h - 2 * k); };
  const u = Math.min(w, h) / 20;
  frame(u * 0.5, b); frame(u * 0.8, dark); frame(u * 2.6, a); frame(u * 2.9, field);
  g.fillStyle = a;
  const nx = Math.round(w / (u * 1.8)), ny = Math.round(h / (u * 1.8));
  for (let i = 0; i < nx; i++) for (const y of [u * 1.7, h - u * 1.7]) star(g, (i + 0.5) * w / nx, y, u * 0.72, u * 0.4);
  for (let i = 1; i < ny - 1; i++) for (const x of [u * 1.7, w - u * 1.7]) star(g, x, (i + 0.5) * h / ny, u * 0.72, u * 0.4);
  for (const k of [-1, 0, 1]) {
    const x = w / 2 + k * w * 0.26, r = u * (k ? 3 : 4.6);
    for (const [q, color] of [[1, a], [0.86, dark], [0.68, b], [0.5, field], [0.3, a]]) { g.fillStyle = color; star(g, x, h / 2, r * q, r * q * 0.74); }
  }
  g.fillStyle = b;
  for (let i = 0; i < 46; i++) { const x = u * 4 + rnd() * (w - u * 8), y = u * 4 + rnd() * (h - u * 8); if (Math.abs(y - h / 2) > u * 4.8) star(g, x, y, u * 0.42, u * 0.18, 4); }
}
const RUGS = {
  border(g, w, h, rnd, base, a, b, oval) {
    const u = Math.min(w, h) / 24;
    if (oval) { for (const [k, c] of [[-9, b], [1, base], [2.2, a], [2.6, base]]) { g.fillStyle = c; g.beginPath(); g.ellipse(w / 2, h / 2, w / 2 - k * u, h / 2 - k * u, 0, 0, 7); g.fill(); } return; }
    g.fillStyle = b; g.fillRect(0, 0, w, h); g.fillStyle = base; g.fillRect(u, u, w - 2 * u, h - 2 * u); g.strokeStyle = a; g.lineWidth = u * 0.4; g.strokeRect(u * 2.2, u * 2.2, w - u * 4.4, h - u * 4.4); },
  lines(g, w, h, rnd, base, a, b) {
    g.fillStyle = base; g.fillRect(0, 0, w, h); g.lineCap = 'round';
    for (let i = 0; i < 9; i++) { g.strokeStyle = i % 4 === 1 ? a : shade(base, lightness(base) > 0.5 ? -0.2 : 0.2); g.lineWidth = w / 110; const y = h * (i / 8), k = h * (0.18 + rnd() * 0.22); g.beginPath(); g.moveTo(-9, y); g.bezierCurveTo(w * 0.3, y - k, w * 0.55, y + k * 1.4, w + 9, y - k * 0.4); g.stroke(); }
  },
  blocks(g, w, h, rnd, base, a, b) {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    [[0, 0, 0.42, 0.6, shade(base, -0.12)], [0.42, 0.34, 0.58, 0.66, b], [0.62, 0, 0.38, 0.34, a], [0.14, 0.6, 0.28, 0.4, shade(base, 0.09)]].forEach(([x, y, k, q, c]) => { g.fillStyle = c; g.fillRect(x * w, y * h, k * w, q * h); });
  },
  classic: medallion, oriental: medallion,
  scandi(g, w, h, rnd, base, a, b) {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    g.strokeStyle = shade(b, -0.25); g.globalAlpha = 0.55; g.lineWidth = w / 260;
    const s = w / 7;
    for (let x = -h; x < w + h; x += s) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + h, h); g.moveTo(x, 0); g.lineTo(x - h, h); g.stroke(); }
    g.globalAlpha = 1;
  },
  boho(g, w, h, rnd, base, a, b) {
    const rows = [base, b, a, base, '#efe3cc', base, a, b, base], q = h / rows.length;
    rows.forEach((color, r) => {
      g.fillStyle = color; g.fillRect(0, r * q, w, q + 1);
      g.fillStyle = r % 2 ? '#efe3cc' : shade(color, -0.2);
      const n = 16, c = w / n;
      for (let i = 0; i < n; i++) { g.beginPath(); g.moveTo(i * c, (r + 0.85) * q); g.lineTo((i + 0.5) * c, (r + 0.15) * q); g.lineTo((i + 1) * c, (r + 0.85) * q); if (r % 3 === 2) g.lineTo((i + 0.5) * c, (r + 0.55) * q); g.fill(); }
    });
  },
  midcentury(g, w, h, rnd, base, a, b) {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const colors = [a, b, shade(base, -0.18), '#3f6b6b'], n = 6, c = w / n;
    for (let y = 0; y < h / c + 1; y++) for (let x = 0; x < n; x++) {
      g.fillStyle = colors[(x * 3 + y * 5) % 4];
      g.beginPath(); g.arc(x * c + ((x + y) % 2 ? c : 0), (y + 0.5) * c, c * 0.48, (x + y) % 2 ? Math.PI / 2 : -Math.PI / 2, (x + y) % 2 ? -Math.PI / 2 : Math.PI / 2); g.fill();
    }
  },
  artdeco(g, w, h, rnd, base, a) {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const r = w / 14;
    for (let y = Math.ceil(h / r) + 1; y >= 0; y--) for (let x = -1; x < 15; x++) for (let k = 4; k > 0; k--) {
      g.beginPath(); g.arc(x * r + (y % 2) * r / 2, y * r * 0.5, r * k / 8, Math.PI, 0); g.fillStyle = k % 2 ? base : a; g.fill();
    }
    g.strokeStyle = a; g.lineWidth = w / 60; g.strokeRect(w / 40, w / 40, w - w / 20, h - w / 20);
  },
  provence(g, w, h, rnd, base, a) {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { const x = rnd() * w, y = rnd() * h; g.fillStyle = rnd() > 0.35 ? a : '#7f8f68'; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(x + Math.cos(k * 1.26) * 7, y + Math.sin(k * 1.26) * 7, 4.5, 0, 7); g.fill(); } }
    g.strokeStyle = a; g.lineWidth = w / 90; g.strokeRect(w / 34, w / 34, w - w / 17, h - w / 17);
  },
  hitech(g, w, h, rnd, base, a) {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { g.fillStyle = shade(base, (rnd() - 0.5) * 0.18); g.fillRect(0, i * h / 26, w * (0.2 + rnd() * 0.8), h / 34); }
    g.fillStyle = a; g.fillRect(w * 0.12, 0, w / 70, h);
  },
  mediterranean(g, w, h, rnd, base, a) {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    g.fillStyle = a; for (const k of [0.05, 0.09, 0.15, 0.85, 0.91, 0.95]) g.fillRect(w * k - w / 160, 0, w / (k > 0.1 && k < 0.9 ? 40 : 90), h);
  },
};
/** Ковёр с рисунком стиля; null, если в этом стиле ковёр гладкий. */
export function rugMaterial(key, o, w, h, cushion, oval) {
  const draw = RUGS[key];
  if (!draw) return null;
  const map = picture(w, h, (g, W, L, rnd) => { draw(g, W, L, rnd, o.rug, o.pop, shade(o.wood, 0.12), oval); speckle(g, W, L, rnd, 26000); });
  if (cushion) { map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(1 / w, 1 / h); map.offset.set(0.5, 0.5); } // у подушек развёртка в метрах от середины
  return std('#fff', 1, 0, { map });
}
/** Торшер: штатив, цех, классика или световая линия. */
/** Настольная лампа: основание, ножка и светящийся абажур. Возвращает место для источника света. */
export function tableLamp(g, m, x, y, z) {
  const k = m.key;
  if (['minimal', 'hitech', 'japandi'].includes(k)) { // светящийся шар или гриб
    cyl(g, 0.055, 0.06, 0.02, x, y, z, m.dark, 28); cyl(g, 0.012, 0.012, 0.14, x, y + 0.02, z, m.metal, 12);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.1, 28, 18), m.glow); b.scale.y = k === 'japandi' ? 0.72 : 1; b.position.set(x, y + 0.23, z); g.add(b);
  } else if (k === 'loft') {
    cyl(g, 0.07, 0.075, 0.02, x, y, z, m.dark, 28); cyl(g, 0.008, 0.008, 0.3, x, y + 0.02, z, m.dark, 10); cyl(g, 0.05, 0.11, 0.1, x, y + 0.28, z, m.dark, 28); cyl(g, 0.085, 0.085, 0.006, x, y + 0.278, z, m.glow, 24).castShadow = false;
  } else {
    vase(g, k, 0.055, 0.18, x, y, z, m.pot); cyl(g, 0.006, 0.006, 0.08, x, y + 0.17, z, m.metal, 10); cyl(g, 0.075, 0.12, 0.17, x, y + 0.24, z, m.glow, 32).castShadow = false;
  }
  return [x, y + (k === 'loft' ? 0.24 : 0.32), z + 0.04, 0.7];
}
export function floorLamp(g, key, m) {
  const glow = (r1, r2, h, y) => { cyl(g, r1, r2, h, 0, y, 0, m.glow, 32).castShadow = false; };
  if (['scandi', 'japandi', 'boho', 'mediterranean', 'midcentury'].includes(key)) {
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5, from = new THREE.Vector3(Math.cos(a) * 0.19, 0, Math.sin(a) * 0.19), to = new THREE.Vector3(0, 1.32, 0), dir = to.clone().sub(from), s = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.009, dir.length(), 10), m.wood); s.position.copy(from).addScaledVector(dir, 0.5); s.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()); s.castShadow = true; g.add(s); }
    glow(key === 'midcentury' ? 0.2 : 0.17, 0.2, 0.28, 1.3);
    if (key === 'boho' || key === 'mediterranean') for (let i = 0; i < 8; i++) ring(g, 0.176 + (1 - i / 7) * 0.028, 0.005, 0, 1.3 + i * 0.04, 0, m.rattan, true);
  } else if (key === 'hitech' || key === 'minimal') {
    cyl(g, 0.13, 0.13, 0.012, 0, 0, 0, key === 'minimal' ? m.dark : m.metal, 36); box(g, 0.03, 1.6, 0.03, 0, 0.01, 0, key === 'minimal' ? m.dark : m.metal, 0.002); box(g, 0.014, 1.5, 0.008, 0, 0.06, 0.018, m.glow, 0).castShadow = false;
  } else if (key === 'loft') {
    cyl(g, 0.15, 0.16, 0.025, 0, 0, 0, m.dark, 32); cyl(g, 0.013, 0.013, 1.5, 0, 0.02, 0, m.dark, 12); cyl(g, 0.05, 0.19, 0.17, 0, 1.36, 0, m.dark, 32); glow(0.15, 0.15, 0.008, 1.352);
  } else {
    cyl(g, 0.1, 0.16, 0.03, 0, 0, 0, m.metal, 32); vase(g, 'classic', 0.05, 0.3, 0, 0.03, 0, m.metal); cyl(g, 0.012, 0.014, 1.0, 0, 0.33, 0, m.metal, 14); glow(0.12, 0.21, 0.27, 1.34); ring(g, 0.21, 0.006, 0, 1.345, 0, m.metal, true); ring(g, 0.12, 0.005, 0, 1.605, 0, m.metal, true);
  }
  return [0, 1.5, 0, 1.6];
}

// ---------- картины ----------
const hills = (g, w, h, rnd, sky, tones) => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, shade(sky, 0.05)); gr.addColorStop(1, '#f3e3c4'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  tones.forEach((c, i) => {
    g.fillStyle = c; g.beginPath(); g.moveTo(0, h);
    const y = h * (0.42 + i * 0.14), p = rnd() * 6;
    for (let x = 0; x <= w; x += 6) g.lineTo(x, y + Math.sin(x / w * (3 + i) + p) * h * 0.07 + Math.sin(x / w * 17 + p) * h * 0.012);
    g.lineTo(w, h); g.fill();
  });
};
const sprig = (g, x, y, h, color, flower) => {
  g.strokeStyle = color; g.lineWidth = h / 90; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + h * 0.05, y - h / 2, x, y - h); g.stroke();
  for (let i = 1; i < 9; i++) for (const s of [-1, 1]) {
    const yy = y - h * i / 10, up = i > 4 && flower;
    g.fillStyle = up ? flower : color; g.save(); g.translate(x + h * 0.02, yy); g.rotate(s * (up ? 0.5 : 0.9)); g.beginPath(); g.ellipse(0, -h * (up ? 0.03 : 0.07), h * (up ? 0.022 : 0.02), h * (up ? 0.035 : 0.075), 0, 0, 7); g.fill(); g.restore();
  }
};
const ART = {
  scandi(g, w, h, rnd, o, i) {
    g.fillStyle = '#f5f2ea'; g.fillRect(0, 0, w, h);
    if (i % 3 === 1) return sprig(g, w / 2, h * 0.88, h * 0.72, '#55685a');
    g.fillStyle = i ? o.pop : o.accent; g.beginPath(); g.arc(w * 0.5, h * (i ? 0.62 : 0.4), w * 0.27, 0, 7); g.fill();
    g.strokeStyle = '#2f3437'; g.lineWidth = w / 80; g.beginPath(); g.moveTo(w * 0.15, h * 0.72); g.bezierCurveTo(w * 0.4, h * 0.45, w * 0.6, h * 0.95, w * 0.86, h * 0.6); g.stroke();
  },
  loft(g, w, h, rnd, o) {
    g.fillStyle = '#d8d3c8'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { g.fillStyle = ['#1b1c1e', '#1b1c1e', o.pop, '#8c8880', '#f0ece2'][i % 5]; g.globalAlpha = 0.55 + rnd() * 0.4; g.save(); g.translate(rnd() * w, rnd() * h); g.rotate((rnd() - 0.5) * 0.9); g.fillRect(-w * 0.2, 0, w * (0.1 + rnd() * 0.45), h * (0.02 + rnd() * 0.16)); g.restore(); }
    g.globalAlpha = 1;
  },
  classic(g, w, h, rnd, o) { hills(g, w, h, rnd, '#b9c6cc', ['#93a29c', '#6d7f63', '#50613f', '#34422d']); g.fillStyle = '#e9dfc2'; g.beginPath(); g.ellipse(w * 0.62, h * 0.86, w * 0.2, h * 0.03, 0, 0, 7); g.fill(); },
  minimal(g, w, h, rnd, o) {
    g.fillStyle = '#efedE8'; g.fillRect(0, 0, w, h); g.strokeStyle = '#1f2123'; g.lineCap = 'round';
    for (let i = 0; i < 40; i++) { g.globalAlpha = 0.35; g.lineWidth = h / 40; g.beginPath(); const y = h * (0.36 + i * 0.007); g.moveTo(w * (0.16 + rnd() * 0.05), y); g.quadraticCurveTo(w / 2, y - h * 0.09, w * (0.74 + rnd() * 0.12), y + h * 0.05); g.stroke(); }
    g.globalAlpha = 1;
  },
  japandi(g, w, h, rnd, o) {
    g.fillStyle = '#efe8da'; g.fillRect(0, 0, w, h); g.strokeStyle = '#26231f'; g.lineCap = 'round';
    const r = Math.min(w, h) * 0.31;
    for (let i = 0; i < 46; i++) { g.globalAlpha = 0.28 + rnd() * 0.3; g.lineWidth = r / 18; g.beginPath(); g.arc(w / 2 + (rnd() - 0.5) * 3, h / 2, r + (i - 23) * r / 150, -1.2 + rnd() * 0.12, 4.5 - rnd() * 0.45); g.stroke(); }
    g.globalAlpha = 1; g.fillStyle = '#a03a2c'; g.fillRect(w * 0.78, h * 0.86, r / 6, r / 6);
  },
  midcentury(g, w, h, rnd, o) {
    g.fillStyle = '#f1e7d3'; g.fillRect(0, 0, w, h);
    const c = ['#2f6262', o.pop, '#d19a2e', '#2b2c2e', '#b85b35'];
    [[0.3, 0.32, 0.22], [0.62, 0.45, 0.28], [0.4, 0.72, 0.2]].forEach(([x, y, r], i) => { g.globalAlpha = 0.9; g.fillStyle = c[i]; g.beginPath(); g.ellipse(x * w, y * h, r * w, r * w * 0.8, i, 0, 7); g.fill(); });
    g.globalAlpha = 1; g.strokeStyle = c[3]; g.lineWidth = w / 90; g.beginPath(); g.moveTo(w * 0.1, h * 0.9); g.lineTo(w * 0.55, h * 0.1); g.lineTo(w * 0.9, h * 0.85); g.stroke();
  },
  artdeco(g, w, h, rnd, o) {
    g.fillStyle = shade(o.accent, lightness(o.accent) > 0.5 ? -0.5 : 0); g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d3ad5c';
    for (let i = -12; i <= 12; i++) { g.lineWidth = w / 130; g.beginPath(); g.moveTo(w / 2, h * 0.94); g.lineTo(w / 2 + Math.sin(i * 0.11) * h * 0.86, h * 0.94 - Math.cos(i * 0.11) * h * 0.86); g.stroke(); }
    for (let k = 1; k < 5; k++) { g.lineWidth = w / 70; g.beginPath(); g.arc(w / 2, h * 0.94, h * 0.21 * k, -Math.PI / 2 - 1.32, -Math.PI / 2 + 1.32); g.stroke(); }
  },
  mediterranean(g, w, h, rnd, o) { hills(g, w, h, rnd, '#8fc0d8', ['#5f93ad', '#2f6d94', '#e8dcc2', '#cdb38a']); g.fillStyle = '#fbf8f0'; for (let i = 0; i < 7; i++) g.fillRect(w * (0.1 + i * 0.07), h * (0.62 + (i % 3) * 0.04), w * 0.06, h * 0.12); },
  boho(g, w, h, rnd, o) { g.fillStyle = '#f2e6d2'; g.fillRect(0, 0, w, h); for (let k = 5; k > 0; k--) { g.fillStyle = [o.pop, '#d99a5b', '#f2e6d2', '#c4683f', '#8c5e35'][k - 1]; g.beginPath(); g.arc(w / 2, h * 0.72, w * 0.085 * k, Math.PI, 0); g.fill(); } sprig(g, w * 0.5, h * 0.97, h * 0.2, '#6f8068'); },
  provence(g, w, h, rnd, o, i) { g.fillStyle = '#f7f2e6'; g.fillRect(0, 0, w, h); for (const x of [0.32, 0.5, 0.68]) sprig(g, w * x, h * 0.9, h * (x === 0.5 ? 0.76 : 0.6), '#7f8f68', i % 2 ? '#c98f8f' : '#8f84b5'); },
  hitech(g, w, h, rnd, o, i) {
    g.fillStyle = '#14171b'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 34; k++) { g.strokeStyle = k % 9 === 4 ? o.pop : '#aab3bb'; g.globalAlpha = k % 9 === 4 ? 1 : 0.45; g.lineWidth = w / 170; g.beginPath(); for (let x = 0; x <= w; x += 8) g.lineTo(x, h * (0.12 + k * 0.023) + Math.sin(x / w * 5 + k * 0.17 + i * 2) * h * 0.06); g.stroke(); }
    g.globalAlpha = 1;
  },
  oriental(g, w, h, rnd, o) { medallion(g, w, h, rnd, shade(o.accent, lightness(o.accent) > 0.45 ? -0.2 : 0), '#d9b05a', '#efe0c0'); },
};

/** Рама и картина. y: низ. */
function framed(g, w, h, x, y, z, key, o, i, frame, thick = 0.025) {
  box(g, w, h, 0.028, x, y, z, frame, 0.004);
  const art = new THREE.Mesh(new THREE.PlaneGeometry(w - thick * 2, h - thick * 2), std('#fff', 0.7, 0, { map: picture(w, h, (c, W, L, rnd) => ART[key](c, W, L, rnd, o, i)) }));
  art.position.set(x, y + h / 2, z + 0.0155);
  g.add(art);
}
function disc(g, r, depth, x, y, z, mat, seg = 40) {
  const d = cyl(g, r, r, depth, 0, 0, 0, mat, seg);
  d.rotation.x = Math.PI / 2; d.position.set(x, y, z);
  return d;
}
function ring(g, r, thick, x, y, z, mat, flat) {
  const t = new THREE.Mesh(new THREE.TorusGeometry(r, thick, 10, 56), mat);
  if (flat) t.rotation.x = Math.PI / 2;
  t.position.set(x, y, z); t.castShadow = true;
  g.add(t);
  return t;
}
function rays(g, r1, r2, n, x, y, z, mat) {
  for (let i = 0; i < n; i++) {
    const a = i * 2 * Math.PI / n, len = (i % 2 ? r2 : r1 + (r2 - r1) * 0.62) - r1, bar = box(g, 0.012, len, 0.01, 0, 0, 0, mat, 0);
    bar.position.set(x + Math.sin(a) * (r1 + len / 2), y + Math.cos(a) * (r1 + len / 2), z); bar.rotation.z = -a;
  }
}

// ---------- посуда: профиль, повёрнутый вокруг оси ----------
const VASES = {
  scandi: [[0.4, 0], [1, 0.1], [1, 0.5], [0.45, 0.72], [0.4, 1]], japandi: [[0.6, 0], [1, 0.25], [0.95, 0.55], [0.3, 0.75], [0.35, 1]],
  classic: [[0.55, 0], [0.35, 0.12], [1, 0.45], [0.8, 0.75], [0.45, 0.86], [0.7, 1]], loft: [[0.8, 0], [0.8, 0.62], [0.35, 0.76], [0.35, 1]],
  artdeco: [[0.7, 0], [0.4, 0.08], [0.6, 0.4], [1, 1]], midcentury: [[0.45, 0], [0.9, 0.18], [0.35, 0.6], [0.25, 0.85], [0.42, 1]],
  mediterranean: [[0.5, 0], [1, 0.4], [0.9, 0.62], [0.45, 0.8], [0.6, 1]], minimal: [[0.75, 0], [0.75, 1]], hitech: [[0.5, 0], [0.9, 1]],
};
export function vase(g, key, r, h, x, y, z, mat) {
  const p = (VASES[key] || VASES.classic).map(([a, b]) => new THREE.Vector2(a * r, b * h)), curve = new THREE.SplineCurve(p);
  const mesh = new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(0.001, 0), ...curve.getPoints(18)], 28), mat);
  mesh.material.side = THREE.DoubleSide; mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true;
  g.add(mesh);
}
function twig(g, x, y, z, h, mat, tip, n = 5) {
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, lean = 0.12 + (i % 3) * 0.09, len = h * (0.75 + (i % 2) * 0.25);
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.004, len, 5), mat), dir = new THREE.Vector3(Math.cos(a) * lean, 1, Math.sin(a) * lean).normalize();
    s.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); s.position.set(x, y, z).addScaledVector(dir, len / 2); g.add(s);
    for (let k = 0; k < 5; k++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(1, 7, 6), tip);
      b.scale.set(0.012, 0.022, 0.012); b.position.set(x, y, z).addScaledVector(dir, len * (0.55 + k * 0.1)); b.position.x += Math.sin(k * 2 + i) * 0.02; b.castShadow = true; g.add(b);
    }
  }
}
function candles(g, x, y, z, m, tall) {
  [[0, 0.2], [0.07, 0.14], [-0.06, 0.1]].forEach(([dx, h], i) => {
    if (tall) { cyl(g, 0.008, 0.03, h, x + dx, y, z + i * 0.03, m.metal, 14); cyl(g, 0.009, 0.009, 0.16, x + dx, y + h, z + i * 0.03, m.linenPlain, 10); } else cyl(g, 0.025, 0.025, h * 0.7, x + dx, y, z + i * 0.03, m.linenPlain, 18);
  });
}
const TIPS = { provence: '#8f84b5', oriental: '#8c2f2b', japandi: '#e9d9d2', boho: '#d6b98a', mediterranean: '#7c875a', scandi: '#5f7a66', midcentury: '#d19a2e' };
/** Предметы на столе: поднос, книги, ваза, свечи — свои у каждого стиля. */
export function tableDecor(g, key, w, y, m, o) {
  const pot = std(({ classic: '#e9e4da', provence: '#e6e2ea', artdeco: '#1c2422', loft: '#2a2b2d', minimal: '#1f2123', hitech: '#c8ccd0', oriental: '#1f6a72', mediterranean: '#c07a52', boho: '#c98a5c', japandi: '#3c3a36' })[key] || o.pop, key === 'hitech' ? 0.2 : 0.55, key === 'hitech' ? 0.7 : 0);
  const x = Math.min(0.28, w * 0.24);
  if (key === 'oriental') { // армуды на медном подносе
    cyl(g, 0.19, 0.18, 0.012, x, y, 0, m.metal, 40);
    for (const [dx, dz] of [[-0.08, 0.05], [0.08, 0.05], [0, -0.09]]) { cyl(g, 0.045, 0.04, 0.008, x + dx, y + 0.012, dz, m.white, 20); vase(g, 'classic', 0.026, 0.075, x + dx, y + 0.02, dz, std('#9c3d16', 0.1)); }
    vase(g, 'mediterranean', 0.055, 0.16, x, y + 0.012, 0, m.metal);
  } else if (key === 'artdeco' || key === 'classic') {
    box(g, 0.36, 0.014, 0.24, x, y, 0, key === 'artdeco' ? m.metal : m.mirror, 0.006); candles(g, x + 0.04, y + 0.014, -0.03, m, true); vase(g, key, 0.05, 0.13, x - 0.1, y + 0.014, 0.04, pot);
  } else {
    vase(g, key, 0.06, key === 'loft' ? 0.24 : 0.19, x, y, -0.04, pot);
    if (TIPS[key]) twig(g, x, y + 0.16, -0.04, 0.3, m.stem, std(TIPS[key], 0.8));
    if (key === 'boho' || key === 'loft' || key === 'mediterranean') candles(g, x + 0.13, y, 0.05, m);
  }
  const books = [o.accent, o.pop, '#e9e4d8'];
  for (let i = 0; i < (key === 'minimal' || key === 'hitech' ? 1 : 3); i++) box(g, 0.25 - i * 0.02, 0.022, 0.18 - i * 0.012, -x, y + i * 0.022, 0.03, std(books[i], 0.7), 0.003).rotation.y = i * 0.16;
  if (key === 'japandi' || key === 'minimal') { const c = cyl(g, 0.07, 0.045, 0.045, -x, y + (key === 'minimal' ? 0.022 : 0.066), 0.03, m.stone, 28); c.material = m.stone; }
}

// ---------- люстры ----------
/** Светильник под потолком. Возвращает высоту, ниже которой ничего не висит: там и горит свет. */
export function ceilingLight(g, key, H, m, o, long) {
  const drop = long ? Math.max(1.62, H - 1.1) : Math.max(2.12, H - 0.52); // над столом ниже, в проходе не задевает голову
  const glow = (r, x, y, z, sy = 1) => { const b = new THREE.Mesh(new THREE.SphereGeometry(r, 22, 16), m.glow); b.scale.y = sy; b.position.set(x, y, z); g.add(b); };
  const rod = (x, from, z, r = 0.006, mat = m.metal) => cyl(g, r, r, H - from, x, from, z, mat, 8);
  const shell = (color, extra) => std(color, 0.85, 0, { side: THREE.DoubleSide, ...extra });
  const shape = pts => { const s = new THREE.Mesh(new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(p => new THREE.Vector2(...p))).getPoints(20), 40), null); g.add(s); return s; };
  cyl(g, 0.06, 0.06, 0.02, 0, H - 0.02, 0, m.metal);
  if (key === 'scandi' || key === 'japandi') { // бумажный фонарь с обручами
    const r = 0.24, y = drop + r * 0.72; rod(0, y, 0); glow(r * 0.97, 0, y, 0, 0.72);
    for (let i = -4; i <= 4; i++) { const a = i / 5, q = Math.sqrt(1 - a * a) * r; ring(g, q, 0.0022, 0, y + a * r * 0.72, 0, key === 'japandi' ? m.wood : m.trim, true); }
  } else if (key === 'loft') {
    [[-0.3, 0], [0, 0.1], [0.3, 0.03]].forEach(([x, up]) => { rod(x, drop + up + 0.14, 0, 0.004, m.dark); cyl(g, 0.022, 0.03, 0.07, x, drop + up + 0.1, 0, m.dark, 14); glow(0.045, x, drop + up + 0.05, 0, 1.25); });
    box(g, 0.75, 0.03, 0.05, 0, H - 0.03, 0, m.dark, 0);
  } else if (key === 'classic' || key === 'provence' || key === 'oriental') {
    const arms = key === 'oriental' ? 0 : key === 'classic' ? 8 : 5;
    if (!arms) { // латунный фонарь с цветным стеклом
      rod(0, drop + 0.36, 0); for (const [y, r] of [[0, 0.08], [0.1, 0.17], [0.26, 0.17], [0.36, 0.05]]) ring(g, r, 0.008, 0, drop + y, 0, m.metal, true);
      const glass = [o.accent, o.pop, '#2f7f86', '#d9b05a']; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; const p = box(g, 0.07, 0.16, 0.006, Math.sin(a) * 0.165, drop + 0.1, Math.cos(a) * 0.165, std(glass[i % 4], 0.2, 0, { emissive: glass[i % 4], emissiveIntensity: 0.45 }), 0); p.rotation.y = a; }
      glow(0.09, 0, drop + 0.18, 0);
    } else {
      const y = drop + 0.1; rod(0, y, 0, 0.009); glow(0.001, 0, y, 0);
      vase(g, 'classic', 0.05, 0.26, 0, y - 0.08, 0, m.metal);
      for (let i = 0; i < arms; i++) {
        const a = i * 2 * Math.PI / arms, R = 0.3, dx = Math.cos(a), dz = Math.sin(a);
        const c = new THREE.CatmullRomCurve3([[0.02, y + 0.02], [R * 0.5, y - 0.07], [R, y + 0.04]].map(([r, yy]) => new THREE.Vector3(dx * r, yy, dz * r)));
        const tube = new THREE.Mesh(new THREE.TubeGeometry(c, 14, 0.007, 7), m.metal); tube.castShadow = true; g.add(tube);
        cyl(g, 0.03, 0.012, 0.015, dx * R, y + 0.04, dz * R, m.metal, 14); cyl(g, 0.01, 0.01, 0.07, dx * R, y + 0.055, dz * R, m.white, 10); glow(0.016, dx * R, y + 0.145, dz * R, 1.7);
        if (key === 'classic') for (let k = 0; k < 3; k++) { const b = new THREE.Mesh(new THREE.OctahedronGeometry(0.014), m.crystal); b.scale.y = 1.7; b.position.set(dx * R, y - 0.005 - k * 0.045, dz * R); g.add(b); }
      }
    }
  } else if (key === 'midcentury') { // «спутник»
    const y = drop + 0.24, n = 14; rod(0, y, 0); const hub = new THREE.Mesh(new THREE.SphereGeometry(0.055, 20, 14), m.metal); hub.position.y = y; g.add(hub);
    for (let i = 0; i < n; i++) { const v = 1 - 2 * (i + 0.5) / n, a = i * 2.4, q = Math.sqrt(1 - v * v), d = new THREE.Vector3(q * Math.cos(a), v, q * Math.sin(a)); if (d.y > 0.8) continue; const R = 0.24; const s = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, R, 7), m.metal); s.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d); s.position.set(0, y, 0).addScaledVector(d, R / 2); g.add(s); glow(0.03, d.x * R, y + d.y * R, d.z * R); }
  } else if (key === 'artdeco') { // ярусы стеклянных подвесок
    rod(0, drop + 0.3, 0, 0.01);
    [[0.3, 0.2], [0.2, 0.09], [0.11, 0]].forEach(([r, y]) => { ring(g, r, 0.01, 0, drop + y + 0.12, 0, m.metal, true); const n = Math.round(r * 90); for (let i = 0; i < n; i++) { const a = i * 2 * Math.PI / n; cyl(g, 0.007, 0.007, 0.11, Math.cos(a) * r, drop + y, Math.sin(a) * r, m.crystal, 6); } });
    glow(0.075, 0, drop + 0.18, 0);
  } else if (key === 'boho' || key === 'mediterranean') { // плетёный абажур
    const y = drop, r = 0.25; rod(0, y + 0.3, 0, 0.004, m.dark);
    for (let i = 0; i <= 11; i++) { const a = i / 11, q = r * (0.28 + 0.72 * Math.sin((1 - a) * 1.5)); ring(g, q, 0.005, 0, y + a * 0.3, 0, m.rattan, true); }
    for (let i = 0; i < 26; i++) { const a = i * 2 * Math.PI / 26, c = new THREE.CatmullRomCurve3([0, 0.35, 0.7, 1].map(k => { const q = r * (0.28 + 0.72 * Math.sin((1 - k) * 1.5)); return new THREE.Vector3(Math.cos(a) * q, y + k * 0.3, Math.sin(a) * q); })); g.add(new THREE.Mesh(new THREE.TubeGeometry(c, 8, 0.003, 5), m.rattan)); }
    glow(0.05, 0, y + 0.12, 0);
  } else if (key === 'hitech') {
    [[0.34, 0], [0.22, 0.13]].forEach(([r, up]) => { ring(g, r, 0.014, 0, drop + up + 0.03, 0, m.metal, true); ring(g, r, 0.009, 0, drop + up + 0.016, 0, m.glow, true).castShadow = false; for (const a of [0, 2.1, 4.2]) rod(Math.cos(a) * r, drop + up + 0.03, Math.sin(a) * r, 0.0015); });
  } else { // минимализм: одна линия света
    for (const x of [-0.4, 0.4]) rod(x, drop + 0.05, 0, 0.0015, m.dark);
    box(g, 1.1, 0.045, 0.035, 0, drop + 0.012, 0, m.dark, 0.002); box(g, 1.08, 0.012, 0.026, 0, drop, 0, m.glow, 0);
  }
  g.traverse(c => { if (c.isMesh) c.castShadow = false; }); // лампа не должна затенять собственную комнату
  return drop - 0.06;
}

// ---------- на стенах ----------
const FRAME = { scandi: 'wood', japandi: 'wood', loft: 'dark', classic: 'metal', minimal: 'dark', midcentury: 'wood', artdeco: 'metal', mediterranean: 'wood', boho: 'wood', provence: 'trim', hitech: 'metal', oriental: 'metal' };
const PIECES = {
  scandi: [[1.34, 0.56, 'three'], [0.5, 0.7, 'one']], loft: [[1.3, 0.85, 'one'], [0.62, 0.62, 'clock']], classic: [[1.25, 0.8, 'sconces'], [0.6, 0.8, 'mirror']],
  minimal: [[1.2, 0.8, 'one'], [0.66, 0.66, 'halo']], japandi: [[0.8, 0.8, 'one'], [0.5, 0.95, 'one']], midcentury: [[0.84, 0.84, 'sun'], [0.6, 0.8, 'one']],
  artdeco: [[0.96, 0.96, 'sunMirror'], [0.6, 0.85, 'one']], mediterranean: [[1.2, 0.75, 'plates'], [0.9, 0.6, 'one']], boho: [[1.05, 0.9, 'macrame'], [1, 0.62, 'baskets']],
  provence: [[1.3, 0.5, 'three'], [0.52, 0.72, 'mirror']], hitech: [[1.5, 0.7, 'three'], [0.7, 0.7, 'halo']], oriental: [[1.4, 0.92, 'carpet'], [0.95, 0.62, 'copper']],
};
const DRAW = {
  one: (g, w, h, x, y, key, m, o, i) => framed(g, w, h, x, y, 0.045, key, o, i, m[FRAME[key]], key === 'classic' ? 0.06 : 0.025),
  three: (g, w, h, x, y, key, m, o) => { const c = (w - 0.12) / 3; for (const i of [0, 1, 2]) framed(g, c, h, x + (i - 1) * (c + 0.06), y, 0.045, key, o, i, m[FRAME[key]]); },
  sconces: (g, w, h, x, y, key, m, o) => {
    framed(g, w * 0.66, h, x, y, 0.045, key, o, 0, m.metal, 0.055);
    for (const s of [-1, 1]) { const X = x + s * w * 0.44; box(g, 0.06, 0.2, 0.02, X, y + h * 0.3, 0.03, m.metal, 0.008); cyl(g, 0.012, 0.012, 0.06, X, y + h * 0.38, 0.09, m.metal, 10); cyl(g, 0.035, 0.06, 0.11, X, y + h * 0.45, 0.09, m.glow).castShadow = false; }
  },
  clock: (g, w, h, x, y, key, m) => {
    const r = w / 2, Y = y + r; ring(g, r - 0.02, 0.014, x, Y, 0.06, m.dark); ring(g, r * 0.62, 0.007, x, Y, 0.06, m.dark);
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, b = box(g, 0.018, r * 0.3, 0.012, 0, 0, 0, m.dark, 0); b.position.set(x + Math.sin(a) * r * 0.78, Y + Math.cos(a) * r * 0.78, 0.06); b.rotation.z = -a; }
    for (const [a, l] of [[1, 0.42], [-0.9, 0.62]]) { const b = box(g, 0.014, r * l, 0.01, 0, 0, 0, m.dark, 0); b.position.set(x + Math.sin(a) * r * l / 2, Y + Math.cos(a) * r * l / 2, 0.072); b.rotation.z = -a; }
  },
  mirror: (g, w, h, x, y, key, m) => mirrorShape(g, key === 'classic' ? 'arch' : 'oval', w, h, x, y, 0.045, m, key === 'classic' ? m.metal : m.trim, 0.05),
  halo: (g, w, h, x, y, key, m) => { mirrorShape(g, 'round', w, h, x, y, 0.045, m, key === 'minimal' ? m.dark : m.metal, 0.012); ledMirror(g, 'round', w, h, x, y, 0.045, m); },
  ledge: (g, w, h, x, y, key, m) => { box(g, w, 0.03, 0.12, x, y, 0.06, m.wood, 0.002); cyl(g, 0.045, 0.045, 0.2, x - w * 0.28, y + 0.03, 0.06, m.dark); cyl(g, 0.06, 0.06, 0.09, x - w * 0.08, y + 0.03, 0.06, m.stone); },
  sun: (g, w, h, x, y, key, m, o) => { const Y = y + h / 2; rays(g, 0.13, w / 2, 24, x, Y, 0.05, m.metal); disc(g, 0.14, 0.04, x, Y, 0.05, m.wood); disc(g, 0.1, 0.01, x, Y, 0.075, m.linenPlain); for (const [a, l] of [[0.9, 0.05], [-0.8, 0.08]]) { const b = box(g, 0.008, l, 0.004, 0, 0, 0, m.dark, 0); b.position.set(x + Math.sin(a) * l / 2, Y + Math.cos(a) * l / 2, 0.084); b.rotation.z = -a; } },
  sunMirror: (g, w, h, x, y, key, m) => { const Y = y + h / 2; rays(g, 0.24, w / 2, 36, x, Y, 0.04, m.metal); disc(g, 0.26, 0.03, x, Y, 0.045, m.metal); disc(g, 0.225, 0.01, x, Y, 0.064, m.mirror); },
  plates: (g, w, h, x, y, key, m, o) => [[0.2, 0.3, 0.16], [0.5, 0.62, 0.2], [0.8, 0.34, 0.17], [0.5, 0.12, 0.12], [0.16, 0.8, 0.11], [0.85, 0.8, 0.12]].forEach(([u, v, r], i) => { const X = x + (u - 0.5) * w, Y = y + v * h; [[1, m.white], [0.82, std(i % 2 ? o.pop : '#2f6d94', 0.25)], [0.62, m.white], [0.3, std(i % 2 ? '#2f6d94' : '#e0a63a', 0.25)]].forEach(([k, mat], j) => disc(g, r * k, 0.016, x + X - x, Y, 0.03 + j * 0.004, mat)); }),
  baskets: (g, w, h, x, y, key, m) => [[0.18, 0.6, 0.18], [0.5, 0.42, 0.24], [0.84, 0.66, 0.16], [0.8, 0.2, 0.12]].forEach(([u, v, r], i) => { const X = x + (u - 0.5) * w, Y = y + v * h; disc(g, r, 0.012, X, Y, 0.025, i % 2 ? m.wood : m.rattan); for (let k = 1; k < 7; k++) ring(g, r * k / 6.2, 0.006, X, Y, 0.035, k % 3 ? m.rattan : m.pop); }),
  macrame: (g, w, h, x, y, key, m) => { // кисти из верёвки на палке
    const rod = cyl(g, 0.013, 0.013, w, 0, 0, 0, m.wood, 12); rod.rotation.z = Math.PI / 2; rod.position.set(x, y + h - 0.02, 0.05);
    const n = 44; for (let i = 0; i < n; i++) { const u = (i + 0.5) / n * 2 - 1, len = h * (0.5 + 0.42 * (1 - Math.abs(u))) + 0.012 * Math.sin(i * 5); cyl(g, 0.0075, 0.0075, len, x + u * w * 0.44, y + h - 0.03 - len, 0.05, m.cord, 7); }
    for (let r = 0; r < 4; r++) for (let i = 0; i < 9 - r; i++) { const k = new THREE.Mesh(new THREE.OctahedronGeometry(0.026), m.cord); k.position.set(x + (i - (8 - r) / 2) * w * 0.095, y + h - 0.12 - r * 0.085, 0.062); k.castShadow = true; g.add(k); }
  },
  led: (g, w, h, x, y, key, m) => { for (const [a, b, l] of [[-0.12, 0.8, 0.76], [0.1, 0.5, 0.8], [-0.02, 0.2, 0.5]]) { box(g, w * l, 0.022, 0.025, x + a * w, y + b * h, 0.02, m.metal, 0); box(g, w * l - 0.02, 0.012, 0.012, x + a * w, y + b * h + 0.005, 0.034, m.glow, 0).castShadow = false; } },
  carpet: (g, w, h, x, y, key, m, o) => { const p = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.012), std('#fff', 1, 0, { map: picture(w, h, (c, W, L, rnd) => { medallion(c, W, L, rnd, o.rug, o.pop, '#efe0c0'); speckle(c, W, L, rnd); }) })); p.position.set(x, y + h / 2, 0.035); p.castShadow = true; g.add(p); const n = 60; for (const s of [-1, 1]) for (let i = 0; i < n / 2; i++) box(g, 0.05, 0.006, 0.004, x + s * (w / 2 + 0.02), y + (i + 0.5) * h / (n / 2), 0.034, m.linenPlain, 0); },
  copper: (g, w, h, x, y, key, m) => [[0.2, 0.55, 0.17], [0.55, 0.45, 0.22], [0.88, 0.62, 0.13]].forEach(([u, v, r]) => { const X = x + (u - 0.5) * w, Y = y + v * h; disc(g, r, 0.018, X, Y, 0.03, m.metal); ring(g, r * 0.94, 0.008, X, Y, 0.042, m.metal); ring(g, r * 0.6, 0.005, X, Y, 0.042, m.metal); disc(g, r * 0.25, 0.012, X, Y, 0.042, m.metal); }),
};
/** items: [{a, b, top}] что занимает стену: отрезок и высота; anchor: над чем хорошо повесить картину. */
export function wallDecor(g, len, H, key, m, o, { busy, anchor, panel, arch, margin, second }) {
  let [w0, h0, kind] = PIECES[key][second ? 1 : 0];
  if (kind === 'three' && panel && w0 * 0.8 > panel - margin) [w0, h0, kind] = [0.6, 0.8, 'one']; // три крошечные рамки в узкой арке теряются: вешаем одну покрупнее
  for (const k of [1, 0.8, 0.62]) {
    const w = w0 * k, h = h0 * k;
    if (panel && w > panel - margin) continue; // картина помещается в раму из молдингов
    let best = null;
    const n = panel ? Math.round(len / panel) : 0, tries = panel ? Array.from({ length: n }, (_, i) => -len / 2 + (i + 0.5) * len / n) : Array.from({ length: 81 }, (_, i) => (i / 80 - 0.5) * (len - w - 0.2));
    for (const x of tries) {
      if (Math.abs(x) + w / 2 > len / 2 - 0.08) continue; // рядом с высокими шкафами держим 30 см: сбоку они закрыли бы край картины
      const base = Math.max(0, ...busy.filter(q => { const gap = q.top > 1.9 && q.top < 9 ? 0.3 : 0.06; return q.b > x - w / 2 - gap && q.a < x + w / 2 + gap; }).map(q => q.top)), y = Math.max(base + 0.2, 1.55 - h / 2);
      const top = arch ? Math.min(2.3, H - 0.3) - arch / 2 + Math.sqrt(Math.max(0, arch * arch - w * w)) / 2 - 0.1 : H - 0.16; // углы картины не заходят на дугу арки
      if (y + h > top) continue;
      const near = Math.min(1, len / 2 - Math.abs(x) - w / 2, ...busy.filter(q => q.top > 1.5).map(q => Math.max(q.a - x - w / 2, x - w / 2 - q.b)));
      const score = near + (anchor === undefined ? 0 : 2 * Math.exp(-Math.abs(x - anchor) * 5)) - y * 0.3;
      if (!best || score > best.score + 1e-6) best = { x, y, score };
    }
    if (best) { DRAW[kind](g, w, h, best.x, best.y, key, m, o, second ? 1 : 0); return true; }
  }
  return false;
}
/** Балки, розетка и рельсы на потолке. */
export function ceilingDecor(scene, key, W, L, H, m) {
  const along = W > L;
  if (key === 'mediterranean' || key === 'loft' || key === 'provence') {
    const mat = key === 'loft' ? m.dark : m.wood, n = Math.max(3, Math.round((along ? W : L) / 1.1)), t = key === 'loft' ? 0.09 : 0.13;
    for (let i = 0; i < n; i++) { const p = (i + 0.5) * (along ? W : L) / n; box(scene, along ? t : W, t * 1.1, along ? L : t, along ? p : W / 2, H - t * 1.1, along ? L / 2 : p, mat, 0.004); }
  }
  if (key === 'classic' || key === 'artdeco' || key === 'oriental') for (const [r, t] of [[0.42, 0.018], [0.34, 0.01], [0.16, 0.014]]) ring(scene, r, t, W / 2, H - 0.005, L / 2, key === 'classic' ? m.trim : m.metal, true);
}

// ---------- ванная ----------
export function mirrorShape(g, kind, w, h, x, y, z, m, frame, t = 0.022) {
  const round = kind === 'round', a = round ? Math.min(w, h) / 2 : w / 2, b = round ? a : h / 2, Y = y + h / 2;
  const line = (Kind, k) => {
    const s = new Kind(), A = a - k, B = b - k;
    if (round || kind === 'oval') { s.absellipse(0, 0, A, B, 0, Math.PI * 2, true); return s; }
    if (kind === 'arch' || kind === 'pointed') {
      const side = B - A * (kind === 'arch' ? 1 : 1.35);
      s.moveTo(-A, -B); s.lineTo(A, -B); s.lineTo(A, side);
      if (kind === 'arch') s.absarc(0, side, A, 0, Math.PI, false); else { s.bezierCurveTo(A, side + A * 0.7, A * 0.35, side + A, 0, B); s.bezierCurveTo(-A * 0.35, side + A, -A, side + A * 0.7, -A, side); }
      s.lineTo(-A, -B); return s;
    }
    if (kind === 'deco') { const c = A * 0.35; s.moveTo(-A, -B + c); s.lineTo(-A + c, -B); s.lineTo(A - c, -B); s.lineTo(A, -B + c); s.lineTo(A, B - c); s.lineTo(A - c, B); s.lineTo(-A + c, B); s.lineTo(-A, B - c); s.closePath(); return s; }
    return outline(Kind, A, B, 0.015);
  };
  const rim = line(THREE.Shape, 0); rim.holes.push(line(THREE.Path, t));
  const add = (geo, mat, dz) => { const q = new THREE.Mesh(geo, mat); q.position.set(x, Y, z + dz); q.castShadow = true; g.add(q); };
  add(new THREE.ExtrudeGeometry(rim, { depth: 0.025, bevelEnabled: false, curveSegments: 32 }), frame, -0.01);
  add(new THREE.ShapeGeometry(line(THREE.Shape, t * 0.8), 32), m.mirror, 0.004);
}
function mixer(g, x, y, z, m, key, tall) {
  const old = ['classic', 'provence', 'oriental', 'artdeco', 'mediterranean'].includes(key), h = tall ? 0.27 : 0.17;
  if (!old) { cyl(g, 0.013, 0.016, h, x, y, z, m.metal, 16); if (key === 'minimal' || key === 'hitech' || key === 'loft') box(g, 0.024, 0.016, 0.15, x, y + h - 0.014, z + 0.07, m.metal, 0.003); else { const c = cyl(g, 0.01, 0.01, 0.14, 0, 0, 0, m.metal, 12); c.rotation.x = Math.PI / 2; c.position.set(x, y + h - 0.01, z + 0.07); } cyl(g, 0.02, 0.02, 0.02, x + 0.06, y, z, m.metal, 16); return; }
  const c = new THREE.CatmullRomCurve3([[0, 0], [h * 0.8, 0], [h, 0.05], [h * 0.92, 0.11], [h * 0.72, 0.125]].map(([a, b]) => new THREE.Vector3(x, y + a, z + b)));
  const pipe = new THREE.Mesh(new THREE.TubeGeometry(c, 24, 0.011, 12), m.metal); pipe.castShadow = true; g.add(pipe);
  for (const s of [-1, 1]) { cyl(g, 0.013, 0.018, 0.045, x + s * 0.09, y, z, m.metal, 14); for (const r of [0, Math.PI / 2]) { const b = box(g, 0.055, 0.009, 0.009, x + s * 0.09, y + 0.045, z, m.metal, 0.003); b.rotation.y = r; } }
}
/** Раковина с тумбой: у каждого стиля своя форма. */
export function vanity(g, w, d, m, key, form, mirror, fromBehind, H) {
  const top = 0.82, back = -d / 2, bw = Math.min(0.46, w - 0.12);
  const bowl = (mat, r = 0.19) => { const p = [[0.45, 0], [0.85, 0.05], [1, 0.115], [0.95, 0.12], [0.8, 0.06], [0.3, 0.02], [0.001, 0.018]].map(([a, b]) => new THREE.Vector2(a * r, b)); const q = new THREE.Mesh(new THREE.LatheGeometry(p, 36), mat); mat.side = THREE.DoubleSide; q.position.set(0, top, 0.03); q.castShadow = q.receiveShadow = true; g.add(q); };
  const inset = () => tub(g, bw, 0.075, d - 0.15, 0, top - 0.002, 0.035, 0.018, 0.062, m.white);
  const soap = (x, mat) => { cyl(g, 0.026, 0.026, 0.12, x, top, 0.02, mat, 18); cyl(g, 0.008, 0.008, 0.035, x, top + 0.12, 0.02, m.metal, 8); };
  const slab = (t = 0.03, mat = m.stone) => box(g, w + 0.01, t, d, 0, top - t, 0, mat, 0.004);
  let vessel = false;
  if (form === 'metal') { // труба, каменная полка и дерево
    for (const s of [-1, 1]) for (const z of [-1, 1]) cyl(g, 0.013, 0.013, top - 0.04, s * (w / 2 - 0.03), 0, z * (d / 2 - 0.03), m.dark, 12);
    slab(0.045); box(g, w - 0.02, 0.03, d - 0.03, 0, 0.24, 0, m.wood, 0.004); towels(g, 0, 0.27, 0, w * 0.6, m); box(g, w - 0.04, 0.17, d - 0.05, 0, top - 0.22, 0, m.wood, 0.004);
    bowl(m.vessel || m.white); vessel = true;
  } else if (form === 'cabinet') { // тумба с филёнками на ножках
    for (const s of [-1, 1]) for (const z of [-1, 1]) cyl(g, 0.022, 0.014, 0.12, s * (w / 2 - 0.05), 0, z * (d / 2 - 0.05), m.wood, 14);
    box(g, w - 0.02, top - 0.15, d - 0.03, 0, 0.12, -0.01, m.wood, 0.006);
    for (const s of [-1, 1]) { box(g, w / 2 - 0.035, top - 0.25, 0.016, s * w / 4, 0.17, d / 2 - 0.022, m.front, 0.003); const f = w / 2 - 0.09, H1 = top - 0.33; for (const k of [0, 1]) { box(g, f, 0.014, 0.012, s * w / 4, 0.21 + k * (H1 - 0.014), d / 2 - 0.01, m.wood, 0.004); box(g, 0.014, H1, 0.012, s * w / 4 + (k ? 1 : -1) * (f / 2 - 0.007), 0.21, d / 2 - 0.01, m.wood, 0.004); } const kn = new THREE.Mesh(new THREE.SphereGeometry(0.013, 14, 10), m.metal); kn.position.set(s * 0.035, 0.5, d / 2 + 0.005); g.add(kn); }
    slab(); if (key === 'oriental') { bowl(m.metalMatte); vessel = true; } else inset();
  } else if (form === 'console') { // мраморная плита на латунных ножках
    for (const s of [-1, 1]) for (const z of [-1, 1]) { cyl(g, 0.016, 0.011, top - 0.05, s * (w / 2 - 0.035), 0, z * (d / 2 - 0.035), m.metal, 14); }
    for (const z of [-1, 1]) box(g, w - 0.07, 0.014, 0.014, 0, 0.22, z * (d / 2 - 0.035), m.metal, 0); box(g, w - 0.08, 0.01, d - 0.08, 0, 0.222, 0, m.glass, 0).castShadow = false; towels(g, 0, 0.234, 0, w * 0.55, m);
    box(g, w - 0.01, 0.14, d - 0.02, 0, top - 0.17, 0, m.wood, 0.004); for (let i = 0; i < 13; i++) box(g, 0.012, 0.13, 0.01, (i - 6) * (w - 0.05) / 13, top - 0.165, d / 2 - 0.008, m.metal, 0); slab(0.04); inset();
  } else if (form === 'masonry') { // оштукатуренный блок с нишей
    for (const s of [-1, 1]) box(g, 0.1, top - 0.05, d - 0.02, s * (w / 2 - 0.05), 0, 0, m.plaster, 0.03);
    box(g, w - 0.02, 0.2, d - 0.02, 0, top - 0.25, 0, m.plaster, 0.03); box(g, w - 0.2, 0.03, d - 0.06, 0, 0.3, 0, m.wood, 0.004); towels(g, 0, 0.33, 0, w * 0.5, m); box(g, w - 0.16, top - 0.1, 0.02, 0, 0, back + 0.02, m.plaster, 0);
    slab(0.045, m.wood); bowl(m.vessel || m.white); vessel = true;
  } else if (form === 'fluted') { // рифлёный фасад и чаша
    box(g, w, 0.44, d - 0.03, 0, top - 0.48, -0.01, m.wood, 0.01); const n = Math.round(w / 0.026); for (let i = 0; i < n; i++) cyl(g, 0.0115, 0.0115, 0.42, -w / 2 + (i + 0.5) * w / n, top - 0.47, d / 2 - 0.025, m.wood, 10);
    slab(0.04); bowl(m.vessel || m.white); vessel = true;
  } else if (form === 'block') { // цельный каменный блок
    box(g, w, 0.32, d, 0, top - 0.32, 0, m.stone, 0.003); box(g, w - 0.06, 0.006, 0.012, 0, top - 0.33, d / 2 - 0.05, m.low?.mat || m.glow, 0).castShadow = false; inset();
    box(g, w, 0.02, d, 0, 0.26, 0, m.wood, 0.002); towels(g, 0, 0.28, 0, w * 0.55, m);
  } else { // legs: лёгкая тумба на ножках
    for (const s of [-1, 1]) for (const z of [-1, 1]) cyl(g, 0.018, 0.011, 0.24, s * (w / 2 - 0.05), 0, z * (d / 2 - 0.05), m.wood, 12);
    box(g, w, top - 0.27, d - 0.02, 0, 0.24, -0.01, m.wood, 0.012); for (const y of [0.27, 0.53]) { box(g, w - 0.03, 0.24, 0.014, 0, y, d / 2 - 0.02, key === 'midcentury' ? m.accentPlain : m.front, 0.003); box(g, 0.12, 0.01, 0.018, 0, y + 0.2, d / 2 - 0.006, m.metal, 0.003); }
    slab(); inset();
  }
  // Подвесная тумба светит вниз от своего низа, тумба на ножках из-под дна
  ledUnder(g, w, d, { block: 0.26, fluted: top - 0.48, legs: 0.24, cabinet: 0.12, metal: 0.24, console: 0.22 }[form] || 0.06, m);
  if (key !== 'minimal') soap(-w / 2 + 0.07, m.amber);
  mixer(g, 0, top, back + 0.05, m, key, true);
  if (fromBehind) return [0, 1.95, 0, 1];
  const mh = 0.86, mw = Math.min(w + 0.04, 0.72), y = 1.1, z = back + 0.03;
  if (mirror === 'grid') { mirrorShape(g, 'rect', mw, mh, 0, y, z, m, m.dark); for (const s of [-1, 1]) box(g, 0.012, mh, 0.02, s * mw / 6, y, z, m.dark, 0); for (const k of [1, 2]) box(g, mw, 0.012, 0.02, 0, y + k * mh / 3, z, m.dark, 0); }
  else if (mirror === 'rect') mirrorShape(g, 'rect', mw, mh, 0, y, z, m, m.metal, 0.01);
  else if (mirror === 'rattan') { mirrorShape(g, 'round', mw, mw, 0, y + 0.06, z, m, m.wood, 0.02); for (let i = 1; i < 5; i++) ring(g, mw / 2 + i * 0.022, 0.009, 0, y + 0.06 + mw / 2, z, m.rattan); }
  else if (mirror === 'round') mirrorShape(g, 'round', mw + 0.06, mw + 0.06, 0, y + 0.06, z, m, key === 'loft' ? m.dark : key === 'japandi' || key === 'scandi' ? m.wood : m.metal);
  else mirrorShape(g, mirror, mw, mh + 0.04, 0, y, z, m, key === 'provence' || key === 'mediterranean' ? m.wood : m.metal, key === 'classic' ? 0.045 : 0.026);
  const disk = mirror === 'round' ? mw + 0.06 : mirror === 'rattan' ? mw + 0.18 : 0; // круглые выше от столешницы
  if (mirror === 'round') ledMirror(g, 'round', disk, disk, 0, y + 0.06, z, m);
  else if (mirror === 'rattan') ledMirror(g, 'round', disk, disk, 0, y + 0.06 - 0.09, z, m);
  else ledMirror(g, mirror === 'grid' ? 'rect' : mirror, mw, mirror === 'rect' || mirror === 'grid' ? mh : mh + 0.04, 0, y, z, m);
  if (!m.led) { // свет: два бра или линия над зеркалом; с подсветкой они не нужны
    if (w >= 0.55 && ['classic', 'artdeco', 'oriental', 'provence', 'midcentury', 'boho', 'mediterranean'].includes(key)) for (const s of [-1, 1]) { const x = s * (mw / 2 + 0.1); disc(g, 0.028, 0.02, x, 1.6, back + 0.02, m.metal); cyl(g, 0.032, key === 'classic' || key === 'provence' ? 0.055 : 0.032, key === 'artdeco' ? 0.2 : 0.11, x, 1.6, back + 0.08, m.glow).castShadow = false; }
    else { box(g, mw * 0.8, 0.02, 0.05, 0, y + mh + 0.1, back + 0.05, m.metal, 0.003); box(g, mw * 0.76, 0.01, 0.04, 0, y + mh + 0.09, back + 0.05, m.glow, 0).castShadow = false; }
  }
  return [0, 1.95, 0, 1];
}
function towels(g, x, y, z, w, m) { for (const [i, mat] of [m.pop, m.linen, m.pop].entries()) puff(g, w * (1 - i * 0.04), 0.065, 0.24, x, y + i * 0.055, z, mat, { n: 8, dome: 0.12 }); }

/** Ванна. Отдельно стоящая овальная, на ножках или встроенная с облицовкой. */
export function bathtub(g, w, d, m, key, form, fromBehind, H) {
  const back = -d / 2, y1 = 0.58;
  if (form === 'clad') {
    const rim = outline(THREE.Shape, w / 2, d / 2, 0.03); rim.holes.push(outline(THREE.Path, w / 2 - 0.065, d / 2 - 0.065, 0.12));
    raise(g, rim, 0.04, 0, y1 - 0.04, 0, m.white);
    for (const s of [-1, 1]) { box(g, w - 0.01, y1 - 0.04, 0.03, 0, 0, s * (d / 2 - 0.017), m.clad, 0.002); box(g, 0.03, y1 - 0.04, d - 0.02, s * (w / 2 - 0.017), 0, 0, m.clad, 0.002); }
    box(g, w - 0.14, 0.01, d - 0.14, 0, 0.17, 0, m.white, 0);
    for (const s of [-1, 1]) { box(g, w - 0.12, y1 - 0.2, 0.012, 0, 0.18, s * (d / 2 - 0.07), m.white, 0); box(g, 0.012, y1 - 0.2, d - 0.12, s * (w / 2 - 0.07), 0.18, 0, m.white, 0); }
  } else {
    const feet = form === 'feet', y0 = feet ? 0.12 : 0, p = [[0.001, y0], [0.72, y0], [0.86, y0 + 0.08], [0.95, y0 + 0.3], [1, y1], [0.97, y1 + 0.008], [0.92, y1], [0.86, y0 + 0.3], [0.7, y0 + 0.12], [0.001, y0 + 0.09]].map(q => new THREE.Vector2(...q));
    // снаружи цвет стиля, внутри всегда светлая эмаль
    for (const [pts, mat] of [[p.slice(0, 5), m.tubOut], [p.slice(4), m.white]]) { const q = new THREE.Mesh(new THREE.LatheGeometry(pts, 56), mat); mat.side = THREE.DoubleSide; q.scale.set(w / 2, 1, d / 2); q.castShadow = q.receiveShadow = true; g.add(q); }
    if (feet) for (const s of [-1, 1]) for (const z of [-1, 1]) { vase(g, 'classic', 0.035, 0.15, s * w * 0.29, 0, z * d * 0.26, m.metal); }
  }
  if (form === 'clad') ledUnder(g, w + 0.02, d + 0.02, 0.03, m); else if (m.low) { // овальная: светящийся контур у пола
    const halo = ring(g, 1, 0.016, 0, 0.016, 0, m.low.mat, true); halo.scale.set(w * 0.38, d * 0.4, 1); halo.castShadow = false;
    ledUnder({ add: q => { if (q.isLight) g.add(q); } }, w * 0.78, d * 0.86, 0.05, m, 'flrbx');
    haloAround(g, true, w * 0.76, d * 0.8, 0.45, m.low, 0, 0.026, 0, true);
  }
  const inner = form === 'clad' ? 0 : 1, water = cyl(g, 0.5, 0.5, 0.004, 0, 0.42, 0, m.water, 48); water.scale.set(inner ? w * 0.88 : w * 0.88, 1, inner ? d * 0.86 : d * 0.82);
  // смеситель и душ на стене у изголовья; если стена срезана камерой, их не видно
  const x = w / 2 - 0.42;
  if (!fromBehind) {
    for (const s of [-1, 1]) disc(g, 0.026, 0.02, x + s * 0.07, 0.83, back + 0.012, m.metal); box(g, 0.2, 0.035, 0.04, x, 0.815, back + 0.045, m.metal, 0.012); const sp = cyl(g, 0.012, 0.012, 0.14, 0, 0, 0, m.metal, 12); sp.rotation.x = Math.PI / 2; sp.position.set(x, 0.81, back + 0.11);
    showerSet(g, x, back, m, key, 0.86, H);
    if (form === 'clad') { box(g, 0.008, 1.42, d * 0.94, w / 2 - 0.86, y1, 0, m.glass, 0).castShadow = false; box(g, 0.014, 1.42, 0.014, w / 2 - 0.86, y1, back + 0.02, m.metal, 0); if (key === 'loft' || key === 'midcentury') { for (const k of [0, 1, 2, 3]) box(g, 0.014, 0.014, d * 0.94, w / 2 - 0.86, y1 + k * 0.47, 0, m.dark, 0); for (const z of [-0.3, 0, 0.3]) box(g, 0.014, 1.42, 0.014, w / 2 - 0.86, y1, z * d * 1.5, m.dark, 0); } }
  }
  // полка поперёк ванны и полотенце на борту
  const X = -w * 0.2; box(g, 0.17, 0.018, d + 0.04, X, y1 + 0.008, 0, m.woodPlain, 0.004); cyl(g, 0.03, 0.03, 0.07, X, y1 + 0.026, 0.12, m.amber, 18); cyl(g, 0.026, 0.026, 0.05, X, y1 + 0.026, 0.03, m.linenPlain, 18); puff(g, 0.12, 0.05, 0.16, X, y1 + 0.026, -0.13, m.pop, { n: 6 });
}
/** Душевая стойка: круглая лейка, квадратная или «телефон». */
function showerSet(g, x, back, m, key, from, H) {
  const top = Math.min(2.12, H - 0.25), old = ['classic', 'provence', 'oriental', 'mediterranean'].includes(key), sq = ['minimal', 'hitech', 'loft'].includes(key);
  if (sq) box(g, 0.02, top - from, 0.02, x, from, back + 0.05, m.metal, 0.003); else cyl(g, 0.01, 0.01, top - from, x, from, back + 0.05, m.metal, 12);
  const arm = box(g, 0.018, 0.018, 0.3, x, top - 0.018, back + 0.19, m.metal, old ? 0.008 : 0.002); arm.castShadow = true;
  if (sq) box(g, 0.24, 0.014, 0.24, x, top - 0.04, back + 0.33, m.metal, 0.002); else cyl(g, old ? 0.05 : 0.115, 0.115, old ? 0.05 : 0.014, x, top - (old ? 0.07 : 0.04), back + 0.33, m.metal, 32);
  const hand = cyl(g, 0.012, 0.014, 0.17, x + 0.06, 1.42, back + 0.08, m.metal, 12); hand.rotation.x = -0.25; const hd = cyl(g, 0.036, 0.03, 0.025, x + 0.06, 1.58, back + 0.1, m.metal, 22); hd.rotation.x = 0.9;
  const hose = new THREE.CatmullRomCurve3([[0.06, 1.42, 0.08], [0.11, 1.1, 0.07], [0.08, from + 0.03, 0.06], [0.02, from, 0.06]].map(p => new THREE.Vector3(x + p[0], p[1], back + p[2]))); g.add(new THREE.Mesh(new THREE.TubeGeometry(hose, 26, 0.0065, 8), m.metal));
}
export function showerBox(g, w, d, m, key, form, fromBehind, H) {
  const h = Math.min(2, H - 0.3), fx = w / 2 - 0.012, fz = d / 2 - 0.012, bar = m.metal;
  box(g, w, 0.045, d, 0, 0, 0, m.stone, 0.004); box(g, 0.12, 0.004, 0.12, 0, 0.045, 0, m.metal, 0);
  showerSet(g, 0, -d / 2, m, key, 1.0, H); box(g, 0.26, 0.04, 0.05, 0, 0.98, -d / 2 + 0.05, m.metal, 0.01);
  box(g, 0.26, 0.012, 0.1, -w / 2 + 0.16, 1.15, -d / 2 + 0.05, m.metal, 0.003); cyl(g, 0.025, 0.025, 0.15, -w / 2 + 0.11, 1.162, -d / 2 + 0.05, m.amber, 16); cyl(g, 0.025, 0.025, 0.11, -w / 2 + 0.18, 1.162, -d / 2 + 0.05, m.linenPlain, 16);
  if (form === 'curtain') { // штора на кольце
    for (const [x0, z0, x1, z1] of [[-w / 2, fz, fx, fz], [fx, -d / 2, fx, fz]]) { const len = Math.hypot(x1 - x0, z1 - z0), r = cyl(g, 0.01, 0.01, len, 0, 0, 0, bar, 10); r.rotation.set(z0 === z1 ? 0 : Math.PI / 2, 0, z0 === z1 ? Math.PI / 2 : 0); r.position.set((x0 + x1) / 2, h + 0.05, (z0 + z1) / 2); }
    const cw = d * 0.55, geo = new THREE.PlaneGeometry(cw, h - 0.05, 50, 1), p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) / cw * Math.PI * 12) * 0.025); geo.computeVertexNormals();
    const c = new THREE.Mesh(geo, m.curtain); c.rotation.y = Math.PI / 2; c.position.set(fx, h / 2 + 0.07, -d / 2 + cw / 2 + 0.02); c.castShadow = true; g.add(c); return;
  }
  box(g, w - 0.02, h, 0.008, 0, 0.045, fz, m.glass, 0).castShadow = false; box(g, 0.008, h, d - 0.02, fx, 0.045, 0, m.glass, 0).castShadow = false;
  const t = form === 'clear' ? 0.008 : 0.02;
  for (const at of [[w, t, t, 0, 0.045 + h, fz], [t, t, d, fx, 0.045 + h, 0], [t, h, t, fx, 0.045, fz]]) box(g, ...at, bar, 0).castShadow = false;
  if (form === 'grid') { for (const k of [0.25, 0.5, 0.75]) { box(g, w, 0.014, 0.014, 0, h * k, fz, bar, 0); box(g, 0.014, 0.014, d, fx, h * k, 0, bar, 0); } for (const s of [-1, 1]) { box(g, 0.014, h, 0.014, s * w / 6, 0.045, fz, bar, 0); box(g, 0.014, h, 0.014, fx, 0.045, s * d / 6, bar, 0); } }
  const handle = cyl(g, 0.009, 0.009, 0.35, fx + 0.03, 0.9, d / 2 - 0.12, bar, 10); handle.castShadow = false;
}
/** Полотенца на стене. Возвращает true, если нашлось место. */
export function towelRail(g, len, key, m, busy) {
  const w = 0.52;
  let best = null;
  for (let i = 0; i <= 60; i++) {
    const x = (i / 60 - 0.5) * (len - w - 0.16);
    if (busy.some(q => q.top > 0.72 && q.b > x - w / 2 - 0.04 && q.a < x + w / 2 + 0.04)) continue;
    const gap = Math.min(len / 2 - Math.abs(x), ...busy.map(q => Math.max(q.a - x, x - q.b)));
    if (!best || gap > best.gap) best = { x, gap };
  }
  if (!best) return false;
  const { x } = best, y = 1.32;
  if (key === 'japandi' || key === 'scandi' || key === 'boho') { box(g, w, 0.09, 0.018, x, y, 0.02, m.woodPlain, 0.006); for (const s of [-0.18, 0, 0.18]) { const p = cyl(g, 0.011, 0.011, 0.06, 0, 0, 0, m.woodPlain, 12); p.rotation.x = Math.PI / 2; p.position.set(x + s, y + 0.04, 0.055); } } else { const r = cyl(g, 0.009, 0.009, w, 0, 0, 0, m.metal, 12); r.rotation.z = Math.PI / 2; r.position.set(x, y + 0.045, 0.045); for (const s of [-1, 1]) box(g, 0.014, 0.03, 0.07, x + s * (w / 2 - 0.02), y + 0.025, 0.035, m.metal, 0.003); }
  for (const [dx, tw, h, mat] of [[-0.11, 0.24, 0.62, m.pop], [0.14, 0.2, 0.46, m.linen]]) { // край висит свободно: ткань чуть волнится книзу
    const cloth = puff(g, tw, h, 0.045, x + dx, y + 0.058 - h, 0.045, mat, { n: 12, dome: 0 }), p = cloth.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) { const low = 0.5 - p.getY(i) / h; p.setZ(i, p.getZ(i) * (1 - 0.3 * low) + 0.008 * low * Math.sin(p.getX(i) / tw * 9 + dx * 40)); p.setX(i, p.getX(i) * (1 - 0.05 * low)); }
    cloth.geometry.computeVertexNormals();
  }
  return true;
}
export function bathMat(g, w, d, key, m, o) {
  const round = ['boho', 'japandi', 'scandi', 'minimal'].includes(key);
  if (round) { const c = cyl(g, 0.34, 0.34, 0.016, 0, 0.001, d / 2 + 0.38, m.rug, 44); c.castShadow = false; return; }
  const q = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.016, 0.52), rugMaterial(key, o, 0.85, 0.52) || m.rug); q.position.set(0, 0.009, d / 2 + 0.34); q.receiveShadow = true; g.add(q);
}

/** Материалы, которых нет среди основных. */
export const extraMaterials = (key, o, style, base) => ({
  linenPlain: std('#efe9dc', 0.85), stem: std('#6b6248', 0.9), rattan: std('#c39a62', 0.85), cord: std('#ece0c8', 1), plaster: std(o.wall, 0.92),
  crystal: std('#f4f8fa', 0.05, 0.1, { transparent: true, opacity: 0.55 }), amber: std(['hitech', 'minimal', 'loft'].includes(key) ? '#1d1f21' : ['classic', 'provence'].includes(key) ? '#f1ede4' : '#7a4316', 0.2),
  metalMatte: std(o.metal || style.metal, 0.42, 0.7), woodPlain: std(o.wood, 0.55), accentPlain: std(o.accent, 0.5),
  tubOut: std(o.tubOut || o.ceramic || '#f7f7f4', 0.18), vessel: o.vessel ? std(o.vessel, 0.55) : null,
});
