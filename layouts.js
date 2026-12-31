// Типовая расстановка для комнаты любого размера. Привычная схема из catalog.js остаётся, пока она подходит.
// Если мебель мешает двери, стоит друг на друге или до неё не пройти, перебираем схемы: другая сторона, меньше размер, меньше предметов.
import { ITEMS, ROOMS } from './catalog.js';
import { checkPlan, ROOM_H, seenFromDoor, windowHeight } from './check.js';

// Эти замечания о самой комнате: мебелью их не исправить
const ROOM_ONLY = ['area', 'width', 'height', 'glazing', 'door'];
const COST = { fact: 9, must: 5, own: 5, soft: 6, comfort: 6 };
const thing = ([type, x, y, rot, w = ITEMS[type].w, d = ITEMS[type].d]) => ({ type, x, y, rot, w, d });
const hole = ([type, wall, t, w, swing, hinge]) => ({ type, wall, t, w, ...(swing && { swing }), ...(hinge && { hinge }) });

function inside({ w, l }, it) {
  const a = it.rot * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), hw = (it.w * c + it.d * s) / 2, hd = (it.w * s + it.d * c) / 2;
  const keep = (v, half, len) => (half * 2 > len ? len / 2 : Math.min(len - half, Math.max(half, v)));
  return { ...it, x: keep(it.x, hw, w), y: keep(it.y, hd, l) };
}
function insideWall({ w, l }, o) {
  const len = o.wall % 2 ? l : w, ow = Math.min(o.w, len - 0.2);
  return { ...o, w: ow, t: Math.min(len - ow / 2 - 0.05, Math.max(ow / 2 + 0.05, o.t)) };
}
/** Та же схема, отражённая по диагонали: верхняя стена становится левой. */
const flip = ({ items, openings }) => ({
  items: items.map(it => ({ ...it, x: it.y, y: it.x, rot: (270 - it.rot + 360) % 360 })),
  openings: openings.map(o => ({ ...o, wall: 3 - o.wall, ...(o.type === 'door' && { hinge: o.hinge ? 0 : 1 }) })),
});

/** Ширина окна, при которой света хватает по норме 1:8, с шагом 10 см. */
const daylight = (w, l, h) => Math.ceil(w * l / 8 / windowHeight(h) * 10 - 0.01) / 10;

// ---------- схемы ----------
// Каждая: список {items, openings, less}. less: насколько схема беднее полной, чтобы при равных замечаниях побеждала полная
function* living(w, l, glass) {
  // Диван напротив телевизора, между ними 2–4 м. В глубокой комнате диван отходит от стены
  const deep = Math.min(l, 4.6), win = Math.max(Math.min(1.8, l - 1.6), glass);
  for (const sofa of [2.2, 1.85, 1.6]) for (const side of [0, 1, 2]) for (const extra of w >= 6 ? [4, 3, 2, 1, 0] : [3, 2, 1, 0]) for (const door of [l - 0.8, l - 0.6]) {
    const table = extra > 3, cx = table ? w / 2 + 0.95 : [w / 2, sofa / 2 + 0.75, sofa / 2 + 0.1][side], rug = Math.min(2.6, w - 0.4, sofa + 0.6), tv = Math.min(1.8, sofa), sy = deep - 0.6, mid = deep / 2 + 0.1;
    const items = [['rug', cx, mid - 0.05, 0, rug, Math.min(1.8, deep - 2)], ['sofa', cx, sy, 180, sofa], ['coffee', cx, mid, 0, sofa > 2 ? 1.1 : 0.8, sofa > 2 ? 0.6 : 0.5], ['tv', cx, 0.3, 0, tv]];
    if (extra > 1) items.push(['armchair', cx - sofa / 2 - 0.55, mid, 270]);
    if (extra) items.push(side ? ['lamp', cx + sofa / 2 + 0.3, sy + 0.15, 0] : ['lamp', cx + sofa / 2 + 0.4, sy + 0.15, 0]);
    if (table) { // в просторной комнате у окна встаёт обеденный стол
      const x = 1.35, y = l / 2 + 0.25;
      items.push(['dining', x, y, 90]);
      for (const k of [-1, 1]) items.push(['chair', x - 0.7, y + k * 0.42, 270], ['chair', x + 0.7, y + k * 0.42, 90]);
    }
    if (extra > 2) items.push(['shelf', 0.22, 0.65, 270]);
    if (extra) items.push(cx - sofa / 2 > 0.7 ? ['plant', 0.4, l - 0.4, 0] : ['plant', 0.35, 0.35, 0]);
    yield { items, openings: [['window', 3, Math.max(l / 2 + 0.25, 1.3 + win / 2), win], ['door', 1, door, 0.9]], less: (2.2 - sofa) * 2 + (4 - extra) * 0.8 + side * 0.1 };
  }
}
function* bedroom(w, l, glass) {
  const win = Math.max(Math.min(1.5, l - 1), glass);
  for (const bed of [1.8, 1.6, 1.4, 0.9]) for (const at of [0, 1]) for (const closet of [1.8, 1.5, 1.2, 0.9, 0]) for (const where of closet ? ['left', 'foot', 'footRight'] : ['no']) for (const door of [l - 1.25, l - 0.6]) {
    const small = bed < 1.3, long = small ? 2 : 2.1;
    if (at === 0 && small) continue; // односпальную ставим к стене
    const cx = at ? (small ? bed / 2 + 0.03 : bed / 2 + 0.72) : w / 2, items = [];
    if (!small && w - 0.3 > bed) items.push(['rug', cx, 1.7, 0, Math.min(2.6, w - 0.3), 1.8]);
    items.push(['bed', cx, long / 2 + 0.07, 0, bed, long]);
    for (const s of small ? [1] : [-1, 1]) if (cx + s * (bed / 2 + 0.3) - 0.225 > 0.02 && cx + s * (bed / 2 + 0.3) + 0.225 < w - 0.02) items.push(['night', cx + s * (bed / 2 + 0.3), 0.25, 0]);
    if (where === 'left') items.push(['wardrobe', 0.33, l - closet / 2 - 0.05, 270, closet]);
    if (where === 'foot') items.push(['wardrobe', closet / 2 + 0.05, l - 0.33, 180, closet]);
    if (where === 'footRight') items.push(['wardrobe', w - closet / 2 - 0.05, l - 0.33, 180, closet]);
    for (const gate of where === 'foot' ? [['door', 1, door, 0.9], ['door', 2, w - 0.6, 0.9]] : [['door', 1, door, 0.9]])
      yield { items, openings: [['window', 3, Math.max(1.1, win / 2 + 0.15), win], gate], less: (1.8 - bed) * 4 + (closet ? (1.8 - closet) * 2 : 5) + at * 0.2 + (gate[1] === 2 ? 0.3 : 0) };
  }
}
function* kids(w, l, glass) {
  // Одна кровать вдоль стены, стол у окна, чтобы свет падал сбоку, середина свободна для игр
  const win = Math.max(Math.min(1.5, l - 0.9), glass);
  for (const right of [1, 0]) for (const desk of [1.2, 1, 0]) for (const closet of [1.5, 1.2, 0.9, 0]) for (const where of closet ? ['low', 'side'] : ['no']) for (const extra of [3, 2, 1, 0]) for (const door of [l - 0.65, l - 1.2]) {
    const bx = right ? w - 0.48 : 0.48, s = right ? -1 : 1, items = [], free = [w - 2.9, l - 2].map(v => Math.min(1.6, v + 1.2));
    if (Math.min(...free) >= 0.8) items.push(['rug', w / 2, l / 2 + 0.1, 0, free[0], Math.min(1.6, free[1])]);
    items.push(['bed', bx, 1.05, 0, 0.9, 2]);
    if (extra) items.push(['night', bx + s * 0.72, 0.25, 0]);
    const dy = right ? Math.max(1.35, desk / 2 + 0.75) : l - desk / 2 - 0.15;
    if (desk) items.push(['desk', 0.33, dy, 270, desk, 0.6], ['chair', 0.85, dy, 90]);
    if (where === 'low') items.push(['wardrobe', (right ? 0 : w - closet) + (right ? 1 : -1) * 0.05 + closet / 2, l - 0.33, 180, closet]);
    if (where === 'side') items.push(['wardrobe', w - 0.33, right ? l - closet / 2 - 0.05 : closet / 2 + 0.05, 90, closet]);
    if (extra > 1) items.push(right ? ['toys', 0.55, 0.24, 0] : ['toys', w / 2 + 0.3, 0.24, 0]);
    if (extra > 2) items.push(right ? ['shelf', Math.min(w - 1.95, 1.5), 0.2, 0, 0.8] : ['shelf', w / 2, l - 0.2, 180, 0.8]);
    for (const gate of [['door', 1, door, 0.9], ['door', 2, right ? w - 0.6 : 0.6, 0.9]])
      yield { items, openings: [['window', 3, Math.min(l - win / 2 - 0.1, Math.max(right ? 1.35 : l / 2, win / 2 + 0.1)), win], gate],
        less: (desk ? (1.2 - desk) * 3 : 4) + (closet ? (1.5 - closet) * 2 : 4) + (3 - extra) * 0.7 + (right ? 0 : 0.4) + (gate[1] === 2 ? 0.2 : 0) + (where === 'side' ? 0.2 : 0) };
  }
}
function* hall(w, l) {
  // Всё у длинной стены, вдоль другой свободный проход от входа (справа) до комнат
  const rug = [Math.min(2, w - 1.6), Math.min(0.9, l - 0.95)];
  for (const closet of w > 2 ? [1.8, 1.5, 1.2, 0.9, 0] : [0]) for (const coat of [1, 0.8, 0]) for (const table of [0.9, 0.7, 0]) for (const place of table ? ['row', 'low'] : ['no']) for (const inner of ['low', 'end']) {
    let x = 0.05;
    const items = [], row = (type, len, d) => { items.push([type, x + len / 2, d / 2 + 0.02, 0, len, d]); x += len + 0.08; };
    if (closet) row('wardrobe', closet, 0.6);
    if (coat) row('coat', coat, 0.38);
    if (table && place === 'row') row('console', table, 0.32);
    if (x > w - 0.05) continue;
    if (table && place === 'low') items.push(['console', inner === 'low' ? w - 1.1 - table / 2 : w / 2, l - 0.18, 180, table, 0.32]);
    if (Math.min(...rug) >= 0.8) items.unshift(['rug', w / 2 - 0.1, l - rug[1] / 2 - 0.12, 0, ...rug]);
    if (!items.length) continue;
    const gates = [['door', 1, l - 0.6, 0.9]];
    if (inner === 'end') gates.push(['door', 3, l - 0.6, 0.9, 'out']);
    else gates.push(['door', 2, Math.min(w - 0.6, 0.75), 0.9, 'out']);
    yield { items, openings: gates, less: (closet ? (1.8 - closet) * 1.5 : 3) + (coat ? (1 - coat) * 2 : 2.5) + (table ? (0.9 - table) * 2 : 1.6) + (place === 'low' ? 0.2 : 0) + (inner === 'end' ? 0 : 0.3) };
  }
}
function* kitchen(w, l, glass) {
  const win = Math.max(Math.min(1.6, l - 1.4), glass);
  for (const run of [2.8, 2.4, 2, 1.8]) for (const [long, deep, seats] of [[1.6, 0.9, 4], [1.4, 0.8, 4], [1.2, 0.8, 4], [1.2, 0.7, 2], [0.8, 0.7, 2], [0.7, 0.6, 1], [0, 0, 0]]) for (const place of long ? ['middle', 'left', 'low'] : ['no']) for (const door of [l - 0.8, l - 0.6]) for (const plant of [1, 0]) {
    if (run > w - 0.02 || run > w * 0.86 && run > 1.8) continue;
    const items = [['kitchen', run + 0.6 > w ? run / 2 + 0.02 : Math.min(w / 2 + 0.6, w - run / 2 - 0.02), 0.33, 0, run]], seat = (x, y, rot) => items.push(['chair', x, y, rot]);
    if (place === 'middle' && seats === 4) { // проход вокруг стола
      const cx = w / 2, cy = l - 0.9 - deep / 2, k = long * 0.26;
      items.push(['dining', cx, cy, 0, long, deep]);
      for (const s of [-1, 1]) { seat(cx + s * k, cy - deep / 2 - 0.25, 0); seat(cx + s * k, cy + deep / 2 + 0.25, 180); }
    } else if (place === 'middle') continue;
    else if (place === 'left') { // длинной стороной к левой стене, под окном
      const cy = l - Math.max(long / 2 + 0.1, seats === 4 ? long / 2 + 0.6 : 0), cx = deep / 2 + 0.02;
      items.push(['dining', cx, cy, 90, long, deep]);
      if (seats === 1) seat(cx + deep / 2 + 0.25, cy, 90);
      else for (const s of [-1, 1]) seat(cx + deep / 2 + 0.25, cy + s * long * 0.26, 90);
      if (seats === 4) for (const s of [-1, 1]) seat(cx, cy + s * (long / 2 + 0.25), s < 0 ? 0 : 180);
    } else if (long) { // узкой стороной к нижней стене
      if (seats === 1) continue;
      const cx = deep / 2 + 0.95, cy = l - long / 2 - 0.02;
      items.push(['dining', cx, cy, 90, long, deep]);
      for (const k of seats === 4 ? [-1, 1] : [0]) for (const s of [-1, 1]) seat(cx + s * (deep / 2 + 0.25), cy + k * long * 0.26, s < 0 ? 270 : 90);
    }
    if (plant) items.push(place === 'middle' ? ['plant', 0.45, l - 0.45, 0] : ['plant', w - 0.4, l - 0.35, 0]);
    yield { items, openings: [['window', 3, Math.max(l / 2, win / 2 + 0.75), win], ['door', 1, door, 0.9]], less: (2.8 - run) * 2 + (4 - seats) + (1.6 - long) + (place === 'middle' ? 0 : 0.3) + (plant ? 0 : 0.4) };
  }
}
function* office(w, l, glass) {
  const win = Math.max(Math.min(1.6, l - 0.8), glass);
  for (const desk of [1.4, 1.2, 1]) for (const extra of [3, 2, 1, 0]) for (const door of [l - 0.8, l - 0.6]) for (const at of [w / 2, desk / 2 + 0.05]) {
    const items = [['rug', w / 2, l / 2, 0, Math.min(2.6, w - 0.5), Math.min(1.8, l - 1.2)], ['desk', at, 0.42, 0, desk], ['chair', at, 1, 180]];
    if (extra) items.push(['shelf', w - 0.25, 0.6, 90, w > 2.8 ? 1 : 0.8]);
    if (extra > 1) items.push(['armchair', 0.7, l - 0.7, 225]);
    if (extra > 2) items.push(['lamp', 1.45, l - 0.3, 0], ['plant', 0.4, 0.4, 0]);
    yield { items, openings: [['window', 3, l / 2, win], ['door', 1, door, 0.9]], less: (1.4 - desk) * 3 + (3 - extra) * 0.8 };
  }
}
function* balcony(w, l) {
  // Сидят у торцов, у окна столик и растения, у стены комнаты ничего: там дверь
  const glazing = Math.max(0.6, w - 0.3), deep = l - 0.06;
  for (const [cw, cd] of [[0.75, 0.8], [0.7, 0.7], [0.6, 0.6]]) for (const seats of [2, 1]) for (const table of [0.5, 0.4, 0]) for (const plants of [2, 1, 0]) for (const y of [l / 2, cw / 2 + 0.04]) for (const door of [w / 2, w - 0.6]) {
    if (cw > deep || w < seats * (cd + 0.1)) continue;
    const items = [['armchair', cd / 2 + 0.06, y, 270, cw, cd]];
    if (seats > 1) items.push(['armchair', w - cd / 2 - 0.06, y, 90, cw, cd]);
    if (table) items.push(['coffee', cd + 0.12 + table / 2, table / 2 + 0.05, 0, table, table]);
    if (plants) items.push(['plant', seats > 1 ? w - cd - 0.36 : w - 0.26, 0.26, 0, 0.4, 0.4]);
    if (plants > 1) items.push(['plant', seats > 1 ? w - cd - 0.8 : w - 0.72, 0.24, 0, 0.35, 0.35]);
    yield { items, openings: [['window', 0, w / 2, glazing], ['door', 2, door, 0.9, 'out']], less: (0.8 - cd) * 3 + (2 - seats) * 1.5 + (0.5 - table) * 2 + (2 - plants) * 0.4 + (door === w / 2 ? 0 : 0.1) };
  }
}
function* bathroom(w, l) {
  // Мокрая зона у дальней стены, унитаз сбоку, раковина напротив двери или рядом с ней
  const wet = [['bath', 1.7, 0.75], ['bath', 1.6, 0.7], ['bath', 1.5, 0.7], ['shower', 1.2, 0.8], ['shower', 0.9, 0.9], ['shower', 0.8, 0.8]];
  for (const [n, [type, long, deep]] of wet.entries()) for (const upright of long > deep ? [0, 1] : [0]) for (const washer of [1, 0]) for (const [basin, bowl, seat] of [[0.6, 0.48, 0.68], [0.5, 0.42, 0.68], [0.45, 0.35, 0.54]]) for (const near of [0, 1]) for (const door of [0.8, 0.9]) {
    const [bw, bd] = upright ? [deep, long] : [long, deep];
    if (bw > w - 0.02 || bd > l - 0.02) continue;
    const items = [[type, bw / 2 + 0.02, bd / 2 + 0.02, upright ? 270 : 0, long, deep]];
    if (washer) items.push(['washer', w - 0.32, 0.32, 0]);
    const right = w - bowl / 2 - 0.02, back = seat / 2 + 0.02, top = Math.max(washer ? 0.64 : 0, !upright && bw > w - 0.5 ? bd : 0), b = basin / 2 + 0.05, low = l - 0.45;
    // Унитаз у левой стены под ванной или на правой, раковина напротив
    const wc = (x, y, rot) => ['toilet', x, y, rot, 0.38, seat], sink = (x, y, rot) => ['basin', x, y, rot, basin, bowl];
    const pairs = [[wc(back, low, 270), sink(right, near ? l - b : top + b, 90)], [wc(w - back, near ? low : top + 0.42, 90), sink(w - right, l - b, 270)]];
    if (upright) pairs.push([wc(w - back, low, 90), sink(bw + b, w - right, 0)], [wc((bw + w) / 2 + 0.25, back, 0), sink(right, low, 90)]);
    for (const pair of pairs) for (const t of [w - door / 2 - 0.1, w / 2, door / 2 + 0.1])
      yield { items: [...items, ...pair], openings: [['door', 2, t, door, 'out']], less: n * 0.8 + (washer ? 0 : 1.2) + (0.6 - basin) * 2 + (door < 0.9 ? 0.1 : 0) };
  }
}
const SCHEMES = { living, bedroom, kids, hall, balcony, kitchen, office, bathroom };

function cost(plan, room, less) {
  const { issues } = checkPlan(plan, room);
  let sum = less + issues.reduce((s, i) => s + (ROOM_ONLY.includes(i.key) ? 0 : COST[i.level] * (i.names?.length || 1)), 0);
  // Тесно: мебель занимает больше трети пола
  const share = plan.items.reduce((s, it) => s + (it.type === 'rug' || room === 'bathroom' ? 0 : it.w * it.d), 0) / (plan.w * plan.l);
  sum += Math.max(0, share - 0.33) * 30;
  // Унитаз прямо напротив двери: первое, что видно из коридора
  const toilet = room === 'bathroom' && plan.items.find(it => it.type === 'toilet');
  if (toilet && seenFromDoor(plan, toilet)) sum += 0.6;
  return sum;
}
const real = issues => issues.filter(i => !ROOM_ONLY.includes(i.key));

/** Расстановка для комнаты. built: колонны, выступы и короба, которые уже стоят. Возвращает {items, openings}. */
export function typical(room, { w, l, h = ROOM_H, std = 'az', own = null }, built = []) {
  const plan = p => ({ w, l, h, std, own, points: [], openings: p.openings.map(o => insideWall({ w, l }, o)), items: [...p.items.filter(it => it.type !== 'rug' || Math.min(it.w, it.d) >= 0.8).map(it => inside({ w, l }, it)), ...built] }); // ковёр уже 80 см не ковёр
  const out = p => ({ items: p.items.filter(it => !built.includes(it)), openings: p.openings });
  const glass = ['bathroom', 'hall', 'balcony'].includes(room) ? 0 : daylight(w, l, h), base = ROOMS[room].layout(w, l), first = plan({ items: base.items.map(thing), openings: base.openings.map(hole) });
  const lit = first.openings.filter(o => o.type === 'window').reduce((s, o) => s + o.w, 0) >= glass - 0.005;
  if (lit && Math.max(w, l) <= 1.35 * Math.max(ROOMS[room].w, ROOMS[room].l) && !(room === 'living' && (l > 4.7 || w >= 6)) && !real(checkPlan(first, room).issues).length) return out(first);
  let best = null;
  const attempt = (p, less) => {
    if (best && less >= best.cost) return;
    const next = plan(p), sum = cost(next, room, less);
    if (!best || sum < best.cost - 1e-6) best = { next, cost: sum };
  };
  const turn = room !== 'bathroom' && l > w; // в длинной комнате главная стена длинная
  const all = [];
  for (const [a, b, turned] of [[w, l, false], [l, w, true]]) for (const s of SCHEMES[room](a, b, Math.min(glass, b - 0.9))) {
    const p = { items: s.items.map(thing), openings: s.openings.map(hole) };
    all.push([turned ? flip(p) : p, s.less + (turned === turn ? 0 : 0.5)]);
  }
  all.sort((a, b) => a[1] - b[1]);
  for (const [p, less] of all) attempt(p, less);
  return out(thin(best?.next || first, room));
}
// В крошечной комнате лишнее убираем, а не ставим друг на друга; главный предмет остаётся
export const SPARE = ['rug', 'plant', 'lamp', 'coffee', 'night', 'chair', 'armchair', 'toys', 'console', 'chest', 'shelf', 'tv', 'mirror', 'dining', 'wardrobe', 'coat', 'desk'];
export function thin(plan, room) {
  const main = plan.items[0], rank = it => (SPARE.indexOf(it.type) + 1) || 99;
  for (;;) {
    const names = checkPlan(plan, room).issues.filter(i => ['overlap', 'doorway', 'big'].includes(i.key)).flatMap(i => i.names || []);
    const spare = plan.items.filter(it => it !== main && names.includes(it.type) && SPARE.includes(it.type)).sort((a, b) => rank(a) - rank(b))[0];
    if (!spare) return plan;
    plan.items = plan.items.filter(it => it !== spare);
  }
}
