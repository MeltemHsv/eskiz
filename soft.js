// Мягкая мебель и керамика: формы, которые в жизни не собраны из ровных блоков.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
let plain = false; // карандашу складки и канты не нужны: из них получилась бы каша линий
export const plainSoft = on => { plain = on; };
export const isPlain = () => plain;

/** Кант: шнур, вшитый в шов вдоль края. at(k) возвращает точку на замкнутой линии, k от 0 до 1. */
function piping(at, n, r = 0.0045) {
  const line = new THREE.CatmullRomCurve3(Array.from({ length: n }, (_, i) => at(i / n)), true, 'centripetal');
  return new THREE.TubeGeometry(line, Math.round(n * 1.5), r, 5, true);
}
// Точка на прямоугольнике a × b со скруглением r
function roundRect(k, a, b, r) {
  const A = a - r, B = b - r, arc = Math.PI * r / 2, parts = [2 * A, arc, 2 * B, arc, 2 * A, arc, 2 * B, arc];
  let s = k * parts.reduce((x, y) => x + y), i = 0;
  while (i < 7 && s > parts[i]) s -= parts[i++];
  const q = i >> 1, turn = i % 2 ? s / r : 0, along = i % 2 ? 2 * (q % 2 ? B : A) : s;
  const [cx, cy] = [[A, -B], [A, B], [-A, B], [-A, -B]][q], g = q * Math.PI / 2 - Math.PI / 2 + turn;
  return i % 2 ? [cx + Math.cos(g) * r, cy + Math.sin(g) * r]
    : [[-A + along, -b], [a, -B + along], [A - along, b], [-a, B - along]][q];
}

/** Обитая деталь: углы скруглены одинаково, между швами обивка чуть выпукла, у швов собрана в мелкие складки. */
export function padded(w, h, d, { r = 0.05, crown = 0.012, seam = true, seed = 1 } = {}) {
  const thin = [w, h, d].indexOf(Math.min(w, h, d)), side = Math.min(0.008, Math.min(w, h, d) * 0.05);
  const half = [w, h, d].map((v, i) => v / 2 - (i === thin ? crown : side)), top = [w, h, d].map((v, i) => (i === thin ? crown : side));
  r = Math.min(r, ...half.map(v => v * 0.96));
  const cells = [w, h, d].map(v => clamp(Math.round(v / (plain ? 0.08 : 0.032)), 4, 48) + 6);
  const geo = new THREE.BoxGeometry(2, 2, 2, ...cells), p = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv;
  // Три ряда сетки по каждому краю уходят на скругление
  const grid = (v, i) => { const n = cells[i], s = (v + 1) / 2 * n, c = Math.min(s, n - s), sign = v < 0 ? -1 : 1, flat = half[i] - r; return c < 3 ? sign * (flat + r * (1 - c / 3)) : (s - 3) / (n - 6) * 2 * flat - flat; };
  const ph = seed * 1.7, soft = plain ? 0 : 1;
  // Насколько ткань приподнята в точке (a, b) грани, метры
  const lift = (face, a, b, A, B) => {
    const u = a / A, v = b / B, ea = A - Math.abs(a), eb = B - Math.abs(b), edge = Math.min(ea, eb);
    const body = top[face] * (1 - u ** 4) * (1 - v ** 4);
    if (!soft || edge <= 0) return body;
    const inside = Math.min(1, edge / 0.03), wide = 0.0022 * Math.sin(a * 13 + b * 6 + ph) * Math.sin(b * 15 - a * 5 + ph * 2);
    const run = ea < eb ? b : a, amount = Math.max(0, Math.sin(run * 11 + ph * 3 + face)) ** 2;
    const pinch = 0.0021 * amount * Math.sin(run * 105 + 2 * Math.sin(run * 23 + ph)) * Math.exp(-edge / 0.045);
    return body + inside * (wide + pinch) * (face === thin ? 1 : 0.6);
  };
  const q = new THREE.Vector3(), c = new THREE.Vector3(), m = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const g = [p.getX(i), p.getY(i), p.getZ(i)], face = [nor.getX(i), nor.getY(i), nor.getZ(i)].findIndex(v => Math.abs(v) > 0.5);
    q.set(...g.map(grid)); q.setComponent(face, Math.sign(g[face]) * half[face]);
    c.set(...[0, 1, 2].map(k => clamp(q.getComponent(k), r - half[k], half[k] - r)));
    m.copy(q).sub(c).normalize(); q.copy(c).addScaledVector(m, r);
    const [s, t] = [0, 1, 2].filter(k => k !== face), a = c.getComponent(s), b = c.getComponent(t), A = half[s] - r + 1e-5, B = half[t] - r + 1e-5, e = 0.004;
    if (m.getComponent(face) * Math.sign(g[face]) > 0.999) {
      const f = lift(face, a, b, A, B);
      q.addScaledVector(m, f);
      m.setComponent(s, m.getComponent(s) - (lift(face, clamp(a + e, -A, A), b, A, B) - lift(face, clamp(a - e, -A, A), b, A, B)) / (2 * e));
      m.setComponent(t, m.getComponent(t) - (lift(face, a, clamp(b + e, -B, B), A, B) - lift(face, a, clamp(b - e, -B, B), A, B)) / (2 * e));
      m.normalize();
    }
    p.setXYZ(i, q.x, q.y, q.z); nor.setXYZ(i, m.x, m.y, m.z);
    uv.setXY(i, q.getComponent(s), q.getComponent(t));
  }
  if (!seam || plain) return geo;
  // Кант идёт по обоим краям самой тонкой стороны, как у настоящего чехла
  const [s, t] = [0, 1, 2].filter(k => k !== thin), k45 = r * (1 - Math.SQRT1_2) - 0.0015, ring = sign => piping(k => {
    const [a, b] = roundRect(k, half[s] - k45, half[t] - k45, r), v = new THREE.Vector3();
    return v.setComponent(s, a).setComponent(t, b).setComponent(thin, sign * (half[thin] - k45));
  }, 28);
  return mergeGeometries([geo, ring(1), ring(-1)]);
}

/** Сиденье со скруглёнными в плане углами: край мягко завален, верх выпуклый, по краю кант. */
export function roundSeat(w, h, d, r, { crown = 0.012, soft = 0.03 } = {}) {
  soft = Math.min(soft, h * 0.42); r = Math.max(r, soft + 0.01);
  const N = 64, rows = [], pos = [], idx = [], uv = [], y1 = h / 2 - crown;
  for (let i = 0; i <= 5; i++) { const t = i / 5 * Math.PI / 2; rows.push([soft * (1 - Math.sin(t)), -h / 2 + soft * (1 - Math.cos(t))]); }
  for (let i = 0; i <= 5; i++) { const t = i / 5 * Math.PI / 2; rows.push([soft * (1 - Math.cos(t)), y1 - soft * (1 - Math.sin(t))]); }
  const deep = Math.min(w, d) / 2 - 0.002;
  for (let i = 1; i <= 9; i++) { const k = i / 9; rows.push([soft + (deep - soft) * k, y1 + crown * (1 - (1 - k) ** 2.4)]); }
  const at = (inset, k) => roundRect(k, w / 2 - inset, d / 2 - inset, Math.max(0.0015, r - inset));
  for (const [inset, y] of rows) for (let i = 0; i <= N; i++) { // одинаковые доли периметра, чтобы сетка не скручивалась
    const [a, b] = at(inset, i / N); pos.push(a, y, b); uv.push(a + (inset ? 0 : y), b + y);
  }
  for (let q = 0; q < rows.length - 1; q++) for (let i = 0; i < N; i++) { const p = q * (N + 1) + i, t = p + N + 1; idx.push(p, t, p + 1, p + 1, t, t + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
  const body = toCreasedNormals(geo, 0.9);
  return plain ? body : mergeGeometries([body, piping(k => { const [a, b] = at(soft * 0.29 - 0.0015, k); return new THREE.Vector3(a, y1 - soft * 0.29 + 0.0015, b); }, 40).toNonIndexed()]);
}

/** Диванная подушка: полная в середине, к шву сходит на нет, углы вытянуты, от углов идут складки. */
export function pillowGeometry(w, h, d, seed = 1) {
  const n = plain ? 12 : 24, sheets = [], ph = seed * 2.3;
  const place = (u, v, sign) => {
    const x = u * w / 2 * (1 - 0.07 * (1 - v * v) * u * u), z = v * d / 2 * (1 - 0.07 * (1 - u * u) * v * v);
    const full = ((1 - u ** 2) * (1 - v ** 2)) ** 0.42, corner = Math.abs(u * v);
    const fold = plain ? 0 : 0.05 * corner * Math.sin((Math.abs(u) - Math.abs(v)) * 15 + ph) * Math.min(1, full * 2) + 0.03 * Math.sin(u * 5 + ph) * Math.sin(v * 4 - ph) * full;
    return new THREE.Vector3(x, sign * h / 2 * full * (1 + fold * 2.2), z);
  };
  for (const sign of [1, -1]) {
    const geo = new THREE.PlaneGeometry(2, 2, n, n), p = geo.attributes.position, uv = geo.attributes.uv;
    const ease = v => Math.sin(v * Math.PI / 2); // сетка гуще у шва
    for (let i = 0; i < p.count; i++) { const q = place(ease(p.getX(i)), -sign * ease(p.getY(i)), sign); p.setXYZ(i, q.x, q.y, q.z); uv.setXY(i, q.x, q.z); }
    geo.computeVertexNormals();
    sheets.push(geo);
  }
  if (!plain) sheets.push(piping(k => { const s = k * 4, i = Math.floor(s) % 4, t = (s % 1) * 2 - 1, [u, v] = [[t, -1], [1, t], [-t, 1], [-1, -t]][i]; return place(u, v, 1); }, 40, 0.004));
  return mergeGeometries(sheets);
}

/** Тело из сечений снизу вверх. Каждое: { y, a: полуширина, z0: зад, z1: перёд, n: насколько квадратный зад }. cap закрывает верх. */
export function loft(rings, cap = true) {
  const N = 48, all = cap ? [...rings, { ...rings.at(-1), dot: true }] : rings, pos = [], idx = [];
  for (const { y, a, z0, z1, n = 3.2, mid = 0.42, dot, crown = 0 } of all) {
    const zc = z0 + (z1 - z0) * mid; // самое широкое место
    for (let i = 0; i <= N; i++) {
      const t = i / N * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), e = s > 0 ? 2 / 2.15 : 2 / n;
      const x = Math.sign(c) * Math.abs(c) ** e * a, z = zc + Math.sign(s) * Math.abs(s) ** e * (s > 0 ? z1 - zc : zc - z0);
      pos.push(dot ? 0 : x, y + (dot ? crown : 0), dot ? zc : z);
    }
  }
  for (let r = 0; r < all.length - 1; r++) for (let i = 0; i < N; i++) { const p = r * (N + 1) + i, q = p + N + 1; idx.push(p, q, p + 1, p + 1, q, q + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(pos.flatMap((v, i) => (i % 3 === 1 ? [] : [v])), 2));
  geo.setIndex(idx);
  return toCreasedNormals(geo, 0.7);
}
export { toCreasedNormals };

/** Одеяло или покрывало поверх матраса w × d: свисает с боков и, если foot, с изножья. Начало в центре верха. */
export function drape(w, d, drop, { foot = true, seed = 1, calm = 1, r = 0.06 } = {}) {
  const arc = Math.PI * r / 2, hang = drop - r, side = w / 2 - r + arc + hang, end = foot ? d - r + arc + hang : d, step = plain ? 0.12 : 0.034;
  const nx = Math.round(side * 2 / step), nz = Math.round(end / step), geo = new THREE.PlaneGeometry(1, 1, nx, nz), p = geo.attributes.position, uv = geo.attributes.uv, soft = plain ? 0 : calm;
  // Путь по ткани s от середины: сколько прошли вбок и сколько опустились
  const over = (s, flat) => { const e = s - flat; return e <= 0 ? [s, 0] : e < arc ? [flat + r * Math.sin(e / r), r * (1 - Math.cos(e / r))] : [flat + r, r + e - arc]; };
  for (let j = 0, i = 0; j <= nz; j++) for (let k = 0; k <= nx; k++, i++) {
    const s = (k / nx * 2 - 1) * side, t = j / nz * end, sg = Math.sign(s);
    const [ox, dx] = over(Math.abs(s), w / 2 - r), [oz, dz] = foot ? over(t, d - r) : [t, 0];
    const top = Math.max(0, 1 - Math.max(dx, dz) / r), low = Math.max(0, (dx - r) / hang), lowZ = Math.max(0, (dz - r) / hang);
    const folds = 0.006 * Math.sin(s * 9 + t * 5 + seed) * Math.sin(t * 7 - s * 4 + seed * 2) + 0.0035 * Math.max(0, Math.sin(s * 5 - t * 8 + seed)) * Math.sin(s * 34 + t * 21 + 2 * Math.sin(t * 6));
    let x = sg * ox, z = oz, y = Math.max(-drop, -dx - dz * (dx > r ? 0.15 : 1)) + soft * folds * top;
    // У края ткань идёт мягкими волнами наружу
    x += sg * soft * low * (0.012 + 0.014 * Math.sin(t * 17 + seed + 1.3 * Math.sin(t * 5)));
    z += soft * lowZ * (0.012 + 0.014 * Math.sin(s * 15 + seed + 1.3 * Math.sin(s * 4)));
    y += soft * 0.006 * Math.max(low, lowZ) * Math.sin((s + t) * 7 + seed);
    p.setXYZ(i, x, y, z - d / 2); uv.setXY(i, s, t);
  }
  geo.computeVertexNormals();
  return geo;
}
