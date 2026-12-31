// Вся квартира: комнаты на общем плане, общие двери, расстановка мебели под готовые проёмы и проверки, которым нужна вся квартира.
// Комната: {id, room, side, x, y, plan, ...}. x и y: где её левый верхний угол на общем плане, метры. plan такой же, как у одной комнаты.
import { isBuilt, ROOMS } from './catalog.js';
import { checkPlan, floorArea, planScore, ROOM_H } from './check.js';
import { conform } from './arrange.js';
import { thin, typical } from './layouts.js';

export const GAP = 0.12;            // перегородка между комнатами
export const SIDE = [1.5, 9];       // стороны комнаты, м
export const KINDS = ['living', 'bedroom', 'kids', 'office', 'kitchen', 'bathroom'];
export const LIVED = ['living', 'bedroom', 'kids', 'office']; // жилые комнаты: по ним считают, сколько в квартире комнат
const round = v => Math.round(v * 100) / 100, clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Готовые квартиры: над коридором и под ним. Размеры для примера, их меняют под свою квартиру
const PRESETS = {
  1: { top: [['living', 4.6, 4.2]], bottom: [['kitchen', 3.2, 3.4], ['bathroom', 2.4, 2.2]] },
  2: { top: [['living', 4.6, 4.2], ['bedroom', 3.6, 4.2]], bottom: [['kitchen', 3.6, 3.4], ['bathroom', 2.4, 2.2]] },
  3: { top: [['living', 4.8, 4.2], ['bedroom', 3.8, 4.2]], bottom: [['kitchen', 3.4, 3.4], ['kids', 3.2, 3.6], ['bathroom', 2.4, 2.2]] },
  4: { top: [['living', 5, 4.2], ['bedroom', 3.8, 4.2], ['office', 2.8, 4.2]], bottom: [['kitchen', 3.6, 3.4], ['kids', 3.2, 3.6], ['bathroom', 2.4, 2.2]] },
};
export const PRESET = Object.keys(PRESETS).map(Number);

const blank = (w, l, std) => ({ w, l, h: ROOM_H, std, own: null, items: [], openings: [], points: [] });
let next = 0;
const newId = flat => { let id; do id = `r${++next}`; while (flat.rooms.some(r => r.id === id)); return id; };
export const roomOfFlat = (flat, id) => flat.rooms.find(r => r.id === id);

/** Окно у наружной стены (света хватает по норме 1:8) и дверь в коридор. */
function openRoom(r) {
  const { w, l } = r.plan, top = r.side === 'top', wall = top ? 2 : 0, dw = r.room === 'bathroom' ? 0.8 : 0.9;
  const door = near => { // петли у ближней боковой стены, чтобы открытая дверь ложилась к ней
    const t = near === 'mid' ? w / 2 : near === 'low' ? dw / 2 + 0.15 : w - dw / 2 - 0.15;
    return { type: 'door', wall, t: round(t), w: dw, hinge: (near === 'low') === (wall < 2) ? 0 : 1, swing: r.room === 'bathroom' ? 'out' : 'in' };
  };
  const glass = r.room === 'bathroom' ? [] : [{ type: 'window', wall: top ? 0 : 2, t: round(w / 2), w: clamp(Math.ceil(w * l / 12 * 10 - 0.01) / 10, Math.min(1.2, w - 0.4), w - 0.4) }];
  return ['high', 'low', 'mid'].map(k => [...glass, door(k)]);
}

// ---------- мебель под готовые двери и окна ----------
const inside = ({ w, l }, it) => {
  const a = it.rot * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), hw = (it.w * c + it.d * s) / 2, hd = (it.w * s + it.d * c) / 2;
  const keep = (v, half, len) => (half * 2 > len ? len / 2 : clamp(v, half, len - half));
  return { ...it, x: keep(it.x, hw, w), y: keep(it.y, hd, l) };
};
/** Спинка кровати, дивана или кухни у окна: не нарушение, но без этого лучше. */
const atWindow = plan => plan.openings.filter(o => o.type === 'window' && plan.items.some(it => ['bed', 'tv', 'sofa'].includes(it.type)
  && [0, 90, 180, 270][o.wall] === it.rot % 360 && [it.y, plan.w - it.x, plan.l - it.y, it.x][o.wall] < it.d / 2 + 0.35 && Math.abs((o.wall % 2 ? it.y : it.x) - o.t) < (it.w + o.w) / 2 - 0.1)).length;

const bases = new Map(); // типовая расстановка для тех же размеров не меняется
function base(room, plan) {
  const key = [room, plan.w, plan.l, plan.h, plan.std, JSON.stringify(plan.own)].join();
  if (bases.size > 60) bases.clear();
  if (!bases.has(key)) bases.set(key, typical(room, plan).items);
  return bases.get(key);
}
/** Мебель для комнаты, у которой двери и окна уже стоят: типовые схемы, повёрнутые и отражённые, лучшая доводится по нормам. */
export function furnish(room, plan) {
  const { w, l } = plan, fixed = plan.items.filter(isBuilt), tries = [];
  const price = p => planScore(p, room) + 0.7 * atWindow(p);
  for (const turned of [false, true]) {
    const list = base(room, turned ? { ...plan, w: l, l: w } : plan);
    for (let k = 0; k < 4; k++) {
      const items = list.map(it => {
        let { x, y, rot } = it;
        if (turned) [x, y, rot] = [y, x, 270 - rot];
        if (k & 1) { x = w - x; rot = -rot; }
        if (k & 2) { y = l - y; rot = 180 - rot; }
        return inside(plan, { ...it, x, y, rot: ((rot % 360) + 360) % 360 });
      });
      const p = { ...plan, items: [...items, ...fixed] };
      tries.push({ p, cost: price(p) });
    }
  }
  tries.sort((a, b) => a.cost - b.cost);
  let best = tries[0];
  const empty = planScore({ ...plan, items: fixed }, room);
  if (best.cost > empty + 0.01) for (const { p } of tries.slice(0, 2)) {
    const items = conform(p, room), done = items && { ...p, items };
    if (done && price(done) < best.cost) best = { p: done, cost: price(done) };
  }
  return thin(best.p, room).items;
}

// ---------- общий план ----------
/** Точка проёма на общем плане. */
export const spotOf = (r, o) => [r.x + (o.wall === 1 ? r.plan.w : o.wall === 3 ? 0 : o.t), r.y + (o.wall === 2 ? r.plan.l : o.wall === 0 ? 0 : o.t)];
const doorsOf = r => r.plan.openings.map((o, i) => ({ o, i })).filter(({ o }) => o.type === 'door');
const OUT = [[0, -1], [1, 0], [0, 1], [-1, 0]];
/** Насколько другая стена дальше этой, если идти наружу, и сдвиг вдоль стены. */
function across(a, o, b, q) {
  const [x, y] = spotOf(a, o), [u, v] = spotOf(b, q), [dx, dy] = OUT[o.wall];
  return { far: (u - x) * dx + (v - y) * dy, along: Math.abs((u - x) * dy) + Math.abs((v - y) * dx) };
}
/** Двери, через которые проходят из комнаты в комнату: [{a, ai, b, bi}]. */
export function linksOf(flat) {
  const out = [];
  flat.rooms.forEach((a, n) => flat.rooms.slice(n + 1).forEach(b => {
    for (const { o, i } of doorsOf(a)) for (const { o: q, i: k } of doorsOf(b)) {
      if ((o.wall + 2) % 4 !== q.wall || out.some(x => x.a === a.id && x.ai === i || x.b === b.id && x.bi === k)) continue;
      const { far, along } = across(a, o, b, q);
      if (far > -0.05 && far < 0.6 && along < 0.4) out.push({ a: a.id, ai: i, b: b.id, bi: k });
    }
  }));
  return out;
}
/** Соседи этой комнаты: [{to, door}], door: проём со стороны самой комнаты. */
export const doorsTo = (flat, id) => linksOf(flat).filter(k => k.a === id || k.b === id).map(k => (k.a === id
  ? { to: k.b, i: k.ai, k: k.bi } : { to: k.a, i: k.bi, k: k.ai })).map(d => ({ to: d.to, i: d.i, k: d.k, door: roomOfFlat(flat, id).plan.openings[d.i], back: roomOfFlat(flat, d.to).plan.openings[d.k] }));

/** Дверь одна на две комнаты: после правки в комнате id её обратная сторона у соседей встаёт туда же. old: соседние двери до правки (doorsTo). */
export function syncDoors(flat, id, old = []) {
  const a = roomOfFlat(flat, id), touched = new Set();
  for (const d of old) {
    const b = roomOfFlat(flat, d.to), at = b?.plan.openings.indexOf(d.back);
    if (at >= 0) { b.plan.openings.splice(at, 1); touched.add(b); }
  }
  for (const { o } of doorsOf(a)) for (const b of flat.rooms) {
    if (b === a) continue;
    const wall = (o.wall + 2) % 4, [x, y] = spotOf(a, o), len = wall % 2 ? b.plan.l : b.plan.w, t = round(wall % 2 ? y - b.y : x - b.x);
    const { far } = across(a, o, b, { wall, t });
    if (far < -0.05 || far > 0.6 || t < o.w / 2 || t > len - o.w / 2) continue;
    if (b.plan.openings.some(q => q.type === 'door' && q.wall === wall && Math.abs(q.t - t) < 0.4)) continue;
    const { hinge, swing = 'in', ...rest } = o;
    b.plan.openings.push({ ...rest, wall, t, hinge: hinge ? 0 : 1, swing: { in: 'out', out: 'in' }[swing] || swing });
    touched.add(b);
  }
  return [...touched];
}

/** Ставит комнаты вдоль коридора. Точный план из чертежа не трогаем. */
function place(flat) {
  if (flat.exact) return;
  const hall = flat.rooms.find(r => r.side === 'hall'), row = side => flat.rooms.filter(r => r.side === side);
  const length = list => list.reduce((s, r) => s + r.plan.w, 0) + GAP * Math.max(0, list.length - 1), deep = Math.max(0, ...row('top').map(r => r.plan.l));
  hall.plan.w = round(Math.max(1.8, length(row('top')), length(row('bottom'))));
  Object.assign(hall, { x: 0, y: deep ? round(deep + GAP) : 0 });
  for (const side of ['top', 'bottom']) {
    let x = 0;
    for (const r of row(side)) { Object.assign(r, { x: round(x), y: round(side === 'top' ? deep - r.plan.l : hall.y + hall.plan.l + GAP) }); x += r.plan.w + GAP; }
  }
}
const settle = async (flat, r) => { // мебель, которую переставили сами, не выбрасываем, а только подвигаем
  if (r.mine) {
    r.plan.items = r.plan.items.map(it => inside(r.plan, it));
    r.plan.items = conform(r.plan, r.room) || r.plan.items;
  } else r.plan.items = furnish(r.room, r.plan);
  r.url = r.photo = null;
};
const breathe = () => new Promise(r => setTimeout(r));
/** Собирает квартиру заново после смены размеров или состава. changed: комнаты, где нужно заново поставить мебель (без списка все). */
export async function build(flat, changed) {
  place(flat);
  if (flat.exact) {
    for (const r of flat.rooms) if (!changed || changed.includes(r)) { await breathe(); await settle(flat, r); }
    return flat;
  }
  const hall = flat.rooms.find(r => r.side === 'hall');
  for (const r of flat.rooms) {
    if (r === hall || changed && !changed.includes(r)) continue;
    await breathe();
    if (r.mine) { // проёмы свои, только вернуть их в стены нового размера
      for (const o of r.plan.openings) { const len = o.wall % 2 ? r.plan.l : r.plan.w; o.w = Math.min(o.w, len - 0.2); o.t = clamp(o.t, o.w / 2 + 0.05, len - o.w / 2 - 0.05); }
      await settle(flat, r);
      continue;
    }
    let best = null;
    for (const openings of openRoom(r)) { // дверь туда, где она меньше мешает мебели
      const plan = { ...r.plan, openings, items: r.plan.items.filter(isBuilt) }, items = furnish(r.room, plan), done = { ...plan, items };
      const cost = planScore(done, r.room) - items.length * 0.3;
      if (!best || cost < best.cost - 0.01) best = { cost, plan: done };
    }
    r.plan = best.plan; r.url = r.photo = null;
  }
  // Коридор: входная дверь остаётся, остальные ставятся напротив дверей комнат
  const was = JSON.stringify([hall.plan.w, hall.plan.l, hall.plan.openings]), entry = hall.plan.openings.find(o => o.entry) || { type: 'door', wall: 1, t: 0, w: 0.9, hinge: 0, swing: 'in', entry: true };
  entry.t = clamp(entry.t || hall.plan.l / 2, entry.w / 2 + 0.05, (entry.wall % 2 ? hall.plan.l : hall.plan.w) - entry.w / 2 - 0.05);
  hall.plan.openings = [entry];
  for (const r of flat.rooms) if (r !== hall) syncDoors(flat, r.id);
  if (!hall.mine) { // входная дверь не должна цеплять дверь ванной: ищем торец и сторону петель, где они не встречаются
    const bare = o => planScore({ ...hall.plan, items: [], openings: hall.plan.openings.map(q => (q === entry ? { ...q, ...o } : q)) }, 'hall');
    Object.assign(entry, [1, 3].flatMap(wall => [0, 1].map(hinge => ({ wall, hinge }))).map(o => ({ o, cost: bare(o) })).sort((a, b) => a.cost - b.cost)[0].o);
  }
  if (!changed || changed.includes(hall) || was !== JSON.stringify([hall.plan.w, hall.plan.l, hall.plan.openings])) await settle(flat, hall);
  return flat;
}

export function presetFlat(n, std = 'az') {
  const flat = { rooms: [], exact: false };
  for (const side of ['top', 'bottom']) for (const [room, w, l] of PRESETS[n][side]) flat.rooms.push({ id: newId(flat), room, side, x: 0, y: 0, plan: blank(w, l, std) });
  flat.rooms.push({ id: newId(flat), room: 'hall', side: 'hall', x: 0, y: 0, plan: blank(4, 1.6, std) });
  return flat;
}
/** Новая комната встаёт в тот ряд, который короче. */
export function addRoom(flat, room, std) {
  const length = side => flat.rooms.filter(r => r.side === side).reduce((s, r) => s + r.plan.w, 0), side = length('top') <= length('bottom') ? 'top' : 'bottom';
  const r = { id: newId(flat), room, side, x: 0, y: 0, plan: blank(room === 'bathroom' ? 2 : Math.min(3.4, ROOMS[room].w), room === 'bathroom' ? 2 : 3.6, std) };
  flat.rooms.push(r);
  return r;
}
/** Квартира из чертежа: комнаты на своих местах, пустые обставляются. Тип, который не подписан, угадываем по размеру и окнам, его можно сменить. */
export function flatFromDxf(plans, std = 'az') {
  const flat = { rooms: [], exact: true }, x0 = Math.min(...plans.map(p => p.x)), y0 = Math.min(...plans.map(p => p.y)), has = room => flat.rooms.some(r => r.room === room);
  for (const p of plans) {
    const lit = p.openings.some(o => o.type === 'window'), long = Math.max(p.w, p.l) / Math.min(p.w, p.l), doors = p.openings.filter(o => o.type === 'door').length;
    const room = p.room || (!lit ? (long > 2 || doors > 2 ? 'hall' : 'bathroom') : !has('living') && !plans.some(q => q.room === 'living') ? 'living' : 'bedroom');
    flat.rooms.push({ id: newId(flat), room, side: 'exact', label: p.label || '', x: round(p.x - x0), y: round(p.y - y0), mine: p.items.some(it => !isBuilt(it)),
      plan: { ...blank(p.w, p.l, std), items: p.items, openings: p.openings, points: p.points } });
  }
  return flat;
}

export const boundsOf = flat => ({ w: Math.max(...flat.rooms.map(r => r.x + r.plan.w)), l: Math.max(...flat.rooms.map(r => r.y + r.plan.l)), y: Math.min(...flat.rooms.map(r => r.y)) });
export const areaOf = flat => flat.rooms.reduce((s, r) => s + floorArea(r.plan), 0);
const lived = flat => flat.rooms.filter(r => LIVED.includes(r.room));

/** Замечания комнаты. В однокомнатной квартире общей комнате хватает 15 м² вместо 16 (AzDTN 2.7-2, 5.7). */
export function issuesOf(flat, r) {
  const { issues } = checkPlan(r.plan, r.room);
  return r.room === 'living' && r.plan.std === 'az' && lived(flat).length === 1 ? issues.filter(i => i.key !== 'area' || floorArea(r.plan) < 14.995)
    .map(i => (i.key === 'area' ? { ...i, vars: { ...i.vars, need: 15 } } : i)) : issues;
}

/** Проверки, для которых нужна вся квартира: [{kind: yes|no|info, key, vars, rooms, at}]. */
export function flatChecks(flat) {
  const out = [], links = linksOf(flat), linked = (r, i) => links.some(k => k.a === r.id && k.ai === i || k.b === r.id && k.bi === i);
  const entries = flat.rooms.filter(r => r.room === 'hall').concat(flat.rooms.filter(r => r.room !== 'hall' && r.room !== 'balcony')).flatMap(r => doorsOf(r).filter(({ i }) => !linked(r, i)).map(({ o }) => ({ r, o })));
  const entry = entries.find(e => e.o.entry) || entries[0];
  if (!entry) out.push({ kind: 'no', key: 'noEntry' });
  const seen = new Set([(entry?.r || flat.rooms[0]).id]);
  for (const id of seen) for (const k of links) { if (k.a === id) seen.add(k.b); if (k.b === id) seen.add(k.a); } // множество растёт, пока его обходят
  const lost = flat.rooms.filter(r => !seen.has(r.id));
  out.push(lost.length ? { kind: 'no', key: 'lost', rooms: lost } : { kind: 'yes', key: 'reach' });
  if (entry) out.push({ kind: entry.o.w >= 0.895 ? 'yes' : 'no', key: entry.o.w >= 0.895 ? 'entry' : 'entryNarrow', vars: { have: entry.o.w, need: 0.9 }, at: 'AzDTN 2.6-5, 7.1.6' });
  for (const room of ['kitchen', 'bathroom']) if (!flat.rooms.some(r => r.room === room)) out.push({ kind: 'no', key: 'none', room });
  const dark = lived(flat).filter(r => !r.plan.openings.some(o => o.type === 'window'));
  if (dark.length) out.push({ kind: 'no', key: 'dark', rooms: dark, at: 'AzDTN 2.7-2, 9.13' });
  out.push({ kind: 'info', key: 'sun', vars: { n: lived(flat).length > 3 ? 2 : 1 }, at: 'AzDTN 2.7-2, 9.11' });
  out.push({ kind: 'info', key: 'wet', at: 'AzDTN 2.7-2, 9.20' });
  return out;
}
