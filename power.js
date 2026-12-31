// Розетки, выключатели, газ и мойка на плане. Источники и оговорки: папка standartlar, раздел Elektrik.
// plan.points: [{type, wall, t, w}], t считается так же, как у окон и дверей.
import { kitchenParts } from './catalog.js';
import { checkPlan, wallPoint } from './check.js';

export const POINTS = { socket: { w: 0.12 }, switch: { w: 0.12 }, gas: { w: 0.1 }, sink: { w: 0.6 }, riser: { w: 0.15 } };

export const POWER_SOURCES = [
  ['Elektrik qurğularının quraşdırılması Qaydaları (2024)', 'https://arxkom.gov.az/ru/qanunvericilik/normativler/muhendis-sistemleri/elektrik-qurgularinin-qurasdirilmasi-qaydasi'],
  ['СП 256.1325800.2016', 'https://meganorm.ru/Data2/1/4293751/4293751598.htm'],
  ['Legrand, NF C 15-100', 'https://www.legrand.fr/questions-frequentes/combien-de-prises-de-courant-doit-on-installer-dans-chaque-piece'],
  ['IET, BS 7671', 'https://electrical.theiet.org/wiring-matters/years/2022/91-july-2022/mythbusters-8-socket-outlets-must-be-protected-by-a-30-ma-rcd/'],
  ['Fine Homebuilding', 'https://finehomebuilding.com/project-guides/wiring/electrical-outlets-by-the-numbers'],
  ['Electrical Safety First', 'https://www.electricalsafetyfirst.org.uk/guidance/safety-around-the-home/overloading-sockets/'],
];

// ---------- обход стен по кругу ----------
const REACH = 1.83, STEP = 0.1; // 6 футов
const loop = plan => 2 * (plan.w + plan.l);
const along = ({ w, l }, { wall, t }) => [t, w + t, w + l + (w - t), 2 * w + l + (l - t)][wall];
function spot({ w, l }, s) {
  if (s < w) return { wall: 0, t: s };
  if (s < w + l) return { wall: 1, t: s - w };
  if (s < 2 * w + l) return { wall: 2, t: w - (s - w - l) };
  return { wall: 3, t: l - (s - 2 * w - l) };
}
const inside = (plan, s, type, pad = 0) => {
  const p = spot(plan, s);
  return plan.openings.some(o => o.type === type && o.wall === p.wall && Math.abs(o.t - p.t) < o.w / 2 + pad);
};

/** Участки стены, от которых до ближайшей розетки дальше 6 футов вдоль стены. Двери прерывают стену. Возвращает метры. */
function uncovered(plan) {
  const total = loop(plan), n = Math.floor(total / STEP), sockets = (plan.points || []).filter(p => p.type === 'socket').map(p => along(plan, p));
  const door = Array.from({ length: n }, (_, i) => inside(plan, (i + 0.5) * STEP, 'door'));
  const near = Array.from({ length: n }, () => false);
  for (const s of sockets) for (const dir of [1, -1]) {
    let i = Math.min(n - 1, Math.floor(s / STEP));
    for (let d = 0; d <= REACH && !door[i]; d += STEP) { near[i] = true; i = (i + dir + n) % n; }
  }
  // Куски стены короче 2 футов не считаются
  const from = door.indexOf(true);
  let run = [], miss = 0;
  const close = () => { if (run.length * STEP >= 0.61) miss += run.filter(i => !near[i]).length * STEP; run = []; };
  for (let k = 0; k < n; k++) { const i = (k + Math.max(0, from)) % n; if (door[i]) close(); else run.push(i); }
  close();
  return miss;
}

/** Сколько розеток нужно по правилам разных стран и хватает ли их на плане. */
export function socketNeeds(plan, room) {
  const have = (plan.points || []).filter(p => p.type === 'socket').length, area = plan.w * plan.l, kitchen = room === 'kitchen';
  if (room === 'bathroom' || room === 'balcony') return { have, rows: [{ key: 'az', ok: null }] }; // числа для ванной и балкона в прочитанных документах нет
  if (room === 'hall') return { have, rows: [{ key: 'az', ok: null }, { key: 'ru', n: Math.max(1, Math.ceil(area / 10 - 0.001)), ok: have >= Math.max(1, Math.ceil(area / 10 - 0.001)) }] }; // SP 256, 15.28: одна на каждые 10 м²
  const ru = kitchen ? 4 : Math.ceil(loop(plan) / 3 - 0.001);
  const fr = { kitchen: area > 4 ? 6 : 3, bedroom: 3, kids: 3, office: 1, living: area > 28 ? 7 : Math.max(5, Math.ceil(area / 4 - 0.001)) }[room];
  const miss = uncovered(plan);
  return {
    have,
    rows: [
      { key: 'az', ok: null },
      { key: 'ru', n: ru, ok: have >= ru },
      { key: 'fr', n: fr, ok: have >= fr },
      { key: 'us', miss, ok: miss < 0.15 },
    ],
  };
}

const POINT_ISSUES = ['gasNear', 'sinkNear', 'pointOpening', 'pointHidden', 'switchHinge', 'bathSocket'];
const clean = (plan, room, p) => !checkPlan({ ...plan, points: [...(plan.points || []), p] }, room, POINT_ISSUES).issues.length;

/** Расставляет розетки у мебели и дальше по стенам, выключатель ставит у ручки двери. Газ и мойка остаются на месте. */
export function placePower(plan, room) {
  const total = loop(plan), next = { ...plan, points: (plan.points || []).filter(p => ['gas', 'sink', 'riser'].includes(p.type)) };
  const at = s => ({ type: 'socket', w: POINTS.socket.w, ...spot(plan, (s + total) % total) });
  const known = new Map();
  const fits = s => {
    const key = Math.round((s + total) % total * 100);
    if (!known.has(key)) known.set(key, legal(s));
    return known.get(key);
  };
  const wet = []; // плита и мойка
  const legal = s => {
    if (wet.some(o => apart(o, s) < 0.32)) return false;
    const p = at(s), len = p.wall % 2 ? plan.l : plan.w;
    return p.t > 0.15 && p.t < len - 0.15 && !inside(plan, (s + total) % total, 'door', 0.1) && clean(next, room, p);
  };
  const own = () => next.points.filter(p => p.type === 'socket').map(p => along(plan, p));
  const apart = (a, b) => { const d = Math.abs(a - b) % total; return Math.min(d, total - d); };
  const add = s => {
    for (let d = 0; d <= 0.8; d += STEP) for (const x of d ? [s + d, s - d] : [s]) {
      if (fits(x) && own().every(o => apart(o, x) >= 0.3)) { next.points.push(at(x)); return true; }
    }
    return false;
  };
  // Выключатель: 15 см от проёма, со стороны ручки
  // В ванной его нет: выключатель выносят в коридор
  if (room !== 'bathroom') for (const o of plan.openings.filter(d => d.type === 'door')) {
    const side = o.hinge ? -1 : 1, dir = o.wall < 2 ? 1 : -1, len = o.wall % 2 ? plan.l : plan.w, t = o.t + side * dir * (o.w / 2 + 0.15);
    const p = { type: 'switch', wall: o.wall, t, w: POINTS.switch.w };
    if (t > 0.08 && t < len - 0.08 && clean(next, room, p)) next.points.push(p);
  }
  // Мебель, которой нужен ток: точки на ближайшей стене
  const wants = { bed: [-0.62, 0.62], crib: [], bunk: [0.7], console: [0.35], chest: [-0.35], tv: [-0.25, 0.25], desk: [-0.3, 0.3], sofa: [-0.6], armchair: [0], basin: [0.75], washer: [0] };
  for (const it of plan.items.filter(i => wants[i.type] || i.type === 'kitchen')) {
    const d = [it.y, plan.w - it.x, plan.l - it.y, it.x], wall = it.rot % 90 ? d.indexOf(Math.min(...d)) : it.rot / 90 % 4;
    if (d[wall] - it.d / 2 > 0.6) continue;
    const c = along(plan, { wall, t: wall % 2 ? it.y : it.x });
    if (it.type === 'kitchen') { // холодильнику своя, остальные над рабочим местом; над плитой и мойкой нельзя
      const k = kitchenParts(it, plan); // стены обходим по кругу, поэтому вправо по мебели это вперёд по кругу
      wet.push(...[k.sink, k.hob].map(i => c + k.x + k.at(i)));
      known.clear();
      if (k.fridge) add(c + k.fridge.x);
      for (let i = 0; i < k.n; i++) if (i !== k.sink && i !== k.hob) for (const s of [-0.16, 0.16]) add(c + k.x + k.at(i) + s);
    } else for (const k of wants[it.type]) add(c + k * it.w);
  }
  // Остальные: каждый раз туда, где до розетки дальше всего
  for (let guard = 0; guard < 24; guard++) {
    if (socketNeeds(next, room).rows.every(r => r.ok !== false)) break;
    const miss = uncovered(next), have = own();
    let best = null;
    for (let s = STEP / 2; s < total; s += STEP) {
      if (!fits(s)) continue;
      const far = have.length ? Math.min(...have.map(o => apart(o, s))) : 1;
      if (far < 0.3) continue;
      const gain = miss >= 0.15 ? miss - uncovered({ ...next, points: [...next.points, at(s)] }) : 0;
      if (!best || gain + far / 100 > best.v) best = { s, gain, v: gain + far / 100 };
    }
    if (!best) break;
    // Кусок стены за шкафом розеткой не закрыть: если счёт уже сошёлся, а новая ничего не даёт, хватит
    if (best.gain < 0.05 && socketNeeds(next, room).rows.every(r => r.key === 'us' || r.ok !== false)) break;
    next.points.push(at(best.s));
  }
  return next.points;
}

/** Расстояние между двумя точками на плане, м. */
export const between = (plan, a, b) => {
  const [p, q] = [a, b].map(o => wallPoint(plan, o, 0, 0));
  return Math.hypot(p[0] - q[0], p[1] - q[1]);
};
