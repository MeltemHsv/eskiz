// Другая расстановка той же мебели: план отражается или поворачивается целиком, мешающие предметы ищут новое место.
// Двери, окна, колонны и короба не двигаются. Годится только расстановка, у которой замечаний не больше, чем у исходной.
import { isBuilt } from './catalog.js';
import { checkPlan, findPlace, planScore, toLocal } from './check.js';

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
  const grave = p => checkPlan(p, room).issues.filter(q => ['doorway', 'swing', 'path', 'overlap', 'big'].includes(q.key)).map(q => `${q.key}:${[...(q.names || [])].sort()}`);
  const known = new Set(grave(plan)), price = p => planScore(p, room) + 100 * grave(p).filter(q => !known.has(q)).length;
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
