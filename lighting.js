// Свет комнаты для быстрой картинки: много проходов, в каждом источники стоят чуть иначе.
// Среднее по проходам даёт мягкие тени от окна и ламп и свет, отражённый стенами и полом, как на снимке.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { seeded } from './scene.js';

const PASSES = 80, LEAST = 20, AMBIENT = 3, SPOTS = 2, PERIOD = 5; // каждый пятый проход: солнце
const BUDGET = 7000; // мс: на слабой видеокарте проходов меньше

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
  const { w: W, h: H, l: L, albedo, sun } = room, rnd = seeded(77), list = emitters(scene), tints = albedo.map(c => new THREE.Color(c));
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
  return { list, glow, mean, lum };
}

/** Экспозиция как у фотографа: белая стена при средней освещённости выходит светлой, но не выбитой. */
export const exposure = (mean, evening) => (evening ? 2.3 : 3.1) / mean;

// ---------- печать снимка ----------
/** Проявка: плёночная кривая, мягкое свечение ярких мест, едва заметные зерно и затемнение к краям. */
export const GRADE = `
  vec3 develop(vec3 c, vec2 uv) {
    c *= 1.0 - 0.16 * smoothstep(0.35, 0.85, length(uv - 0.5));
    c = AgXToneMapping(c);
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = max(mix(vec3(l), c, 1.12), 0.0);
    c = pow(c, vec3(1.16)) * 1.1;
    c = min(c, vec3(1.0));
    return c;
  }
  vec3 filmGrain(vec3 c, vec2 px) {
    float n = fract(sin(dot(px, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    return c + n * 0.012;
  }`;
const quadVertex = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const quad = (uniforms, fragmentShader) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, vertexShader: quadVertex, fragmentShader, depthTest: false, depthWrite: false }));

/** Настоящее отражение вместо серого градиента. */
function hangMirrors(scene, width, height) {
  const mirrors = [];
  scene.traverse(o => { if (o.isMesh && o.material.userData.mirror) mirrors.push(o); });
  return mirrors.map(o => {
    const r = new Reflector(o.geometry, { textureWidth: Math.round(width / 1.5), textureHeight: Math.round(height / 1.5), multisample: 0, color: '#e9eeee' });
    r.material.fragmentShader = 'uniform vec3 color; uniform sampler2D tDiffuse; varying vec4 vUv; void main() { gl_FragColor = vec4(texture2DProj(tDiffuse, vUv).rgb * color, 1.0); }';
    r.position.copy(o.position); r.quaternion.copy(o.quaternion); r.scale.copy(o.scale);
    o.parent.add(r); o.removeFromParent();
    return r;
  });
}

/** Готовая быстрая картинка. idle: дождаться видеокарты, чтобы страница отзывалась на нажатия. */
export async function photograph(renderer, scene, camera, room, { width, height, evening, idle }) {
  patchShaders();
  const { list, glow, mean, lum } = balance(scene, room), expo = exposure(mean, evening), rnd = seeded(913);
  const { w: W, h: H, l: L, sun } = room, middle = new THREE.Vector3(W / 2, H * 0.45, L / 2), reach = Math.hypot(W, H, L) / 2 + 0.3;
  const drop = [];
  scene.traverse(o => { if (o.isLight) drop.push(o); });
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
  let sums = rt(THREE.FloatType), next = rt(THREE.FloatType);
  const add = quad({ a: { value: null }, b: { value: shot.texture }, k: { value: 1 }, top: { value: 14 / expo } },
    'uniform sampler2D a, b; uniform float k, top; varying vec2 vUv; void main() { gl_FragColor = vec4(mix(texture2D(a, vUv).rgb, min(texture2D(b, vUv).rgb, vec3(top)), k), 1.0); }');
  const tone = renderer.toneMapping, shift = camera.view ? { ...camera.view } : null, began = performance.now();
  renderer.toneMapping = THREE.NoToneMapping;
  let n = 0;
  try {
    while (n < PASSES && (n < LEAST || n % PERIOD || performance.now() - began < BUDGET)) {
      const sunny = sun && n % PERIOD === PERIOD - 1, k = sun ? PERIOD / (PERIOD - 1) : 1;
      if (sunny) {
        for (const l of [...ambient, ...spots]) l.color.setRGB(0, 0, 0);
        const wide = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.05); // край солнечного пятна мягкий
        sunLight.position.copy(middle).addScaledVector(sun.dir.clone().add(wide).normalize(), -reach);
        sunLight.color.set(sun.color).multiplyScalar(sun.power * PERIOD); sunLight.intensity = 1;
      } else { sunLight.color.setRGB(0, 0, 0); aim(k); surround(k); }
      masks.forEach(m => { m.visible = !!sunny; });
      const g = () => (rnd() + rnd() - 1) * 0.9; // сглаживание краёв
      camera.setViewOffset(width, height, (shift?.offsetX || 0) + g(), (shift?.offsetY || 0) + g(), width, height);
      renderer.setRenderTarget(shot);
      renderer.clear();
      renderer.render(scene, camera);
      add.material.uniforms.a.value = sums.texture;
      add.material.uniforms.k.value = 1 / (n + 1);
      renderer.setRenderTarget(next);
      add.render(renderer);
      [sums, next] = [next, sums];
      n++;
      if (n % 4 === 0) await idle();
    }
    // Проявка
    const bright = new THREE.WebGLRenderTarget(width >> 1, height >> 1, { type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, depthBuffer: false });
    const copy = quad({ a: { value: sums.texture }, top: { value: 6 / expo } }, 'uniform sampler2D a; uniform float top; varying vec2 vUv; void main() { gl_FragColor = vec4(min(texture2D(a, vUv).rgb, vec3(top)), 1.0); }');
    renderer.setRenderTarget(bright);
    copy.render(renderer);
    const print = quad({ a: { value: sums.texture }, soft: { value: bright.texture } }, `
      uniform sampler2D a, soft; varying vec2 vUv;
${THREE.ShaderChunk.tonemapping_pars_fragment}
      ${GRADE}
      void main() {
        vec3 c = texture2D(a, vUv).rgb, h = (textureLod(soft, vUv, 2.0).rgb + textureLod(soft, vUv, 4.0).rgb + textureLod(soft, vUv, 5.0).rgb) / 3.0;
        c = develop(mix(c, h, 0.055), vUv);
        gl_FragColor = vec4(filmGrain(sRGBTransferOETF(vec4(c, 1.0)).rgb, gl_FragCoord.xy), 1.0);
      }`);
    print.material.toneMapped = false;
    print.material.uniforms.toneMappingExposure = { value: expo };
    renderer.setRenderTarget(null);
    print.render(renderer);
    const url = renderer.domElement.toDataURL('image/jpeg', 0.92);
    [copy, print].forEach(q => { q.material.dispose(); q.dispose(); });
    bright.dispose();
    return url;
  } finally {
    renderer.toneMapping = tone;
    renderer.setRenderTarget(null);
    [shot, sums, next, env].forEach(t => t.dispose());
    mirrors.forEach(m => m.dispose());
    add.material.dispose(); add.dispose();
    [...ambient, sunLight, ...spots].forEach(l => l.dispose());
  }
}

/** Лампы, экраны и вид из окна заданы яркостью на снимке, поэтому следуют за экспозицией. */
export function lampsOn(scene, expo) {
  const done = new Set();
  scene.traverse(o => {
    if (!o.isMesh || !o.material.isMeshBasicMaterial || done.has(o.material)) return;
    done.add(o.material);
    o.material.color.multiplyScalar(1 / expo);
  });
}
