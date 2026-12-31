// 3D-сцена комнаты по плану. renderRoom() возвращает готовую картинку (data URL).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { BATHS, ITEMS, isBuilt, isWet, kitchenParts } from './catalog.js';
import { ROOM_H, windowHeight } from './check.js';
import { itemModel, surface, windowView } from './assets.js';
import { createDenoiser } from './denoise.js';
import { balance, lampsOn, photograph } from './lighting.js';
import { FORMS } from './design.js';
import { drawn, FRONTS, onTable } from './forms.js';
import { drape, isPlain, loft, padded, pillowGeometry, plainSoft, toCreasedNormals } from './soft.js';
import { bathMat, bathtub, ceilingDecor, ceilingLight, extraMaterials, floorLamp, ledBoard, ledCove, ledScreen, ledShelf, ledUnder, mirrorShape, rugMaterial, showerBox, tableDecor, tableLamp, tile, towelRail, vanity, vase, wallDecor } from './decor.js';

let H = ROOM_H;               // высота потолка, своя у каждого плана
let renderer, env;

/** Видеокарта отключилась (чаще всего не хватило памяти). Браузер не даёт странице 3D, пока её не обновят. */
const graphicsLost = cause => Object.assign(new Error('WebGL context lost', { cause }), { reason: 'graphics' });
function newRenderer(options) {
  try { return new THREE.WebGLRenderer({ preserveDrawingBuffer: true, ...options }); } catch (err) { throw graphicsLost(err); }
}

function init() {
  if (renderer && !renderer.getContext().isContextLost()) return; // после сбоя видеокарты начинаем заново
  RectAreaLightUniformsLib.init();
  renderer = newRenderer({ antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.BasicShadowMap; // мягкость даёт среднее по проходам
  env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
}

// ---------- текстуры ----------
export function seeded(seed) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}

export function shade(hex, k) {
  const c = new THREE.Color(hex);
  const hsl = c.getHSL({});
  return '#' + c.setHSL(hsl.h, hsl.s, Math.min(1, Math.max(0, hsl.l + k))).getHexString();
}

export function texture(size, draw, metres) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size, seeded(7));
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.repeat.set(1 / metres, 1 / metres); // UV поверхностей заданы в метрах
  return t;
}

export function grain(g, x, y, w, h, rnd, color) {
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = shade(color, (rnd() - 0.5) * 0.09);
  g.fillRect(x, y, w, h);
  for (let i = 0; i < 14; i++) {
    g.strokeStyle = shade(color, -0.12);
    g.globalAlpha = 0.05 + rnd() * 0.13;
    g.lineWidth = 0.6 + rnd() * 1.6;
    const yy = y + rnd() * h;
    g.beginPath(); g.moveTo(x, yy);
    g.bezierCurveTo(x + w * 0.3, yy + (rnd() - 0.5) * 9, x + w * 0.7, yy + (rnd() - 0.5) * 9, x + w, yy);
    g.stroke();
  }
  g.globalAlpha = 0.35;
  g.strokeStyle = shade(color, -0.25);
  g.lineWidth = 1.2;
  g.strokeRect(x, y, w, h);
  g.restore();
}

export function floorTexture(kind, color) {
  if (kind === 'planks') return texture(1024, (g, s, rnd) => {
    const rows = 8, h = s / rows;
    for (let r = 0; r < rows; r++) {
      const off = -rnd() * s;
      for (let x = off; x < s; x += s) grain(g, x, r * h, s, h, seeded(r * 97 + 11), color);
    }
  }, 1.5);
  if (kind === 'herringbone') return texture(1024, (g, s, rnd) => {
    // Доска 4:1; рисунок повторяется каждые 8 ширин доски
    const u = s / 8;
    for (let k = -8; k < 16; k++) for (let j = -2; j < 3; j++) {
      const x = k * u + j * 8 * u, y = k * u, id = (k + 8) % 8;
      grain(g, x, y, 4 * u, u, seeded(id * 53 + 9), color);
      g.save(); g.translate(x + 7 * u, y); g.rotate(Math.PI / 2);
      grain(g, 0, -u, 4 * u, u, seeded(id * 71 + 400), color);
      g.restore();
    }
  }, 1.0);
  return texture(1024, (g, s, rnd) => {
    g.fillStyle = color; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 240; i++) {
      const x = rnd() * s, y = rnd() * s, r = 40 + rnd() * 150;
      const tone = shade(color, (rnd() - 0.5) * 0.12);
      for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) {
        if (x + dx + r < 0 || x + dx - r > s || y + dy + r < 0 || y + dy - r > s) continue;
        const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        gr.addColorStop(0, tone + '30'); gr.addColorStop(1, tone + '00');
        g.fillStyle = gr; g.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r);
      }
    }
  }, 3);
}

function brickTexture(color) {
  return texture(1024, (g, s, rnd) => {
    g.fillStyle = shade(color, 0.14); g.fillRect(0, 0, s, s);
    const rows = 16, cols = 4, h = s / rows, w = s / cols;
    for (let r = 0; r < rows; r++) for (let c = -1; c < cols; c++) {
      g.fillStyle = shade(color, (seeded(r * 31 + ((c + cols) % cols) * 7 + 3)() - 0.5) * 0.16);
      g.fillRect(c * w + (r % 2) * w / 2 + 3, r * h + 3, w - 6, h - 6);
      if (c === cols - 1 && r % 2) g.fillRect(-w / 2 + 3, r * h + 3, w - 6, h - 6);
    }
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = rnd() > 0.5 ? '#ffffff12' : '#00000016';
      g.fillRect(rnd() * s, rnd() * s, 2.5, 2.5);
    }
  }, 1.12);
}

// Крашеная стена не бывает идеально ровной: едва заметные переходы тона
function paintTexture(color) {
  return texture(512, (g, s, rnd) => {
    g.fillStyle = color; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 90; i++) {
      const x = rnd() * s, y = rnd() * s, r = 40 + rnd() * 110, tone = shade(color, (rnd() - 0.5) * 0.05);
      for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) {
        const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        gr.addColorStop(0, tone + '55'); gr.addColorStop(1, tone + '00');
        g.fillStyle = gr; g.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r);
      }
    }
  }, 3.2);
}
// Днём штора у окна просвечивает
const sheer = o => ({ side: THREE.DoubleSide, ...(!o.evening && { emissive: shade(o.rug, 0.04), emissiveIntensity: 0.16, userData: { sheer: true } }) });

// Шлифованная сталь: тонкие вертикальные штрихи и широкие плавные переходы
let brush;
function brushed() {
  if (brush) return brush;
  brush = texture(512, (g, s, rnd) => {
    g.fillStyle = '#ececec'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 26; i++) { const x = rnd() * s, r = 40 + rnd() * 110, v = rnd() > 0.5 ? 255 : 150; for (const dx of [-s, 0, s]) { const q = g.createLinearGradient(x + dx - r, 0, x + dx + r, 0); q.addColorStop(0, `rgba(${v},${v},${v},0)`); q.addColorStop(0.5, `rgba(${v},${v},${v},.05)`); q.addColorStop(1, `rgba(${v},${v},${v},0)`); g.fillStyle = q; g.fillRect(0, 0, s, s); } }
    for (let i = 0; i < 1400; i++) { g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,.018)' : 'rgba(90,90,90,.014)'; g.fillRect(rnd() * s, 0, 0.6 + rnd(), s); }
  }, 0.9);
  brush.userData.shared = true;
  return brush;
}

function weaveTexture(color) {
  return texture(512, (g, s, rnd) => {
    g.fillStyle = color; g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 4) for (let x = 0; x < s; x += 4) {
      g.fillStyle = shade(color, (rnd() - 0.5) * 0.13);
      g.fillRect(x + ((y / 4) % 2) * 2, y, 3, 3);
    }
  }, 0.5);
}

// ---------- материалы ----------
// Плитка кухонного фартука
const SPLASH = { scandi: 'stacked', loft: 'subway', classic: 'marble', minimal: 'marble', japandi: 'zellige', midcentury: 'stacked', artdeco: 'marble', mediterranean: 'pattern', boho: 'zellige', provence: 'subway', hitech: 'large', oriental: 'pattern' };
function materials(style, o, wet) {
  const std = (color, roughness, metalness = 0, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  // Настоящий материал, а если библиотека недоступна, нарисованный
  const real = (id, color, extra, fallback) => surface(id, color, extra) || fallback();
  const oak = (color, extra = {}) => real('oak_veneer_01', color, extra, () => std(color, 0.55));
  const FLOORS = { planks: 'laminate_floor_02', herringbone: 'herringbone_parquet', concrete: 'concrete_floor_02' };
  const main = rest();
  for (const k of ['fabric', 'pop', 'linen']) main[k].userData.cloth = true;
  for (const k of ['wood', 'front', 'accentWood']) main[k].userData.grain = !!main[k].map;
  return {
    ...main, ...extraMaterials(style.key, o, style),
    ...(wet && { // в ванной плитка и камень
      wall: tile(o.wall, o.tile, o.second, o.vein), accent: tile(o.accent, o.tile2 || o.tile, o.second, o.vein),
      floor: tile(o.floorColor, o.tileFloor || 'large', o.second, o.vein), paint: main.wall,
      stone: tile(o.stone || '#d9d6d0', 'marble', null, o.vein), pot: main.pop,
      clad: o.cladWood ? tile(o.clad, 'woodtile') : tile(o.clad || o.accent, o.cladTile || o.tile2 || 'large', o.second, o.vein),
    }),
  };
  function rest() { return {
    white: std(wet && o.ceramic || '#f7f7f4', 0.12),
    mirror: std('#eef2f3', 0.02, 1, { userData: { mirror: true } }),
    water: std('#cfe6ea', 0.03, 0, { transparent: true, opacity: 0.4 }),
    wall: real('painted_plaster_wall', o.wall, { map: paintTexture(o.wall), color: '#fff', relief: 0.6 }, () => std('#fff', 0.94, 0, { map: paintTexture(o.wall) })),
    accent: style.feature === 'brick'
      ? real('red_brick_03', o.accent, { relief: 1.4 }, () => std('#fff', 0.95, 0, { map: brickTexture(o.accent) }))
      : real('painted_plaster_wall', o.accent, { map: paintTexture(o.accent), color: '#fff', relief: 0.6 }, () => std('#fff', 0.92, 0, { map: paintTexture(o.accent) })),
    accentWood: style.feature === 'slats' ? oak(o.accent) : std(o.accent, 0.6),
    niche: std(shade(o.accent, 0.1), 0.9),
    ceiling: std('#f6f5f2', 1),
    trim: std(shade(o.wall, 0.05), 0.6),
    floor: real(FLOORS[style.floor], o.floorColor, { relief: 0.7 },
      () => (style.floor === 'tile' ? tile(o.floorColor, 'large') : std('#fff', 0.5, 0, { map: floorTexture(style.floor, o.floorColor) }))),
    splash: SPLASH[style.key] ? tile(o.accent, SPLASH[style.key], '#efe6d2') : std(o.stone || '#d9d6d0', 0.25),
    wood: oak(o.wood),
    front: oak(style.legs === 'plinth' ? o.wood : shade(o.wood, 0.03)),
    metal: std(style.metal, 0.24, 1),
    dark: std('#17181a', 0.35, 0.3),
    steel: std('#c9cac8', 0.36, 0.88, { map: brushed() }),
    sinkIn: std('#8d9296', 0.3, 0.6),
    screen: std('#08090b', 0.12, 0.4),
    fabric: real('rough_linen', o.sofa, { relief: 2.2 }, () => std('#fff', 0.96, 0, { map: weaveTexture(o.sofa) })),
    pop: real('rough_linen', o.pop, { relief: 2 }, () => std(o.pop, 0.9)),
    linen: real('rough_linen', '#efece6', { relief: 1.6 }, () => std('#f3f0ea', 0.95)),
    rug: real('curly_teddy_natural', o.rug, { relief: 1.5 }, () => std(o.rug, 1)),
    curtain: real('rough_linen', shade(o.rug, 0.04), sheer(o), () => std(shade(o.rug, 0.04), 1, 0, sheer(o))),
    leaf: std('#4c6b45', 0.75, 0, { side: THREE.DoubleSide }),
    pot: std(shade(o.accent, 0.08), 0.8),
    stone: std(o.stone || '#d9d6d0', 0.25),
    glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(o.evening ? '#ffd9a0' : '#fff6e6').multiplyScalar(o.evening ? 3.2 : 1.1) }),
    dimmed: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffcf98').multiplyScalar(0.7) }), // приглушённая люстра
    sky: new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(o.evening ? 0.8 : 2.8), map: windowView(o.evening) || viewTexture(o.evening) }),
    glass: std('#ffffff', 0.05, 0, { transparent: true, opacity: 0.1 }),
  }; }
}

// ---------- геометрия ----------
// Развёртка в метрах: рисунок материала одного масштаба на всех предметах, волокна вдоль длинной стороны
function metricUV(geo, size, shift = 0) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  const at = [p.getX.bind(p), p.getY.bind(p), p.getZ.bind(p)];
  for (let i = 0; i < p.count; i++) {
    const a = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))];
    const face = a.indexOf(Math.max(...a));
    const [s, l] = [0, 1, 2].filter(k => k !== face).sort((x, y) => size[x] - size[y]);
    uv.setXY(i, at[s](i) + shift * 0.37, at[l](i) + shift * 0.61); // у oak_veneer волокна идут по вертикали картинки
  }
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export function put(parent, geo, x, y, z, mat, size) {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.userData.size = size;
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Мягкая деталь. n: 2 шар, 3-4 диванная подушка со швом, от 5 обитый блок с кантом. */
export function puff(parent, w, h, d, x, y, z, mat, { n = 5, dome = 0.14 } = {}) {
  const seed = x * 7 + z * 5 + y;
  if (n >= 5 && n < 12 && Math.min(w, h, d) > 0.1 && mat.userData.cloth) return put(parent, padded(w, h, d, { r: Math.min(w, h, d) * (n > 7 ? 0.24 : 0.32), crown: h * clamp(dome * 0.55, 0.03, 0.12), seed }), x, y + h / 2, z, mat, [w, h, d]);
  if (n > 3 && n < 5 && dome >= 0.4 && Math.min(w, d) > 0.3 && mat.userData.cloth !== false) return put(parent, pillowGeometry(w, h * 1.1, d, seed), x, y + h / 2, z, mat, [w, h, d]);
  const geo = new THREE.BoxGeometry(2, 2, 2, 22, 10, 22), p = geo.attributes.position, nor = geo.attributes.normal;
  const pow = v => Math.sign(v) * Math.abs(v) ** (n - 1), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i), b = p.getY(i), c = p.getZ(i);
    const k = (Math.abs(a) ** n + Math.abs(b) ** n + Math.abs(c) ** n) ** (-1 / n);
    const X = a * k, Y = b * k, Z = c * k;
    const bulge = 1 - dome + dome * Math.cos(X * 1.45) * Math.cos(Z * 1.45);
    const fold = 0.012 * Math.sin(X * 7 + Z * 3) * Math.sin(Z * 6 - X * 2);
    p.setXYZ(i, X * w / 2, Y * h / 2 * (bulge + fold), Z * d / 2);
    v.set(pow(X) / w, pow(Y) / h, pow(Z) / d).normalize();
    nor.setXYZ(i, v.x, v.y, v.z);
  }
  metricUV(geo, [w, h, d]);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y + h / 2, z);
  mesh.userData.size = [w, h, d];
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

const grainShift = (parent, x, y, z) => { const p = parent.position, v = Math.sin((x + p.x) * 127.1 + y * 311.7 + (z + p.z) * 74.7) * 43758.5; return (v - Math.floor(v)) * 10; };
export function box(parent, w, h, d, x, y, z, mat, r = 0.012) {
  // Обитые детали: скруглённый блок из ткани выглядит надутым пластиком
  if (r >= 0.028 && mat.userData.cloth) return put(parent, padded(w, h, d, { r, crown: Math.min(0.012, Math.min(w, h, d) * 0.06), seed: x * 7 + z * 5 + y }), x, y + h / 2, z, mat, [w, h, d]);
  const geo = r > 0
    ? new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01))
    : new THREE.BoxGeometry(w, h, d);
  // Каждая доска выпилена из своего места: иначе рисунок дерева повторялся бы на всех дверцах и рейках
  metricUV(geo, [w, h, d], mat.userData.grain ? grainShift(parent, x, y, z) : 0);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y + h / 2, z); // y: низ предмета
  mesh.userData.size = [w, h, d];
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function cyl(parent, r1, r2, h, x, y, z, mat, seg = 24) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat);
  mesh.position.set(x, y + h / 2, z);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

// Прямоугольник со скруглёнными углами
export function outline(Kind, a, b, r) {
  const s = new Kind();
  s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.absarc(a - r, -b + r, r, -Math.PI / 2, 0);
  s.lineTo(a, b - r); s.absarc(a - r, b - r, r, 0, Math.PI / 2);
  s.lineTo(-a + r, b); s.absarc(-a + r, b - r, r, Math.PI / 2, Math.PI);
  s.lineTo(-a, -b + r); s.absarc(-a + r, -b + r, r, Math.PI, Math.PI * 1.5);
  return s;
}
// Чаша: стенки толщиной rim и дно. Для ванны, раковины и поддона
export function tub(g, w, h, d, x, y, z, rim, deep, mat) {
  const r = Math.min(w, d) * 0.22, shape = outline(THREE.Shape, w / 2, d / 2, Math.min(0.05, r));
  shape.holes.push(outline(THREE.Path, w / 2 - rim, d / 2 - rim, r));
  raise(g, shape, h, x, y, z, mat);
  box(g, w - rim * 1.2, 0.02, d - rim * 1.2, x, y + h - deep, z, mat, 0);
}
// Точка, записанная дважды там, где прямая переходит в дугу, ломает фаску: деталь выходит с рваным краем
const tidy = (path, Kind) => new Kind(path.getPoints(20).filter((p, i, all) => p.distanceTo(all[(i + all.length - 1) % all.length]) > 1e-5));
export function raise(g, shape, h, x, y, z, mat, bevel = 0.006) {
  const clean = tidy(shape, THREE.Shape); clean.holes = shape.holes.map(q => tidy(q, THREE.Path));
  bevel = Math.min(bevel, h * 0.4); // тонкую деталь толстая фаска вывернула бы наизнанку
  const mesh = new THREE.Mesh(toCreasedNormals(new THREE.ExtrudeGeometry(clean, { depth: h - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 4, curveSegments: 20 }), 0.6), mat);
  mesh.rotation.x = -Math.PI / 2; mesh.position.set(x, y + bevel, z);
  mesh.castShadow = mesh.receiveShadow = true;
  g.add(mesh);
}

function legs(g, w, d, h, m, kind, inset = 0.07) {
  if (kind === 'plinth') return box(g, w - 0.12, h, d - 0.12, 0, 0, 0, m.dark, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (w / 2 - inset), z = sz * (d / 2 - inset);
    if (kind === 'metal') box(g, 0.025, h, 0.025, x, 0, z, m.metal, 0);
    else cyl(g, 0.022, 0.013, h, x, 0, z, m.wood, 12);
  }
}

function pillow(g, x, y, z, mat, tilt, s = 0.42) {
  const p = puff(g, s, 0.17, s, x, y + s / 2 - 0.085, z, mat, { n: 3.2, dome: 0.45 });
  p.rotation.x = Math.PI / 2 + tilt;
  return p;
}

/** Пальто или куртка на крючке: плечи, рукава, застёжка. top: высота крючка. */
function garment(g, x, top, z, wide, len, mat) {
  const s = new THREE.Shape(), a = wide / 2, y = -0.07;
  s.moveTo(-0.045, y); s.quadraticCurveTo(0, y - 0.03, 0.045, y); s.lineTo(a * 0.8, y - 0.07); s.quadraticCurveTo(a * 0.82, y - 0.3, a * 0.78, y - len * 0.45);
  s.lineTo(a * 0.95, y - len); s.quadraticCurveTo(0, y - len - 0.02, -a * 0.95, y - len); s.lineTo(-a * 0.78, y - len * 0.45); s.quadraticCurveTo(-a * 0.82, y - 0.3, -a * 0.8, y - 0.07); s.closePath();
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.045, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.022, bevelSegments: 5, curveSegments: 16 }), mat);
  body.position.set(x, top, z - 0.02); body.castShadow = body.receiveShadow = true; g.add(body);
  for (const k of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.043, Math.min(0.5, len * 0.62), 8, 16), mat);
    arm.position.set(x + k * (a * 0.8 + 0.01), top - 0.14 - Math.min(0.5, len * 0.62) / 2, z + 0.012); arm.rotation.z = k * 0.07; arm.scale.z = 0.8; arm.castShadow = arm.receiveShadow = true; g.add(arm);
    puff(g, 0.05, 0.05, 0.1, x + k * 0.04, top - 0.12, z + 0.01, mat, { n: 4, dome: 0.3 }).rotation.z = k * -0.5; // воротник
  }
}

/** Плюшевый мишка сидит, спиной к стене. s: 1 это 27 см. */
function teddy(g, x, y, z, s, m) {
  const ball = (r, u, v, t, sy = 1) => { const b = new THREE.Mesh(new THREE.SphereGeometry(r * s, 20, 16), m.teddy); b.scale.y = sy; b.position.set(x + u * s, y + v * s, z + t * s); b.castShadow = b.receiveShadow = true; g.add(b); };
  ball(0.068, 0, 0.072, 0, 1.1); ball(0.055, 0, 0.19, 0.005);
  for (const k of [-1, 1]) { ball(0.02, k * 0.042, 0.238, 0); ball(0.028, k * 0.045, 0.028, 0.07); ball(0.024, k * 0.07, 0.1, 0.03, 1.3); }
}

// Часть здания: стена вокруг, от пола до потолка, с тем же плинтусом
function structure(g, w, d, m) {
  box(g, w, H, d, 0, 0, 0, m.wall, 0.004);
  box(g, w + 0.036, 0.08, d + 0.036, 0, 0, 0, m.trim, 0);
}
// Сгиб отвёрнутого края одеяла
const bend = (g, len, r, y, z, mat) => { const q = cyl(g, r, r, len, 0, 0, 0, mat, 14); q.rotation.z = Math.PI / 2; q.position.set(0, y, z); };
const THROW = ['scandi', 'boho', 'mediterranean', 'provence', 'japandi', 'midcentury', 'oriental'];
const build = {
  column: structure, pier: structure, duct: structure,
  toilet(g, w, d, m) {
    if (isPlain()) { // карандашу хватает силуэта
      box(g, w, 0.4, 0.17, 0, 0.4, -d / 2 + 0.085, m.white, 0.03); cyl(g, 0.022, 0.022, 0.01, 0, 0.8, -d / 2 + 0.085, m.metal);
      const part = (k, long, h, y) => raise(g, outline(THREE.Shape, w * k / 2, long / 2, w * k * 0.46), h, 0, y, d / 2 - long / 2 - (1 - k) * 0.2, m.white, 0.008);
      part(0.86, d - 0.06, 0.39, 0); part(0.96, d - 0.19, 0.022, 0.392); part(0.97, d - 0.185, 0.024, 0.418); return;
    }
    const back = -d / 2, front = d / 2, a = w / 2, china = (rings, cap) => put(g, loft(rings, cap), 0, 0, 0, m.white);
    // Чаша: узкая у пола, расходится к ободу, сзади доходит до стены
    const bowl = (y, k, z1, n = 5) => ({ y, a: a * k, z0: back + 0.012, z1: front - z1, n, mid: 0.5 });
    china([bowl(0, 0.62, 0.15), bowl(0.012, 0.64, 0.142), bowl(0.12, 0.63, 0.142), bowl(0.2, 0.66, 0.125), bowl(0.28, 0.76, 0.08), bowl(0.335, 0.87, 0.035), bowl(0.37, 0.925, 0.014), bowl(0.39, 0.935, 0.01), bowl(0.398, 0.92, 0.016)]);
    // Сиденье и крышка с зазором между ними
    const ring = (y, k, crown) => ({ y, a: a * 0.95 * k, z0: back + 0.185, z1: front - 0.004 - a * (1 - k), n: 3.4, mid: 0.44, crown });
    china([ring(0.401, 0.97), ring(0.405, 0.99), ring(0.416, 0.99), ring(0.42, 0.97)]);
    china([ring(0.424, 0.965), ring(0.428, 0.99), ring(0.436, 1), ring(0.444, 0.985), ring(0.449, 0.94), ring(0.452, 0.8, 0.003)]);
    for (const s of [-1, 1]) { const q = cyl(g, 0.011, 0.011, 0.05, 0, 0, 0, m.white, 16); q.rotation.z = Math.PI / 2; q.position.set(s * 0.075, 0.43, back + 0.182); }
    // Бачок сужается книзу, крышка с тонкой тенью под ней
    const tank = (y, k, t) => ({ y, a: a * k, z0: back + 0.004, z1: back + t, n: 9, mid: 0.5 });
    const cistern = (rings, cap) => { const geo = loft(rings, cap); return put(g, geo, 0, 0, 0, m.white); };
    cistern([tank(0.392, 0.8, 0.145), tank(0.405, 0.85, 0.152), tank(0.6, 0.9, 0.16), tank(0.752, 0.94, 0.166)]);
    cistern([tank(0.756, 0.95, 0.168), tank(0.761, 0.985, 0.175), tank(0.778, 0.985, 0.175), tank(0.786, 0.965, 0.171), tank(0.789, 0.92, 0.162)]);
    cyl(g, 0.024, 0.024, 0.005, 0, 0.788, back + 0.088, m.metal, 28); box(g, 0.002, 0.0015, 0.044, 0.004, 0.793, back + 0.088, m.dark, 0);
  },
  basin: (g, w, d, m, k, fromBehind) => vanity(g, w, d, m, m.key, m.bath.vanity, m.look.mirror || m.bath.mirror, fromBehind, H),
  bath: (g, w, d, m, k, fromBehind) => bathtub(g, w, d, m, m.key, m.bath.tub, fromBehind, H),
  shower: (g, w, d, m, k, fromBehind) => showerBox(g, w, d, m, m.key, m.bath.shower, fromBehind, H),
  washer(g, w, d, m) {
    box(g, w, 0.85, d, 0, 0, 0, m.white, 0.015);
    box(g, w - 0.06, 0.09, 0.008, 0, 0.73, d / 2, m.metal, 0.003);
    box(g, 0.14, 0.05, 0.006, 0.12, 0.75, d / 2 + 0.005, m.screen, 0.003);
    for (const [r, z, mat] of [[0.2, 0.012, m.metal], [0.165, 0.022, m.screen]]) cyl(g, r, r, 0.02, 0, 0.4, d / 2 + z - 0.01, mat, 40).rotation.x = Math.PI / 2;
  },
  sofa(g, w, d, m, k) {
    if (k === 'plinth' || m.key === 'hitech') ledUnder(g, w - 0.06, d - 0.06, 0.12, m);
    legs(g, w, d, 0.13, m, k);
    box(g, w, 0.17, d, 0, 0.13, 0, m.fabric, 0.05);
    box(g, w, 0.52, 0.2, 0, 0.28, -d / 2 + 0.1, m.fabric, 0.08);
    for (const s of [-1, 1]) box(g, 0.17, 0.4, d, s * (w / 2 - 0.085), 0.2, 0, m.fabric, 0.07);
    const n = w > 1.9 ? 3 : 2, cw = (w - 0.36) / n;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + 0.18 + cw * (i + 0.5);
      puff(g, cw - 0.004, 0.2, d - 0.22, x, 0.28, 0.1, m.fabric, { n: 7 });
      puff(g, cw - 0.01, 0.2, 0.42, x, 0.56, -d / 2 + 0.27, m.fabric, { n: 5, dome: 0.25 }).rotation.x = Math.PI / 2 - 0.16;
    }
    pillow(g, -w / 2 + 0.44, 0.45, 0.02, m.pop, -0.32);
    pillow(g, w / 2 - 0.44, 0.45, 0.02, m.linen, -0.32);
    if (w > 1.7) { pillow(g, -w / 2 + 0.72, 0.45, 0.06, m.pattern || m.linen, -0.4, 0.36); pillow(g, w / 2 - 0.7, 0.45, 0.07, m.pattern || m.pop, -0.4, 0.36); }
    if (THROW.includes(m.key)) { // плед через подлокотник
      const x = w / 2 - 0.085;
      box(g, 0.21, 0.018, 0.5, x, 0.6, 0.14, m.rugPlain, 0.008);
      for (const [sx, drop] of [[1, 0.34], [-1, 0.14]]) box(g, 0.018, drop, 0.5, x + sx * 0.1, 0.612 - drop, 0.14, m.rugPlain, 0.008);
    }
  },
  armchair(g, w, d, m, k) {
    legs(g, w, d, 0.16, m, k === 'plinth' ? 'metal' : k);
    box(g, w, 0.14, d, 0, 0.16, 0, m.pop, 0.05);
    box(g, w, 0.56, 0.17, 0, 0.26, -d / 2 + 0.09, m.pop, 0.08).rotation.x = -0.1;
    for (const s of [-1, 1]) box(g, 0.12, 0.34, d - 0.06, s * (w / 2 - 0.06), 0.24, 0, m.pop, 0.055);
    box(g, w - 0.26, 0.16, d - 0.2, 0, 0.29, 0.07, m.pop, 0.06);
  },
  coffee(g, w, d, m, k) {
    if (k === 'plinth') box(g, w, 0.32, d, 0, 0, 0, m.wood, 0.02);
    else { legs(g, w, d, 0.36, m, k); box(g, w, 0.04, d, 0, 0.36, 0, m.wood, 0.015); }
    const y = k === 'plinth' ? 0.32 : 0.4;
    box(g, 0.28, 0.03, 0.2, -w / 5, y, 0.02, m.pop, 0.004);
    box(g, 0.24, 0.025, 0.17, -w / 5, y + 0.03, 0.02, m.linen, 0.004);
    cyl(g, 0.055, 0.04, 0.16, w / 4, y, -0.05, m.stone);
  },
  tv(g, w, d, m, k, fromBehind) {
    legs(g, w, d, 0.14, m, k);
    box(g, w, 0.36, d, 0, 0.14, 0, m.wood);
    for (let i = 0; i < 3; i++) box(g, w / 3 - 0.02, 0.32, 0.015, (i - 1) * w / 3, 0.16, d / 2, m.front, 0.004);
    const sw = Math.min(1.45, w * 0.8);
    // Экран висит на стене; если стена срезана со стороны камеры, срезан и он
    if (!fromBehind) { box(g, sw, sw * 0.57, 0.03, 0, 0.72, -d / 2 + 0.05, m.screen, 0.008); ledScreen(g, sw, sw * 0.57, 0.72, -d / 2 + 0.03, m); }
    cyl(g, 0.05, 0.07, 0.22, w / 2 - 0.18, 0.5, 0, m.pop);
  },
  bed(g, w, d, m, k) {
    legs(g, w, d, 0.12, m, k);
    box(g, w, 0.2, d, 0, 0.12, 0, m.wood, 0.02);
    if (m.head) m.head(g, w, d, m); else box(g, w + 0.06, 1.05, 0.12, 0, 0.1, -d / 2 + 0.04, k === 'wood' ? m.fabric : m.accentWood, 0.04);
    puff(g, w - 0.04, 0.27, d - 0.1, 0, 0.29, 0.05, m.linen, { n: 9, dome: 0.03 });
    ledUnder(g, w, d, 0.12, m);
    // Одеяло свисает с боков, край у подушек отвёрнут, сверху плед
    const len = d * 0.68, end = d / 2 + 0.005;
    put(g, drape(w - 0.02, len, 0.245, { seed: w * 5 }), 0, 0.605, end - len / 2, m.linen, [w, 0.27, len]);
    put(g, drape(w + 0.005, 0.24, 0.215, { foot: false, seed: 4 }), 0, 0.622, end - len + 0.11, m.linen, [w, 0.23, 0.24]);
    bend(g, w - 0.12, 0.016, 0.605, end - len - 0.008, m.linen);
    put(g, drape(w + 0.015, d * 0.25, 0.235, { foot: false, seed: 9 }), 0, 0.62, end - d * 0.24, m.pop, [w, 0.25, d * 0.25]);
    if (w < 1.3) { // односпальной хватает одной подушки
      puff(g, Math.min(0.62, w - 0.2), 0.2, 0.46, 0, 0.55, -d / 2 + 0.36, m.linen, { n: 3.4, dome: 0.4 }).rotation.x = 0.45;
      pillow(g, 0, 0.54, -d / 2 + 0.62, m.fabric, -0.45, 0.36);
    } else for (const s of [-1, 1]) {
      puff(g, w / 2 - 0.12, 0.2, 0.46, s * w / 4, 0.55, -d / 2 + 0.36, m.linen, { n: 3.4, dome: 0.4 }).rotation.x = 0.45;
      pillow(g, s * w / 5, 0.54, -d / 2 + 0.62, m.fabric, -0.45, 0.4);
    }
  },
  crib(g, w, d, m) { // спинки по коротким сторонам, решётка по длинным
    const h = 0.92, base = 0.36, n = Math.round(w / 0.085);
    for (const s of [-1, 1]) {
      box(g, 0.035, h, d, s * (w / 2 - 0.018), 0.02, 0, m.wood, 0.012);
      const z = s * (d / 2 - 0.02);
      box(g, w - 0.07, 0.04, 0.03, 0, h - 0.06, z, m.wood, 0.01);
      box(g, w - 0.07, 0.06, 0.03, 0, base - 0.08, z, m.wood, 0.008);
      for (let i = 1; i < n; i++) cyl(g, 0.007, 0.007, h - base - 0.06, -w / 2 + i * w / n, base - 0.02, z, m.wood, 10);
    }
    puff(g, w - 0.08, 0.13, d - 0.07, 0, base - 0.03, 0, m.linen, { n: 9, dome: 0.02 });
    puff(g, w * 0.5, 0.07, d - 0.08, w * 0.2, base + 0.09, 0, m.pop, { n: 8, dome: 0.12 });
    teddy(g, -w / 2 + 0.24, base + 0.09, -0.06, 0.85, m);
  },
  bunk(g, w, d, m, k) {
    const h = 1.72, tops = [0.42, 1.36], post = k === 'metal' ? m.metal : m.wood;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.06, h, 0.06, sx * (w / 2 - 0.03), 0, sz * (d / 2 - 0.03), post, 0.01);
    for (const [i, y] of tops.entries()) {
      for (const s of [-1, 1]) box(g, 0.03, 0.14, d - 0.12, s * (w / 2 - 0.03), y - 0.16, 0, post, 0.006);
      for (const s of [-1, 1]) box(g, w - 0.12, 0.14, 0.03, 0, y - 0.16, s * (d / 2 - 0.03), post, 0.006);
      box(g, w - 0.08, 0.02, d - 0.08, 0, y - 0.12, 0, m.wood, 0);
      puff(g, w - 0.12, 0.16, d - 0.12, 0, y - 0.1, 0, m.linen, { n: 9, dome: 0.03 });
      puff(g, w - 0.1, 0.1, d * 0.6, 0, y - 0.01, d * 0.17, i ? m.fabric : m.pop, { n: 8, dome: 0.08 });
      puff(g, w - 0.36, 0.13, 0.36, 0, y + 0.03, -d / 2 + 0.3, m.linen, { n: 3.4, dome: 0.4 });
    }
    for (const s of [-1, 1]) for (const y of [1.5, 1.64]) box(g, 0.025, 0.05, d - 0.12, s * (w / 2 - 0.03), y, 0, post, 0.006); // бортик наверху
    for (const y of [0.75, 1.5, 1.64]) box(g, w - 0.12, 0.05, 0.025, 0, y, -d / 2 + 0.03, post, 0.006);
    for (const y of [0.3, 0.58, 0.86, 1.14]) box(g, w * 0.46, 0.035, 0.03, w * 0.2, y, d / 2 - 0.03, post, 0.006); // лестница в ногах
    box(g, 0.035, h - 0.05, 0.04, -w * 0.03, 0, d / 2 - 0.03, post, 0.006);
  },
  coat(g, w, d, m, k) { // панель с крючками, скамья, под ней обувь, сверху полка
    const post = k === 'metal' ? m.metal : m.wood, back = -d / 2, n = Math.max(3, Math.round(w / 0.2)), rnd = seeded(31);
    box(g, w, 1.5, 0.022, 0, 0.44, back + 0.012, m.wood, 0.004);
    box(g, w, 0.035, d - 0.06, 0, 1.92, -0.03, m.wood, 0.006);
    for (const s of [-1, 1]) { box(g, 0.03, 0.42, d, s * (w / 2 - 0.015), 0, 0, post, 0.004); box(g, 0.02, 0.12, d - 0.16, s * (w / 2 - 0.03), 1.8, -0.07, post, 0.004); }
    box(g, w, 0.04, d, 0, 0.42, 0, m.wood, 0.006); box(g, w - 0.06, 0.02, d - 0.03, 0, 0.12, 0, m.wood, 0.004);
    puff(g, w - 0.04, 0.09, d - 0.04, 0, 0.45, 0.01, m.fabric, { n: 9, dome: 0.03 });
    for (let i = 0; i < n; i++) { const x = -w / 2 + (i + 0.5) * w / n; cyl(g, 0.012, 0.012, 0.07, x, 1.6, back + 0.055, m.metal, 12).rotation.x = Math.PI / 2; }
    // Пальто, шарф и сумка: крючки заняты не все
    if (n > 3) garment(g, -w / 2 + w / n * 2 + 0.04, 1.6, back + 0.1, 0.36, 0.72, m.pop);
    garment(g, -w / 2 + w / n * 0.5 + 0.1, 1.6, back + 0.13, 0.42, 0.98, m.fabric);
    box(g, 0.26, 0.24, 0.1, w / 2 - 0.2, 1.1, back + 0.09, m.wood, 0.03); for (const s of [-1, 1]) box(g, 0.012, 0.32, 0.012, w / 2 - 0.2 + s * 0.08, 1.32, back + 0.08, m.dark, 0);
    for (const [i, x] of [-w / 2 + 0.17, 0, w / 2 - 0.17].entries()) if (i !== 1 || w > 0.9) for (const s of [-1, 1]) { const shoe = puff(g, 0.085, 0.09, 0.25, x + s * 0.052, 0.135, 0.02, [m.dark, m.linen, m.pop][i], { n: 3.4, dome: 0.5 }); shoe.rotation.y = (rnd() - 0.5) * 0.1; }
    for (const [x, mat] of [[-w / 4, m.linen], [w / 5, m.fabric]]) box(g, 0.32, 0.17, d - 0.12, x, 1.955, -0.03, mat, 0.02);
  },
  console(g, w, d, m, k, fromBehind) {
    legs(g, w, d, 0.76, m, k === 'plinth' ? 'metal' : k, 0.05);
    box(g, w, 0.035, d, 0, 0.76, 0, m.wood, 0.008); box(g, w - 0.08, 0.1, d - 0.05, 0, 0.66, 0, m.front, 0.006);
    if (!fromBehind) { const r = Math.min(0.72, w - 0.1); mirrorShape(g, m.set.mirror || 'round', r, r * 1.1, 0, 1.06, -d / 2 + 0.02, m, m.metal); }
    vase(g, m.key, 0.06, 0.26, w / 2 - 0.16, 0.795, 0, m.pop); box(g, 0.16, 0.018, 0.11, 0.02, 0.795, 0.04, m.linen, 0.003);
    return tableLamp(g, m, -w / 2 + 0.15, 0.795, -0.01);
  },
  chest: (g, w, d, m) => dress(g, { type: 'chest', w, d }, m, new THREE.Vector3(w, drawn.chest.drawers(g, w, d, m), d))[0],
  toys(g, w, d, m) { // низкий ящик на три корзины: ребёнок достаёт сам
    const h = 0.46, c = w / 3, bins = [m.pop, m.linen, m.fabric];
    box(g, w, 0.02, d, 0, 0, 0, m.wood, 0.004); box(g, w, 0.025, d, 0, h - 0.025, 0, m.wood, 0.006); box(g, w, h, 0.015, 0, 0, -d / 2 + 0.008, m.wood, 0);
    for (let i = 0; i < 4; i++) box(g, 0.02, h - 0.02, d, -w / 2 + 0.01 + i * (w - 0.02) / 3, 0, 0, m.wood, 0.004);
    for (let i = 0; i < 3; i++) box(g, c - 0.05, 0.27, d - 0.05, (i - 1) * c, 0.022, 0.01, bins[i], 0.03);
    teddy(g, -w / 2 + 0.17, h, -0.02, 1, m);
    for (const [x, y, s, mat] of [[0.1, 0, 0.09, m.wood], [0.21, 0, 0.08, m.pop], [0.15, 0.09, 0.075, m.linen]]) box(g, s, s, s, x, h + y, 0, mat, 0.006);
  },
  night(g, w, d, m, k) {
    legs(g, w, d, 0.14, m, k, 0.05);
    box(g, w, 0.34, d, 0, 0.14, 0, m.wood);
    box(g, w - 0.03, 0.14, 0.015, 0, 0.17, d / 2, m.front, 0.004);
    box(g, w - 0.03, 0.14, 0.015, 0, 0.32, d / 2, m.front, 0.004);
    cyl(g, 0.012, 0.05, 0.2, 0, 0.48, 0, m.metal);
    cyl(g, 0.08, 0.12, 0.17, 0, 0.67, 0, m.glow).castShadow = false;
    return [0, 0.8, 0.05, 0.6];
  },
  wardrobe(g, w, d, m) {
    ledUnder(g, w, d + 0.06, 0.06, m, 'f');
    const h = Math.min(2.3, H - 0.05);
    box(g, w, h, d, 0, 0, 0, m.wood);
    const n = Math.max(2, Math.round(w / 0.5));
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (i + 0.5) * w / n;
      box(g, w / n - 0.008, h - 0.1, 0.02, x, 0.07, d / 2, m.front, 0.004);
      box(g, 0.014, 0.4, 0.025, x + (i % 2 ? -1 : 1) * (w / n / 2 - 0.05), 0.95, d / 2 + 0.02, m.metal, 0);
    }
  },
  shelf(g, w, d, m, k) {
    const h = 1.95, post = k === 'metal' ? m.metal : m.wood;
    for (const s of [-1, 1]) for (const z of [-1, 1])
      box(g, 0.03, h, 0.03, s * (w / 2 - 0.015), 0, z * (d / 2 - 0.015), post, 0);
    const rnd = seeded(23), mats = [m.pop, m.linen, m.front, m.fabric, m.stone];
    for (let i = 0; i < 5; i++) {
      const y = 0.1 + i * 0.455;
      box(g, w, 0.028, d, 0, y, 0, m.wood, 0.004);
      if (i) ledBoard(g, w - 0.08, d, y, 0.427, m);
      if (i === 4) break;
      let x = -w / 2 + 0.07;
      const end = x + (w - 0.14) * (0.35 + rnd() * 0.4);
      while (x < end) {
        const bw = 0.022 + rnd() * 0.03, bh = 0.19 + rnd() * 0.11;
        box(g, bw, bh, d * 0.62, x + bw / 2, y + 0.028, 0, mats[(rnd() * 5) | 0], 0.003);
        x += bw + 0.002;
      }
      cyl(g, 0.05, 0.075, 0.14 + rnd() * 0.1, w / 2 - 0.17, y + 0.028, 0, mats[(rnd() * 5) | 0]);
    }
  },
  dining(g, w, d, m, k) {
    legs(g, w, d, 0.71, m, k === 'plinth' ? 'metal' : k, 0.09);
    box(g, w, 0.04, d, 0, 0.71, 0, m.wood, 0.015);
    cyl(g, 0.17, 0.09, 0.07, 0, 0.75, 0, m.stone);
    cyl(g, 0.006, 0.006, H - 1.75, 0, 1.75, 0, m.dark, 8);
    cyl(g, 0.06, 0.22, 0.2, 0, 1.58, 0, m.metal);
    cyl(g, 0.17, 0.17, 0.01, 0, 1.585, 0, m.glow).castShadow = false;
    return [0, 1.5, 0, 1.3];
  },
  chair(g, w, d, m, k) {
    legs(g, w, d, 0.43, m, k === 'plinth' ? 'metal' : k, 0.045);
    box(g, w, 0.06, d, 0, 0.42, 0, m.fabric, 0.028);
    for (const s of [-1, 1]) box(g, 0.025, 0.42, 0.025, s * (w / 2 - 0.045), 0.44, -d / 2 + 0.03, k === 'wood' ? m.wood : m.metal, 0);
    box(g, w - 0.02, 0.24, 0.04, 0, 0.62, -d / 2 + 0.04, m.fabric, 0.018);
  },
  desk(g, w, d, m, k) {
    legs(g, w, d, 0.7, m, k === 'plinth' ? 'metal' : k);
    box(g, w, 0.035, d, 0, 0.7, 0, m.wood);
    box(g, 0.4, 0.13, d - 0.1, w / 2 - 0.26, 0.565, 0, m.front, 0.004);
    if (m.kids) homework(g, w, d, 0.735, m); else {
      box(g, 0.6, 0.35, 0.02, 0, 0.86, -d / 2 + 0.17, m.screen, 0.006);
      box(g, 0.05, 0.14, 0.03, 0, 0.735, -d / 2 + 0.15, m.metal, 0);
      box(g, 0.42, 0.015, 0.13, 0, 0.735, 0.06, m.dark, 0.004);
    }
    cyl(g, 0.07, 0.07, 0.015, -w / 2 + 0.17, 0.735, -d / 4, m.metal);
    cyl(g, 0.009, 0.009, 0.34, -w / 2 + 0.17, 0.75, -d / 4, m.metal, 8);
    cyl(g, 0.05, 0.1, 0.12, -w / 2 + 0.17, 1.08, -d / 4, m.glow).castShadow = false;
    return [-w / 2 + 0.17, 1.15, -d / 4 + 0.05, 0.5];
  },
  kitchen: (g, w, d, m) => kitchen(g, w, d, m, 'flat'),
  rug(g, w, d, m) {
    if (m.oval) {
      const s = new THREE.Shape().absellipse(0, 0, w / 2, d / 2, 0, Math.PI * 2), geo = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false, curveSegments: 64 });
      const uv = geo.attributes.uv, p = geo.attributes.position, whole = m.rug.map?.repeat.x === 1;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, whole ? p.getX(i) / w + 0.5 : p.getX(i), whole ? p.getY(i) / d + 0.5 : p.getY(i));
      const oval = new THREE.Mesh(geo, m.rug);
      oval.rotation.x = -Math.PI / 2; oval.position.y = 0.002; oval.receiveShadow = true;
      return void g.add(oval);
    }
    const geo = new THREE.BoxGeometry(w, 0.022, d);
    if (!m.rug.map || m.rug.map.repeat.x !== 1) metricUV(geo, [w, 0.022, d]); // рисунок ковра один на весь ковёр
    const mesh = new THREE.Mesh(geo, m.rug);
    mesh.position.y = 0.012;
    mesh.receiveShadow = true;
    g.add(mesh);
  },
  lamp: (g, w, d, m) => floorLamp(g, m.set.lamp || m.key, m),
  plant(g, w, d, m) {
    const r = Math.min(w, d) / 2, rnd = seeded(5);
    cyl(g, r * 0.62, r * 0.46, 0.34, 0, 0, 0, m.pot);
    cyl(g, r * 0.56, r * 0.56, 0.01, 0, 0.335, 0, m.dark);
    for (let i = 0; i < 26; i++) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), m.leaf);
      const a = i * 2.4, h = 0.55 + rnd() * 0.75, out = r * (0.25 + rnd() * 0.75);
      leaf.scale.set(0.055, 0.006, 0.15 + rnd() * 0.05);
      leaf.position.set(Math.cos(a) * out, h, Math.sin(a) * out);
      leaf.rotation.set(0.5 - rnd() * 0.9, Math.PI / 2 - a, 0, 'YXZ');
      leaf.castShadow = true;
      g.add(leaf);
      const from = new THREE.Vector3(0, 0.33, 0), dir = leaf.position.clone().sub(from);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.006, dir.length(), 5), m.leaf);
      stem.position.copy(from).addScaledVector(dir, 0.5);
      stem.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      g.add(stem);
    }
  },
};

// Шкаф с дверцами выбранного рисунка. slide: две-три широкие раздвижные двери
function wardrobe(g, w, d, m, door, slide) {
  ledUnder(g, w, d + 0.06, 0.06, m, 'f');
  const h = Math.min(2.3, H - 0.05), n = slide ? Math.max(2, Math.round(w / 0.85)) : Math.max(2, Math.round(w / 0.5)), c = w / n;
  box(g, w, h, d - 0.02, 0, 0, -0.01, m.wood);
  for (let i = 0; i < n; i++) door(g, -w / 2 + (i + 0.5) * c, c, h - 0.12, d / 2 + (slide && i % 2 ? 0.012 : 0), m, i % 2 ? -1 : 1);
}
// Кухня: холодильник с краю, дальше мойка, рабочее место и плита под вытяжкой (порядок в kitchenParts).
// kind: гладкие фасады, филёнки, рифлёный низ или открытые полки сверху
function kitchen(room, W, d, m, kind) {
  const { fridge, x: mid, w, c, sink, hob, n, at } = room.userData.parts, z = d / 2 - 0.02, back = -d / 2;
  const g = new THREE.Group(); // всё, кроме холодильника, считаем от середины столешницы
  g.position.x = mid;
  room.add(g);
  if (fridge) fridgeColumn(room, fridge.x, fridge.w, d, m);
  box(g, w, 0.08, d - 0.08, 0, 0, -0.04, m.dark, 0);
  // Под мойкой корпус ниже, а в столешнице вырез: у чаши настоящая глубина
  const sx = at(sink), sw = Math.min(0.5, c - 0.06), sd = 0.38;
  for (const [a, b, top] of [[-w / 2, sx - c / 2, 0.86], [sx - c / 2, sx + c / 2, 0.66], [sx + c / 2, w / 2, 0.86]]) if (b - a > 0.01) box(g, b - a, top - 0.08, d - 0.02, (a + b) / 2, 0.08, -0.01, m.wood, 0);
  box(g, c, 0.2, 0.012, sx, 0.66, d / 2 - 0.026, m.wood, 0); for (const s of [-1, 1]) box(g, 0.012, 0.2, d - 0.03, sx + s * (c / 2 - 0.006), 0.66, -0.01, m.wood, 0);
  const slab = outline(THREE.Shape, w / 2, d / 2, 0.002), cut = outline(THREE.Path, sw / 2, sd / 2, 0.02);
  slab.holes.push(new THREE.Path(cut.getPoints(8).map(p => new THREE.Vector2(p.x + sx, p.y - 0.02))));
  raise(g, slab, 0.035, 0, 0.86, 0, m.stone, 0.004);
  for (const s of [-1, 1]) { box(g, 0.006, 0.2, sd + 0.02, sx + s * (sw / 2 + 0.006), 0.675, 0.02, m.steel, 0); box(g, sw + 0.02, 0.2, 0.006, sx, 0.675, 0.02 + s * (sd / 2 + 0.006), m.steel, 0); }
  box(g, sw + 0.02, 0.006, sd + 0.02, sx, 0.672, 0.02, m.steel, 0); cyl(g, 0.04, 0.04, 0.004, sx, 0.678, 0.02, m.sinkIn, 28);
  box(g, w, 0.56, 0.015, 0, 0.895, back + 0.01, m.splash, 0);
  for (let i = 0; i < n; i++) {
    const x = at(i), oven = i === hob;
    if (oven || kind !== 'fluted') box(g, c - 0.008, 0.74, 0.018, x, 0.1, z, oven ? m.screen : m.front, 0.003);
    else FRONTS.ribs(g, c - 0.012, 0.74, x, 0.1, z - 0.006, m.front, 0.03);
    if (kind === 'shaker' && !oven) { FRONTS.frame(g, c - 0.03, 0.7, x, 0.12, z + 0.012, m.wood, 0.06); cyl(g, 0.014, 0.014, 0.025, 0, 0, 0, m.metal, 14).position.set(x + (i % 2 ? -1 : 1) * (c / 2 - 0.045), 0.74, z + 0.03); }
    else box(g, c * (oven ? 0.8 : 0.4), 0.012, 0.02, x, oven ? 0.72 : 0.79, d / 2 - 0.005, m.metal, 0);
  }
  // Верхний ряд прерывается над плитой: до вытяжки 70 см
  const hx = at(hob), under = (x, len, y) => { // свет на столешницу
    const strip = new THREE.Group();
    strip.position.x = x;
    g.add(strip);
    if (!ledShelf(strip, len - 0.04, y, back + 0.2, m) && kind !== 'open') box(strip, len - 0.08, 0.012, 0.03, 0, y + 0.007, back + 0.2, m.glow, 0).castShadow = false;
  };
  for (const [from, to] of [[0, hob], [hob + 1, n]].filter(([p, q]) => q > p)) {
    const len = (to - from) * c, x = (at(from) + at(to - 1)) / 2;
    if (kind === 'open') {
      const rnd = seeded(13 + from);
      for (const y of [1.45, 1.82]) {
        box(g, len - 0.06, 0.035, 0.24, x, y, back + 0.13, m.wood, 0.004);
        for (let u = -len / 2 + 0.1; u < len / 2 - 0.08; u += 0.13 + rnd() * 0.14) { const r = 0.03 + rnd() * 0.035; cyl(g, r, r * 0.8, 0.05 + rnd() * 0.15, x + u, y + 0.035, back + 0.13, [m.pop, m.white, m.stone, m.linen][(rnd() * 4) | 0], 20); }
      }
    } else for (let i = from; i < to; i++) wallUnit(g, c, at(i), 1.46, back, m, kind);
    under(x, len, kind === 'open' ? 1.438 : 1.44);
  }
  box(g, 0.3, 0.004, 0.06, hx, 1.596, back + 0.24, m.glow, 0).castShadow = false; // лампа вытяжки
  if (kind === 'open') { // купольная вытяжка с трубой до потолка
    box(g, c, 0.74, 0.015, hx, 1.455, back + 0.01, m.splash, 0);
    box(g, c - 0.02, 0.06, 0.48, hx, 1.6, back + 0.25, m.steel, 0.006);
    box(g, 0.26, Math.max(0.1, H - 1.66), 0.24, hx, 1.66, back + 0.13, m.steel, 0.004);
  } else {
    box(g, c, 0.15, 0.015, hx, 1.455, back + 0.01, m.splash, 0);
    box(g, c - 0.01, 0.045, 0.42, hx, 1.6, back + 0.215, m.steel, 0.005);
    wallUnit(g, c, hx, 1.645, back, m, kind);
  }
  ledUnder(g, w - 0.04, d - 0.06, 0.075, m, 'f');
  // Плита, мойка и смеситель
  box(g, Math.min(0.54, c - 0.04), 0.008, 0.48, hx, 0.895, 0, m.screen, 0.003);
  for (const [u, v, r] of [[-0.11, -0.11, 0.07], [0.11, -0.11, 0.085], [-0.11, 0.11, 0.085], [0.11, 0.11, 0.07]]) cyl(g, r, r, 0.001, hx + u, 0.9032, v, m.dark, 32);
  cyl(g, 0.012, 0.012, 0.28, sx, 0.9, -0.22, m.metal, 10);
  box(g, 0.022, 0.022, 0.2, sx, 1.17, -0.13, m.metal, 0.008);
}
const TOP = 2.18; // верх шкафов и холодильника
function wallUnit(g, c, x, y, back, m, kind) {
  box(g, c, TOP - y, 0.34, x, y, back + 0.17, m.wood, 0);
  box(g, c - 0.008, TOP - y - 0.02, 0.018, x, y + 0.01, back + 0.345, m.front, 0.003);
  if (kind === 'shaker') FRONTS.frame(g, c - 0.03, TOP - y - 0.06, x, y + 0.03, back + 0.357, m.wood, 0.06);
}
function fridgeColumn(g, x, w, d, m) { // двухкамерный холодильник между боковинами
  box(g, w, TOP, d - 0.03, x, 0, -0.015, m.wood, 0);
  box(g, w - 0.03, 0.09, 0.02, x, 0, d / 2 - 0.04, m.dark, 0);
  for (const [y, h, grip] of [[0.1, 0.72, 0.42], [0.83, 1.33, 0.06]]) {
    box(g, w - 0.03, h, 0.03, x, y, d / 2 - 0.015, m.steel, 0.006);
    box(g, 0.018, 0.26, 0.03, x + w / 2 - 0.07, y + grip, d / 2 + 0.015, m.dark, 0.006);
  }
}

// ---------- отсканированные модели ----------
const HEIGHT = { plant: 1.35 };
const TALL = { dining: 0.75, desk: 0.75, coffee: 0.42, tv: 0.52, shelf: 1.95, chest: 0.85 };

// Книги и вазы на полках: доски находим лучом сверху вниз
function fillShelf(g, o, m) {
  const { x: w, z: d } = o.userData.size, rnd = seeded(31), mats = [m.pop, m.linen, m.front, m.fabric, m.stone, m.dark];
  const ray = new THREE.Raycaster(), n = new THREE.Vector3();
  o.updateMatrixWorld(true);
  [-0.32, 0, 0.32].forEach((f, col) => {
    ray.set(new THREE.Vector3(f * w, 3, 0.02), new THREE.Vector3(0, -1, 0));
    const boards = ray.intersectObject(o, true)
      .filter(h => n.copy(h.face.normal).transformDirection(h.object.matrixWorld).y > 0.8).map(h => h.point.y)
      .filter((y, i, a) => i === 0 || a[i - 1] - y > 0.15);
    if (!col) boards.slice(1).forEach(y => { // лента под доской, которая над этой полкой
      ray.set(new THREE.Vector3(f * w, y + 0.03, 0.02), new THREE.Vector3(0, 1, 0));
      const above = ray.intersectObject(o, true)[0];
      if (above) ledBoard(g, w - 0.06, d, above.point.y, above.point.y - y, m);
    });
    boards.slice(1).forEach((y, i) => {
      if ((i + col) % 4 === 3) return vase(g, m.key, 0.055, 0.2, f * w, y, 0, i % 2 ? m.pot : m.pop);
      let x = f * w - 0.12;
      const end = x + 0.12 + rnd() * 0.12;
      while (x < end) {
        const bw = 0.018 + rnd() * 0.026, bh = 0.17 + rnd() * 0.08;
        box(g, bw, bh, Math.min(0.2, d * 0.6), x + bw / 2, y, 0, mats[(rnd() * mats.length) | 0], 0.002);
        x += bw + 0.001;
      }
    });
  });
}


/** Ставит модель вместо простой формы. Возвращает [лампа] или null, если модели нет. */
function placeReal(g, it, m, styleKey, fromBehind) {
  const { type, w, d } = it;
  const o = itemModel(type, styleKey, HEIGHT[type] ? { h: HEIGHT[type] } : { w, maxD: d * 1.25, tall: TALL[type] }, m.look.wood, m.look);
  if (!o) return null;
  g.add(o);
  return dress(g, it, m, o.userData.size, fromBehind, o);
}

/** Предмет в форме, выбранной для варианта; null, если форма не выбрана или её ставит placeReal. */
function placeForm(g, it, m, style, fromBehind) {
  const { type, w, d } = it, name = m.set[type], form = FORMS[type]?.[name];
  if (!form || form.model) return form ? placeReal(g, it, m, style.key, fromBehind) || [build[type](g, w, d, m, style.legs, fromBehind)] : null;
  const draw = drawn[type]?.[name];
  if (type === 'wardrobe' && name !== 'flat') return [wardrobe(g, w, d, m, drawn.wardrobe.door[name], name === 'mirror')];
  if (type === 'kitchen' && name !== 'flat') return [kitchen(g, w, d, m, name)];
  if (type === 'plant' && draw) return [draw(g, w, d, m)];
  if (type === 'bed' && draw) { build.bed(g, w, d, { ...m, head: draw }, style.legs); return [null]; }
  if (!draw) return [build[type](g, w, d, m, style.legs, fromBehind)];
  const top = draw(g, w, d, m);
  return typeof top === 'number' ? dress(g, it, m, new THREE.Vector3(w, top, d), fromBehind) : [null];
}

/** Детский стол: книги, тетрадь и карандаши вместо экрана. */
function homework(g, w, d, top, m) {
  let x = w / 2 - 0.1;
  for (const [t, h, mat] of [[0.03, 0.24, m.pop], [0.022, 0.21, m.linen], [0.035, 0.25, m.fabric], [0.02, 0.2, m.front], [0.028, 0.23, m.pop]]) { box(g, t, h, 0.17, x, top, -d / 2 + 0.13, mat, 0.003); x -= t + 0.004; }
  box(g, 0.3, 0.012, 0.21, 0, top, 0.05, m.linen, 0.003).rotation.y = 0.12;
  cyl(g, 0.036, 0.032, 0.1, w * 0.12, top, -d / 2 + 0.13, m.pot);
  for (let i = 0; i < 5; i++) { const p = cyl(g, 0.004, 0.004, 0.16, w * 0.12 + (i - 2) * 0.011, top + 0.03, -d / 2 + 0.13, [m.pop, m.wood, m.dark][i % 3], 6); p.rotation.z = (i - 2) * -0.09; }
}

/** Вещи на столах и полках, экран над тумбой. o: готовая модель, если она есть. */
function dress(g, it, m, size, fromBehind, o) {
  const { type, w, d } = it, top = size.y;
  if (type === 'tv') {
    const sw = Math.min(1.45, w * 0.8);
    if (!fromBehind) { box(g, sw, sw * 0.57, 0.03, 0, top + 0.18, -d / 2 + 0.05, m.screen, 0.008); ledScreen(g, sw, sw * 0.57, top + 0.18, -d / 2 + 0.03, m); }
    ledUnder(g, w - 0.1, Math.min(d, size.z), 0.1, m);
    vase(g, m.key, 0.07, 0.26, w / 2 - 0.22, top, 0, m.pop); vase(g, m.key, 0.05, 0.16, w / 2 - 0.4, top, 0.03, m.pot);
  }
  if (type === 'coffee') onTable(g, m, size.x, top);
  if (type === 'shelf') {
    if (!FORMS.shelf[m.set.shelf]?.bare) vase(g, m.key, 0.08, 0.28, size.x * 0.22, top, 0, m.pop);
    if (o) fillShelf(g, o, m);
  }
  if (type === 'night') {
    cyl(g, 0.012, 0.05, 0.2, 0, top, 0, m.metal);
    cyl(g, 0.08, 0.12, 0.17, 0, top + 0.19, 0, m.glow).castShadow = false;
    return [[0, top + 0.32, 0.05, 0.6]];
  }
  if (type === 'chest') { // лампа с одного края, книги и ваза с другого
    vase(g, m.key, 0.06, 0.22, w / 2 - 0.17, top, -0.02, m.pop);
    if (w > 0.8) [m.linen, m.fabric, m.pop].forEach((mat, i) => { box(g, 0.24 - i * 0.02, 0.024, 0.17, w / 2 - 0.42, top + i * 0.024, 0.02, mat, 0.003).rotation.y = i * 0.12; });
    return [tableLamp(g, m, -w / 2 + 0.17, top, -0.02)];
  }
  if (type === 'desk' && m.kids) homework(g, Math.min(w, size.x), Math.min(d, size.z), top, m);
  else if (type === 'desk') {
    box(g, 0.6, 0.35, 0.02, 0, top + 0.12, -size.z / 2 + 0.17, m.screen, 0.006);
    box(g, 0.05, 0.14, 0.03, 0, top, -size.z / 2 + 0.15, m.metal, 0);
    box(g, 0.42, 0.015, 0.13, 0, top, 0.06, m.dark, 0.004);
    return [tableLamp(g, m, Math.min(w, size.x) / 2 - 0.16, top, -Math.min(d, size.z) / 2 + 0.17)];
  }
  if (type === 'dining') {
    tableDecor(g, m.key, size.x, top, m, m.look);
    return [[0, ceilingLight(g, m.set.ceiling || m.key, H, m, m.look, true), 0, 1.3]];
  }
  return [null];
}

function plane(w, h, mat) {
  const geo = new THREE.PlaneGeometry(w, h);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

// ---------- форма окна ----------
// Размер и место проёма берём с плана, меняется только рисунок: переплёт, верх, рама
const archRise = (w, h) => Math.min(w / 2, h * 0.42);
/** Контур остекления от нижней середины; у арки верх скруглён. */
function glassLine(Kind, w, h, kind, k = 0) {
  const s = new Kind(), a = w / 2 - k, y0 = k, side = h - archRise(w, h);
  s.moveTo(-a, y0); s.lineTo(a, y0);
  if (kind === 'arch') { s.lineTo(a, side); s.absellipse(0, side, a, archRise(w, h) - k, 0, Math.PI, false); } else { s.lineTo(a, h - k); s.lineTo(-a, h - k); }
  s.lineTo(-a, y0);
  return s;
}
/** Рама и переплёт. wide: остекление во всю стену. */
function sash(g, kind, w, h, x, y, m, wide) {
  const slim = ['panorama', 'grid'].includes(kind) && ['loft', 'minimal', 'hitech', 'japandi', 'midcentury'].includes(m.key), mat = slim ? m.dark : m.trim, t = kind === 'panorama' ? 0.035 : 0.05;
  const rim = glassLine(THREE.Shape, w + 0.05, h, kind); rim.holes.push(glassLine(THREE.Path, w + 0.05, h, kind, t));
  const q = new THREE.Mesh(new THREE.ExtrudeGeometry(rim, { depth: 0.07, bevelEnabled: false, curveSegments: 30 }), mat);
  q.position.set(x, y, -0.005); q.castShadow = q.receiveShadow = true; g.add(q);
  const side = h - archRise(w, h), up = (px, from, to, k = 0.04) => box(g, k, to - from, 0.05, x + px, y + from, 0.03, mat, 0.004), across = (at, k = 0.04, half = w / 2) => box(g, half * 2, k, 0.05, x, y + at, 0.03, mat, 0.004);
  if (kind === 'panorama') { if (wide) for (let k = 1, n = Math.max(2, Math.round(w / 1.6)); k < n; k++) up(-w / 2 + k * w / n, 0, h, 0.035); return; }
  const n = wide ? Math.max(2, Math.round(w / 0.8)) : w > 1.3 ? 3 : 2, roof = px => side + archRise(w, h) * Math.sqrt(Math.max(0, 1 - (px / (w / 2)) ** 2)) - 0.02;
  if (kind === 'grid') { // частая расстекловка
    const nx = Math.max(2, Math.round(w / 0.34)), ny = Math.max(3, Math.round(h / 0.4));
    for (let k = 1; k < nx; k++) up(-w / 2 + k * w / nx, 0, h, 0.022); for (let k = 1; k < ny; k++) across(k * h / ny, 0.022);
    return;
  }
  for (let k = 1; k < n; k++) { const px = -w / 2 + k * w / n; up(px, 0, kind === 'arch' ? roof(px) : kind === 'transom' ? h * 0.72 : h); }
  if (kind === 'arch') across(side - 0.02);
  if (kind === 'transom') { across(h * 0.72, 0.05); for (let k = 1; k < n * 2; k++) up(-w / 2 + k * w / (n * 2), h * 0.72, h, 0.024); }
}

// Локальные координаты стены: x вдоль, y вверх, z внутрь комнаты.
function wallFrame(i, W, L) {
  const g = new THREE.Group();
  if (i === 0) g.position.set(W / 2, 0, 0);
  if (i === 1) { g.position.set(W, 0, L / 2); g.rotation.y = -Math.PI / 2; }
  if (i === 2) { g.position.set(W / 2, 0, L); g.rotation.y = Math.PI; }
  if (i === 3) { g.position.set(0, 0, L / 2); g.rotation.y = Math.PI / 2; }
  return g;
}

/** Что занимает стену: отрезок вдоль неё и высота. По этому ищем место для картин и полотенец. */
const REACH = { chest: 1.28, wardrobe: 2.35, shelf: 2.1, kitchen: 2.3, tv: 1.75, bed: 1.2, coat: 2.15, console: 2.1, crib: 1, bunk: 1.85, toys: 0.8, sofa: 0.88, desk: 1.3, basin: 2.15, shower: 2.2, bath: 2.15, washer: 0.9, lamp: 1.7, plant: 1.5, toilet: 0.86, rug: 0 };
const pitch = len => Math.max(2, Math.round(len / 1.6)); // сколько молдингов или арок на стене
function wallUse(i, W, L, items, spots) {
  const len = i % 2 ? L : W, flip = i < 2 ? 1 : -1, near = [];
  for (const it of items) {
    const a = it.rot * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), hx = (it.w * c + it.d * s) / 2, hy = (it.w * s + it.d * c) / 2;
    const gap = [it.y - hy, W - it.x - hx, L - it.y - hy, it.x - hx][i];
    if (gap > 0.4 || it.type === 'rug') continue;
    const at = flip * ((i % 2 ? it.y : it.x) - len / 2), half = i % 2 ? hy : hx;
    near.push({ a: at - half, b: at + half, top: isBuilt(it) ? 9 : REACH[it.type] ?? 1, type: it.type, at });
  }
  return near.concat(spots.map(o => ({ a: o.x - o.w / 2 - (o.type === 'door' ? 0.1 : 0.45), b: o.x + o.w / 2 + (o.type === 'door' ? 0.1 : 0.45), top: 9 })));
}
/** Свободные от окон, дверей и кухни отрезки стены. */
function freeRuns(i, W, L, openings, items) {
  const len = i % 2 ? L : W, flip = i < 2 ? 1 : -1, spots = openings.filter(o => o.wall === i).map(o => ({ ...o, x: flip * (o.t - len / 2) })), runs = [];
  let at = -len / 2;
  for (const q of [...wallUse(i, W, L, items, []).filter(x => x.type === 'kitchen' || x.top === 9), ...spots.map(o => ({ a: o.x - o.w / 2 - (o.type === 'door' ? 0.12 : 0.5), b: o.x + o.w / 2 + (o.type === 'door' ? 0.12 : 0.5) })), { a: len / 2, b: len / 2 }].sort((x, y) => x.a - y.a)) { if (q.a - at > 0.05) runs.push([at, q.a]); at = Math.max(at, q.b); }
  return runs;
}
const longest = runs => runs.reduce((s, r) => (r[1] - r[0] > s[1] - s[0] ? r : s), [0, 0]);
function buildWall(i, W, L, m, style, isAccent, openings, evening, items, wet, isShow) {
  const g = wallFrame(i, W, L);
  const len = i % 2 ? L : W;
  const spots = openings.filter(o => o.wall === i).map(o => {
    const flip = i === 1 || i === 0 ? 1 : -1; // направление оси стены относительно плана
    return { ...o, x: flip * (o.t - len / 2) };
  });
  const busy = wallUse(i, W, L, items, spots);
  // В некоторых стилях плитка до пояса, выше краска; у ванны и душа плитка на всю высоту
  const dado = wet && !isAccent && BATHS[style.key].dado, low = dado && !busy.some(q => q.type === 'bath' || q.type === 'shower') ? dado : H;
  const wall = plane(len, low, isAccent ? m.accent : m.wall);
  wall.position.y = low / 2; wall.userData.wall = true;
  g.add(wall);
  if (low < H) {
    const up = plane(len, H - low, m.paint);
    up.position.y = (H + low) / 2; up.userData.wall = true;
    g.add(up);
    box(g, len, 0.035, 0.03, 0, low - 0.02, 0.015, m.trim, 0.008);
  }
  if (isAccent) ledCove(g, len - 0.06, H - 0.13, m); // лента под потолком подсвечивает акцентную стену
  if (wet) { if (!m.railed) m.railed = towelRail(g, len, style.key, m, busy); } else {
    const anchor = busy.find(q => ['sofa', 'bed', 'desk'].includes(q.type))?.at;
    const arch = isAccent && style.feature === 'arches', panel = (arch || style.feature === 'panels') && len / pitch(len);
    if (wallDecor(g, len, H, (!m.hung && m.set.art) || style.key, m, m.look, { busy, anchor, panel, arch: arch && Math.min(1.15, panel - 0.2), margin: arch ? panel - Math.min(1.15, panel - 0.2) + 0.28 : 0.3, second: m.hung })) m.hung = true;
  }
  const free = (a, b, y0, y1) => !spots.some(o =>
    b > o.x - o.w / 2 - 0.12 && a < o.x + o.w / 2 + 0.12 && (o.type === 'door' ? y0 < 2.2 : y1 > 0.7 && y0 < 2.4));

  if (isAccent && style.feature === 'slats')
    for (let x = -len / 2 + 0.04; x < len / 2 - 0.02; x += 0.075)
      if (free(x - 0.02, x + 0.02, 0, H)) box(g, 0.038, H, 0.028, x, 0, 0.014, m.accentWood, 0);
  if (style.feature === 'panels') {
    const n = pitch(len), c = len / n, mat = isAccent ? m.accentWood : m.trim;
    for (let k = 0; k < n; k++) {
      const x = -len / 2 + (k + 0.5) * c, w = c - 0.2;
      for (const [y, h] of [[0.2, 0.62], [1.0, Math.min(1.5, H - 1.2)]]) {
        if (!free(x - w / 2, x + w / 2, y, y + h)) continue;
        for (const s of [0, 1]) {
          box(g, w, 0.025, 0.02, x, y + s * (h - 0.025), 0.01, mat, 0.006);
          box(g, 0.025, h, 0.02, x + (s ? 1 : -1) * (w / 2 - 0.0125), y, 0.01, mat, 0.006);
        }
      }
    }
    box(g, len, 0.09, 0.07, 0, H - 0.09, 0.035, m.trim, 0.02);
  }
  if (isAccent && style.feature === 'arches') {
    const n = pitch(len), c = len / n;
    for (let k = 0; k < n; k++) {
      const x = -len / 2 + (k + 0.5) * c, w = Math.min(1.15, c - 0.2);
      if (busy.some(q => q.type === 'kitchen' && q.b > x - w / 2 - 0.05 && q.a < x + w / 2 + 0.05)) continue; // арка не режет фартук и шкафы
      if (free(x - w / 2, x + w / 2, 0.1, H)) archFrame(g, w, Math.min(2.3, H - 0.3), x, style.arch === 'pointed', m);
    }
  }

  if (style.feature === 'wainscot') for (const [a, b] of freeRuns(i, W, L, openings.map(o => (o.type === 'window' ? { ...o, w: Math.max(0.1, o.w - 0.99) } : o)), items)) { // деревянная обшивка до подоконника
    const n = Math.max(1, Math.round((b - a) / 0.11)), c = (b - a) / n, mat = isAccent ? m.accentWood : m.trim, top = 0.76;
    for (let k = 0; k < n; k++) box(g, c - 0.006, top, 0.018, a + (k + 0.5) * c, 0, 0.009, mat, 0.003);
    box(g, b - a, 0.035, 0.034, (a + b) / 2, top, 0.017, mat, 0.008);
  }
  if (isShow && style.feature === 'diagonal') { // тонкие рейки углом: рисунок занимает свободную часть стены
    const [a, b] = longest(freeRuns(i, W, L, openings, items)), w = b - a - 0.12, h = H - 0.24, x0 = a + 0.06, tone = isAccent ? m.look.accent : m.look.wall, mat = new THREE.MeshStandardMaterial({ color: shade(tone, new THREE.Color(tone).getHSL({}).l < 0.5 ? 0.13 : -0.13), roughness: 0.6 }); // чуть темнее или светлее стены, иначе рисунка не видно
    const strip = (x1, y1, x2, y2) => { const len = Math.hypot(x2 - x1, y2 - y1); if (len < 0.08) return; const q = box(g, len, 0.028, 0.016, 0, 0, 0, mat, 0.003); q.position.set((x1 + x2) / 2, (y1 + y2) / 2, 0.008); q.rotation.z = Math.atan2(y2 - y1, x2 - x1); };
    if (w > 0.8) { // линии под 45°, обрезанные по краю; в середине направление меняется
      const mid = x0 + w * 0.42, y0 = 0.12;
      const fill = (l, r, s) => { for (let c = -h; c < r - l; c += 0.46) { const p = Math.max(0, -c), e = Math.min(h, r - l - c); if (e > p) { const X = v => (s > 0 ? l + c + v : r - c - v); strip(X(p), y0 + p, X(e), y0 + e); } } };
      fill(x0, mid, 1); fill(mid, x0 + w, -1); strip(mid, y0, mid, y0 + h);
    }
  }
  if (isShow && style.feature === 'painted') { // крашеная арка за мебелью
    const [a, b] = longest(freeRuns(i, W, L, openings, items)), w = Math.min(2.4, (b - a) * 0.72), h = Math.min(H - 0.3, 2.3), rise = Math.min(w / 2, h * 0.55);
    if (w > 0.7) {
      const at = wallUse(i, W, L, items, []).find(q => ['sofa', 'bed', 'desk', 'tv', 'chest', 'dining'].includes(q.type))?.at, x = Math.min(b - w / 2 - 0.05, Math.max(a + w / 2 + 0.05, at ?? (a + b) / 2));
      const s = new THREE.Shape(); s.moveTo(-w / 2, 0.08); s.lineTo(w / 2, 0.08); s.lineTo(w / 2, h - rise); s.absellipse(0, h - rise, w / 2, rise, 0, Math.PI, false); s.lineTo(-w / 2, 0.08);
      const q = new THREE.Mesh(new THREE.ShapeGeometry(s, 48), m.painted ||= new THREE.MeshStandardMaterial({ color: shade(isAccent ? m.look.accent : m.look.wall, isAccent && new THREE.Color(m.look.accent).getHSL({}).l < 0.55 ? 0.14 : -0.14), roughness: 0.92 }));
      q.position.set(x, 0, 0.006); q.receiveShadow = true; g.add(q);
    }
  }

  // плинтус с разрывом у дверей
  let from = -len / 2;
  const doors = spots.filter(o => o.type === 'door').sort((a, b) => a.x - b.x);
  for (const o of [...doors, null]) {
    const to = o ? o.x - o.w / 2 - 0.05 : len / 2;
    if (to - from > 0.02) box(g, to - from, 0.08, 0.018, (from + to) / 2, 0, 0.009, isAccent && style.feature === 'slats' ? m.accentWood : m.trim, 0); // белый плинтус не просвечивает между рейками
    if (o) from = o.x + o.w / 2 + 0.05;
  }

  for (const o of spots) {
    if (o.type === 'door') {
      box(g, o.w + 0.14, 2.17, 0.05, o.x, 0, 0.025, m.trim, 0.006);
      if (o.glass || o.leaves === 2) { doorLeaves(g, o, m, evening); continue; }
      box(g, o.w, 2.08, 0.06, o.x, 0.005, 0.032, m.trim, 0.004);
      for (const [y, h] of [[0.2, 0.7], [1.1, 0.8]]) box(g, o.w - 0.3, h, 0.012, o.x, y, 0.064, m.trim, 0.005);
      box(g, 0.13, 0.02, 0.03, o.x + (o.hinge ? -1 : 1) * (o.w / 2 - 0.11), 1.0, 0.085, m.metal, 0.006);
      continue;
    }
    const y = 0.8, h = windowHeight(H), drop = Math.min(2.55, H - 0.18);
    const wide = o.w > len - 0.7; // остекление во всю стену: больше створок, шторам нет места
    const kind = windowKind(m, wide);
    outside(g, o.w, h, o.x, y, 0.012, m, kind);
    sash(g, kind, o.w, h, o.x, y, m, wide);
    box(g, o.w + 0.16, 0.03, 0.2, o.x, y - 0.03, 0.1, m.trim, 0.006);
    if (!wide) for (const s of [-1, 1]) {
      const cw = 0.42, geo = new THREE.PlaneGeometry(cw, drop, 72, 8), p = geo.attributes.position, ph = o.x * 3 + s;
      for (let k = 0; k < p.count; k++) { // складки разной ширины: вверху собраны ровно, книзу расходятся
        const u = p.getX(k) / cw, low = 0.5 - p.getY(k) / drop, a = u * Math.PI * 11 + low * (0.9 * Math.sin(u * 9 + ph) + 0.5 * Math.sin(u * 23 + ph * 2));
        p.setZ(k, Math.sin(a) * (0.03 + 0.012 * low * Math.sin(u * 7 + ph)) + 0.006 * low * Math.sin(u * 40 + low * 5));
        p.setX(k, p.getX(k) + 0.007 * Math.sin(a * 2) * low);
      }
      geo.computeVertexNormals();
      const c = new THREE.Mesh(geo, m.curtain);
      c.position.set(o.x + s * (o.w / 2 + 0.2), drop / 2 + 0.025, 0.13);
      c.castShadow = c.receiveShadow = true;
      g.add(c);
    }
    if (!wide) cylRod(g, o.w + 1, o.x, drop + 0.04, 0.13, m.metal);
    g.add(daylight(o.w, h, o.x, y, evening));
  }
  return g;
}

// Вид за стеклом: у всех окон стены один горизонт, на высоте глаз
const windowKind = (m, wide) => (wide && m.look.windows === 'arch' ? 'transom' : m.look.windows || 'casement');
function outside(g, w, h, x, y, z, m, kind) {
  const sky = plane(w, h, m.sky);
  if (kind === 'arch') { sky.geometry.dispose(); sky.geometry = new THREE.ShapeGeometry(glassLine(THREE.Shape, w, h, kind), 30).translate(0, -h / 2, 0); }
  const p = sky.geometry.attributes.position, uv = sky.geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + p.getX(i)) / 7 + 0.5, (y + h / 2 + p.getY(i)) / 3);
  sky.position.set(x, y + h / 2, z); sky.userData.wall = true; // солнце проходит насквозь
  g.add(sky);
}
// Небо, дальние дома и деревья, не в фокусе: рисунок 6 x 3 м, горизонт на середине
function viewTexture(evening) {
  const small = document.createElement('canvas'), big = document.createElement('canvas'), rnd = seeded(8);
  small.width = 240; small.height = 120; big.width = 1024; big.height = 512;
  const c = small.getContext('2d');
  c.scale(2, 2);
  const sky = c.createLinearGradient(0, 0, 0, 32);
  const [top, low, far, near, tree] = evening ? ['#101a2e', '#3c4c6d', '#1c2740', '#121b2d', '#0c1512'] : ['#c4def6', '#f3f8fc', '#cdd8e0', '#b9c5cb', '#9fb594'];
  sky.addColorStop(0, top); sky.addColorStop(1, low);
  c.fillStyle = sky; c.fillRect(0, 0, 120, 60);
  for (const [color, step, high] of [[far, 9, 9], [near, 14, 6]]) for (let x = -3; x < 120;) { // дома
    const w = step * (0.6 + rnd() * 0.7), h = high * (0.4 + rnd());
    c.fillStyle = color; c.fillRect(x, 31 - h, w, 40);
    if (evening) for (let i = 0; i < 9; i++) { c.fillStyle = rnd() < 0.6 ? '#ffcb7d' : '#ffe6bd'; if (rnd() < 0.55) c.fillRect(Math.round(x + 1 + rnd() * (w - 2)), Math.round(32 - h + rnd() * (h + 6)), 0.7, 0.7); }
    x += w + rnd() * 4;
  }
  c.fillStyle = tree;
  for (let x = 0; x < 124; x += 3) { c.beginPath(); c.arc(x, 41 + rnd() * 4, 3 + rnd() * 4, 0, 7); c.fill(); }
  c.fillRect(0, 43, 120, 20);
  const b = big.getContext('2d');
  b.imageSmoothingQuality = 'high'; b.drawImage(small, 0, 0, 1024, 512);
  const t = new THREE.CanvasTexture(big);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.MirroredRepeatWrapping; t.anisotropy = 4;
  return t;
}

// Двустворчатая или стеклянная дверь. За стеклом светло, как за окном
function doorLeaves(g, o, m, evening) {
  const n = o.leaves === 2 || o.swing === 'slide' ? 2 : 1, w = o.w / n, y = 0.02, h = 2.06, edge = 0.07;
  if (o.glass) {
    outside(g, o.w - edge, h - edge, o.x, y + edge / 2, 0.052, m);
  }
  for (let k = 0; k < n; k++) {
    const x = o.x - o.w / 2 + (k + 0.5) * w, slide = o.swing === 'slide', z = slide && k ? 0.09 : 0.07;
    if (o.glass) {
      for (const s of [-1, 1]) box(g, edge, h, 0.03, x + s * (w - edge) / 2, y, z, m.trim, 0.004);
      for (const at of [y, y + h - edge]) box(g, w - 2 * edge, edge, 0.03, x, at, z, m.trim, 0.004);
    } else {
      box(g, w - 0.006, h, 0.04, x, y, 0.04, m.trim, 0.004);
      for (const [at, high] of [[0.2, 0.7], [1.1, 0.8]]) box(g, w - 0.24, high, 0.012, x, at, 0.064, m.trim, 0.005);
    }
    // Ручки двух створок стоят рядом, у одной створки: напротив петель
    const side = n === 2 ? (k ? -1 : 1) : (o.hinge ? -1 : 1), hx = x + side * (w / 2 - (slide ? edge / 2 : o.glass ? edge / 2 : 0.09));
    if (slide) box(g, 0.018, 0.3, 0.025, hx, 0.95, z + 0.025, m.metal, 0.004);
    else box(g, 0.11, 0.02, 0.03, hx - side * 0.03, 1.0, z + 0.025, m.metal, 0.006);
  }
  if (!o.glass) return;
  g.add(daylight(o.w, h, o.x, y, evening));
}
// Свет неба из проёма
function daylight(w, h, x, y, evening) {
  const light = new THREE.RectAreaLight(evening ? '#5b74a8' : '#e6f0ff', evening ? 0.35 : 12, w, h);
  light.position.set(x, y + h / 2, 0.2);
  light.rotation.y = Math.PI;
  return light;
}

// Декоративная арка на стене: светлая ниша и рама вокруг неё
function archFrame(g, w, h, x, pointed, m) {
  const outline = (Kind, a, top) => {
    const s = new Kind(), side = top - a * (pointed ? 1.5 : 1);
    s.moveTo(-a, 0); s.lineTo(-a, side);
    if (pointed) { s.bezierCurveTo(-a, side + a * 0.75, -a * 0.35, side + a * 0.95, 0, top); s.bezierCurveTo(a * 0.35, side + a * 0.95, a, side + a * 0.75, a, side); }
    else s.absarc(0, side, a, Math.PI, 0, true);
    s.lineTo(a, 0); s.lineTo(-a, 0);
    return s;
  };
  const frame = outline(THREE.Shape, w / 2, h);
  const hole = outline(THREE.Path, w / 2 - 0.06, h - 0.07);
  frame.holes.push(hole);
  const add = (geo, mat, z) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0.1, z);
    mesh.castShadow = mesh.receiveShadow = true;
    g.add(mesh);
  };
  add(new THREE.ExtrudeGeometry(frame, { depth: 0.03, bevelEnabled: false, curveSegments: 24 }), m.trim, 0);
  add(new THREE.ShapeGeometry(outline(THREE.Shape, w / 2 - 0.06, h - 0.07), 24), m.niche, 0.004);
}

function cylRod(g, len, x, y, z, mat) {
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, len, 10), mat);
  rod.rotation.z = Math.PI / 2;
  rod.position.set(x, y, z);
  g.add(rod);
}

const CORNERS = [[1, 1], [0, 1], [0, 0], [1, 0]]; // доли W и L

const ACROSS = 72 * Math.PI / 180; // угол зрения по горизонтали

// Направление взгляда: по диагонали комнаты, но так, чтобы ближние стены не попадали в кадр
// Узкую комнату снимают вдоль: у диагонального кадра полкартинки занимала бы одна стена
const narrow = plan => !isWet(plan) && Math.min(plan.w, plan.l) <= 2.2 && Math.max(plan.w, plan.l) >= 1.7 * Math.min(plan.w, plan.l);
function lookTurn(plan) {
  const { w, l } = plan;
  if (narrow(plan)) return w > l ? 0.2 : Math.PI / 2 - 0.2;
  return Math.min(Math.PI / 4 + 0.05, Math.max(Math.PI / 4 - 0.05, Math.atan2(l, w)));
}

// Расстояние по лучу до предмета на плане; 0, если камера внутри него
function hitItem(it, x, z, dx, dz) {
  const a = -it.rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), px = x - it.x, pz = z - it.y;
  const o = [px * c - pz * s, px * s + pz * c], d = [dx * c - dz * s, dx * s + dz * c];
  const half = [it.w / 2 + 0.12, it.d / 2 + 0.12];
  let near = 0, far = Infinity;
  for (const k of [0, 1]) {
    if (Math.abs(d[k]) < 1e-6) { if (Math.abs(o[k]) > half[k]) return Infinity; continue; }
    const t1 = (-half[k] - o[k]) / d[k], t2 = (half[k] - o[k]) / d[k];
    near = Math.max(near, Math.min(t1, t2)); far = Math.min(far, Math.max(t1, t2));
  }
  return near <= far ? near : Infinity;
}

/** Место камеры для угла: если мебель закрывает вид, камера отходит вдоль одной из ближних стен.
 *  blocked: какая доля кадра закрыта вплотную стоящей мебелью. */
function cameraSpot(plan, corner) {
  const { w, l } = plan, [cx, cz] = CORNERS[corner], turn = lookTurn(plan), rays = 36;
  let best = null;
  const attempt = (sx, sz) => {
    const x = cx ? w - 0.03 - sx : 0.03 + sx, z = cz ? l - 0.03 - sz : 0.03 + sz;
    let blocked = 0;
    for (let i = 0; i < rays; i++) {
      const a = turn + ((i + 0.5) / rays - 0.5) * ACROSS, dx = (cx ? -1 : 1) * Math.cos(a), dz = (cz ? -1 : 1) * Math.sin(a);
      let worst = 0;
      for (const it of plan.items) {
        if (it.type === 'rug') continue;
        const reach = ITEMS[it.type].tall ? (narrow(plan) ? 1.2 : 2.2) : it.type === 'lamp' || it.type === 'plant' ? 1.2 : 0.7;
        worst = Math.max(worst, 1 - hitItem(it, x, z, dx, dz) / reach);
      }
      blocked += worst / rays;
    }
    const cost = blocked + 0.06 * (sx + sz);
    if (!best || cost < best.cost - 1e-6) best = { x, z, blocked, cost };
  };
  const thin = narrow(plan);
  if (thin) for (let s = 0; s <= 0.3 * Math.max(w, l); s += 0.15) for (const k of [0.3, 0.4, 0.5]) w > l ? attempt(s, k * l) : attempt(k * w, s); // у торца, не вплотную к стене
  else attempt(0, 0);
  if (!thin) for (let s = 0.15; s <= 0.65 * Math.max(w, l); s += 0.15) {
    if (s <= 0.65 * w) attempt(s, 0);
    if (s <= 0.65 * l) attempt(0, s);
  }
  // Высокая мебель, которая всё равно заслоняет комнату, на этом виде не рисуется
  best.hidden = plan.items.filter(it => {
    const slim = it.type === 'lamp' || it.type === 'plant'; // торшер или цветок у самой камеры режет кадр пополам
    if (!ITEMS[it.type].tall && !slim) return false;
    let share = 0;
    for (let i = 0; i < rays; i++) {
      const a = turn + ((i + 0.5) / rays - 0.5) * ACROSS;
      if (hitItem(it, best.x, best.z, (cx ? -1 : 1) * Math.cos(a), (cz ? -1 : 1) * Math.sin(a)) < (thin ? 0.75 : slim ? 1.45 : 1.6)) share += 1 / rays;
    }
    return share > (isBuilt(it) ? 0.25 : 0.07); // колонну прячем, только если она закрывает четверть кадра
  });
  return best;
}
// Угол, из которого высокие предметы меньше всего закрывают комнату, а окна видны.
export const bestCorner = plan => cornerScores(plan).map((s, i) => s + childish(plan, i) + (narrow(plan) ? 8 * framed(plan, i) : 0)).reduce((best, s, i, all) => (s > all[best] ? i : best), 0);
// Детскую узнают по столу, игрушкам и кроватке: без них на картинке обычная спальня
const CHILD = ['toys', 'crib', 'bunk'];
const childish = (plan, i) => (plan.items.some(it => CHILD.includes(it.type)) ? 5 * framed({ ...plan, items: plan.items.filter(it => [...CHILD, 'desk'].includes(it.type)) }, i, cameraSpot(plan, i)) : 0);
/** Углы от лучшего к худшему; здесь важно ещё и то, сколько мебели попадает в кадр. Явно неудачных углов в списке нет. */
export function viewCorners(plan) {
  const scores = cornerScores(plan).map((s, i) => s + 4 * framed(plan, i) + facing(plan, i) + childish(plan, i)), order = [0, 1, 2, 3].sort((a, b) => scores[b] - scores[a]);
  return order.filter(i => scores[i] > scores[order[0]] - 2.5);
}
// Зеркало над умывальником видно, только если он повёрнут к камере
function facing(plan, corner) {
  const { x, z } = cameraSpot(plan, corner), it = plan.items.find(o => o.type === 'basin');
  if (!it) return 0;
  const a = it.rot * Math.PI / 180;
  return -Math.sin(a) * (x - it.x) + Math.cos(a) * (z - it.y) > 0.3 ? 1.5 : 0;
}
// Доля мебели, которая видна из угла: крупные предметы весят больше
function framed(plan, corner, { x, z, hidden } = cameraSpot(plan, corner)) {
  const [cx, cz] = CORNERS[corner], turn = lookTurn(plan);
  let seen = 0, all = 0;
  for (const it of plan.items) {
    if (it.type === 'rug') continue;
    const a = it.rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), k = Math.sqrt(it.w * it.d);
    for (const [u, v] of [[0, 0], [-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) {
      const px = it.x + u * it.w * c - v * it.d * s - x, pz = it.y + u * it.w * s + v * it.d * c - z;
      all += k;
      if (Math.abs(Math.atan2(pz * (cz ? -1 : 1), px * (cx ? -1 : 1)) - turn) < ACROSS / 2 && !hidden.includes(it)) seen += k;
    }
  }
  return all ? seen / all : 0;
}
function cornerScores(plan) {
  const { w, l } = plan;
  return CORNERS.map(([cx, cz], i) => {
    const X = cx * w, Z = cz * l;
    let score = -8 * cameraSpot(plan, i).cost;
    for (const it of plan.items) {
      const dist = Math.hypot(it.x - X, it.y - Z);
      const a = it.rot * Math.PI / 180, facing = [-Math.sin(a), Math.cos(a)];
      const big = ['sofa', 'bed', 'crib', 'bunk', 'kitchen'].includes(it.type);
      if (big) score += 1.6 * ((X - it.x) * facing[0] + (Z - it.y) * facing[1]) / (dist || 1);
    }
    for (const o of plan.openings) if (o.type === 'window') {
      const hidden = [cz === 0, cx === 1, cz === 1, cx === 0][o.wall];
      score += hidden ? -1.5 : 1;
    }
    return score;
  });
}

// Карандашный эскиз: бумажные поверхности и рёбра, проведённые дважды с лёгкой дрожью.
function toPencil(scene) {
  const paper = new THREE.MeshBasicMaterial({ color: '#fbfaf6', polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });
  const lead = new THREE.LineBasicMaterial({ color: '#3a4046', transparent: true, opacity: 0.62 });
  const meshes = [], rnd = seeded(41), halos = [];
  scene.traverse(o => { if (o.userData.halo) halos.push(o); });
  halos.forEach(o => o.removeFromParent());
  scene.traverse(o => { if (o.isMesh) meshes.push(o); });
  for (const mesh of meshes) {
    const size = mesh.userData.size;
    mesh.userData.shared = false;
    const edges = new THREE.EdgesGeometry(size ? new THREE.BoxGeometry(...size) : mesh.geometry, 24);
    const p = edges.attributes.position, pts = [];
    const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3();
    for (let i = 0; i < p.count; i += 2) {
      a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1);
      d.subVectors(b, a);
      const len = d.length(), long = len > 0.15, j = long ? 0.007 : 0.001;
      if (long) d.multiplyScalar(0.03 / len); else d.set(0, 0, 0);
      for (let k = 0; k < (long ? 2 : 1); k++) {
        const w = () => (rnd() - 0.5) * j * 2 * k;
        pts.push(a.x - d.x + w(), a.y - d.y + w(), a.z - d.z + w(), b.x + d.x + w(), b.y + d.y + w(), b.z + d.z + w());
      }
    }
    edges.dispose();
    mesh.material = paper;
    mesh.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)), lead));
  }
}

function dispose(scene) {
  scene.traverse(o => {
    if (o.userData.shared) return; // модели и материалы библиотеки живут до закрытия страницы
    o.geometry?.dispose();
    if (o.material) { if (!o.material.map?.userData.shared) o.material.map?.dispose(); o.material.bumpMap?.dispose(); o.material.dispose(); }
    o.shadow?.map?.dispose();
  });
}

const FREE = ['basin', 'sofa', 'armchair', 'chair', 'coffee', 'dining', 'desk', 'shelf', 'plant', 'night', 'lamp', 'bed', 'tv', 'chest'];
/** Границы предмета в его собственных осях. Широкое изголовье и светильник над столом не считаются. */
function drawnBox(g, it) {
  const box = new THREE.Box3(), part = new THREE.Box3(), back = new THREE.Matrix4();
  g.updateMatrixWorld(true);
  back.copy(g.matrixWorld).invert();
  g.traverse(o => {
    if (!o.isMesh || o.userData.halo || o.isLine) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    part.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld).applyMatrix4(back);
    if (it.type === 'bed' && part.max.x - part.min.x > it.w + 0.2 || it.type === 'bed' && Math.abs(part.min.x + part.max.x) / 2 > it.w / 2 + 0.03 || it.type === 'dining' && part.min.y > 1.3) return;
    box.union(part);
  });
  return box;
}
/** Модель не больше места, которое предмет занимает на плане: по нему проверены проходы. Без этого кресла и стулья входили в стену на 4-10 см. */
function fitFootprint(g, it) {
  if (!FREE.includes(it.type)) return;
  const box = drawnBox(g, it), k = (a, b, size) => Math.min(1, size / Math.max(0.01, b - a));
  if (box.isEmpty()) return;
  const sx = k(box.min.x, box.max.x, it.w), sz = k(box.min.z, box.max.z, it.d), keep = (a, b, half) => Math.max(0, -half - a) - Math.max(0, b - half);
  const dx = keep(box.min.x * sx, box.max.x * sx, it.w / 2), dz = keep(box.min.z * sz, box.max.z * sz, it.d / 2);
  g.scale.set(sx, 1, sz);
  g.position.add(new THREE.Vector3(dx, 0, dz).applyEuler(g.rotation));
}

/** Где можно встать для 360°: на свободном полу. Первое место лучшее, остальные на шаг или дальше от уже выбранных.
 *  near: точки, рядом с которыми место нужно обязательно (двери в другие комнаты). */
export function standSpots(plan, most = 5, near = []) {
  const { w, l } = plan, far = (it, x, z) => { // расстояние до предмета на плане
    const a = -it.rot * Math.PI / 180, dx = x - it.x, dz = z - it.y;
    return Math.hypot(Math.max(0, Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) - it.w / 2), Math.max(0, Math.abs(dx * Math.sin(a) + dz * Math.cos(a)) - it.d / 2));
  };
  const all = [];
  for (let i = 1; i < 30; i++) for (let k = 1; k < 30; k++) {
    const x = w * i / 30, z = l * k / 30;
    let score = -0.35 * Math.hypot(x - w / 2, z - l / 2) + 1.5 * Math.min(0.7, x, z, w - x, l - z), room = Math.min(x, z, w - x, l - z) - 0.05;
    for (const it of plan.items) if (it.type !== 'rug') {
      const tall = ITEMS[it.type].tall || isBuilt(it) || ['lamp', 'plant', 'shower'].includes(it.type), need = tall ? 0.9 : 0.45, d = far(it, x, z);
      score -= (tall ? 3 : 2) * Math.max(0, need - d) + (d ? 0 : 2); room = Math.min(room, d);
    }
    all.push({ x, z, score, room });
  }
  const top = list => list.reduce((a, b) => (!a || b.score > a.score ? b : a), null), out = [top(all)], apart = p => Math.min(...out.map(q => Math.hypot(q.x - p.x, q.z - p.z)));
  for (const n of near) {
    const p = all.filter(q => q.room > 0.22).sort((a, b) => Math.hypot(a.x - n.x, a.z - n.z) - Math.hypot(b.x - n.x, b.z - n.z))[0];
    if (p && apart(p) > 0.8) out.push(p);
  }
  while (out.length < most) { // самое далёкое от выбранных, но удобное место
    const free = all.filter(q => apart(q) > 1.1 && Math.min(q.x, q.z, w - q.x, l - q.z) > Math.min(0.6, w / 3.2, l / 3.2)), p = (free.some(q => q.room > 0.42) ? free.filter(q => q.room > 0.42) : free.filter(q => q.room > 0.3)).map(q => [q, Math.min(2.5, apart(q)) + q.score * 0.6]).sort((a, b) => b[1] - a[1])[0]?.[0];
    if (!p) break;
    out.push(p);
  }
  return out.map(({ x, z }) => ({ x, z }));
}
/** Видно ли место на полу из другого места: высокая мебель его закрывает. */
export function inSight(plan, a, b) {
  const len = Math.hypot(b.x - a.x, b.z - a.z) || 1, dx = (b.x - a.x) / len, dz = (b.z - a.z) / len;
  return !plan.items.some(it => (ITEMS[it.type].tall || isBuilt(it)) && hitItem({ ...it, w: it.w - 0.24, d: it.d - 0.24 }, a.x, a.z, dx, dz) < len - 0.05);
}
// closed: false для карандаша, 'quick' для быстрой картинки, 'traced' для честного расчёта света, 'around' для 360°
function buildScene(plan, style, look, corner, width, height, closed) {
  const { w: W, l: L } = plan, evening = !!look.evening, here = closed === 'around'; // зритель внутри: нужны все стены и вся мебель
  H = plan.h || ROOM_H;
  plainSoft(!closed);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(evening ? '#1b1c20' : shade(look.wall, -0.06));
  scene.environment = env;
  scene.environmentIntensity = evening ? 0.16 : 0.5;
  style = { ...style, floor: look.floor || style.floor, feature: look.feature || style.feature, metal: look.metal || style.metal }; // отделка, выбранная клиентом
  const wet = isWet(plan), m = materials(style, look, wet);
  m.kids = plan.items.some(it => ['toys', 'crib', 'bunk'].includes(it.type)) || plan.items.some(it => it.type === 'bed' && it.w < 1.3) && plan.items.some(it => it.type === 'desk');
  m.teddy = new THREE.MeshStandardMaterial({ color: '#b08d68', roughness: 1 });
  const set = look.set || {}, rugKey = set.rug || style.key, oval = set.rugShape === 'oval' && ['plain', 'border', 'lines', 'blocks', 'scandi'].includes(rugKey); // set: формы и декор этого варианта (design.js)
  Object.assign(m, { key: style.key, look, set, oval, bath: { ...BATHS[style.key], ...set }, rugPlain: m.rug, pattern: rugMaterial(rugKey, look, 0.45, 0.45, true) });
  // Подсветка: цветная у зеркала, экрана и потолка, под мебелью своя, обычно белая
  const led = (color, k = 1.3) => ({ color, traced: closed === 'traced', evening: evening && !!closed, halo: evening ? 2.6 : 1.9, power: (evening ? 9 : 16) * k, mat: new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.5) }) });
  const low = { white: '#f2f6ff', warm: '#ffd6a0', same: look.led }[look.ledFurn];
  m.led = look.ledMode === 'on' && look.led ? led(look.led, 2.4) : null;
  m.low = low ? led(low) : null;
  if (wet) style = { ...style, feature: '' }; // дерево и панели у воды не показываем

  const floor = plane(W, L, m.floor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(W / 2, 0, L / 2);
  const ceiling = plane(W, L, m.ceiling);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(W / 2, H, L / 2);
  scene.add(floor, ceiling);

  const [cx, cz] = CORNERS[corner], spot = cameraSpot(plan, corner);
  const seen = [cz === 1, cx === 0, cz === 0, cx === 1]; // стены напротив камеры
  if (narrow(plan)) seen[W > L ? (cz ? 2 : 0) : cx ? 1 : 3] = true; // при взгляде вдоль видна и ближняя длинная стена
  // акцентная стена: видимая, предпочтительно без окон
  const visible = [0, 1, 2, 3].filter(i => seen[i]);
  const windows = i => plan.openings.filter(o => o.wall === i).length;
  const accent = visible.sort((a, b) => windows(a) - windows(b) || (b % 2 ? L : W) - (a % 2 ? L : W))[0];
  const run = i => { const [a, b] = longest(freeRuns(i, W, L, plan.openings, plan.items)); return b - a + (i === accent ? 0.8 : 0); };
  const show = [...visible].sort((a, b) => run(b) - run(a))[0]; // рисунок на стене виден там, где больше свободного места
  for (const i of (here ? [0, 1, 2, 3] : [...visible]).sort((a, b) => (b === accent) - (a === accent) || seen[b] - seen[a])) scene.add(buildWall(i, W, L, m, style, i === accent, plan.openings, evening, plan.items, wet, i === show));
  let lampY = H - 0.35;
  if (!wet) ceilingDecor(scene, style.key, W, L, H, m);
  if (!wet && !plan.items.some(it => it.type === 'dining')) {
    const g = new THREE.Group();
    g.position.set(W / 2, 0, L / 2);
    lampY = ceilingLight(g, m.set.ceiling || style.key, H, evening ? { ...m, glow: m.dimmed } : m, look);
    scene.add(g);
  }

  // Для честного расчёта света комната замкнута: ближние стены видны только изнутри
  if (closed && !here) for (const i of [0, 1, 2, 3].filter(k => !seen[k])) {
    const g = wallFrame(i, W, L), len = i % 2 ? L : W, wall = plane(len, H, m.wall);
    wall.position.y = H / 2; wall.userData.wall = true;
    g.add(wall);
    for (const o of plan.openings.filter(q => q.wall === i && (q.type === 'window' || q.glass))) { // окно за спиной тоже светит и видно в зеркале
      const x = (i < 2 ? 1 : -1) * (o.t - len / 2), y = o.type === 'window' ? 0.8 : 0.02, h = o.type === 'window' ? windowHeight(H) : 2.06;
      const kind = o.type === 'window' ? windowKind(m, o.w > len - 0.7) : '';
      outside(g, o.w, h, x, y, 0.012, m, kind);
      if (kind) sash(g, kind, o.w, h, x, y, m, o.w > len - 0.7);
      g.add(daylight(o.w, h, x, y, evening));
    }
    scene.add(g);
  }

  for (const it of plan.items) {
    if (!here && spot.hidden.includes(it)) continue;
    const g = new THREE.Group();
    if (it.type === 'rug') m.rug = rugMaterial(rugKey, look, it.w, it.d, false, m.oval) || m.rugPlain;
    if (it.type === 'bath') bathMat(g, it.w, it.d, style.key, m, look);
    if (it.type === 'bed') g.userData.side = Math.min(...(it.rot % 180 ? [it.y, L - it.y] : [it.x, W - it.x]));
    if (it.type === 'kitchen') g.userData.parts = kitchenParts(it, plan);
    const a = it.rot * Math.PI / 180;
    const [ex, ez] = narrow(plan) ? [spot.x, spot.z] : [cx * W, cz * L];
    const fromBehind = !here && -Math.sin(a) * (ex - it.x) + Math.cos(a) * (ez - it.y) < 0;
    const real = placeForm(g, it, m, style, fromBehind) || placeReal(g, it, m, style.key, fromBehind);
    const lamp = real ? real[0] : build[it.type](g, it.w, it.d, m, style.legs, fromBehind);
    g.position.set(it.x, 0, it.y);
    g.rotation.y = -it.rot * Math.PI / 180;
    if (lamp && evening) {
      const p = new THREE.PointLight('#ffc078', lamp[3] * 4.5, 7, 1.8);
      p.position.set(lamp[0], lamp[1], lamp[2]);
      g.add(p);
    }
    fitFootprint(g, it);
    g.userData.item = it;
    scene.add(g);
  }

  if (evening) { // вечером главные лампы и LED, верхний свет приглушён; без них он остаётся рабочим
    const cosy = plan.items.some(it => ['lamp', 'night', 'dining', 'chest', 'desk', 'console'].includes(it.type)) || !!m.led || !!m.low;
    const main = new THREE.PointLight(wet ? '#ffe0b8' : '#ffcf98', wet ? 3 : cosy ? 1.2 : 6, 0, 1.8);
    main.position.set(W / 2, lampY, L / 2);
    scene.add(main);
  }
  const room = { w: W, h: H, l: L, evening, albedo: [0, 1, 2, 3].map(i => (i === accent ? look.accent : look.wall)).concat(look.floorColor, '#e4e3df'), sun: closed && !evening ? sunbeam(scene, plan, seen, wet && !here, look.windows === 'arch') : null };
  // В комнате нет окон (часто в ванной): днём светит потолочная панель, иначе будет темнота
  if (closed && !evening && !plan.openings.some(o => o.type === 'window' || o.glass)) {
    const side = Math.min(W, L) * 0.5, panel = new THREE.RectAreaLight('#fff1e0', 9, side, side);
    panel.position.set(W / 2, H - 0.03, L / 2);
    panel.rotation.x = -Math.PI / 2;
    const lens = plane(side, side, new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 8.6, 8) }));
    lens.position.set(W / 2, H - 0.02, L / 2); lens.rotation.x = Math.PI / 2;
    scene.add(panel, lens);
  }

  // Камера стоит внутри комнаты. Угол зрения уже угла комнаты, поэтому ближние стены не попадают в кадр.
  const aspect = width / height, turn = lookTurn(plan);
  const camera = new THREE.PerspectiveCamera(2 * Math.atan(Math.tan(ACROSS / 2) / Math.max(aspect, 1.5)) * 180 / Math.PI, aspect, 0.05, 40);
  const vx = (cx ? -1 : 1) * Math.cos(turn), vz = (cz ? -1 : 1) * Math.sin(turn);
  // Как на снимках интерьеров: камера смотрит ровно, поэтому стены и двери не заваливаются. Чтобы был виден пол, кадр сдвинут вниз
  const eye = 1.6, down = (wet ? 0.42 : 0.2) / Math.tan(camera.fov * Math.PI / 360) / 2;
  camera.setViewOffset(width, height, 0, down * height, width, height);
  const stand = back => {
    camera.position.set(spot.x - vx * back, eye, spot.z - vz * back);
    camera.lookAt(camera.position.x + vx, eye, camera.position.z + vz);
    camera.updateMatrixWorld();
  };
  // Края комнаты со стороны камеры не должны попасть в кадр: проверяем точки на полу, потолке и в дальних углах
  const inside = () => {
    const px = cx ? W : 0, pz = cz ? L : 0, rim = [];
    for (let k = 0; k <= 1; k += 0.01) for (const y of [0, H]) rim.push([px, y, k * L], [k * W, y, pz]);
    for (let y = 0; y <= H; y += 0.25) rim.push([px, y, L - pz], [W - px, y, pz]);
    return rim.every(r => {
      const p = new THREE.Vector3(...r);
      if (p.clone().applyMatrix4(camera.matrixWorldInverse).z > -0.05) return true;
      p.project(camera);
      return Math.abs(p.x) >= 1 || Math.abs(p.y) >= 1;
    });
  };
  stand(0);
  if (wet) { // в маленькой ванной отходим за ближний угол, пока края не видны
    let back = 0;
    while (back < 1 && (stand(back + 0.05), inside())) back += 0.05;
    stand(back);
  }
  camera.updateMatrixWorld();
  return { scene, camera, room, yaw: Math.atan2(-vx, -vz) };
}

/** Солнце через окно: направление, проёмы и невидимые стены с потолком, которые пропускают его только в окна. */
function sunbeam(scene, plan, seen, behind, arched) { // behind: камера стоит за ближними стенами, маски там закрыли бы вид
  const { w: W, l: L } = plan, glazed = plan.openings.filter(o => o.type === 'window' || o.glass);
  const main = glazed.filter(o => o.type === 'window').sort((a, b) => seen[b.wall] - seen[a.wall] || b.w - a.w)[0];
  if (!main || behind && !seen[main.wall]) return null;
  const inward = [[0, 1], [-1, 0], [0, -1], [1, 0]][main.wall], len = main.wall % 2 ? L : W;
  const side = behind ? (seen[main.wall % 2 ? 0 : 3] ? 1 : -1) : main.t < len / 2 ? 1 : -1;
  const along = main.wall % 2 ? [0, side] : [side, 0], turn = 0.6, up = 0.62; // луч идёт в дальнюю часть комнаты
  const dir = new THREE.Vector3(inward[0] * Math.cos(turn) + along[0] * Math.sin(turn), -Math.tan(up), inward[1] * Math.cos(turn) + along[1] * Math.sin(turn)).normalize();
  const mat = new THREE.MeshBasicMaterial({ color: '#000', side: THREE.DoubleSide, colorWrite: false, depthWrite: false }), masks = [], windows = [];
  const put = (g, geo) => { const q = new THREE.Mesh(geo, mat); q.castShadow = true; q.userData.mask = true; g.add(q); masks.push(q); return q; };
  for (let i = 0; i < 4; i++) {
    const g = wallFrame(i, W, L);
    if (new THREE.Vector3(0, 0, 1).applyQuaternion(g.quaternion).dot(dir) <= 0) continue; // с этой стороны солнца нет
    const size = i % 2 ? L : W, s = new THREE.Shape().moveTo(-size / 2 - 1, -0.5).lineTo(size / 2 + 1, -0.5).lineTo(size / 2 + 1, H + 1).lineTo(-size / 2 - 1, H + 1).closePath();
    for (const o of glazed.filter(q => q.wall === i)) {
      const x = (i < 2 ? 1 : -1) * (o.t - size / 2), y = o.type === 'window' ? 0.8 : 0.05, h = o.type === 'window' ? windowHeight(H) : 2, w = o.w;
      if (o.type === 'window' && arched && w <= size - 0.7) { const rise = archRise(w, h); s.holes.push(new THREE.Path().moveTo(x - w / 2, y).lineTo(x + w / 2, y).lineTo(x + w / 2, y + h - rise).absellipse(x, y + h - rise, w / 2, rise, 0, Math.PI, false).lineTo(x - w / 2, y)); }
      else s.holes.push(new THREE.Path().moveTo(x - w / 2, y).lineTo(x - w / 2, y + h).lineTo(x + w / 2, y + h).lineTo(x + w / 2, y).closePath());
      g.updateMatrixWorld();
      const turned = (...v) => new THREE.Vector3(...v).applyQuaternion(g.quaternion);
      windows.push({ at: new THREE.Vector3(x, y + h / 2, 0).applyMatrix4(g.matrixWorld), n: turned(0, 0, 1), u: turned(w, 0, 0), v: turned(0, h, 0), area: w * h });
    }
    put(g, new THREE.ShapeGeometry(s)).position.z = -0.015;
    scene.add(g);
  }
  const roof = put(scene, new THREE.PlaneGeometry(W + 2, L + 2));
  roof.rotation.x = Math.PI / 2; roof.position.set(W / 2, H + 0.015, L / 2);
  return { dir, color: '#ffe3bd', power: 40, windows, masks };
}

/** plan: {w, l, items:[{type,x,y,rot,w,d}], openings:[{type,wall,t,w}]}
 *  look: вариант стиля + {evening}; corner: 0..3; pencil: карандашный эскиз */
export const renderRoom = (...args) => inTurn(() => drawRoom(...args));
const inTurn = work => { // видеокарта рисует по одной картинке
  const job = turn.then(work);
  turn = job.catch(() => {});
  return job;
};
/** Снимки для 360° из каждого места places [{x, z}]: по шесть сторон {blob, pitch, yaw}; yaw: куда смотрит обычная картинка. */
export const renderAround = (...args) => inTurn(() => drawAround(...args));
async function drawAround(plan, style, look, corner, { places, size = 1024, budget, signal, pause } = {}) {
  if (signal?.aborted) return null;
  init();
  const rim = Math.ceil(size * 0.03), full = size + 2 * rim; // снимаем с запасом: у самого края очистка зерна видит не всё
  renderer.setSize(full, full, false);
  const { scene, room, yaw } = buildScene(plan, style, look, corner, 1200, 800, 'around'), q = Math.PI / 2, blobs = [], paper = document.createElement('canvas');
  paper.width = paper.height = size;
  const sides = [[0, 0], [0, q], [0, 2 * q], [0, 3 * q], [q, 0], [-q, 0]], views = places.flatMap(here => sides.map(([pitch, a]) => {
    const c = new THREE.PerspectiveCamera(2 * Math.atan(full / size) * 180 / Math.PI, 1, 0.05, 40);
    c.position.set(here.x, 1.5, here.z); c.rotation.set(pitch, a, 0, 'YXZ'); c.updateMatrixWorld();
    return c;
  }));
  const take = () => { // храним сжатыми: мест в комнате несколько
    paper.getContext('2d').drawImage(renderer.domElement, -rim, -rim);
    const raw = atob(paper.toDataURL('image/jpeg', 0.93).split(',')[1]); // toBlob в неактивном окне ждёт секунду на каждую сторону
    blobs.push(new Blob([Uint8Array.from(raw, c => c.charCodeAt(0))], { type: 'image/jpeg' }));
  };
  try {
    const done = await photograph(renderer, scene, views[0], room, { width: full, height: full, budget, views, take, signal, pause, idle: () => settle(renderer.getContext()) });
    if (renderer.getContext().isContextLost()) throw graphicsLost();
    return done && { yaw, shots: places.map((_, i) => sides.map(([pitch, a], k) => ({ blob: blobs[i * 6 + k], pitch, yaw: a }))) };
  } finally { dispose(scene); }
}
let turn = Promise.resolve();
async function drawRoom(plan, style, look, corner, { width = 1200, height = 800, pencil = false, budget } = {}) {
  init();
  renderer.setSize(width, height, false);
  const { scene, camera, room } = buildScene(plan, style, look, corner, width, height, pencil ? false : 'quick');
  if (pencil) {
    toPencil(scene);
    scene.background = new THREE.Color('#fbfaf6');
    renderer.render(scene, camera);
    const drawing = renderer.domElement.toDataURL('image/jpeg', 0.92);
    dispose(scene);
    if (renderer.getContext().isContextLost()) throw graphicsLost();
    return drawing;
  }

  try {
    const url = await photograph(renderer, scene, camera, room, { width, height, budget, idle: () => settle(renderer.getContext()) });
    if (renderer.getContext().isContextLost()) throw graphicsLost(); // иначе сохранилась бы чёрная картинка
    return url;
  } finally { dispose(scene); }
}
// Ждём, пока видеокарта доделает кусок: очередь не копится, страница отзывается на нажатия
async function settle(gl) {
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  do await new Promise(r => setTimeout(r)); while (sync && !gl.isContextLost() && gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED);
  if (gl.isContextLost()) throw graphicsLost();
  gl.deleteSync(sync);
}

/** Честный расчёт света (path tracing), как в Corona и V-Ray. Долго, но бесплатно и на самом устройстве.
 *  onProgress(доля, картинка); signal останавливает расчёт. */
export async function traceRoom(plan, style, look, corner, { width = 1200, height = 800, samples = 48, onProgress, signal } = {}) {
  init();
  const { WebGLPathTracer, GradientEquirectTexture, PhysicalSpotLight } = await import('three-gpu-pathtracer');
  const evening = !!look.evening;
  const { scene, camera, room } = buildScene(plan, style, look, corner, width, height, 'traced');
  const { expo } = balance(scene, room);
  lampsOn(scene, expo);
  scene.traverse(o => {
    if (o.isMesh && o.material.isMeshBasicMaterial && !o.userData.mask)
      o.material = new THREE.MeshStandardMaterial({ color: 0, emissive: o.material.color, emissiveMap: o.material.map, roughness: 1 });
  });
  if (room.sun) { // солнце проходит сквозь стены комнаты, но не сквозь маску вокруг окон
    const { dir, color, power, masks } = room.sun, far = 30, sun = new PhysicalSpotLight(color, power * far * far, 0, 0.2);
    masks.forEach(q => { q.material = new THREE.MeshStandardMaterial({ color: 0, roughness: 1, side: THREE.DoubleSide }); });
    sun.radius = 0.35;
    sun.target.position.set(plan.w / 2, 1, plan.l / 2);
    sun.position.copy(sun.target.position).addScaledVector(dir, -far);
    scene.add(sun, sun.target);
    scene.traverse(o => { if (o.userData.wall) o.material.castShadow = false; });
  }
  const sky = new GradientEquirectTexture();
  sky.topColor.set('#000'); sky.bottomColor.set('#000');
  sky.update();
  scene.environment = sky; scene.environmentIntensity = 0;

  let compiling = null;
  const own = newRenderer({ antialias: false, powerPreference: 'high-performance' });
  own.setSize(width, height, false);
  // Библиотека собирает свой огромный шейдер после каждой настройки, четыре раза на картинку. В Windows это минуты
  // и гигабайты памяти, поэтому пока идёт настройка, сборка выключена (см. ниже, после setScene).
  const compile = own.compileAsync;
  own.compileAsync = async () => {};
  const tracer = new WebGLPathTracer(own);
  // Небольшие куски: на слабой видеокарте длинный кусок Windows принимает за зависание и сбрасывает драйвер
  const tiles = Math.ceil(Math.sqrt(width * height / 60000));
  tracer.tiles.set(tiles, tiles);
  tracer.bounces = 6;
  tracer.filterGlossyFactor = 0.6;
  tracer.renderDelay = 0; tracer.fadeDuration = 0; tracer.minSamples = 1;
  tracer.dynamicLowRes = false;
  tracer.renderToCanvas = false;
  const denoiser = createDenoiser(own, scene, camera, width, height, expo, evening, 16, true);
  const picture = quality => {
    denoiser.show(tracer.target.texture, tracer.samples);
    return own.domElement.toDataURL('image/jpeg', quality);
  };
  try {
    tracer.setScene(scene, camera);
    // Всё настроено: собираем шейдер один раз, в фоне и сразу для той цели, в которую будем рисовать
    const { _pathTracer: core } = tracer;
    core.material.onBeforeRender();
    own.compileAsync = (...args) => {
      const before = own.getRenderTarget();
      own.setRenderTarget(core.target);
      const ready = compiling = compile.apply(own, args);
      own.setRenderTarget(before);
      return ready;
    };
    core.material.needsUpdate = true;
    const gl = own.getContext();
    let shown = 0;
    while (tracer.samples < samples && !signal?.aborted) {
      tracer.renderSample();
      await settle(gl);
      const done = Math.floor(tracer.samples);
      if (done >= shown + 8 && done < samples) { shown = done; onProgress?.(done / samples, picture(0.85)); }
    }
    if (signal?.aborted) return null;
    const final = picture(0.94);
    await settle(gl);
    return final;
  } finally {
    denoiser.dispose(); sky.dispose(); // память расчёта освобождает forceContextLoss: tracer.dispose() в 0.0.23 падает
    dispose(scene);
    // three сам опрашивает шейдер, пока он собирается: если расчёт прервали, рисовальщик убираем только после этого
    own.forceContextLoss();
    Promise.resolve(compiling).catch(() => {}).then(() => own.dispose());
  }
}

/** Насколько нарисованный предмет выходит за своё место на плане, м. Для проверки всех стилей и форм. */
export function drawnSizes(plan, style, look) {
  init();
  const { scene } = buildScene(plan, style, look, 0, 300, 200, false), out = [];
  for (const g of scene.children) if (g.userData.item) {
    const it = g.userData.item, at = g.position.clone().sub(new THREE.Vector3(it.x, 0, it.y)).applyEuler(new THREE.Euler(0, -g.rotation.y, 0)), box = drawnBox(g, it);
    const [x0, x1, z0, z1] = [box.min.x * g.scale.x + at.x, box.max.x * g.scale.x + at.x, box.min.z * g.scale.z + at.z, box.max.z * g.scale.z + at.z];
    out.push({ type: it.type, over: Math.max(-x0 - it.w / 2, x1 - it.w / 2, -z0 - it.d / 2, z1 - it.d / 2) });
  }
  dispose(scene);
  return out;
}
