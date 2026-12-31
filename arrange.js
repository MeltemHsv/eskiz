// Другая расстановка той же мебели: план отражается или поворачивается целиком, мешающие предметы ищут новое место.
// Двери, окна, колонны и короба не двигаются. Годится только расстановка, у которой замечаний не больше, чем у исходной.
import { isBuilt } from './catalog.js';
import { checkPlan, findPlace, planScore, toLocal, weigh } from './check.js';
import { SIZES } from './standards.js';
import { placeTable } from './wishes.js';

// Предмет у стены остаётся на том же расстоянии от неё, остальное сдвигается по длине комнаты
const carry = (v, from, to) => (v < from * 0.35 ? v : v > from * 0.65 ? to - (from - v) : v / from * to);
function turned({ w, l }, it, kind) {
  let { x, y, rot } = it;
  if (kind & 4) [x, y, rot] = [carry(y, l, w), carry(x, w, l), 270 - rot]; // оси меняются местами
  if (kind & 1) { x = w - x; rot = -rot; }
  if (kind & 2) { y = l - y; rot = 180 - rot; }
  return inside({ w, l }, { ...it, x, y, rot: ((rot % 360) + 360) % 360 });
}
function inside({ w, l }, it) {
  const { x, y, rot } = it, a = rot * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), hw = (it.w * c + it.d * s) / 2, hd = (it.w * s + it.d * c) / 2;
  const keep = (v, half, len) => (half * 2 > len ? len / 2 : Math.min(len - half, Math.max(half, v)));
  return { ...it, x: keep(x, hw, w), y: keep(y, hd, l) };
}
// Эти предметы стоят при других: стул при столе, тумба при кровати. Переезжают вместе с ними, по одному их не переставляем
const WITH = { sofa: ['coffee', 'rug'], bed: ['night', 'rug'], desk: ['chair', 'rug'], dining: ['chair', 'rug'] }, PAIRED = ['rug', 'chair', 'night', 'coffee'];
/** Переставляет предмет со всем, что при нём стоит. */
function shift(plan, it, spot) {
  const crew = plan.items.filter(o => WITH[it.type]?.includes(o.type) && Math.hypot(o.x - it.x, o.y - it.y) < 2.2).map(o => [o, toLocal(it, o.x, o.y), o.rot - it.rot]);
  Object.assign(it, { x: spot.x, y: spot.y, rot: spot.rot });
  const a = it.rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  for (const [o, [x, y], turn] of crew) Object.assign(o, inside(plan, { ...o, x: it.x + x * c - y * s, y: it.y + x * s + y * c, rot: (it.rot + turn + 720) % 360 }));
}

/** Телевизор стоит напротив дивана. */
const watching = ({ items }) => { const sofa = items.find(o => o.type === 'sofa'), tv = items.find(o => o.type === 'tv'); if (!sofa || !tv) return false; const [x, y] = toLocal(sofa, tv.x, tv.y); return y > 0 && Math.abs(x) < 0.9; };

// Высокое изголовье, экран и стеллаж не должны закрывать окно, если в исходном плане оно открыто
const shading = plan => plan.openings.filter(o => o.type === 'window' && plan.items.some(it => {
  if (!['bed', 'tv', 'shelf', 'wardrobe', 'kitchen'].includes(it.type)) return false;
  const gap = [it.y, plan.w - it.x, plan.l - it.y, it.x][o.wall], at = o.wall % 2 ? it.y : it.x, back = [0, 90, 180, 270][o.wall] === it.rot % 360;
  return back && gap < it.d / 2 + 0.35 && Math.abs(at - o.t) < (it.w + o.w) / 2 - 0.05;
})).length;

/** До count расстановок, заметно отличающихся от исходной и друг от друга. Каждая: список предметов в том же порядке. */
export function rearrange(plan, room, count = 2) {
  // Наезд, закрытая дверь или проход: терпим только те же самые, что уже были, с теми же предметами
  const graveOf = issues => issues.filter(q => ['doorway', 'swing', 'path', 'overlap', 'big'].includes(q.key)).map(q => `${q.key}:${[...(q.names || [])].sort()}`);
  const known = new Set(graveOf(checkPlan(plan, room).issues)), price = p => { const { issues } = checkPlan(p, room); return weigh(issues) + 100 * graveOf(issues).filter(q => !known.has(q)).length; };
  const limit = planScore(plan, room), shaded = shading(plan), found = [], loose = it => !isBuilt(it) && !PAIRED.includes(it.type);
  for (let kind = 1; kind < 8; kind++) {
    const next = { ...plan, items: plan.items.map(it => (isBuilt(it) ? it : turned(plan, it, kind))) };
    let cost = price(next);
    // Сначала крупные предметы: мелким место найдётся
    const queue = next.items.filter(loose).sort((a, b) => b.w * b.d - a.w * a.d);
    for (const it of queue) {
      if (cost <= limit) break;
      if (price({ ...next, items: next.items.filter(o => o !== it) }) >= cost) continue; // не он мешает
      const old = next.items.map(({ x, y, rot }) => ({ x, y, rot })), spot = findPlace(next, room, it);
      if (!spot) continue;
      shift(next, it, spot);
      const now = price(next);
      if (now < cost) cost = now; else next.items.forEach((o, i) => Object.assign(o, old[i]));
    }
    if (cost <= limit && shading(next) <= shaded && (!watching(plan) || watching(next))) found.push(next.items);
  }
  const far = (a, b) => a.reduce((s, it, i) => s + (loose(it) ? Math.hypot(it.x - b[i].x, it.y - b[i].y) * it.w * it.d : 0), 0) / (a.reduce((s, it) => s + (loose(it) ? it.w * it.d : 0), 0) || 1);
  const out = [];
  while (out.length < count) {
    const rest = found.map(items => ({ items, gap: Math.min(...[plan.items, ...out].map(o => far(items, o))) })).sort((a, b) => b.gap - a.gap)[0];
    if (!rest || rest.gap < 0.35) break;
    out.push(rest.items);
  }
  return out;
}

/** Ставит спутников на их обычные места: тумбы по бокам кровати, столик перед диваном, стул у стола. */
function regroup(plan, it) {
  const a = it.rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), near = type => plan.items.filter(o => o.type === type && Math.hypot(o.x - it.x, o.y - it.y) < 2.2);
  const put = (o, x, y, turn = 0) => Object.assign(o, inside(plan, { ...o, x: it.x + x * c - y * s, y: it.y + x * s + y * c, rot: (it.rot + turn) % 360 }));
  if (it.type === 'bed') near('night').slice(0, 2).sort((p, q) => toLocal(it, p.x, p.y)[0] - toLocal(it, q.x, q.y)[0]).forEach((o, i, all) => {
    const side = all.length > 1 ? i * 2 - 1 : Math.sign(toLocal(it, o.x, o.y)[0]) || 1;
    put(o, side * (it.w + o.w) / 2, (o.d - it.d) / 2);
  });
  if (it.type === 'sofa') near('coffee').slice(0, 1).forEach(o => put(o, 0, (it.d + o.d) / 2 + 0.4));
  if (it.type === 'desk') near('chair').slice(0, 1).forEach(o => put(o, 0, (it.d + o.d) / 2 - 0.05, 180));
}
const poses = plan => plan.items.map(({ x, y, rot, w }) => ({ x, y, rot, w }));
/** Та же мебель по нормам: предметы, из-за которых есть замечания, ищут другое место, а если его нет, берётся размер меньше.
 *  locked: что клиент просил поставить именно так; двери, окна и строительные части не двигаются.
 *  Возвращает предметы в том же порядке или null, если замечаний нет или лучше сделать нельзя. */
export function conform(plan, room, locked = []) {
  const empty = planScore({ ...plan, items: plan.items.filter(isBuilt) }, room), start = planScore(plan, room); // площадь и окна мебелью не исправить
  if (start <= empty) return null;
  const next = { ...plan, items: plan.items.map(it => ({ ...it })) };
  let cost = start;
  const back = old => next.items.forEach((o, i) => Object.assign(o, old[i]));
  const attempt = change => {
    const old = poses(next);
    if (change() === false) return back(old), false;
    const now = planScore(next, room, cost);
    if (now < cost) { cost = now; return true; }
    back(old);
    return false;
  };
  const free = it => !isBuilt(it) && !locked.includes(it.type), blame = it => planScore({ ...next, items: next.items.filter(o => o !== it) }, room) < cost;
  const relocate = it => { const spot = findPlace(next, room, it); if (!spot) return false; shift(next, it, spot); };
  const crewOf = it => next.items.filter(o => WITH[it.type]?.includes(o.type) && o.type !== 'rug' && Math.hypot(o.x - it.x, o.y - it.y) < 2.2);
  // Ищет место вместе с тумбами и стульями, а не только для самого предмета
  const together = it => {
    const old = poses(next), side = [];
    for (const rot of [0, 90, 180, 270]) for (let k = 0.05; k < 1; k += 0.1) side.push({ rot, k });
    let best = null;
    for (const { rot, k } of side) {
      back(old);
      const len = rot % 180 ? plan.l : plan.w, t = Math.min(len - it.w / 2, Math.max(it.w / 2, len * k)), d = it.d / 2 + 0.03;
      shift(next, it, { x: rot % 180 ? (rot === 90 ? plan.w - d : d) : t, y: rot % 180 ? t : rot ? plan.l - d : d, rot });
      regroup(next, it);
      const now = planScore(next, room, best?.now);
      if (!best || now < best.now) best = { now, at: poses(next) };
      if (now <= empty) break;
    }
    back(best.at);
  };
  // Диван сначала пробуем у стены напротив телевизора: это его обычное место
  const facing = it => {
    const tv = next.items.find(o => o.type === 'tv'), old = poses(next);
    if (it.type !== 'sofa' || !tv || tv.rot % 90) return false;
    const rot = (tv.rot + 180) % 360, across = rot % 180, d = it.d / 2 + 0.03;
    let best = null;
    for (const by of [0, -0.3, 0.3, -0.6, 0.6]) {
      back(old);
      shift(next, it, inside(plan, { ...it, rot, x: across ? (rot === 90 ? plan.w - d : d) : tv.x + by, y: across ? tv.y + by : rot ? plan.l - d : d }));
      regroup(next, it);
      const now = planScore(next, room, best?.now);
      if (!best || now < best.now) best = { now, at: poses(next) };
      if (now <= empty) break;
    }
    back(best.at);
  };
  // Всё не прибитое убираем и ставим заново по одному, от большого к малому
  const rebuild = (first = 0) => {
    const main = next.items.filter(it => free(it) && it.type !== 'rug' && !(PAIRED.includes(it.type) && next.items.some(o => crewOf(o).includes(it)))).sort((a, b) => b.w * b.d - a.w * a.d);
    if (!main.length) return false;
    const crews = main.map(it => crewOf(it)), rest = next.items.filter(it => !main.includes(it) && !crews.flat().includes(it));
    main.splice(0, 0, ...main.splice(first % main.length, 1));
    for (const it of main) {
      if (it.type === 'dining' && it.rot % 90 === 0 && crewOf(it).length && placeTable({ ...plan, items: [...rest, it, ...crewOf(it)] }, room, it)) { rest.push(it, ...crewOf(it)); continue; }
      const spot = findPlace({ ...plan, items: [...rest, it] }, room, it);
      if (!spot) return false;
      shift(next, it, spot); regroup(next, it);
      rest.push(it, ...crewOf(it));
    }
  };
  for (let round = 0; round < 3 && cost > empty; round++) {
    const before = cost;
    for (const it of next.items.filter(free).sort((a, b) => b.w * b.d - a.w * a.d)) {
      if (cost <= empty) break;
      if (it.type === 'rug' || !blame(it) && !crewOf(it).some(blame)) continue;
      const paired = PAIRED.includes(it.type) && next.items.some(o => WITH[o.type]?.includes(it.type) && Math.hypot(o.x - it.x, o.y - it.y) < 2.2);
      if (paired) continue; // переедет со своей кроватью или столом
      if (it.type === 'dining' && it.rot % 90 === 0 && attempt(() => placeTable(next, room, it))) continue;
      if (crewOf(it).length && attempt(() => regroup(next, it)) && !blame(it)) continue;
      if (attempt(() => facing(it)) && !blame(it)) continue;
      if (attempt(() => relocate(it))) { if (!blame(it)) continue; }
      if (crewOf(it).length && attempt(() => together(it))) { if (!blame(it)) continue; }
      for (const w of (SIZES[it.type] || []).filter(v => v < it.w - 0.01).sort((a, b) => b - a)) {
        const try1 = attempt(() => { it.w = w; if (it.type === 'dining') placeTable(next, room, it); });
        if (try1 || attempt(() => { it.w = w; return relocate(it); }) || crewOf(it).length && attempt(() => { it.w = w; together(it); })) { if (!blame(it)) break; }
      }
    }
    if (cost > empty) for (let k = 0; k < 4 && cost > empty; k++) attempt(() => rebuild(k));
    if (cost === before) break;
  }
  if (cost >= start) return null;
  // Если диван, кровать или стол переехали, ковёр и столик снова ложатся по центру перед ними, а не там, где их застали
  const settle = change => { const old = poses(next); change(); const now = planScore(next, room); if (now > cost) return back(old), false; cost = now; return true; };
  const host = ['sofa', 'bed', 'dining'].map(type => next.items.findIndex(o => o.type === type)).find(i => i >= 0), it = next.items[host], was = plan.items[host];
  if (it && Math.hypot(it.x - was.x, it.y - was.y) + Math.abs(it.rot - was.rot) > 0.05) {
    if (it.type === 'sofa' && free({ type: 'coffee' })) settle(() => regroup(next, it));
    const rugs = next.items.filter(o => o.type === 'rug');
    if (rugs.length === 1 && free(rugs[0])) settle(() => {
      const [rug] = rugs, y = it.type === 'dining' ? 0 : it.type === 'bed' ? it.d / 2 - 0.35 : (it.d + rug.d) / 2 - 0.15, a = it.rot * Math.PI / 180;
      Object.assign(rug, inside(plan, { ...rug, x: it.x - y * Math.sin(a), y: it.y + y * Math.cos(a), rot: it.rot % 180 }));
    });
  }
  // Что сдвинули только ради уже исчезнувшей помехи, возвращаем на место из наброска; кресло держим у дивана
  const sofa = next.items.find(o => o.type === 'sofa');
  next.items.forEach((o, i) => {
    const { x, y, rot, w } = plan.items[i];
    if (!free(o) || PAIRED.includes(o.type) || o.type === 'sofa' || i === host || Math.hypot(o.x - x, o.y - y) < 0.01 && o.rot === rot && o.w === w) return;
    if (settle(() => Object.assign(o, { x, y, rot, w })) || o.type !== 'armchair' || !sofa || Math.hypot(o.x - sofa.x, o.y - sofa.y) < 2.4) return;
    const a = sofa.rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    for (const side of [-1, 1]) for (const [u, v] of [[sofa.w / 2 + 0.2, sofa.d / 2 + 0.75], [sofa.w / 2 + 0.5, sofa.d / 2 + 0.5]])
      if (settle(() => Object.assign(o, inside(plan, { ...o, x: sofa.x + side * u * c - v * s, y: sofa.y + side * u * s + v * c, rot: (sofa.rot + 360 - side * 270) % 360 })))) return;
  });
  return next.items;
}
