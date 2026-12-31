// Техническая проверка плана: двери, проходы, место у мебели, размеры комнаты.
import { ITEMS, isBuilt } from './catalog.js';
import { rulesFor, STANDARDS } from './standards.js';

export const windowHeight = h => Math.min(1.5, h - 0.95); // высота окна на картинках, м
export const ROOM_H = 2.75;        // высота потолка, если её не указали
/** Площадь комнаты. Вертикальные вентиляционные шахты в неё не входят (правила подсчёта площади, 3.2). */
export const floorArea = plan => plan.w * plan.l - plan.items.reduce((s, it) => s + (it.type === 'duct' ? it.w * it.d : 0), 0);
const LEAF = 0.05;                 // полотно и притвор: чистый проход уже двери (826 мм полотно даёт 775 мм, AD M)

// Не норма и не вкус: так просто не встанет или не откроется
const HARD = ['noDoor', 'doorway', 'swing', 'doors', 'overlap', 'big', 'pointOpening'];

// ---------- геометрия ----------
const place = (it, x, y) => {
  const a = it.rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return [it.x + x * c - y * s, it.y + x * s + y * c];
};
const local = (it, x, y) => {
  const a = it.rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), dx = x - it.x, dy = y - it.y;
  return [dx * c + dy * s, dy * c - dx * s];
};
const rect = (it, x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(p => place(it, ...p));
const isRound = it => it.type === 'plant' || it.type === 'lamp';
const body = it => (isRound(it)
  ? Array.from({ length: 8 }, (_, i) => [it.x + it.w / 2 * Math.cos(i * Math.PI / 4), it.y + it.w / 2 * Math.sin(i * Math.PI / 4)])
  : rect(it, -it.w / 2, -it.d / 2, it.w / 2, it.d / 2));

/** Пересекаются ли выпуклые фигуры глубже, чем на slack. */
function overlap(a, b, slack = 0.015) {
  for (const poly of [a, b]) for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length], len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 1e-6) continue;
    const nx = (y2 - y1) / len, ny = (x1 - x2) / len;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [x, y] of a) { const v = x * nx + y * ny; if (v < a0) a0 = v; if (v > a1) a1 = v; }
    for (const [x, y] of b) { const v = x * nx + y * ny; if (v < b0) b0 = v; if (v > b1) b1 = v; }
    if (Math.min(a1, b1) - Math.max(a0, b0) <= slack) return false;
  }
  return true;
}

// Дверь или окно: x вдоль стены, y внутрь комнаты. Так же, как на рисунке плана.
export function wallPoint({ w, l }, o, x, y) {
  return [[o.t + x, y], [w - y, o.t + x], [o.t - x, l - y], [y, o.t - x]][o.wall];
}
/** Створки двери: у двустворчатой (leaves: 2) две, петли с обеих сторон проёма. */
export const leavesOf = o => (o.leaves === 2 && o.swing !== 'slide'
  ? [0, 1].map(hinge => ({ ...o, leaves: 1, hinge, w: o.w / 2, t: o.t + (hinge ? 1 : -1) * (o.wall < 2 ? 1 : -1) * o.w / 4 })) : [o]);
function swingZone(plan, o) {
  const h = o.w / 2, s = o.hinge ? -1 : 1, pts = [wallPoint(plan, o, -h * s, 0)];
  for (let a = 0; a <= 90; a += 15) {
    const k = a * Math.PI / 180;
    pts.push(wallPoint(plan, o, s * (-h + o.w * Math.cos(k)), o.w * Math.sin(k)));
  }
  return pts;
}
const wallRect = (plan, o, x0, x1, y1) => [[x0, 0], [x1, 0], [x1, y1], [x0, y1]].map(p => wallPoint(plan, o, ...p));

// Полоса рядом с предметом: перед ним, за ним или сбоку
function strip(it, side, depth) {
  const w = it.w / 2, d = it.d / 2, e = 0.02;
  if (side === 'front') return rect(it, -w + e, d, w - e, d + depth);
  if (side === 'back') return rect(it, -w + e, -d - depth, w - e, -d);
  if (side === 'left') return rect(it, -w - depth, -d + e, -w, d - e);
  return rect(it, w, -d + e, w + depth, d - e);
}
/** Сколько свободного места с этой стороны, не больше need. */
function gap(plan, it, side, need, skip) {
  const others = plan.items.filter(o => o !== it && o.type !== 'rug' && !skip.includes(o.type)).map(body);
  const free = depth => {
    const z = strip(it, side, depth);
    return z.every(([x, y]) => x > -0.015 && y > -0.015 && x < plan.w + 0.015 && y < plan.l + 0.015) && !others.some(b => overlap(z, b));
  };
  if (free(need)) return need;
  let lo = 0, hi = need;
  for (let i = 0; i < 8; i++) { const mid = (lo + hi) / 2; if (free(mid)) lo = mid; else hi = mid; }
  return lo;
}

// ---------- проход от двери ----------
const STEP = 0.1;
// Расстояние до предмета в каждой клетке. При подборе места двигается один предмет, поэтому поля остальных не пересчитываем
const fields = new Map();
function fieldOf(it, nx, ny) {
  const key = [isRound(it), it.x, it.y, it.rot, it.w, it.d, nx, ny].join();
  let f = fields.get(key);
  if (f) return f;
  if (fields.size > 600) fields.clear();
  f = new Float32Array(nx * ny);
  const a = it.rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), round = isRound(it), w = it.w / 2, d = it.d / 2;
  for (let j = 0, k = 0; j < ny; j++) for (let i = 0; i < nx; i++, k++) {
    const dx = (i + 0.5) * STEP - it.x, dy = (j + 0.5) * STEP - it.y, u = dx * c + dy * s, v = dy * c - dx * s;
    if (round) f[k] = Math.max(0, Math.sqrt(u * u + v * v) - w);
    else { const p = Math.max(0, Math.abs(u) - w), q = Math.max(0, Math.abs(v) - d); f[k] = Math.sqrt(p * p + q * q); }
  }
  fields.set(key, f);
  return f;
}
function clearance(plan) {
  const nx = Math.round(plan.w / STEP), ny = Math.round(plan.l / STEP), field = new Float32Array(nx * ny);
  for (let j = 0, k = 0; j < ny; j++) for (let i = 0; i < nx; i++, k++) {
    const x = (i + 0.5) * STEP, y = (j + 0.5) * STEP;
    field[k] = Math.min(x, plan.w - x, y, plan.l - y);
  }
  for (const it of plan.items) if (it.type !== 'rug' && it.type !== 'chair') {
    const f = fieldOf(it, nx, ny);
    for (let k = 0; k < f.length; k++) if (f[k] < field[k]) field[k] = f[k];
  }
  return { nx, ny, field };
}
function away(it, x, y) {
  const [a, b] = local(it, x, y);
  if (isRound(it)) return Math.max(0, Math.hypot(a, b) - it.w / 2);
  return Math.hypot(Math.max(0, Math.abs(a) - it.w / 2), Math.max(0, Math.abs(b) - it.d / 2));
}
function walk({ nx, ny, field }, starts, half) {
  const seen = new Uint8Array(nx * ny), queue = [], ok = k => field[k] >= half - 0.05; // полклетки запаса
  const at = k => [(k % nx + 0.5) * STEP, (Math.floor(k / nx) + 0.5) * STEP];
  for (let k = 0; k < field.length; k++) {
    if (!ok(k)) continue;
    const [x, y] = at(k);
    if (starts.some(([sx, sy]) => Math.hypot(x - sx, y - sy) <= 0.35)) { seen[k] = 1; queue.push(k); }
  }
  const step = (a, b) => {
    const n = b * nx + a;
    if (a < 0 || b < 0 || a >= nx || b >= ny || seen[n] || !ok(n)) return;
    seen[n] = 1; queue.push(n);
  };
  for (let q = 0; q < queue.length; q++) {
    const k = queue[q], i = k % nx, j = Math.floor(k / nx);
    step(i + 1, j); step(i - 1, j); step(i, j + 1); step(i, j - 1);
  }
  return queue.map(at);
}

const DIM = ['bathroom', 'hall', 'balcony']; // света по норме не требуется
const lowKey = (rules, room) => (room === 'balcony' ? '' : room === 'bathroom' ? 'heightBathroom' : room === 'hall' && rules.heightHall ? 'heightHall' : 'height');
/** Чем считать комнату в нормах: ванная без унитаза может быть меньше, спальня на одного тоже.
 *  Отдельной строки для детской в прочитанных документах нет, поэтому это спальня на столько человек, сколько в ней спальных мест. */
const SLEEPS = { bed: it => (it.w >= 1.3 ? 2 : 1), crib: () => 1, bunk: () => 2 };
function normName(room, items) {
  const kids = room === 'kids', base = kids ? 'bedroom' : room, plain = base[0].toUpperCase() + base.slice(1);
  const beds = items.reduce((s, it) => s + (SLEEPS[it.type]?.(it) || 0), 0), wide = items.some(it => SLEEPS[it.type]?.(it) === 2);
  const small = kids ? beds < 2 : room === 'bedroom' ? beds && !wide : room === 'bathroom' && !items.some(it => it.type === 'toilet');
  return { plain, name: plain + (small ? '1' : '') };
}

/** Нормы, которые для этого плана проверялись и выполнены: [{key, rule, have}]. have есть только там, где оно одно на комнату. */
export function passedRules(plan, room) {
  const { rules, issues } = checkPlan(plan, room), wet = room === 'bathroom', has = type => plan.items.some(it => it.type === type);
  const failed = new Set(issues.map(it => it.key)), doors = plan.openings.filter(o => o.type === 'door'), height = plan.h || ROOM_H;
  const { plain, name } = normName(room, plan.items);
  const doorRule = (wet && rules.doorBathroom) || rules.door;
  const list = [
    ['area' + name, 'area', true, floorArea(plan)], ['width' + (wet ? plain : name), 'width', true, Math.min(plan.w, plan.l)],
    [lowKey(rules, room), 'height', true, height],
    ['glazing', 'glazing', !DIM.includes(room), plan.openings.filter(o => o.type === 'window').reduce((s, o) => s + o.w * windowHeight(height), 0) / floorArea(plan)],
    [wet && rules.doorBathroom ? 'doorBathroom' : 'door', 'door', doors.length, Math.min(...doors.map(o => o.w)) - (doorRule?.opening ? 0 : LEAF)],
    ['nib', 'nib', doors.some(o => (o.swing || 'in') === 'in')], ['path', 'path', doors.length], ['turn', 'turn', true],
    ['bedSide', 'bedSide', has('bed') || has('bunk') || has('crib')], ['bedFoot', 'bedFoot', has('bed') || has('bunk')], ['wardrobe', 'wardrobe', has('wardrobe')], ['chest', 'chest', has('chest')], ['kitchen', 'kitchen', has('kitchen')],
    ['coffee', 'coffee', has('sofa') && has('coffee')], ['chair', 'chair', has('dining') && has('chair')],
    ['wcFront', 'wcFront', has('toilet')], ['wcSide', 'wcSide', has('toilet')], ['basinFront', 'basinFront', has('basin')], ['bathFront', 'bathFront', has('bath')], ['shower', 'shower', has('shower')],
  ];
  return list.filter(([key, issue, fits]) => rules[key] && fits && !failed.has(issue)).map(([key, , , have]) => ({ key, rule: rules[key], have }));
}

/** Возвращает {rules, issues}. issue: {key, level, at, vars, names, zone, fix, door}. only: нужны только эти замечания, без проходов.
 *  limit: если замечаний уже столько, проходы не считаем и возвращаем null. */
export function checkPlan(plan, room, only, limit = Infinity) {
  const rules = rulesFor(plan), issues = [], { w, l, items, openings } = plan;
  const add = (key, rule, vars = {}, more = {}) => issues.push({ key, level: rule?.level || (HARD.includes(key) ? 'fact' : 'comfort'), at: rule?.at, vars, built: !!more.names?.some(type => ITEMS[type]?.built), ...more });
  const doors = openings.filter(o => o.type === 'door'), windows = openings.filter(o => o.type === 'window');
  const solid = items.filter(it => it.type !== 'rug');

  // ---------- комната ----------
  const wet = room === 'bathroom', { plain, name } = normName(room, items);
  const area = rules['area' + name], width = rules['width' + (wet ? plain : name)], height = plan.h || ROOM_H;
  const low = rules[lowKey(rules, room)], doorRule = (wet && rules.doorBathroom) || rules.door;
  const floor = floorArea(plan);
  if (area && floor < area.v - 0.005) add('area', area, { have: floor, need: area.v, unit: 'm2' });
  if (width && Math.min(w, l) < width.v - 0.005) add('width', width, { have: Math.min(w, l), need: width.v });
  if (low && height < low.v - 0.005) add('height', low, { have: height, need: low.v });
  if (rules.glazing && !DIM.includes(room)) {
    const glass = windows.reduce((s, o) => s + o.w * windowHeight(height), 0), need = floor * rules.glazing.v;
    if (glass < need - 0.005) add('glazing', rules.glazing, { have: glass, need, unit: 'm2' });
  }

  // ---------- двери ----------
  if (!doors.length) add('noDoor');
  const zones = doors.map(o => ((o.swing || 'in') === 'in' ? leavesOf(o).map(leaf => swingZone(plan, leaf)) : null));
  doors.forEach((o, i) => {
    const hits = z => solid.filter(it => overlap(z, body(it)));
    const front = wallRect(plan, o, -o.w / 2 + 0.05, o.w / 2 - 0.05, 0.6), stuck = hits(front);
    if (stuck.length) add('doorway', null, {}, { names: stuck.map(it => it.type), zone: front });
    const struck = zones[i] ? [...new Set(zones[i].flatMap(hits))].filter(it => !stuck.includes(it)) : [], zone = zones[i]?.find(z => hits(z).some(it => struck.includes(it))) || zones[i]?.[0];
    if (struck.length) {
      const other = { ...o, hinge: o.hinge ? 0 : 1 };
      add('swing', null, {}, { names: struck.map(it => it.type), zone, door: o, fix: o.leaves === 2 || hits(swingZone(plan, other)).length ? ['out', 'slide'] : ['hinge', 'out', 'slide'] });
    } else if (zones[i] && zones.some((list, k) => k < i && list?.some(z => zones[i].some(own => overlap(z, own))))) {
      add('doors', null, {}, { zone, door: o, fix: o.leaves === 2 ? ['out', 'slide'] : ['hinge', 'out', 'slide'] });
    }
    const clear = o.w - (doorRule?.opening ? 0 : LEAF);
    if (doorRule && clear < doorRule.v - 0.005) add('door', doorRule, { have: clear, need: doorRule.v });
    if (rules.nib && zones[i] && o.leaves !== 2) {
      const len = o.wall % 2 ? l : w, end = (o.wall < 2) === !o.hinge ? len - o.t - o.w / 2 : o.t - o.w / 2; // стена со стороны ручки
      if (end < rules.nib.v - 0.005) add('nib', rules.nib, { have: Math.max(0, end), need: rules.nib.v }, { door: o, fix: ['hinge'] });
    }
  });

  // ---------- мебель ----------
  for (const it of items) if (it.w > Math.max(w, l) + 0.005 || Math.min(it.w, it.d) > Math.min(w, l) + 0.005) add('big', null, {}, { names: [it.type] });
  const pair = (a, b, x, y) => (a.type === x && b.type === y) || (a.type === y && b.type === x);
  solid.forEach((a, i) => solid.slice(i + 1).forEach(b => {
    if (isBuilt(a) && isBuilt(b)) return; // колонна и короб часто стоят вплотную
    const tucked = pair(a, b, 'chair', 'dining') || pair(a, b, 'chair', 'desk'); // стул задвигают под стол, но не весь
    if (overlap(body(a), body(b), tucked ? 0.32 : 0.03)) add('overlap', null, {}, { names: [a.type, b.type], zone: body(b) });
  }));
  for (const o of windows) {
    const front = wallRect(plan, o, -o.w / 2 + 0.05, o.w / 2 - 0.05, 0.3), tall = solid.filter(it => ITEMS[it.type].tall && overlap(front, body(it)));
    if (tall.length) add('window', { level: 'comfort', at: 'AzDTN 2.7-2, 9.12' }, {}, { names: tall.map(it => it.type), zone: front });
  }

  const LOW = Object.keys(ITEMS).filter(k => !ITEMS[k].tall);
  /** Свободное место с этой стороны. До невысокой мебели документ может разрешать меньше (rule.low). */
  const space = (it, side, rule, skip = []) => {
    const have = gap(plan, it, side, rule.v, skip);
    return rule.low && have >= rule.low - 0.015 && gap(plan, it, side, rule.v, rule.only || LOW) >= rule.v - 0.015 ? rule.v : have;
  };
  const room4 = (key, it, side, rule, skip = []) => {
    if (!rule) return true;
    const have = space(it, side, rule, skip);
    if (have >= rule.v - 0.015) return true;
    add(key, rule, { have, need: rule.v }, { zone: strip(it, side, rule.v) });
    return false;
  };
  for (const it of items) {
    if (['bed', 'bunk'].includes(it.type) && rules.bedSide) {
      const { v, sides } = rules.bedSide, need = it.w < 1.3 ? 1 : sides;
      const free = ['left', 'right'].map(side => ({ side, have: space(it, side, rules.bedSide, ['night', 'lamp']) })).sort((a, b) => b.have - a.have);
      const short = free.slice(0, need).filter(s => s.have < v - 0.015);
      if (short.length) add('bedSide', rules.bedSide, { have: short.at(-1).have, need: v }, { zone: strip(it, short.at(-1).side, v) });
    }
    if (['bed', 'bunk'].includes(it.type) && rules.bedFoot) {
      const { atWall } = rules.bedFoot, byWall = atWall && it.w < 1.3 && ['left', 'right'].some(side => gap({ ...plan, items: [it] }, it, side, 0.1, []) < 0.1);
      room4('bedFoot', it, 'front', byWall ? { ...rules.bedFoot, v: atWall, low: 0 } : rules.bedFoot);
    }
    if (it.type === 'crib') room4('bedSide', it, 'front', rules.bedSide);
    if (it.type === 'wardrobe') room4('wardrobe', it, 'front', rules.wardrobe);
    if (it.type === 'chest') room4('chest', it, 'front', rules.chest && { ...rules.chest, only: ['bed', 'bunk'] }); // ближе только к кровати: на её край садятся
    if (it.type === 'kitchen') room4('kitchen', it, 'front', rules.kitchen, ['chair']);
    if (it.type === 'toilet') {
      room4('wcFront', it, 'front', rules.wcFront);
      if (rules.wcSide) { // от оси унитаза в обе стороны
        const { v } = rules.wcSide, tight = ['left', 'right'].map(side => ({ side, have: it.w / 2 + gap(plan, it, side, v - it.w / 2, []) })).sort((a, b) => a.have - b.have)[0];
        if (tight.have < v - 0.01) add('wcSide', rules.wcSide, { have: tight.have, need: v }, { zone: strip(it, tight.side, v - it.w / 2) });
      }
    }
    if (it.type === 'basin') room4('basinFront', it, 'front', rules.basinFront);
    if (it.type === 'bath' && rules.bathFront) { // достаточно участка 1,1 м вдоль борта
      const { v } = rules.bathFront, w1 = Math.min(1.1, it.w), rest = { ...plan, items: items.filter(o => o !== it) }, far = (it.w - w1) / 2;
      const best = [0, -far, far, -far / 2, far / 2].map(k => { const [x, y] = place(it, k, 0), part = { ...it, w: w1, x, y }; return { part, have: gap(rest, part, 'front', v, []) }; }).sort((a, b) => b.have - a.have)[0];
      if (best.have < v - 0.015) add('bathFront', rules.bathFront, { have: best.have, need: v }, { zone: strip(best.part, 'front', v) });
    }
    if (it.type === 'shower' && rules.shower && Math.min(it.w, it.d) < rules.shower.v - 0.005) add('shower', rules.shower, { have: Math.min(it.w, it.d), need: rules.shower.v });
    if (it.type === 'sofa' && rules.coffee) {
      const zone = strip(it, 'front', rules.coffee.v), table = items.find(o => o.type === 'coffee' && overlap(zone, body(o)));
      if (table) {
        const have = gap({ ...plan, w: 99, l: 99, items: [it, table] }, it, 'front', rules.coffee.v, []);
        if (have < rules.coffee.v - 0.015) add('coffee', rules.coffee, { have, need: rules.coffee.v }, { zone });
      }
    }
    if (it.type === 'dining' && rules.chair) {
      const sides = items.filter(c => c.type === 'chair' && away(it, c.x, c.y) < 0.6).map(c => {
        const [x, y] = local(it, c.x, c.y);
        return Math.abs(y) - it.d / 2 > Math.abs(x) - it.w / 2 ? (y > 0 ? 'front' : 'back') : (x > 0 ? 'right' : 'left');
      });
      const tight = [...new Set(sides)].map(side => {
        const need = (sides.filter(s => s === side).length === 1 && rules.chair.single) || rules.chair.v;
        return { side, need, have: gap(plan, it, side, need, ['chair']) };
      }).filter(s => s.have < s.need - 0.015).sort((a, b) => a.have - b.have)[0];
      if (tight) add('chair', rules.chair, { have: tight.have, need: tight.need }, { zone: strip(it, tight.side, tight.need) });
    }
  }

  // ---------- розетки, выключатели, газ, мойка ----------
  const AZE = 'Elektrik qurğularının quraşdırılması Qaydaları (2024)', home = ['az', 'azh'].includes(plan.std);
  const points = plan.points || [], pointZone = p => [[-0.15, 0], [0.15, 0], [0.15, 0.3], [-0.15, 0.3]].map(([x, y]) => wallPoint(plan, p, x, y));
  for (const p of points.filter(o => o.type === 'socket' || o.type === 'switch')) {
    const [x, y] = wallPoint(plan, p, 0, 0), zone = pointZone(p);
    for (const g of points.filter(o => o.type === 'gas')) {
      const [a, b] = wallPoint(plan, g, 0, 0), have = Math.hypot(a - x, b - y);
      if (have < 0.495) add('gasNear', { level: home ? 'must' : 'soft', at: `${AZE}, 237.4` }, { have, need: 0.5 }, { names: [p.type], zone });
    }
    if (p.type === 'socket' && points.some(s => s.type === 'sink' && s.wall === p.wall && Math.abs(s.t - p.t) < s.w / 2 + p.w / 2))
      add('sinkNear', { level: 'soft', at: 'СП 256.1325800.2016, 15.30; NF C 15-100 (Legrand)' }, {}, { zone });
    const tub = items.filter(it => it.type === 'bath' || it.type === 'shower').map(it => ({ it, have: away(it, x, y) })).sort((a, b) => a.have - b.have)[0];
    if (tub && tub.have < 0.595) add('bathSocket', { level: home ? 'must' : 'soft', at: `${AZE}, 237.2.3–237.2.5` }, { have: tub.have, need: 0.6 }, { names: [p.type], zone });
    const hole = openings.find(o => o.wall === p.wall && Math.abs(o.t - p.t) < o.w / 2 + p.w / 2 && (o.type === 'door' || p.type === 'switch'));
    if (hole) add('pointOpening', null, {}, { names: [p.type, hole.type], zone });
    const back = wallPoint(plan, p, 0, 0.12), front = [[-0.05, 0.03], [0.05, 0.03], [0.05, 0.12], [-0.05, 0.12]].map(([u, v]) => wallPoint(plan, p, u, v));
    const cover = solid.filter(it => ITEMS[it.type].tall && !(p.type === 'socket' && it.type === 'kitchen') && (overlap(front, body(it), 0) || away(it, ...back) < 0.05));
    if (cover.length) add('pointHidden', null, {}, { names: [p.type, ...cover.map(it => it.type)], zone });
    if (p.type === 'switch') for (const o of doors) {
      if (o.wall !== p.wall || o.swing === 'slide' || o.swing === 'out' || o.leaves === 2) continue;
      const side = (p.t - o.t) * (o.wall < 2 ? 1 : -1) * (o.hinge ? -1 : 1); // больше нуля: со стороны ручки
      if (side < -o.w / 2 && side > -o.w / 2 - 0.6) add('switchHinge', { level: home ? 'soft' : 'comfort', at: `${AZE}, 237.5` }, {}, { zone, door: o, fix: ['hinge'] });
    }
  }
  if (only) return { rules, issues: issues.filter(i => only.includes(i.key)) };

  if (limit < Infinity && weigh(issues) >= limit) return null;

  // ---------- проходы ----------
  const map = clearance(plan);
  if (rules.turn && Math.max(...map.field) < rules.turn.v / 2 - 0.05) add('turn', rules.turn, { need: rules.turn.v });
  if (rules.path && doors.length && !issues.some(i => i.key === 'doorway')) {
    const half = rules.path.v / 2, cells = walk(map, doors.map(o => wallPoint(plan, o, 0, half)), half);
    const near = test => cells.some(([x, y]) => test(x, y));
    const lost = items.filter(it => ['sofa', 'bed', 'crib', 'bunk', 'wardrobe', 'desk', 'kitchen', 'dining', 'shelf', 'chest', 'coat', 'console'].includes(it.type) && !near((x, y) => away(it, x, y) <= half + 0.35)).map(it => it.type);
    if (rules.path.window) for (const o of windows) {
      const [a, b] = wallPoint(plan, o, 0, 0);
      if (!near((x, y) => Math.hypot(x - a, y - b) <= half + o.w / 2)) lost.push('window');
    }
    if (lost.length) add('path', rules.path, { need: rules.path.v }, { names: [...new Set(lost)] });
  }

  const order = ['fact', 'must', 'own', 'soft', 'comfort'];
  return { rules, issues: issues.sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level)) };
}

const WEIGHT = { must: 3, own: 3, soft: 1, comfort: 1 };
/** Чем больше, тем хуже план: сумма замечаний по весу. */
export const weigh = issues => issues.reduce((s, i) => s + (HARD.includes(i.key) ? 5 : WEIGHT[i.level]) * (i.names?.length || 1), 0);
/** limit: хуже этого план не нужен, тогда ответ Infinity без долгого расчёта проходов. */
export const planScore = (plan, room, limit) => { const res = checkPlan(plan, room, undefined, limit); return res ? weigh(res.issues) : Infinity; };

/** Ищет место вдоль стен, где предмет не добавляет замечаний. Возвращает {x, y, rot, ok}. */
export function findPlace(plan, room, item) {
  const rest = plan.items.filter(it => it !== item), base = planScore({ ...plan, items: rest }, room), { w, l } = plan;
  let best = null;
  const attempt = (x, y, rot) => {
    if (best?.ok) return;
    const side = rot % 180 ? [item.d, item.w] : [item.w, item.d];
    if (side[0] > w + 0.005 || side[1] > l + 0.005) return;
    const it = { ...item, x: Math.min(w - side[0] / 2, Math.max(side[0] / 2, x)), y: Math.min(l - side[1] / 2, Math.max(side[1] / 2, y)), rot };
    const cost = planScore({ ...plan, items: [...rest, it] }, room, best ? best.cost + base : Infinity) - base;
    if (!best || cost < best.cost) best = { x: it.x, y: it.y, rot, cost, ok: cost <= 0 };
  };
  if (item.rot % 90 === 0) attempt(item.x, item.y, item.rot); // может быть, уже стоит хорошо
  for (const [rot, len] of [[0, w], [180, w], [90, l], [270, l]]) {
    // Сначала середина стены, потом в стороны
    for (let s = 0; s <= len / 2; s += 0.2) for (const t of s ? [len / 2 - s, len / 2 + s] : [len / 2])
      attempt(...(rot === 0 ? [t, 0] : rot === 180 ? [t, l] : rot === 90 ? [w, t] : [0, t]), rot);
  }
  return best;
}

// ---------- объяснения ----------
export const collide = (a, b) => overlap(body(a), body(b), 0.03);
export const toLocal = local;
const sign = i => [i.key, (i.names || []).join(), Math.round((i.vars.have || 0) * 100)].join('|');
const without = (plan, kind, i) => { const k = { item: 'items', opening: 'openings', point: 'points' }[kind]; return { ...plan, [k]: plan[k].filter((_, n) => n !== i) }; };

/** Замечания, которые появились из-за этого предмета, проёма или точки. */
export function causedBy(plan, room, kind, i) {
  const rest = new Set(checkPlan(without(plan, kind, i), room).issues.map(sign));
  const far = kind === 'opening' ? ['path', 'turn', 'glazing'] : [];
  return checkPlan(plan, room).issues.filter(x => !rest.has(sign(x)) && !far.includes(x.key));
}

/** Как ещё может открываться дверь и чему она тогда помешает. Возвращает [{act, now, names, doors}]. */
export function doorWays(plan, i) {
  const o = plan.openings[i], now = o.swing || 'in';
  return [['in', 0], ['in', 1], ['out', o.hinge ? 1 : 0], ['slide', o.hinge ? 1 : 0]].filter(([swing, hinge]) => !(o.leaves === 2 && swing === 'in' && hinge)).map(([swing, hinge]) => {
    const door = { ...o, swing, hinge }, openings = plan.openings.map((x, n) => (n === i ? door : x));
    const own = causedBy({ ...plan, openings }, 'living', 'opening', i).filter(x => ['swing', 'doors', 'doorway', 'switchHinge'].includes(x.key));
    return { swing, hinge, now: now === swing && (swing !== 'in' || o.leaves === 2 || !!o.hinge === !!hinge), names: [...new Set(own.flatMap(x => x.names || []))], doors: own.some(x => x.key === 'doors') };
  });
}

/** Свободное место перед предметом, м, не больше 2. */
export const frontSpace = (plan, it) => gap(plan, it, 'front', 2, []);

/** Что видно от двери: смотрит ли вошедший прямо на предмет. null, если двери нет. */
export function seenFromDoor(plan, it) {
  const doors = plan.openings.filter(o => o.type === 'door');
  if (!doors.length) return null;
  return doors.some(o => {
    const [x, y] = wallPoint(plan, o, 0, 0), [ax, ay] = wallPoint(plan, o, 0, 1), dx = it.x - x, dy = it.y - y;
    return (dx * (ax - x) + dy * (ay - y)) / Math.hypot(dx, dy) > Math.cos(25 * Math.PI / 180);
  });
}

/** Тот же план по документам всех стран: [{std, must, soft}], в списках ключи замечаний. */
export function byCountry(plan, room) {
  return Object.keys(STANDARDS).filter(k => k !== 'comfort' && k !== 'custom').map(std => {
    const { issues } = checkPlan({ ...plan, std }, room), keys = level => [...new Set(issues.filter(i => i.level === level).map(i => i.key))];
    return { std, must: keys('must'), soft: keys('soft') };
  });
}
