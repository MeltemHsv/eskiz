// Режим 360°: шесть снимков из одной точки комнаты складываются в куб, зритель стоит внутри и поворачивает голову.
import * as THREE from 'three';
import { t } from './i18n.js';

const $ = id => document.getElementById(id);
const SPIN = 0.05, WIDE = [38, 100]; // рад/с, пока не тронули; пределы приближения в градусах
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const coarse = matchMedia('(pointer: coarse)'), still = matchMedia('(prefers-reduced-motion: reduce)');

let now = null; // открытый просмотр
export const isAround = () => !!now;

/** links(место) → [{to, x, z, label}]: куда можно пройти, метры от этого места.
 *  render(места, evening, options) → {yaw, shots}: снимки этих мест. */
export function openAround({ title, evening, start, links, render, map, onClose, onError }) {
  if (now) return;
  const view = now = { evening, links, render, map, onClose, onError, at: start, yaw: 0, pitch: -0.12, fov: 90, vx: 0, vy: 0, touched: still.matches, turned: false, shots: new Map(), last: 0, gyro: null, cube: null, old: [] };
  $('aroundTitle').textContent = title;
  $('aroundError').textContent = '';
  $('aroundGyro').hidden = !coarse.matches || !('DeviceOrientationEvent' in window);
  $('aroundGyro').setAttribute('aria-pressed', 'false');
  try {
    view.renderer = new THREE.WebGLRenderer({ canvas: freshCanvas(), antialias: false });
  } catch (err) { now = null; return onError(Object.assign(err, { reason: 'graphics' })); }
  view.scene = new THREE.Scene();
  view.camera = new THREE.PerspectiveCamera(70, 1, 0.1, 10);
  view.camera.rotation.order = 'YXZ';
  $('around').classList.add('waiting');
  $('around').showModal();
  resize();
  lights();
  drawMap();
  place();
  work();
  view.frame = requestAnimationFrame(draw);
}

// У холста с потерянным контекстом нового не будет, поэтому на каждый просмотр свой
function freshCanvas() {
  const old = $('aroundView'), c = old.cloneNode();
  old.replaceWith(c);
  c.onpointerdown = press; c.onpointermove = move; c.onpointerup = c.onpointercancel = release;
  c.addEventListener('wheel', e => { e.preventDefault(); touch(); zoom(Math.exp(e.deltaY * 0.001)); }, { passive: false });
  return c;
}

const lights = () => { for (const b of $('aroundLight').children) b.setAttribute('aria-pressed', now.evening === (b.dataset.light === '1')); };
const say = key => { $('aroundNote').textContent = key ? t(key) : ''; };
const LOW = 640, FINE = () => (coarse.matches ? 1024 : 1536);
const shotOf = (id, view = now) => view.shots.get(`${id}|${view.evening}`);

/** Что снимать дальше: сначала место, где стоит зритель, небольшое и чёткое, потом соседние, чтобы шаг был мгновенным. */
function nextJob() {
  const near = now.links(now.at).map(k => k.to), size = id => shotOf(id)?.size || 0;
  if (!size(now.at)) return { ids: [now.at], size: LOW, budget: 1800 };
  if (size(now.at) < FINE()) return { ids: [now.at], size: FINE(), budget: 12000 };
  const blank = near.filter(id => !size(id)).slice(0, 4);
  if (blank.length) return { ids: blank.filter((id, i) => sameRoom(id, blank[0])), size: LOW, budget: 4000 };
  const rough = near.find(id => size(id) < FINE());
  return rough === undefined ? null : { ids: [rough], size: FINE(), budget: 12000 };
}
const roomOf = id => String(id).split(':').slice(0, -1).join(':'); // место квартиры: «комната:номер»
const sameRoom = (a, b) => roomOf(a) === roomOf(b);
async function work() {
  const view = now;
  if (view.busy) return; // текущая работа сама увидит, что планы изменились
  view.busy = true;
  try {
    for (let job; now === view && (job = nextJob());) {
      const { evening } = view, signal = { get aborted() { return now !== view || view.evening !== evening || !job.ids.includes(view.at) && (shotOf(view.at, view)?.size || 0) < FINE(); } };
      if (job.ids.includes(view.at)) say(job.size > LOW ? 'around.sharper' : view.cube ? 'around.going' : 'around.build');
      const made = await view.render(job.ids, evening, { size: job.size, budget: job.budget, signal, pause: () => calm(view) });
      if (now !== view) return;
      if (!made) { if (!signal.aborted) throw new Error('around: no picture'); continue; }
      job.ids.forEach((id, i) => view.shots.set(`${id}|${evening}`, { size: job.size, yaw: made.yaw, faces: made.shots[i] }));
      if (view.evening === evening && job.ids.includes(view.at)) { await hang(); if (now !== view) return; if ((shotOf(view.at)?.size || 0) >= FINE()) say(''); }
    }
  } catch (err) {
    if (now !== view) return;
    say('');
    if (!view.cube) { close(); return view.onError(err); }
    console.error(err); // небольшие снимки уже показаны: остаёмся с ними
    $('around').classList.remove('walking');
    if (!shotOf(view.at)) { view.at = view.cube.at; place(); $('aroundError').textContent = t('result.error'); }
  } finally { view.busy = false; }
}

/** Дать просмотру нарисовать кадр; пока вид двигают или идёт переход, расчёт стоит. */
async function calm(view) {
  if (!view.cube || !shotOf(view.at, view)) return; // смотреть пока не на что: считаем без пауз
  do await new Promise(r => { requestAnimationFrame(r); setTimeout(r, 40); });
  while (now === view && view.cube && shotOf(view.at, view) && (view.hold || view.cube.age < 1 || performance.now() - (view.moved || 0) < 250));
}
/** Показать снимки места, где стоит зритель. Старые растворяются, при шаге ещё и наплывают. */
async function hang() {
  const view = now, id = view.at, shot = shotOf(id), key = `${id}|${view.evening}|${shot.size}`;
  if (view.cube?.key === key) return;
  const maps = await Promise.all(shot.faces.map(f => createImageBitmap(f.blob, { imageOrientation: 'flipY' })));
  if (now !== view || view.at !== id || shotOf(id) !== shot) return maps.forEach(m => m.close());
  if (!view.turned) { view.turned = true; view.yaw = shot.yaw; } // первый взгляд туда же, куда смотрит картинка
  const cube = new THREE.Group(), from = view.cube;
  shot.faces.forEach(({ pitch, yaw }, i) => {
    const map = new THREE.Texture(maps[i]);
    map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = view.renderer.capabilities.getMaxAnisotropy(); map.minFilter = THREE.LinearMipmapLinearFilter; map.needsUpdate = true;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map, toneMapped: false, transparent: true, opacity: from ? 0 : 1, depthTest: false, depthWrite: false }));
    m.rotation.set(pitch, yaw, 0, 'YXZ');
    m.position.set(0, 0, -1).applyEuler(m.rotation);
    cube.add(m);
  });
  Object.assign(cube, { key, at: id, age: from ? 0 : 1, renderOrder: view.order = (view.order || 0) + 1 });
  cube.children.forEach(m => { m.renderOrder = cube.renderOrder; });
  if (from) { from.walk = from.at !== id && view.step && !still.matches ? view.step : null; view.old.push(from); }
  cube.slow = !!from?.walk;
  view.scene.add(cube); view.cube = cube; view.step = null;
  $('around').classList.remove('waiting', 'walking');
  place();
}
function drop(cube) {
  cube.removeFromParent();
  cube.children.forEach(m => { m.material.map.image.close(); m.material.map.dispose(); m.material.dispose(); m.geometry.dispose(); });
}

// ---------- план квартиры в углу ----------
/** map: {rooms: [{id, x, y, w, l, name}], at(место) → {x, y}, first(комната) → место}. */
function drawMap() {
  const { map } = now, box = $('aroundMap');
  box.toggleAttribute('hidden', !map);
  if (!map) return;
  const W = Math.max(...map.rooms.map(r => r.x + r.w)), L = Math.max(...map.rooms.map(r => r.y + r.l));
  box.setAttribute('viewBox', `-0.3 -0.3 ${W + 0.6} ${L + 0.6}`);
  box.innerHTML = map.rooms.map(r => `<g data-to="${r.id}" role="button" tabindex="0" aria-label="${r.name}"><title>${r.name}</title><rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.l}" rx=".12"/></g>`).join('') + '<g id="aroundMe"><path d="M0 0L-.75 -1.3A1.5 1.5 0 0 1 .75 -1.3Z"/><circle r=".28"/></g>';
}
function moveMap() {
  if (!now.map) return;
  const { x, y } = now.map.at(now.at), e = new THREE.Euler().setFromQuaternion(now.camera.quaternion, 'YXZ');
  document.getElementById('aroundMe').setAttribute('transform', `translate(${x} ${y}) rotate(${(-e.y * 180 / Math.PI).toFixed(1)})`);
  for (const g of $('aroundMap').querySelectorAll('[data-to]')) g.toggleAttribute('data-here', g.dataset.to === roomOf(now.at));
}
function jump(e) {
  const id = e.target.closest('[data-to]')?.dataset.to;
  if (!id || !now?.map || id === roomOf(now.at)) return;
  walk({ to: now.map.first(id), x: 0, z: 0, title: now.map.rooms.find(r => r.id === id).name });
}

// ---------- шаги ----------
const EYE = 1.5;
/** Круги на полу там, куда можно пройти. */
function place() {
  const box = $('aroundSpots'), links = now.links(now.at);
  box.innerHTML = links.map((k, i) => `<button type="button" data-step="${i}" aria-label="${k.label || t('around.step')}">${k.label ? `<span>${k.label}</span>` : ''}<i></i></button>`).join('');
  $('aroundHint').textContent = t(links.length ? 'around.hint' : 'around.hintLook');
  now.marks = links.map((k, i) => ({ ...k, el: box.children[i] }));
}
const spot = new THREE.Vector3();
function moveMarks() {
  const { camera, marks = [] } = now, w = $('aroundView').clientWidth, h = $('aroundView').clientHeight, focus = h / 2 / Math.tan(camera.fov * Math.PI / 360);
  camera.updateMatrixWorld();
  for (const k of marks) {
    spot.set(k.x, -EYE, k.z).applyMatrix4(camera.matrixWorldInverse);
    const depth = -spot.z, seen = depth > 0.25, far = Math.hypot(k.x, k.z, EYE);
    k.el.style.display = seen ? '' : 'none';
    if (!seen) continue;
    const size = Math.max(0.55, Math.min(2.2, focus * 0.5 / far / 52));
    k.el.style.transform = `translate(${(w / 2 + spot.x / depth * focus).toFixed(1)}px, ${(h / 2 - spot.y / depth * focus).toFixed(1)}px)`;
    k.el.style.setProperty('--sx', size.toFixed(2)); k.el.style.setProperty('--sy', (size * Math.max(0.28, EYE / far)).toFixed(2));
  }
}
function walk(k) {
  touch(); $('aroundError').textContent = '';
  now.step = k.x || k.z ? new THREE.Vector3(k.x, 0, k.z).normalize() : null;
  now.at = k.to;
  if (k.title) $('aroundTitle').textContent = k.title;
  $('around').classList.add('walking');
  if (shotOf(k.to)) hang(); else say('around.going');
  work();
}
/** Нажали мимо круга: идём к ближайшему в эту сторону. */
function tap(x, y) {
  const c = $('aroundView'), ray = new THREE.Vector3(x / c.clientWidth * 2 - 1, 1 - y / c.clientHeight * 2, 0.5).unproject(now.camera).normalize();
  if (ray.y > 0.15 || !now.marks?.length || $('around').classList.contains('walking')) return;
  const [k, off] = now.marks.map(m => { const len = Math.hypot(m.x, m.z), r = Math.hypot(ray.x, ray.z) || 1; return [m, (m.x * ray.x + m.z * ray.z) / len / r - 0.04 * len]; }).sort((a, b) => b[1] - a[1])[0];
  if (off > 0.68) walk(k);
}
function resize() {
  if (!now) return;
  const c = $('aroundView'), w = c.clientWidth || innerWidth, h = c.clientHeight || innerHeight;
  now.renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  now.renderer.setSize(w, h, false);
  now.camera.aspect = w / h;
}

const GYRO = { euler: new THREE.Euler(), q: new THREE.Quaternion(), tilt: new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2), roll: new THREE.Quaternion(), z: new THREE.Vector3(0, 0, 1), y: new THREE.Vector3(0, 1, 0), turn: new THREE.Quaternion() };
function draw(time) {
  const view = now;
  if (!view) return;
  view.frame = requestAnimationFrame(draw);
  const dt = Math.min(0.05, (time - (view.last || time)) / 1000), { camera } = view;
  view.last = time;
  if (view.cube && view.cube.age < 1) {
    view.cube.age = Math.min(1, view.cube.age + dt / (view.cube.slow ? 0.7 : 0.35));
    const k = view.cube.age, soft = k * k * (3 - 2 * k);
    view.cube.children.forEach(m => { m.material.opacity = soft; });
    for (const c of view.old) if (c.walk) c.position.copy(c.walk).multiplyScalar(-0.55 * soft); // старый вид наплывает, как при шаге
    if (k === 1) { view.old.forEach(drop); view.old = []; }
  }
  if (!view.touched && view.cube && !view.busy) view.yaw -= SPIN * dt;
  if (!view.hold) { // после броска вид плавно останавливается
    view.yaw += view.vx * dt; view.pitch += view.vy * dt;
    const k = Math.exp(-dt * 5); view.vx *= k; view.vy *= k;
  }
  view.pitch = clamp(view.pitch, -1.45, 1.45);
  // fov задаёт длинную сторону кадра: на телефоне это высота
  const half = Math.tan(view.fov * Math.PI / 360);
  camera.fov = 2 * Math.atan(camera.aspect > 1 ? half / camera.aspect : half) * 180 / Math.PI;
  camera.updateProjectionMatrix();
  if (view.gyro?.on) {
    const g = GYRO, { alpha, beta, gamma } = view.gyro, rad = Math.PI / 180;
    g.euler.set(beta * rad, alpha * rad, -gamma * rad, 'YXZ');
    g.q.setFromEuler(g.euler).multiply(g.tilt).multiply(g.roll.setFromAxisAngle(g.z, -(screen.orientation?.angle ?? 0) * rad));
    if (view.gyro.from === null) view.gyro.from = view.yaw - new THREE.Euler().setFromQuaternion(g.q, 'YXZ').y;
    camera.quaternion.copy(g.turn.setFromAxisAngle(g.y, view.gyro.from)).multiply(g.q);
  } else camera.rotation.set(view.pitch, view.yaw, 0);
  view.renderer.render(view.scene, camera);
  moveMarks();
  moveMap();
}

// ---------- управление ----------
const fingers = new Map();
const touch = () => { if (now) { now.touched = true; now.moved = performance.now(); } };
const zoom = k => { now.fov = clamp(now.fov * k, ...WIDE); };
const perPixel = () => now.camera.fov * Math.PI / 180 / ($('aroundView').clientHeight || 1);
const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
function press(e) {
  e.currentTarget.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, time: e.timeStamp, from: [e.clientX, e.clientY, e.timeStamp] });
  touch(); now.hold = true; now.vx = now.vy = 0;
}
function move(e) {
  const p = fingers.get(e.pointerId);
  if (!p || !now) return;
  const was = fingers.size === 2 ? spread() : 0, dx = e.clientX - p.x, dy = e.clientY - p.y, dt = Math.max(8, e.timeStamp - p.time) / 1000;
  Object.assign(p, { x: e.clientX, y: e.clientY, time: e.timeStamp });
  if (fingers.size === 2) { const is = spread(); if (is > 10) zoom(was / is); return; }
  now.moved = performance.now();
  const k = perPixel();
  if (now.gyro?.on) { if (now.gyro.from !== null) now.gyro.from += dx * k; return; }
  now.yaw += dx * k; now.pitch += dy * k;
  now.vx = 0.6 * now.vx + 0.4 * dx * k / dt; now.vy = 0.6 * now.vy + 0.4 * dy * k / dt;
}
function release(e) {
  const p = fingers.get(e.pointerId);
  fingers.delete(e.pointerId);
  if (!now) return;
  if (p && !fingers.size && e.type === 'pointerup' && e.timeStamp - p.from[2] < 350 && Math.hypot(e.clientX - p.from[0], e.clientY - p.from[1]) < 7) tap(e.clientX, e.clientY);
  if (p && e.timeStamp - p.time > 80 || fingers.size) now.vx = now.vy = 0; // палец остановился раньше, чем его убрали
  now.hold = fingers.size > 0;
}

function tilt(e) { if (now?.gyro && e.alpha !== null) Object.assign(now.gyro, { alpha: e.alpha, beta: e.beta, gamma: e.gamma, on: true }); }
function gyroOff() {
  removeEventListener('deviceorientation', tilt);
  if (now?.gyro?.on) { const e = new THREE.Euler().setFromQuaternion(now.camera.quaternion, 'YXZ'); now.yaw = e.y; now.pitch = e.x; }
  if (now) now.gyro = null;
  $('aroundGyro').setAttribute('aria-pressed', 'false');
}

function close() { if ($('around').open) $('around').close(); }
function closed() {
  const view = now;
  if (!view) return;
  gyroOff();
  now = null; fingers.clear();
  cancelAnimationFrame(view.frame);
  [view.cube, ...view.old].forEach(c => c && drop(c));
  $('aroundSpots').innerHTML = '';
  view.renderer.forceContextLoss(); view.renderer.dispose();
  $('around').classList.remove('waiting', 'walking');
  view.onClose();
}

export function setupAround() {
  $('around').addEventListener('close', closed);
  $('aroundClose').onclick = close;
  $('aroundLight').onclick = e => {
    const { light } = e.target.dataset;
    if (!light || !now || now.evening === (light === '1')) return;
    now.evening = light === '1';
    lights();
    if (shotOf(now.at)) hang(); else say('around.build');
    work();
  };
  $('aroundSpots').onclick = e => { const b = e.target.closest('[data-step]'); if (b) walk(now.marks[+b.dataset.step]); };
  $('aroundMap').onclick = jump;
  $('aroundMap').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); jump(e); } };
  $('aroundIn').onclick = () => { touch(); zoom(0.82); };
  $('aroundOut').onclick = () => { touch(); zoom(1 / 0.82); };
  $('aroundGyro').onclick = async () => {
    const view = now;
    touch();
    if (view.gyro) return gyroOff();
    $('aroundError').textContent = '';
    try { // iPhone спрашивает разрешение
      if (DeviceOrientationEvent.requestPermission && await DeviceOrientationEvent.requestPermission() !== 'granted') throw new Error('denied');
    } catch { $('aroundError').textContent = t('around.noGyro'); return; }
    if (now !== view) return;
    view.gyro = { on: false, from: null };
    addEventListener('deviceorientation', tilt);
    $('aroundGyro').setAttribute('aria-pressed', 'true');
    setTimeout(() => { if (now === view && view.gyro && !view.gyro.on) { gyroOff(); $('aroundError').textContent = t('around.noGyro'); } }, 1500);
  };
  $('around').addEventListener('keydown', e => {
    if (!now) return;
    const step = { ArrowLeft: [0.12, 0], ArrowRight: [-0.12, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key];
    if (step) { e.preventDefault(); touch(); now.yaw += step[0]; now.pitch += step[1]; }
    if (e.key === '+' || e.key === '=') { touch(); zoom(0.9); }
    if (e.key === '-') { touch(); zoom(1 / 0.9); }
  });
  addEventListener('resize', resize);
}
