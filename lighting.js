// Свет комнаты для быстрой картинки: много проходов, в каждом источники стоят чуть иначе.
// Среднее по проходам даёт мягкие тени от окна и ламп и свет, отражённый стенами и полом, как на снимке.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createDenoiser } from './denoise.js';
import { seeded } from './scene.js';

const PASSES = 70, LEAST = 5, AMBIENT = 3, SPOTS = 2, PERIOD = 5; // каждый пятый проход: солнце
const BUDGET = 6000; // мс: на слабой видеокарте проходов меньше

/** Правки в шейдерах three: источники здесь изображают поверхности, а блики даёт отражение самой комнаты. */
function patchShaders() {
  const chunk = THREE.ShaderChunk, swap = (name, from, to) => {
    if (!chunk[name].includes(from)) { if (!chunk[name].includes(to)) console.warn('three: shader', name); return; }
    chunk[name] = chunk[name].replace(from, to);
  };
  swap('lights_pars_begin', 'return smoothstep( coneCosine, penumbraCosine, angleCosine );', 'return max( angleCosine - coneCosine, 0.0 ) / ( 1.0 - coneCosine );');
  swap('lights_physical_pars_fragment', 'reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );', '');
  swap('envmap_physical_pars_fragment', 'return PI * envMapColor.rgb * envMapIntensity;', 'return vec3( 0.0 );');
}

// ---------- сколько света приходит на стены ----------
const FACES = [ // стены по номерам плана, пол, потолок: нормаль внутрь
  [0, 0, 1], [-1, 0, 0], [0, 0, -1], [1, 0, 0], [0, 1, 0], [0, -1, 0],
];
function boxHit(p, d, W, H, L) {
  let best = Infinity, face = 4;
  for (const [axis, dir, at, f] of [[2, -1, 0, 0], [0, 1, W, 1], [2, 1, L, 2], [0, -1, 0, 3], [1, -1, 0, 4], [1, 1, H, 5]]) {
    if (d[axis] * dir <= 1e-6) continue;
    const t = (at - p[axis]) / d[axis];
    if (t >= 0 && t < best) { best = t; face = f; }
  }
  return [best, face];
}
const around = (n, rnd) => { // направление с плотностью cos от нормали
  const a = rnd() * Math.PI * 2, u = 2 * rnd() - 1, q = Math.sqrt(1 - u * u), v = new THREE.Vector3(n.x + q * Math.cos(a), n.y + u, n.z + q * Math.sin(a));
  return v.lengthSq() < 1e-8 ? n.clone() : v.normalize();
};

// Экспозиция как у фотографа, день и вечер: белая стена при средней освещённости выходит светлой, но не выбитой
const EXPOSURE = [3.7, 0.52]; // вечером комната тёмная, светлые только места у ламп
/** Источники сцены: окна и ленты светят в одну сторону, лампы во все. */
function emitters(scene) {
  const list = [];
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    if (!o.isRectAreaLight && !o.isPointLight) return;
    const at = o.getWorldPosition(new THREE.Vector3()), color = o.color.clone().multiplyScalar(o.intensity);
    if (o.isPointLight) return void list.push({ at, color, power: 4 * Math.PI, r: 0.09, lamp: true });
    const q = o.getWorldQuaternion(new THREE.Quaternion()), axis = (...v) => new THREE.Vector3(...v).applyQuaternion(q);
    list.push({ at, n: axis(0, 0, -1), u: axis(o.width, 0, 0), v: axis(0, o.height, 0), color, power: Math.PI * o.width * o.height, area: o.width * o.height, led: !!o.userData.led });
  });
  return list;
}

/** Яркость каждой стены от всего отражённого света и средняя освещённость. room: размеры и цвета из buildScene. */
export function balance(scene, room) {
  const { w: W, h: H, l: L, albedo, sun } = room, rnd = seeded(77), list = emitters(scene), tints = albedo.map((c, i) => new THREE.Color(c).multiplyScalar(i === 4 ? 0.7 : 0.88)); // часть света гасит мебель
  const areas = [W * H, L * H, W * H, L * H, W * L, W * L], got = FACES.map(() => new THREE.Color(0, 0, 0));
  const lum = c => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  const run = (n, start, total) => {
    for (let i = 0; i < n; i++) {
      let [p, d] = start(), c = total.clone().multiplyScalar(1 / n);
      for (let k = 0; k < 7; k++) {
        const [t, f] = boxHit(p, d, W, H, L);
        if (!Number.isFinite(t)) break;
        got[f].add(c);
        c = c.clone().multiply(tints[f]);
        p = p.map((x, j) => x + d[j] * t);
        d = around(new THREE.Vector3(...FACES[f]), rnd).toArray();
      }
    }
  };
  for (const e of list) run(500, () => {
    const p = e.at.clone();
    if (e.lamp) { const u = 2 * rnd() - 1, a = rnd() * 6.2832, q = Math.sqrt(1 - u * u); return [p.toArray(), [q * Math.cos(a), u, q * Math.sin(a)]]; }
    p.addScaledVector(e.u, rnd() - 0.5).addScaledVector(e.v, rnd() - 0.5);
    return [p.toArray(), around(e.n, rnd).toArray()];
  }, e.color.clone().multiplyScalar(e.power));
  if (sun) for (const o of sun.windows) run(500, () => {
    const p = o.at.clone().addScaledVector(o.u, rnd() - 0.5).addScaledVector(o.v, rnd() - 0.5);
    return [p.toArray(), sun.dir.toArray()];
  }, new THREE.Color(sun.color).multiplyScalar(sun.power * o.area * Math.max(0, o.n.dot(sun.dir))));
  const glow = got.map((c, i) => c.clone().multiply(tints[i]).multiplyScalar(1 / (Math.PI * areas[i])));
  const mean = got.slice(0, 4).concat(got[5]).reduce((s, c) => s + lum(c), 0) / (areas[0] * 2 + areas[1] * 2 + areas[5]);
  // Глаз и камера привыкают к цвету света: дерево и цветные стены не должны красить всю комнату
  const cast = got.slice(0, 4).concat(got[5]).reduce((s, c) => s.add(c), new THREE.Color(0, 0, 0)), l = lum(cast) || 1, k = room.evening ? 0.3 : 0.65;
  const white = new THREE.Color((l / (cast.r || 1)) ** k, (l / (cast.g || 1)) ** k, (l / (cast.b || 1)) ** k);
  return { list, glow, lum, expo: white.multiplyScalar(EXPOSURE[room.evening ? 1 : 0] / (mean || 1)) };
}

const quadVertex = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const quad = (uniforms, fragmentShader) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, vertexShader: quadVertex, fragmentShader, depthTest: false, depthWrite: false }));

/** Настоящее отражение вместо серого градиента. */
function hangMirrors(scene, width, height) {
  const mirrors = [];
  scene.traverse(o => { if (o.isMesh && o.material.userData.mirror && !(o.geometry instanceof RoundedBoxGeometry)) mirrors.push(o); });
  return mirrors.map(o => {
    if (o.geometry.type === 'CylinderGeometry') { // круглое зеркало: диск лежит, его лицо смотрит вдоль оси y
      const { radiusTop, height: thick } = o.geometry.parameters, face = new THREE.CircleGeometry(radiusTop, 48);
      face.rotateX(-Math.PI / 2).translate(0, thick / 2, 0).applyQuaternion(o.quaternion).translate(0, 0, -thick / 2);
      o.geometry = face; o.rotation.set(0, 0, 0); o.position.z += thick / 2;
    }
    const r = new Reflector(o.geometry, { textureWidth: Math.round(width / 1.5), textureHeight: Math.round(height / 1.5), multisample: 0, color: '#e9eeee' });
    r.material.fragmentShader = 'uniform vec3 color; uniform sampler2D tDiffuse; varying vec4 vUv; void main() { gl_FragColor = vec4(texture2DProj(tDiffuse, vUv).rgb * color, 1.0); }';
    r.position.copy(o.position); r.quaternion.copy(o.quaternion); r.scale.copy(o.scale);
    o.parent.add(r); o.removeFromParent();
    return r;
  });
}

/** Готовая быстрая картинка. idle: дождаться видеокарты, чтобы страница отзывалась на нажатия.
 *  views: камеры шести сторон для 360°, тогда take(номер) забирает каждую готовую сторону с холста. */
export async function photograph(renderer, scene, camera, room, { width, height, idle, budget = BUDGET, views = null, take, signal, pause }) {
  patchShaders();
  const { list, glow, lum, expo } = balance(scene, room), rnd = seeded(913);
  const { w: W, h: H, l: L, sun } = room, middle = new THREE.Vector3(W / 2, H * 0.45, L / 2), reach = Math.hypot(W, H, L) / 2 + 0.3;
  const drop = [];
  scene.traverse(o => { if (o.isLight) drop.push(o); o.receiveShadow = true; }); // иначе солнце светит на картины сквозь стену
  drop.forEach(o => o.removeFromParent());
  lampsOn(scene, expo);

  const ambient = Array.from({ length: AMBIENT + 1 }, () => { // последний: солнце
    const d = new THREE.DirectionalLight('#fff', 0), c = d.shadow.camera;
    d.castShadow = true; d.shadow.mapSize.set(1024, 1024); d.shadow.normalBias = 0.012; d.shadow.bias = -0.0006;
    Object.assign(c, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.1, far: reach * 2 + 1 });
    d.target.position.copy(middle);
    scene.add(d, d.target);
    return d;
  }), sunLight = ambient.pop();
  sunLight.shadow.mapSize.set(2048, 2048);
  const spots = Array.from({ length: SPOTS }, () => {
    const s = new THREE.SpotLight('#fff', 0, 0, 1.5, 1, 2);
    s.angle = 1.5; s.castShadow = true; s.shadow.mapSize.set(1024, 1024); s.shadow.focus = 0.9;
    s.shadow.camera.near = 0.02; s.shadow.camera.far = 14; s.shadow.normalBias = 0.012; s.shadow.bias = -0.0004;
    scene.add(s, s.target);
    return s;
  });

  // Источник для прохода выбирается по его силе; последовательность равномерная, поэтому остановиться можно в любой момент
  const weights = list.map(e => Math.sqrt(lum(e.color) * e.power)), sum = weights.reduce((a, b) => a + b, 0) || 1;
  let turn = 0.37;
  const aim = k => {
    for (const s of spots) {
      turn = (turn + 0.61803398875) % 1;
      let i = 0, left = turn * sum;
      while (i < list.length - 1 && left > weights[i]) left -= weights[i++];
      const e = list[i];
      if (!e) { s.intensity = 0; continue; }
      const chance = weights[i] / sum * SPOTS;
      s.position.copy(e.at);
      let to;
      if (e.lamp) { // лампа светит во все стороны: ось случайная, в среднем выходит поровну
        const u = 2 * rnd() - 1, a = rnd() * 6.2832, q = Math.sqrt(1 - u * u);
        to = new THREE.Vector3(q * Math.cos(a), u, q * Math.sin(a));
        s.position.add(new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(2 * e.r));
        s.color.copy(e.color).multiplyScalar(4 * k / chance);
      } else {
        to = e.n;
        s.position.addScaledVector(e.u, rnd() - 0.5).addScaledVector(e.v, rnd() - 0.5);
        s.color.copy(e.color).multiplyScalar(e.area * k / chance);
      }
      s.intensity = 1;
      s.target.position.copy(s.position).add(to);
      s.up.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5);
    }
  };
  let step = 0;
  const surround = k => {
    for (const d of ambient) { // равномерно по сфере, решётка Фибоначчи со случайной добавкой
      const i = step++, u = 1 - 2 * ((i * 0.7548776662 + 0.31) % 1), a = 6.2832 * ((i * 0.5698402910 + 0.17) % 1), q = Math.sqrt(1 - u * u);
      const dir = new THREE.Vector3(q * Math.cos(a), u, q * Math.sin(a)), [, face] = boxHit(middle.toArray(), dir.toArray(), W, H, L);
      d.position.copy(middle).addScaledVector(dir, reach + 0.2);
      d.color.copy(glow[face]).multiplyScalar(4 * Math.PI * k / AMBIENT);
      d.intensity = 1;
    }
  };
  const masks = sun?.masks || [];
  masks.forEach(m => { m.visible = false; });

  const mirrors = hangMirrors(scene, width, height);
  // Что отражают глянцевые поверхности: сама комната, а не чужая студия
  scene.environmentIntensity = 0;
  aim(1); surround(0.6);
  const fill = new THREE.AmbientLight('#fff', 1);
  glow.forEach(c => fill.color.add(c)); fill.color.sub(new THREE.Color('#fff')).multiplyScalar(Math.PI * 0.4 / 6);
  scene.add(fill);
  const cube = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: false }), eye = new THREE.CubeCamera(0.05, 20, cube);
  eye.position.set(W / 2, Math.min(1.5, H * 0.55), L / 2);
  mirrors.forEach(m => { m.visible = false; });
  eye.update(renderer, scene);
  mirrors.forEach(m => { m.visible = true; });
  fill.removeFromParent();
  const pmrem = new THREE.PMREMGenerator(renderer), env = pmrem.fromCubemap(cube.texture);
  scene.environment = env.texture; scene.environmentIntensity = 1;
  cube.dispose(); pmrem.dispose();

  const rt = (type, extra) => new THREE.WebGLRenderTarget(width, height, { type, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, ...extra });
  const shot = rt(THREE.HalfFloatType, { depthBuffer: true });
  const cameras = views || [camera], exact = views ? THREE.HalfFloatType : THREE.FloatType; // шесть больших сторон не поместились бы в память телефона
  const sums = cameras.map(() => rt(exact)); let next = rt(exact);
  const add = quad({ a: { value: null }, b: { value: shot.texture }, k: { value: 1 }, top: { value: 14 / expo.g } },
    'uniform sampler2D a, b; uniform float k, top; varying vec2 vUv; void main() { gl_FragColor = vec4(mix(texture2D(a, vUv).rgb, min(texture2D(b, vUv).rgb, vec3(top)), k), 1.0); }');
  const tone = renderer.toneMapping, shift = !views && camera.view ? { ...camera.view } : null; let began = performance.now();
  renderer.toneMapping = THREE.NoToneMapping;
  let n = 0, denoiser;
  try {
    while (n < PASSES && (n < LEAST || n % PERIOD || performance.now() - began < budget)) {
      const sunny = sun && n % PERIOD === PERIOD - 1, k = sun ? PERIOD / (PERIOD - 1) : 1;
      if (sunny) {
        for (const l of [...ambient, ...spots]) l.color.setRGB(0, 0, 0);
        const wide = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.05); // край солнечного пятна мягкий
        sunLight.position.copy(middle).addScaledVector(sun.dir.clone().add(wide).normalize(), -reach);
        sunLight.color.set(sun.color).multiplyScalar(sun.power * PERIOD); sunLight.intensity = 1;
      } else { sunLight.color.setRGB(0, 0, 0); aim(k); surround(k); }
      masks.forEach(m => { m.visible = !!sunny; });
      const g = () => (rnd() + rnd() - 1) * 0.9; // сглаживание краёв
      const jx = (shift?.offsetX || 0) + g(), jy = (shift?.offsetY || 0) + g();
      renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true; // тени прохода одни на все стороны
      for (const [i, c] of cameras.entries()) {
        c.setViewOffset(width, height, jx, jy, width, height);
        renderer.setRenderTarget(shot);
        renderer.clear();
        renderer.render(scene, c);
        add.material.uniforms.a.value = sums[i].texture;
        add.material.uniforms.k.value = 1 / (n + 1);
        renderer.setRenderTarget(next);
        add.render(renderer);
        [sums[i], next] = [next, sums[i]];
        if (views) { // между сторонами просмотр успевает нарисовать свой кадр, а пока его двигают, расчёт ждёт
          await idle();
          const wait = performance.now();
          await pause?.();
          began += performance.now() - wait;
          if (signal?.aborted) return null;
        }
      }
      n++;
      if (!views && n % 4 === 0) await idle();
    }
    renderer.shadowMap.autoUpdate = true;
    cameras.forEach(c => c.setViewOffset(width, height, shift?.offsetX || 0, shift?.offsetY || 0, width, height));
    if (views) {
      const level = [0, 0, 0, 0], develop = (i, smooth) => denoiser.face(views[i], smooth);
      denoiser = createDenoiser(renderer, scene, views[0], width, height, expo, room.evening, 1, false, true);
      for (let i = 0; i < 4; i++) { develop(i, 1); denoiser.measure(sums[i].texture).forEach((v, k) => { level[k] += v / 4; }); } // по стенам первого места
      for (let i = 0; i < views.length; i++) {
        develop(i, 8);
        denoiser.show(sums[i].texture, n, 0.3 / Math.sqrt(n), level);
        take(i);
        await idle();
        if (signal?.aborted) return null;
      }
      return n;
    }
    const slow = performance.now() - began > 200 * n;
    denoiser = createDenoiser(renderer, scene, camera, width, height, expo, room.evening, slow ? 4 : 16);
    denoiser.show(sums[0].texture, n, 0.3 / Math.sqrt(n)); // ступеньки от теней сглаживаются, края и рисунок остаются
    const url = renderer.domElement.toDataURL('image/jpeg', 0.92);
    return url;
  } finally {
    renderer.toneMapping = tone; renderer.shadowMap.autoUpdate = true;
    denoiser?.dispose();
    renderer.setRenderTarget(null);
    [shot, ...sums, next, env].forEach(t => t.dispose());
    mirrors.forEach(m => m.dispose());
    add.material.dispose(); add.dispose();
    [...ambient, sunLight, ...spots].forEach(l => l.dispose());
  }
}

/** Лампы, шторы, экраны и вид из окна заданы яркостью на снимке, поэтому следуют за экспозицией. */
export function lampsOn(scene, expo) {
  const done = new Set();
  scene.traverse(o => {
    if (!o.isMesh || done.has(o.material)) return;
    if (o.material.userData.sheer) { done.add(o.material); o.material.emissiveIntensity /= expo.g; }
    if (!o.material.isMeshBasicMaterial || o.material.userData.halo) return;
    done.add(o.material);
    o.material.color.setRGB(o.material.color.r / expo.r, o.material.color.g / expo.g, o.material.color.b / expo.b);
  });
}
