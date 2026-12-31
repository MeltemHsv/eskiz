// Отсканированные модели и материалы Poly Haven (лицензия CC0, можно в коммерческих проектах).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FORMS } from './design.js';

const ROOT = 'https://dl.polyhaven.org/file/ph-assets/';
const manager = new THREE.LoadingManager();
// В библиотеке текстуры моделей лежат отдельно от gltf
manager.setURLModifier(url => url.replace(/Models\/gltf\/1k\/([^/]+)\/textures\//, 'Models/jpg/1k/$1/'));
const gltf = new GLTFLoader(manager), images = new THREE.TextureLoader(manager);

// Размер рисунка в метрах
const SURFACES = {
  laminate_floor_02: 1.7, herringbone_parquet: 3.4, concrete_floor_02: 2, red_brick_03: 1,
  whitewashed_brick: 2, painted_plaster_wall: 2, oak_veneer_01: 1.83, rough_linen: 0.42, curly_teddy_natural: 0.33,
};

// Модель для каждого предмета: общая и особые для стиля
const MODELS = {
  // Для остальных стилей кресло рисуем сами: мягкое, в цвет акцента
  armchair: { scandi: 'modern_arm_chair_01', japandi: 'modern_arm_chair_01', loft: 'modern_arm_chair_01', midcentury: 'mid_century_lounge_chair', classic: 'ArmChair_01', provence: 'ArmChair_01', oriental: 'ArmChair_01' },
  coffee: { any: 'modern_coffee_table_01', loft: 'industrial_coffee_table', minimal: 'coffee_table_round_01', classic: 'coffee_table_round_01', artdeco: 'coffee_table_round_01', oriental: 'coffee_table_round_01' },
  tv: { any: 'modern_wooden_cabinet' },
  night: { any: 'side_table_01', classic: 'ClassicNightstand_01', provence: 'ClassicNightstand_01', artdeco: 'ClassicNightstand_01' },
  shelf: { any: 'steel_frame_shelves_01', scandi: 'wooden_display_shelves_01', japandi: 'wooden_display_shelves_01', boho: 'wooden_display_shelves_01', mediterranean: 'wooden_display_shelves_01', provence: 'wooden_display_shelves_01', oriental: 'wooden_display_shelves_01' },
  dining: { any: 'wooden_table_02' },
  chair: { loft: 'dining_chair_02', classic: 'dining_chair_02', artdeco: 'dining_chair_02', oriental: 'dining_chair_02' },
  desk: { any: 'wooden_table_02', loft: 'metal_office_desk', hitech: 'metal_office_desk' },
  plant: { any: 'potted_plant_01' },
};
// Деревянные модели перекрашиваются под дерево варианта
const WOODEN = ['modern_coffee_table_01', 'modern_wooden_cabinet', 'side_table_01', 'ClassicNightstand_01', 'wooden_display_shelves_01', 'wooden_table_02'];
/** Предметы, которые в этом варианте ставятся готовой моделью: их цвет не меняется. */
export const fixedItems = (style, look) => Object.keys({ ...MODELS, ...FORMS }).filter(k => {
  const form = formOf(k, look), id = modelId(k, style, look);
  return id && !(form ? form.stain : WOODEN.includes(id));
});

// Сколько рисунка оставить: пятна бетона издалека выглядят грязью, а шов кирпича не должен краситься в цвет стены
const CALM = { concrete_floor_02: 0.45, red_brick_03: 0.85 }, NEUTRAL = { red_brick_03: 0.45 };
function calmer(image, keep, average) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = image.width; c.height = image.height;
  g.drawImage(image, 0, 0);
  g.globalAlpha = 1 - keep; g.fillStyle = '#' + average.getHexString(); g.fillRect(0, 0, c.width, c.height);
  return c;
}
/** Снимок за окном, день или вечер (Poly Haven, CC0). null, если файл не загрузился. */
export const windowView = evening => loaded.get(evening ? 'view-evening' : 'view-day') || null;
async function loadView(name) {
  const t = await new THREE.TextureLoader().loadAsync(name + '.jpg');
  if (name === 'view-evening') { // на фото почти нет света в окнах: зажигаем часть, как в настоящем вечернем городе
    const c = document.createElement('canvas'), x = c.getContext('2d'), { width: w, height: h } = t.image, k = w / 1024;
    c.width = w; c.height = h; x.drawImage(t.image, 0, 0);
    let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
    const blocks = [[25, 200, 150, 290, 11, 7], [130, 235, 255, 440, 6, 8], [430, 190, 720, 420, 7, 5], [870, 240, 1020, 400, 6, 6]]; // [x, y, x2, y2, окон в ряд, рядов]
    for (const [x1, y1, x2, y2, nx, ny] of blocks) for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      if (rnd() > 0.36) continue;
      const px = (x1 + (i + 0.5) * (x2 - x1) / nx) * k, py = (y1 + (j + 0.5) * (y2 - y1) / ny) * k, r = (7 + rnd() * 5) * k, glow = x.createRadialGradient(px, py, 0, px, py, r * 1.7);
      glow.addColorStop(0, rnd() < 0.75 ? 'rgba(255,205,130,.95)' : 'rgba(235,235,255,.9)'); glow.addColorStop(0.45, 'rgba(255,190,110,.5)'); glow.addColorStop(1, 'rgba(255,170,90,0)');
      x.fillStyle = glow; x.fillRect(px - r * 2, py - r * 2, r * 4, r * 4);
    }
    t.image = c; t.needsUpdate = true;
  }
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.MirroredRepeatWrapping; t.anisotropy = 4; t.userData.shared = true;
  return t;
}

const loaded = new Map(); // id -> готовый ресурс или null, если не загрузился
const pending = new Map();

function once(id, load) {
  if (!pending.has(id)) pending.set(id, load().then(r => { loaded.set(id, r); }, err => {
    console.warn('Poly Haven', id, err);
    pending.delete(id); // в следующий раз попробуем снова
  }));
  return pending.get(id);
}

function averageColor(image) {
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const g = c.getContext('2d');
  g.drawImage(image, 0, 0, 16, 16);
  const d = g.getImageData(0, 0, 16, 16).data, sum = new THREE.Color(0, 0, 0), one = new THREE.Color();
  for (let i = 0; i < d.length; i += 4) sum.add(one.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace));
  return sum.multiplyScalar(4 / d.length);
}

async function loadSurface(id) {
  const [map, normalMap, roughnessMap] = await Promise.all(['diff', 'nor_gl', 'rough'].map(kind =>
    images.loadAsync(`${ROOT}Textures/jpg/1k/${id}/${id}_${kind}_1k.jpg`)));
  map.colorSpace = THREE.SRGBColorSpace;
  for (const t of [map, normalMap, roughnessMap]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.setScalar(1 / SURFACES[id]);
    t.anisotropy = 8;
    t.userData.shared = true;
  }
  const average = averageColor(map.image);
  if (CALM[id]) map.image = calmer(map.image, CALM[id], average);
  return { map, normalMap, roughnessMap, average };
}

async function loadModel(id) {
  const { scene } = await gltf.loadAsync(`${ROOT}Models/gltf/1k/${id}/${id}_1k.gltf`);
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    o.userData.shared = true;
    for (const t of Object.values(o.material)) if (t?.isTexture) { t.anisotropy = 8; t.userData.shared = true; }
  });
  return { scene, box: new THREE.Box3().setFromObject(scene) };
}

// look.set: какие формы выбраны для варианта (design.js). Без него, как в старых встречах и на главной, модель зависит от стиля
const formOf = (type, look) => FORMS[type]?.[look?.set?.[type]];
const modelId = (type, style, look) => { const form = formOf(type, look); return form ? form.model : MODELS[type] && (MODELS[type][style] || MODELS[type].any); };

/** Загружает всё нужное для плана. Без интернета сцена построится из простых форм. */
export function loadAssets(plan, style, looks = [null]) {
  const ids = new Set(looks.flatMap(look => plan.items.map(i => modelId(i.type, style, look))).filter(Boolean));
  return Promise.all([
    ...['view-day', 'view-evening'].map(id => once(id, () => loadView(id))),
    ...Object.keys(SURFACES).map(id => once(id, () => loadSurface(id))),
    ...[...ids].map(id => once(id, () => loadModel(id))),
  ]);
}

/** Материал из библиотеки, перекрашенный в нужный цвет с сохранением рисунка. */
export function surface(id, color, extra = {}) {
  const s = loaded.get(id);
  if (!s) return null;
  const a = s.average, c = new THREE.Color(color).lerp(a, NEUTRAL[id] || 0);
  const { relief = 1, ...rest } = extra;
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(c.r / a.r, c.g / a.g, c.b / a.b),
    map: s.map, normalMap: s.normalMap, roughnessMap: s.roughnessMap,
    normalScale: new THREE.Vector2(relief, relief), ...rest,
  });
}

/** Копия модели: стоит на полу, центр в нуле. size: {w} или {h} в метрах, maxD ограничивает глубину,
 *  tall задаёт высоту отдельно (столы разной ширины одинаковой высоты); turn: повернуть модель на 90°. */
export function model(id, { w, h, maxD = Infinity, tall, turn } = {}) {
  const m = loaded.get(id);
  if (!m) return null;
  const size = m.box.getSize(new THREE.Vector3()), mid = m.box.getCenter(new THREE.Vector3());
  if (turn) [size.x, size.z] = [size.z, size.x];
  let k = w ? w / size.x : h ? h / size.y : 1;
  k = Math.min(k, maxD / size.z);
  const g = new THREE.Group(), copy = m.scene.clone(true);
  copy.position.sub(new THREE.Vector3(mid.x, m.box.min.y, mid.z));
  const holder = new THREE.Group();
  holder.add(copy);
  if (turn) holder.rotation.y = -Math.PI / 2;
  g.add(holder);
  g.scale.setScalar(k);
  if (tall) g.scale.y = tall / size.y;
  g.userData.size = size.multiply(g.scale);
  return g;
}

const stains = new Map(); // перекрашенные материалы: одни на все картинки
function stain(o, id, color) {
  o.traverse(c => {
    if (!c.isMesh || !c.material.map) return;
    const key = id + c.material.name + color;
    if (!stains.has(key)) {
      const mat = c.material.clone(), a = averageColor(mat.map.image), want = new THREE.Color(color), k = v => Math.min(4, v);
      mat.color.setRGB(k(want.r / a.r), k(want.g / a.g), k(want.b / a.b));
      stains.set(key, mat);
    }
    c.material = stains.get(key);
  });
}
export const itemModel = (type, style, size, wood, look) => {
  const form = formOf(type, look), id = modelId(type, style, look), o = id ? model(id, { ...size, ...(form?.tall && { tall: form.tall }), ...(form?.h && { h: form.h }), turn: form?.turn }) : null;
  if (o && wood && (form ? form.stain : WOODEN.includes(id))) stain(o, id, wood);
  return o;
};
