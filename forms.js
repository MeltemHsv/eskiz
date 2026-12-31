// Формы мебели, которых нет в библиотеке моделей. Каждая вписана в размер предмета на плане: w × d.
import * as THREE from 'three';
import { box, cyl, outline, puff, put, raise } from './scene.js';
import { isPlain, roundSeat } from './soft.js';
import { ledBoard, ledUnder, tableDecor, vase } from './decor.js';

const each = fn => { for (const s of [-1, 1]) fn(s); };
const corners = (w, d, fn) => each(sx => each(sz => fn(sx * w / 2, sz * d / 2)));
const cushion = (g, x, y, z, mat, tilt = -0.32, s = 0.42) => { puff(g, s, 0.17, s, x, y + s / 2 - 0.085, z, mat, { n: 3.2, dome: 0.45 }).rotation.x = Math.PI / 2 + tilt; };
const bar = (g, r, len, x, y, z, mat, axis = 'x') => { const c = cyl(g, r, r, len, 0, 0, 0, mat, 16); c.position.set(x, y, z); c.rotation[axis === 'x' ? 'z' : 'x'] = Math.PI / 2; return c; };
const pins = (g, w, d, h, mat, r = 0.018, inset = 0.1) => corners(w - inset * 2, d - inset * 2, (x, z) => cyl(g, r, r * 0.65, h, x, 0, z, mat, 14));
const ribs = (g, w, h, x, y, z, mat, step = 0.035) => { const n = Math.max(3, Math.round(w / step)); for (let i = 0; i < n; i++) cyl(g, step * 0.45, step * 0.45, h, x - w / 2 + (i + 0.5) * w / n, y, z, mat, 10); };
const frame = (g, w, h, x, y, z, mat, t = 0.05) => { each(s => box(g, t, h, 0.014, x + s * (w - t) / 2, y, z, mat, 0.003)); for (const k of [0, 1]) box(g, w - t * 2, t, 0.014, x, y + k * (h - t), z, mat, 0.003); };
/** Круглая барабанная опора в рёбрах. */
const drum = (g, r, h, y, mat, sx = 1, x0 = 0) => { const q = cyl(g, r * 0.93, r * 0.93, h, x0, y, 0, mat, 40); q.scale.x = sx; const n = Math.round(r * 90); for (let i = 0; i < n; i++) { const a = i * 2 * Math.PI / n; cyl(g, 0.016, 0.016, h, x0 + Math.cos(a) * r * 0.94 * sx, y, Math.sin(a) * r * 0.94, mat, 8); } };
/** Сетка из ротанга в рамке. */
const weave = (g, w, h, x, y, z, m) => { const n = Math.round(w / 0.045), k = Math.round(h / 0.045); for (let i = 1; i < n; i++) box(g, 0.012, h, 0.006, x - w / 2 + i * w / n, y, z, m.rattan, 0); for (let i = 1; i < k; i++) box(g, w, 0.012, 0.006, x, y + i * h / k, z + 0.004, m.rattan, 0); };
/** Спинка, которая огибает сиденье. front: сколько не доходит до переднего края. */
function wrap(g, w, d, r, t, front, h, y, mat) {
  const s = new THREE.Shape(), W = w / 2 - 0.03, D = d / 2 - 0.03, F = Math.min(-D + front, D - r - 0.02), q = r - t; // прямой край не заходит за скругление, иначе контур складывается
  s.moveTo(-W, F); s.lineTo(-W, D - r); s.absarc(-W + r, D - r, r, Math.PI, Math.PI / 2, true);
  s.lineTo(W - r, D); s.absarc(W - r, D - r, r, Math.PI / 2, 0, true); s.lineTo(W, F);
  s.absarc(W - t / 2, F, t / 2, 0, -Math.PI, true); s.lineTo(W - t, D - r); s.absarc(W - r, D - r, q, 0, Math.PI / 2);
  s.lineTo(-W + r, D - t); s.absarc(-W + r, D - r, q, Math.PI / 2, Math.PI); s.lineTo(-W + t, F); s.absarc(-W + t / 2, F, t / 2, 0, -Math.PI, true);
  // Точки в местах стыка почти совпадают, и скос давал там острые шипы
  const line = s.getPoints(12).filter((p, i, a) => i === 0 || p.distanceTo(a[i - 1]) > 1e-3); if (line[0].distanceTo(line.at(-1)) < 1e-3) line.pop();
  raise(g, new THREE.Shape(line), h, 0, y, 0, mat, 0.03);
}
const blob = (g, w, d, r, h, x, y, z, mat) => mat.userData.cloth && !isPlain() ? put(g, roundSeat(w, h, d, Math.min(r, w / 2 - 0.01, d / 2 - 0.01), { crown: Math.min(0.014, h * 0.2) }), x, y + h / 2, z, mat, [w, h, d]) : raise(g, outline(THREE.Shape, w / 2 - 0.03, d / 2 - 0.03, Math.min(r, w / 2 - 0.04, d / 2 - 0.04)), h, x, y, z, mat, 0.03);
const seats = (g, w, d, n, x0, y, z, mat, h = 0.2) => { const c = w / n; for (let i = 0; i < n; i++) puff(g, c - 0.004, h, d, x0 - w / 2 + (i + 0.5) * c, y, z, mat, { n: 8 }); };
const backs = (g, w, n, x0, y, z, mat, h = 0.42, tilt = 0.16) => { const c = w / n; for (let i = 0; i < n; i++) puff(g, c - 0.01, 0.2, h, x0 - w / 2 + (i + 0.5) * c, y, z, mat, { n: 5, dome: 0.25 }).rotation.x = Math.PI / 2 - tilt; };
const many = w => (w > 1.9 ? 3 : 2);
/** Скрещенные металлические ножки. */
const crossed = (g, w, d, h, m) => each(s => { for (const k of [-1, 1]) { const len = Math.hypot(h, d - 0.12), b = box(g, 0.04, len, 0.025, 0, 0, 0, m.dark, 0); b.position.set(s * (w / 2 - 0.2) + k * 0.013, h / 2, 0); b.rotation.x = k * Math.atan2(d - 0.12, h); } });

export const drawn = {
  sofa: {
    low(g, w, d, m) {
      box(g, w - 0.12, 0.05, d - 0.12, 0, 0, 0, m.dark, 0);
      const n = many(w), c = w / n;
      for (let i = 0; i < n; i++) { const x = -w / 2 + (i + 0.5) * c; puff(g, c - 0.006, 0.37, d, x, 0.05, 0, m.fabric, { n: 11, dome: 0.03 }); if (i) puff(g, c - 0.02, 0.36, 0.3, x, 0.37, -d / 2 + 0.16, m.fabric, { n: 7, dome: 0.05 }); }
      puff(g, c - 0.02, 0.36, 0.3, -w / 2 + c / 2, 0.37, -d / 2 + 0.16, m.fabric, { n: 7, dome: 0.05 });
      puff(g, 0.27, 0.24, d - 0.32, w / 2 - 0.14, 0.37, 0.14, m.fabric, { n: 7, dome: 0.05 });
      cushion(g, -w / 2 + 0.4, 0.4, 0, m.pop, -0.45, 0.5); cushion(g, -w / 2 + 0.78, 0.4, 0.05, m.linen, -0.5, 0.4);
    },
    bench(g, w, d, m) {
      pins(g, w, d, 0.24, m.wood, 0.024, 0.06);
      box(g, w, 0.06, d - 0.04, 0, 0.22, 0, m.wood, 0.012);
      each(s => { for (const z of [-1, 1]) box(g, 0.045, 0.34, 0.05, s * (w / 2 - 0.03), 0.26, z * (d / 2 - 0.09), m.wood, 0.012); box(g, 0.075, 0.03, d - 0.08, s * (w / 2 - 0.04), 0.59, 0, m.wood, 0.012); });
      const k = Math.round(w / 0.13); for (let i = 0; i <= k; i++) box(g, 0.022, 0.42, 0.022, -w / 2 + 0.06 + i * (w - 0.12) / k, 0.28, -d / 2 + 0.05, m.wood, 0.006);
      box(g, w, 0.05, 0.045, 0, 0.7, -d / 2 + 0.05, m.wood, 0.014);
      const n = many(w); seats(g, w - 0.17, d - 0.16, n, 0, 0.28, 0.04, m.fabric, 0.17); backs(g, w - 0.18, n, 0, 0.53, -d / 2 + 0.2, m.fabric, 0.4, 0.2);
      cushion(g, w / 2 - 0.36, 0.44, 0.03, m.pattern || m.pop);
    },
    tuxedo(g, w, d, m) {
      pins(g, w, d, 0.16, m.metal, 0.014, 0.07);
      box(g, w, 0.16, d, 0, 0.16, 0, m.fabric, 0.03);
      box(g, w, 0.48, 0.17, 0, 0.3, -d / 2 + 0.085, m.fabric, 0.035); each(s => box(g, 0.14, 0.48, d, s * (w / 2 - 0.07), 0.3, 0, m.fabric, 0.035));
      box(g, w + 0.004, 0.012, d + 0.004, 0, 0.165, 0, m.metal, 0);
      puff(g, w - 0.29, 0.16, d - 0.19, 0, 0.3, 0.08, m.fabric, { n: 11, dome: 0.03 });
      const c = Math.round((w - 0.3) / 0.19), step = (w - 0.3) / c; // стёжка: подушечки ромбом
      for (let r = 0; r < 2; r++) for (let i = 0; i < c; i++) puff(g, step, 0.09, 0.17, -(w - 0.3) / 2 + (i + 0.5) * step, 0.5 + r * 0.165, -d / 2 + 0.19, m.fabric, { n: 3, dome: 0.3 }).rotation.x = Math.PI / 2;
      each(s => bar(g, 0.075, 0.44, s * (w / 2 - 0.24), 0.54, 0.14, m.pop, 'z'));
    },
    curved(g, w, d, m) {
      const r = Math.min(d * 0.62, w / 2 - 0.05);
      blob(g, w - 0.16, d - 0.16, r, 0.07, 0, 0, 0, m.wood); blob(g, w, d, r * 0.9, 0.34, 0, 0.07, 0, m.fabric);
      wrap(g, w, d, r, 0.24, 0.3, 0.38, 0.38, m.fabric);
      cushion(g, -w / 2 + 0.55, 0.4, 0.02, m.pop, -0.4, 0.4); cushion(g, w / 2 - 0.55, 0.4, 0.02, m.linen, -0.4, 0.4); puff(g, 0.24, 0.24, 0.24, w / 2 - 0.86, 0.41, 0.12, m.pop, { n: 2.2, dome: 0 });
    },
    chaise(g, w, d, m) {
      pins(g, w, d, 0.13, m.metal, 0.013, 0.08);
      box(g, w, 0.1, d, 0, 0.13, 0, m.wood, 0.02); const bw = w * 0.62, x0 = -w / 2 + 0.2 + bw / 2;
      seats(g, w - 0.03, d - 0.02, 2, 0, 0.22, 0, m.fabric, 0.22);
      puff(g, 0.2, 0.36, d - 0.04, -w / 2 + 0.11, 0.36, 0, m.fabric, { n: 7, dome: 0.05 }); puff(g, bw + 0.02, 0.44, 0.22, x0, 0.38, -d / 2 + 0.12, m.fabric, { n: 7, dome: 0.05 });
      cushion(g, x0 - bw / 4, 0.42, -0.02, m.linen, -0.35, 0.44); cushion(g, x0 + bw / 5, 0.42, 0, m.pop, -0.4, 0.4); bar(g, 0.09, d * 0.6, w / 2 - 0.16, 0.52, 0, m.pop, 'z');
    },
    roll(g, w, d, m) {
      box(g, w - 0.04, 0.3, d - 0.05, 0, 0.02, 0, m.fabric, 0.02); const k = many(w); // юбка из широких полотен со складкой между ними
      for (let i = 0; i < k; i++) box(g, (w - 0.04) / k - 0.007, 0.25, 0.018, -w / 2 + 0.02 + (i + 0.5) * (w - 0.04) / k, 0.012, d / 2 - 0.022, m.fabric, 0.008);
      box(g, w - 0.24, 0.5, 0.18, 0, 0.3, -d / 2 + 0.12, m.fabric, 0.08); bar(g, 0.085, w - 0.3, 0, 0.8, -d / 2 + 0.1, m.fabric);
      each(s => { box(g, 0.15, 0.32, d - 0.08, s * (w / 2 - 0.11), 0.26, 0.01, m.fabric, 0.05); bar(g, 0.105, d - 0.1, s * (w / 2 - 0.105), 0.58, 0.01, m.fabric, 'z'); });
      const n = many(w); seats(g, w - 0.42, d - 0.24, n, 0, 0.31, 0.1, m.fabric, 0.2); backs(g, w - 0.42, n, 0, 0.6, -d / 2 + 0.3, m.fabric, 0.44);
      each(s => cushion(g, s * (w / 2 - 0.46), 0.48, 0.06, m.pattern || m.pop)); cushion(g, 0.1, 0.48, 0.05, m.pop, -0.4, 0.34);
    },
    cane(g, w, d, m) {
      pins(g, w, d, 0.3, m.rattan, 0.026, 0.05); for (const z of [-1, 1]) bar(g, 0.022, w - 0.06, 0, 0.29, z * (d / 2 - 0.05), m.rattan);
      box(g, w - 0.1, 0.03, d - 0.1, 0, 0.28, 0, m.wood, 0.005);
      each(s => { const x = s * (w / 2 - 0.035); for (const z of [-1, 1]) cyl(g, 0.02, 0.02, 0.36, x, 0.28, z * (d / 2 - 0.06), m.rattan, 12); bar(g, 0.024, d - 0.08, x, 0.64, 0, m.rattan, 'z'); for (let i = 1; i < 8; i++) cyl(g, 0.007, 0.007, 0.34, x, 0.3, -d / 2 + 0.06 + i * (d - 0.12) / 8, m.rattan, 8); });
      bar(g, 0.026, w - 0.06, 0, 0.78, -d / 2 + 0.05, m.rattan); each(s => cyl(g, 0.02, 0.02, 0.5, s * (w / 2 - 0.035), 0.28, -d / 2 + 0.05, m.rattan, 12)); weave(g, w - 0.1, 0.46, 0, 0.31, -d / 2 + 0.05, m);
      const n = many(w); seats(g, w - 0.14, d - 0.14, n, 0, 0.31, 0.04, m.fabric, 0.18); backs(g, w - 0.16, n, 0, 0.58, -d / 2 + 0.21, m.fabric, 0.4, 0.2);
      each(s => cushion(g, s * (w / 2 - 0.4), 0.46, 0.06, s > 0 ? m.pop : m.pattern || m.linen));
    },
    divan(g, w, d, m) {
      box(g, w, 0.2, d, 0, 0, 0, m.wood, 0.02); for (const y of [0.03, 0.15]) box(g, w + 0.004, 0.014, d + 0.004, 0, y, 0, m.metal, 0);
      puff(g, w, 0.24, d, 0, 0.19, 0, m.fabric, { n: 12, dome: 0.02 });
      const n = Math.max(3, Math.round(w / 0.5)), c = w / n; for (let i = 0; i < n; i++) puff(g, c - 0.01, 0.2, 0.46, -w / 2 + (i + 0.5) * c, 0.53, -d / 2 + 0.14, i % 2 ? m.pop : m.rugPlain, { n: 6, dome: 0.18 }).rotation.x = Math.PI / 2 - 0.14;
      each(s => { bar(g, 0.12, d * 0.72, s * (w / 2 - 0.14), 0.54, 0.05, m.pop, 'z'); for (const z of [-1, 1]) { const q = bar(g, 0.045, 0.02, s * (w / 2 - 0.14), 0.54, 0.05 + z * d * 0.365, m.metal, 'z'); q.castShadow = false; } });
      cushion(g, -w / 5, 0.42, 0.02, m.pattern || m.linen, -0.35, 0.4); cushion(g, w / 6, 0.42, 0.02, m.pattern || m.linen, -0.35, 0.36);
    },
  },
  armchair: {
    barrel(g, w, d, m) { const r = Math.min(w, d) * 0.46; blob(g, w * 0.8, d * 0.8, r, 0.09, 0, 0, 0, m.wood); blob(g, w, d, r, 0.32, 0, 0.08, 0, m.pop); wrap(g, w, d, r, 0.14, 0.26, 0.38, 0.36, m.pop); },
    sling(g, w, d, m) {
      each(s => { const x = s * (w / 2 - 0.03); for (const z of [-1, 1]) box(g, 0.025, 0.58, 0.025, x, 0, z * (d / 2 - 0.05), m.dark, 0.003); for (const y of [0.012, 0.56]) box(g, 0.025, 0.025, d - 0.08, x, y, 0, m.dark, 0.003); box(g, 0.05, 0.02, d - 0.14, x, 0.585, 0, m.wood, 0.006); });
      for (const [y, z] of [[0.3, d / 2 - 0.08], [0.24, -d / 2 + 0.16]]) box(g, w - 0.06, 0.022, 0.022, 0, y, z, m.dark, 0.003);
      const seat = puff(g, w - 0.12, 0.11, d - 0.16, 0, 0.27, 0.02, m.pop, { n: 9, dome: 0.06 }); seat.rotation.x = 0.08;
      puff(g, w - 0.12, 0.11, 0.6, 0, 0.55, -d / 2 + 0.12, m.pop, { n: 9, dome: 0.06 }).rotation.x = Math.PI / 2 - 0.24;
    },
    cane(g, w, d, m) {
      pins(g, w, d, 0.32, m.rattan, 0.022, 0.07); blob(g, w - 0.06, d - 0.06, 0.2, 0.07, 0, 0.27, 0, m.rattan); const r = w / 2 - 0.04;
      for (let i = 0; i <= 18; i++) { const a = Math.PI * i / 18, up = 0.3 + 0.26 * Math.sin(a); cyl(g, 0.009, 0.009, up, Math.cos(a) * r, 0.32, 0.04 - Math.sin(a) * (d / 2 - 0.1), m.rattan, 8); }
      const rim = new THREE.CatmullRomCurve3(Array.from({ length: 19 }, (_, i) => { const a = Math.PI * i / 18; return new THREE.Vector3(Math.cos(a) * r, 0.62 + 0.26 * Math.sin(a), 0.04 - Math.sin(a) * (d / 2 - 0.1)); }));
      const tube = new THREE.Mesh(new THREE.TubeGeometry(rim, 40, 0.022, 10), m.rattan); tube.castShadow = true; g.add(tube);
      puff(g, w - 0.16, 0.15, d - 0.2, 0, 0.33, 0.03, m.linen, { n: 6 }); cushion(g, 0, 0.44, -0.08, m.pop, -0.35, 0.42);
    },
    wing(g, w, d, m) {
      pins(g, w, d, 0.17, m.wood, 0.022, 0.09); box(g, w - 0.06, 0.18, d - 0.04, 0, 0.17, 0, m.pop, 0.05); puff(g, w - 0.26, 0.16, d - 0.2, 0, 0.33, 0.08, m.pop, { n: 8 });
      box(g, w - 0.14, 0.78, 0.15, 0, 0.32, -d / 2 + 0.11, m.pop, 0.07).rotation.x = -0.08; each(s => { box(g, 0.12, 0.3, d - 0.1, s * (w / 2 - 0.08), 0.3, 0.01, m.pop, 0.055); box(g, 0.09, 0.52, 0.26, s * (w / 2 - 0.1), 0.56, -d / 2 + 0.2, m.pop, 0.045); });
      cushion(g, 0, 0.46, -0.06, m.pattern || m.linen, -0.25, 0.34);
    },
  },
  coffee: {
    drum(g, w, d, m) { drum(g, d / 2, 0.34, 0, m.wood, Math.min(1.35, w / d)); const top = cyl(g, d / 2 + 0.01, d / 2 + 0.01, 0.025, 0, 0.34, 0, m.wood, 48); top.scale.x = Math.min(1.35, w / d); return 0.365; },
    nest(g, w, d, m) {
      for (const [x, z, r, h, top] of [[-w / 2 + d * 0.46, -d * 0.04, d * 0.46, 0.4, m.stone], [w / 2 - d * 0.36, d * 0.12, d * 0.36, 0.3, m.wood]]) { cyl(g, r, r, 0.022, x, h - 0.022, z, top, 44); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4; cyl(g, 0.011, 0.009, h - 0.02, x + Math.cos(a) * r * 0.78, 0, z + Math.sin(a) * r * 0.78, m.metal, 10); } }
      vase(g, m.key, 0.06, 0.2, -w / 2 + d * 0.5, 0.4, -d * 0.1, m.pop); for (let i = 0; i < 2; i++) box(g, 0.2 - i * 0.02, 0.022, 0.15, w / 2 - d * 0.36, 0.3 + i * 0.022, d * 0.12, i ? m.pop : m.linen, 0.003).rotation.y = 0.3 + i * 0.2;
      return null;
    },
    slab(g, w, d, m) { each(s => box(g, 0.14, 0.29, d * 0.7, s * w * 0.27, 0, 0, m.stone, 0.01)); box(g, w, 0.055, d, 0, 0.29, 0, m.stone, 0.016); return 0.345; },
  },
  tv: {
    floating(g, w, d, m) { box(g, w, 0.28, d - 0.02, 0, 0.24, -0.01, m.wood, 0.004); each(s => box(g, w / 2 - 0.008, 0.26, 0.016, s * w / 4, 0.25, d / 2 - 0.012, m.front, 0.002)); box(g, w - 0.1, 0.012, 0.03, 0, 0.226, -d / 2 + 0.08, m.glow, 0).castShadow = false; return 0.52; },
    fluted(g, w, d, m) { box(g, w - 0.1, 0.06, d - 0.08, 0, 0, 0, m.dark, 0); box(g, w, 0.44, d - 0.04, 0, 0.06, -0.02, m.wood, 0.008); ribs(g, w - 0.02, 0.4, 0, 0.08, d / 2 - 0.035, m.wood); box(g, w + 0.01, 0.025, d, 0, 0.5, 0, m.stone, 0.004); return 0.525; },
    rack(g, w, d, m) { corners(w - 0.03, d - 0.03, (x, z) => box(g, 0.025, 0.5, 0.025, x, 0, z, m.dark, 0.002)); for (const y of [0.1, 0.48]) box(g, w, 0.035, d, 0, y, 0, m.wood, 0.004); for (let i = 0; i < 9; i++) box(g, 0.03, 0.2 + i % 3 * 0.03, 0.2, -w / 2 + 0.14 + i * 0.035, 0.135, 0, [m.pop, m.linen, m.front][i % 3], 0.002); box(g, 0.46, 0.22, d * 0.75, w / 4, 0.135, 0, m.rattan, 0.02); return 0.515; },
    panelled(g, w, d, m) { box(g, w - 0.04, 0.08, d - 0.05, 0, 0, 0, m.wood, 0.004); box(g, w - 0.02, 0.44, d - 0.03, 0, 0.08, -0.01, m.wood, 0.006); const n = 4, c = (w - 0.04) / n; for (let i = 0; i < n; i++) { const x = -w / 2 + 0.02 + (i + 0.5) * c; frame(g, c - 0.03, 0.38, x, 0.11, d / 2 - 0.018, m.front); box(g, 0.022, 0.022, 0.025, x + (i % 2 ? -1 : 1) * (c / 2 - 0.05), 0.3, d / 2, m.metal, 0.01); } box(g, w + 0.01, 0.03, d, 0, 0.52, 0, m.wood, 0.01); return 0.55; },
  },
  bed: { // только изголовье и рама; матрас и бельё общие
    channel(g, w, d, m) { const n = Math.round((w + 0.06) / 0.17), c = (w + 0.06) / n; for (let i = 0; i < n; i++) puff(g, c, 0.15, 1.0, -(w + 0.06) / 2 + (i + 0.5) * c, 0.55, -d / 2 + 0.05, m.fabric, { n: 4, dome: 0.08 }).rotation.x = Math.PI / 2; },
    arch(g, w, d, m) { const s = new THREE.Shape(), a = w / 2 + 0.04; s.moveTo(-a, 0); s.lineTo(-a, 0.62); s.bezierCurveTo(-a, 1.05, -a * 0.55, 1.22, 0, 1.22); s.bezierCurveTo(a * 0.55, 1.22, a, 1.05, a, 0.62); s.lineTo(a, 0); const q = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 4, curveSegments: 24 }), m.fabric); q.position.set(0, 0.05, -d / 2 + 0.01); q.castShadow = q.receiveShadow = true; g.add(q); },
    slats(g, w, d, m) { each(s => box(g, 0.05, 1.1, 0.05, s * w / 2, 0, -d / 2 + 0.03, m.wood, 0.008)); for (const y of [0.62, 1.05]) box(g, w, 0.05, 0.035, 0, y, -d / 2 + 0.03, m.wood, 0.008); const n = Math.round(w / 0.1); for (let i = 1; i < n; i++) box(g, 0.026, 0.4, 0.02, -w / 2 + i * w / n, 0.66, -d / 2 + 0.03, m.wood, 0.005); },
    wide(g, w, d, m) { const W = Math.max(w, Math.min(w + 0.9, 2 * (g.userData.side ?? 9) - 0.04)); box(g, W, 0.95, 0.045, 0, 0.12, -d / 2 + 0.025, m.wood, 0.004); for (let i = 1; i < 5; i++) box(g, 0.008, 0.94, 0.05, -W / 2 + i * W / 5, 0.125, -d / 2 + 0.026, m.dark, 0); puff(g, w - 0.06, 0.14, 0.46, 0, 0.72, -d / 2 + 0.11, m.fabric, { n: 8, dome: 0.06 }).rotation.x = Math.PI / 2; },
    cane(g, w, d, m) { frame(g, w + 0.06, 0.72, 0, 0.42, -d / 2 + 0.03, m.wood, 0.06); each(s => box(g, 0.05, 0.45, 0.045, s * (w / 2), 0, -d / 2 + 0.03, m.wood, 0.006)); box(g, 0.05, 0.62, 0.03, 0, 0.46, -d / 2 + 0.03, m.wood, 0.004); weave(g, w - 0.04, 0.6, 0, 0.48, -d / 2 + 0.03, m); },
    panelled(g, w, d, m) { box(g, w + 0.06, 1.15, 0.05, 0, 0, -d / 2 + 0.02, m.wood, 0.008); box(g, w + 0.12, 0.05, 0.09, 0, 1.15, -d / 2 + 0.03, m.wood, 0.02); for (let i = 0; i < 3; i++) frame(g, w / 3 - 0.05, 0.42, (i - 1) * w / 3, 0.65, -d / 2 + 0.05, m.front, 0.03); },
    metal(g, w, d, m) { for (const [z, h] of [[-d / 2 + 0.03, 1.15]]) { each(s => cyl(g, 0.018, 0.018, h, s * w / 2, 0, z, m.dark, 14)); for (const k of [h, h - 0.16]) bar(g, 0.014, w, 0, k, z, m.dark); const n = 9; for (let i = 1; i < n; i++) cyl(g, 0.008, 0.008, h - 0.3, -w / 2 + i * w / n, 0.14, z, m.dark, 8); } },
  },
  night: {
    drum(g, w, d, m) { const r = Math.min(w, d) / 2; drum(g, r, 0.46, 0, m.wood); cyl(g, r + 0.005, r + 0.005, 0.02, 0, 0.46, 0, m.stone, 36); return 0.48; },
    floating(g, w, d, m) { box(g, w, 0.2, d - 0.02, 0, 0.3, -0.01, m.wood, 0.004); box(g, w - 0.012, 0.17, 0.014, 0, 0.31, d / 2 - 0.01, m.front, 0.002); return 0.5; },
  },
  // Комод, тумба, буфет: высота 80–85 см. Возвращают высоту столешницы, лампу и вазу ставит dress
  chest: {
    drawers(g, w, d, m) {
      pins(g, w, d, 0.16, m.wood, 0.02, 0.05); box(g, w, 0.66, d - 0.02, 0, 0.16, -0.01, m.wood, 0.006); ledUnder(g, w - 0.04, d - 0.04, 0.16, m);
      const n = w > 0.85 ? 2 : 1, c = (w - 0.02) / n;
      for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const x = -w / 2 + 0.01 + (i + 0.5) * c, y = 0.175 + k * 0.212; box(g, c - 0.012, 0.2, 0.016, x, y, d / 2 - 0.018, m.front, 0.003); bar(g, 0.006, 0.13, x, y + 0.13, d / 2 - 0.006, m.metal); }
      return 0.82;
    },
    doors(g, w, d, m) {
      box(g, w - 0.08, 0.08, d - 0.08, 0, 0, -0.01, m.dark, 0); box(g, w, 0.72, d - 0.03, 0, 0.08, -0.015, m.wood, 0.005); ledUnder(g, w - 0.04, d - 0.04, 0.08, m);
      const n = w > 0.95 ? 3 : 2, c = w / n; for (let i = 0; i < n; i++) ribs(g, c - 0.03, 0.66, -w / 2 + (i + 0.5) * c, 0.11, d / 2 - 0.03, m.front, 0.032);
      box(g, w, 0.025, d, 0, 0.8, 0, m.stone, 0.004); return 0.825;
    },
    panelled(g, w, d, m) {
      corners(w - 0.12, d - 0.12, (x, z) => cyl(g, 0.032, 0.02, 0.1, x, 0, z, m.wood, 16)); box(g, w - 0.04, 0.7, d - 0.05, 0, 0.1, -0.01, m.wood, 0.006); box(g, w, 0.035, d, 0, 0.8, 0, m.wood, 0.012);
      const n = w > 0.95 ? 3 : 2, c = (w - 0.08) / n;
      for (let i = 0; i < n; i++) { const x = -w / 2 + 0.04 + (i + 0.5) * c; box(g, c - 0.015, 0.14, 0.014, x, 0.64, d / 2 - 0.032, m.front, 0.003); cyl(g, 0.012, 0.012, 0.02, x, 0.7, d / 2 - 0.015, m.metal, 12).rotation.x = Math.PI / 2; box(g, c - 0.015, 0.5, 0.012, x, 0.12, d / 2 - 0.034, m.front, 0.003); frame(g, c - 0.05, 0.46, x, 0.14, d / 2 - 0.024, m.wood, 0.035); }
      return 0.835;
    },
    floating(g, w, d, m) { // навесная: пол под ней свободен
      box(g, w, 0.42, d - 0.02, 0, 0.36, -0.01, m.wood, 0.004); ledUnder(g, w - 0.04, d - 0.04, 0.36, m);
      const n = w > 0.95 ? 3 : 2, c = w / n; for (let i = 0; i < n; i++) box(g, c - 0.006, 0.4, 0.016, -w / 2 + (i + 0.5) * c, 0.37, d / 2 - 0.012, i % 2 ? m.wood : m.front, 0.002);
      box(g, w, 0.02, d, 0, 0.78, 0, m.stone, 0.003); return 0.8;
    },
    cane(g, w, d, m) {
      pins(g, w, d, 0.2, m.wood, 0.02, 0.06); box(g, w, 0.6, d - 0.03, 0, 0.2, -0.015, m.wood, 0.02); ledUnder(g, w - 0.04, d - 0.04, 0.2, m);
      const n = w > 0.95 ? 3 : 2, c = (w - 0.04) / n; for (let i = 0; i < n; i++) { const x = -w / 2 + 0.02 + (i + 0.5) * c; box(g, c - 0.07, 0.46, 0.006, x, 0.27, d / 2 - 0.03, m.front, 0); weave(g, c - 0.08, 0.46, x, 0.27, d / 2 - 0.024, m); frame(g, c - 0.01, 0.55, x, 0.225, d / 2 - 0.02, m.wood, 0.04); }
      return 0.8;
    },
    round(g, w, d, m) { // торцы полукруглые
      const r = d / 2 - 0.02, body = outline(THREE.Shape, w / 2 - 0.02, r, r - 0.004); raise(g, outline(THREE.Shape, w / 2 - 0.05, r - 0.03, r - 0.04), 0.07, 0, 0, 0, m.dark, 0); raise(g, body, 0.72, 0, 0.07, 0, m.wood, 0.004); ledUnder(g, w - 0.1, d - 0.08, 0.07, m);
      const n = Math.max(2, Math.round((w - d) / 0.34)), c = (w - d) / n; for (let i = 0; i <= n; i++) box(g, 0.004, 0.68, 0.006, -(w - d) / 2 + i * c, 0.09, r + 0.001, m.dark, 0);
      raise(g, outline(THREE.Shape, w / 2 - 0.004, d / 2 - 0.004, d / 2 - 0.008), 0.025, 0, 0.79, 0, m.stone, 0.004); return 0.815;
    },
  },
  wardrobe: {
    door: { // рисунок одной дверцы: центр x, ширина c, высота h
      fluted(g, x, c, h, z, m, side) { box(g, c, h, 0.004, x, 0.07, z - 0.01, m.dark, 0); ribs(g, c - 0.026, h, x, 0.07, z - 0.008, m.wood, 0.04); box(g, 0.014, 0.34, 0.02, x + side * (c / 2 - 0.03), 0.98, z + 0.03, m.metal, 0.004); },
      panelled(g, x, c, h, z, m, side) { box(g, c - 0.008, h, 0.02, x, 0.07, z, m.front, 0.004); for (const [y, k] of [[0.13, 0.36], [0.15 + h * 0.4, 0.55]]) frame(g, c - 0.09, h * k, x, y, z + 0.014, m.wood, 0.025); box(g, 0.03, 0.03, 0.03, x + side * (c / 2 - 0.045), 0.98, z + 0.025, m.metal, 0.014); },
      mirror(g, x, c, h, z, m) { box(g, c - 0.006, h, 0.02, x, 0.07, z, m.metal, 0.002); box(g, c - 0.05, h - 0.044, 0.006, x, 0.092, z + 0.011, m.mirror, 0); },
      cane(g, x, c, h, z, m, side) { frame(g, c - 0.01, h, x, 0.07, z + 0.002, m.wood, 0.06); box(g, c - 0.11, h * 0.42, 0.012, x, 0.12, z, m.front, 0.002); box(g, c - 0.12, 0.05, 0.014, x, 0.12 + h * 0.43, z + 0.002, m.wood, 0.003); weave(g, c - 0.12, h * 0.47, x, 0.17 + h * 0.43, z - 0.002, m); cyl(g, 0.012, 0.012, 0.14, x + side * (c / 2 - 0.04), 0.95, z + 0.025, m.metal, 10); },
    },
  },
  shelf: {
    arch(g, w, d, m) { // стеллаж с полукруглым верхом
      const h = 1.95, a = w / 2, s = new THREE.Shape(), hole = new THREE.Path(), t = 0.05;
      const path = (p, r, y0) => { p.moveTo(-r, y0); p.lineTo(-r, h - a); p.absarc(0, h - a, r, Math.PI, 0, true); p.lineTo(r, y0); p.lineTo(-r, y0); };
      path(s, a, 0); path(hole, a - t, 0.07); s.holes.push(hole);
      const shell = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 28 }), m.wood); shell.position.z = -d / 2; shell.castShadow = shell.receiveShadow = true; g.add(shell);
      const b = new THREE.Shape(); path(b, a - t / 2, 0.03); const back = new THREE.Mesh(new THREE.ShapeGeometry(b, 28), m.accentWood); back.position.z = -d / 2 + 0.012; back.receiveShadow = true; g.add(back);
      const mats = [m.pop, m.linen, m.front, m.fabric, m.dark];
      [0.07, 0.42, 0.78, 1.14, 1.48].forEach((y, r) => {
        const half = Math.min(a - t, Math.sqrt(Math.max(0, (a - t) ** 2 - Math.max(0, y - h + a) ** 2))); if (r) box(g, half * 2, 0.025, d - 0.03, 0, y - 0.025, 0, m.wood, 0.002);
        if (r) ledBoard(g, half * 2 - 0.02, d - 0.04, y - 0.025, 0.33, m);
        if (r === 4) return vase(g, m.key, 0.06, 0.2, 0, y, 0, m.pop);
        for (let i = 0; i < 5 + r % 3; i++) { const s0 = r % 2 ? 1 : -1; box(g, 0.026 + i % 3 * 0.006, 0.18 + (i * 7 + r) % 5 * 0.018, d * 0.6, s0 * (half - 0.06 - i * 0.04), y, 0, mats[(i + r) % 5], 0.002); }
        vase(g, m.key, 0.055, 0.13 + r * 0.02, (r % 2 ? -1 : 1) * half * 0.5, y, 0, r % 2 ? m.stone : m.pop);
      });
    },
  },
  dining: {
    oval(g, w, d, m) { drum(g, d * 0.24, 0.68, 0.02, m.wood, Math.min(2, w / d)); raise(g, outline(THREE.Shape, w / 2 - 0.006, d / 2 - 0.006, d / 2 - 0.008), 0.04, 0, 0.7, 0, m.wood, 0.008); return 0.74; },
    trestle(g, w, d, m) { crossed(g, w, d, 0.69, m); box(g, w, 0.055, d, 0, 0.69, 0, m.wood, 0.008); return 0.745; },
    slab(g, w, d, m) { each(s => box(g, 0.07, 0.7, d * 0.72, s * (w / 2 - 0.26), 0, 0, m.wood, 0.012)); box(g, w, 0.05, d, 0, 0.7, 0, m.stone, 0.014); return 0.75; },
    boat(g, w, d, m) { // длинные стороны выгнуты, торцы прямые
      const a = w / 2 - 0.006, b = d / 2 - 0.006, e = b * 0.72, s = new THREE.Shape();
      s.moveTo(-a, -e); s.quadraticCurveTo(0, e - 2 * b, a, -e); s.lineTo(a, e); s.quadraticCurveTo(0, 2 * b - e, -a, e); s.closePath();
      each(q => drum(g, d * 0.17, 0.68, 0.02, m.wood, 1, q * w * 0.27)); raise(g, s, 0.045, 0, 0.7, 0, m.wood, 0.008); return 0.745;
    },
    facet(g, w, d, m) { // углы срезаны
      const a = w / 2 - 0.006, b = d / 2 - 0.006, c = Math.min(a, b) * 0.52, s = new THREE.Shape();
      s.moveTo(-a + c, -b); s.lineTo(a - c, -b); s.lineTo(a, -b + c); s.lineTo(a, b - c); s.lineTo(a - c, b); s.lineTo(-a + c, b); s.lineTo(-a, b - c); s.lineTo(-a, -b + c); s.closePath();
      crossed(g, w - 0.24, d * 0.86, 0.69, m); raise(g, s, 0.045, 0, 0.69, 0, m.stone, 0.006); return 0.735;
    },
  },
  chair: {
    round(g, w, d, m) { pins(g, w, d, 0.44, m.wood, 0.018, 0.05); blob(g, w - 0.02, d - 0.02, 0.12, 0.05, 0, 0.42, 0, m.fabric); const r = w / 2 - 0.02, c = new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => { const a = Math.PI * i / 12; return new THREE.Vector3(Math.cos(a) * r, 0.7 + 0.06 * Math.sin(a), 0.04 - Math.sin(a) * (d / 2 - 0.02)); })); const q = new THREE.Mesh(new THREE.TubeGeometry(c, 30, 0.018, 9), m.wood); q.castShadow = true; g.add(q); for (const a of [0.15, 0.5, 0.85]) cyl(g, 0.012, 0.012, 0.28, Math.cos(a * Math.PI) * r * 0.97, 0.45, 0.04 - Math.sin(a * Math.PI) * (d / 2 - 0.02), m.wood, 9); },
    shell(g, w, d, m) { pins(g, w, d, 0.42, m.metal, 0.012, 0.08); const r = Math.min(w, d) * 0.4; blob(g, w, d, r, 0.075, 0, 0.4, 0, m.pop); wrap(g, w, d, r, 0.062, 0.26, 0.33, 0.45, m.pop); },
    cane(g, w, d, m) { pins(g, w, d, 0.44, m.wood, 0.019, 0.045); box(g, w, 0.05, d - 0.02, 0, 0.42, 0, m.linen, 0.02); each(s => cyl(g, 0.016, 0.016, 0.46, s * (w / 2 - 0.03), 0.42, -d / 2 + 0.04, m.wood, 12)); frame(g, w - 0.04, 0.28, 0, 0.6, -d / 2 + 0.04, m.wood, 0.03); weave(g, w - 0.1, 0.22, 0, 0.63, -d / 2 + 0.04, m); },
  },
  desk: {
    trestle(g, w, d, m) { crossed(g, w, d, 0.7, m); box(g, w, 0.04, d, 0, 0.7, 0, m.wood, 0.006); return 0.74; },
    slab(g, w, d, m) { each(s => box(g, 0.05, 0.7, d - 0.04, s * (w / 2 - 0.05), 0, 0, m.wood, 0.006)); box(g, w, 0.045, d, 0, 0.7, 0, m.wood, 0.006); return 0.745; },
  },
};
Object.assign(drawn, { plant: {
  snake(g, w, d, m) {
    const r = Math.min(w, d) / 2; cyl(g, r * 0.62, r * 0.5, 0.42, 0, 0, 0, m.pot, 32); cyl(g, r * 0.56, r * 0.56, 0.01, 0, 0.415, 0, m.dark);
    for (let i = 0; i < 13; i++) { const a = i * 2.4, h = 0.5 + (i * 7 % 5) * 0.09, s = new THREE.Shape(); s.moveTo(-0.022, 0); s.quadraticCurveTo(-0.045, h * 0.55, 0, h); s.quadraticCurveTo(0.045, h * 0.55, 0.022, 0); const q = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: false }), m.leaf); q.position.set(Math.cos(a) * r * 0.3, 0.4, Math.sin(a) * r * 0.3); q.rotation.set(Math.sin(a) * 0.2, a, -Math.cos(a) * 0.16); q.castShadow = true; g.add(q); }
  },
  tree(g, w, d, m) {
    const r = Math.min(w, d) / 2, geo = new THREE.SphereGeometry(1, 6, 5); cyl(g, r * 0.66, r * 0.54, 0.34, 0, 0, 0, m.pot, 32); cyl(g, r * 0.6, r * 0.6, 0.01, 0, 0.335, 0, m.dark); cyl(g, 0.014, 0.022, 0.75, 0, 0.33, 0, m.stem, 9);
    const n = 230;
    for (let i = 0; i < n; i++) { const v = 1 - 2 * (i + 0.5) / n, a = i * 2.4, q = Math.sqrt(1 - v * v), k = 0.55 + (i * 37 % 45) / 100, leaf = new THREE.Mesh(geo, m.leaf); leaf.position.set(Math.cos(a) * q * r * 1.05 * k, 1.28 + v * 0.31 * k, Math.sin(a) * q * r * 1.05 * k); leaf.scale.set(0.014, 0.004, 0.044); leaf.rotation.set(v * 1.3 + (i % 5 - 2) * 0.3, a, (i % 7 - 3) * 0.25); leaf.castShadow = true; g.add(leaf); }
  },
} });
export const FRONTS = { ribs, frame };
/** Стол и тумба собраны, осталось поставить на них вещи: по высоте столешницы. */
export const onTable = (g, m, w, top) => tableDecor(g, m.key, w, top, m, m.look);
