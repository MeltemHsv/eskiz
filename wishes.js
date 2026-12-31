// Пожелания клиента: разбор текста по ключевым словам, проверка и совет. Работает без ИИ и без интернета.
// Пожелание: {text, what, where, size, n, choice}. what: предмет, дверь, окно, точка, dark, bright или ''.
// where: auto, remove, window, door, facingDoor, center, corner, wall0..wall3, near:X, on:X, facing:X; для двери in, out, slide, hinge.
import { conform } from './arrange.js';
import { ITEMS, OPENINGS, isBuilt } from './catalog.js';
import { causedBy, checkPlan, collide, doorWays, findPlace, planScore, seenFromDoor, toLocal, wallPoint } from './check.js';
import { SPARE } from './layouts.js';
import { POINTS, between } from './power.js';
import { SIZES } from './standards.js';

// Порядок важен: «журнальный стол» раньше просто «стола», «рабочий стол» раньше «стула»
const NAMES = {
  column: 'columns?|колонн\\S*|sütun\\S*|kolon\\S*', pier: 'wall projections?|pilasters?|выступ\\S*|пилястр\\S*|çıxıntı\\S*',
  duct: '(?:ventilation )?(?:shafts?|ducts?)|(?:вентиляционн\\S* )?(?:короб(?!к)\\S*|шахт\\S*)|вентканал\\S*|(?:ventilyasiya )?şaxta\\S*|ventkanal\\S*',
  washer: 'washing machine\\S*|стиральн\\S*(?: машин\\S*)?|стиралк\\S*|paltaryuyan\\S*', riser: '(?:sewer )?stack|riser|стояк\\S*|dayaq borusu\\S*',
  toilet: 'toilet\\S*|wc|унитаз\\S*|туалет\\S*|unitaz\\S*|tualet\\S*', shower: 'shower\\S*|душ\\S*|duş\\S*',
  basin: 'wash ?basin\\S*|basin\\S*|умывальник\\S*|раковин\\S*|əlüzyuyan\\S*', bath: 'bath ?tubs?|baths?|ванн(?!\\S* комнат)\\S*|vanna(?! ota)\\S*',
  coffee: 'coffee table|журнальн\\S* стол\\S*|jurnal masas\\S*', dining: 'dining table|обеденн\\S* стол\\S*|yemək masas\\S*',
  desk: 'desk|(?:рабоч|письменн|компьютерн)\\S* стол\\S*|(?:iş|yazı|kompüter) masas\\S*',
  night: 'bedside table|nightstand|(?:прикроватн\\S* )?тумбоч\\S*|прикроватн\\S* тумб\\S*|çarpayı yanı dolabça\\S*|tumba\\S*',
  kitchen: 'kitchen (?:units|cabinets)|кухонн\\S* (?:ряд|гарнитур)\\S*|mətbəx mebel\\S*', tv: 'tv|television|телевизор\\S*|тв|televizor\\S*',
  coat: 'coat (?:rack|stand|hooks?)\\S*|hooks?|(?:shoe) (?:rack|cabinet|bench|storage)\\S*|bench|вешал\\S*|крючк\\S*|обувниц\\S*|банкетк\\S*|скамь\\S*|asılqan\\S*|(?:paltar )?asma\\S*|ayaqqabı\\S*(?: (?:dolab|rəf)\\S*)?|skamya\\S*',
  console: 'console(?: table)?\\S*|консол\\S*|konsol\\S*', crib: 'cribs?|cots?|(?:детск\\S* )?кроватк\\S*|колыбел\\S*|люльк\\S*|beşi[ky]\\S*|(?:körpə|uşaq) çarpayısı\\S*',
  bunk: 'bunk(?: ?beds?)?|двухъярусн\\S*(?: кроват\\S*)?|iki ?(?:mərtəbəli|yaruslu)(?: çarpayı\\S*)?', toys: 'toy (?:box|chest|storage)\\S*|toys|(?:(?:ящик\\S*|комод\\S*|шкафчик\\S*) для )?игруш\\S*|oyuncaq\\S*(?: (?:dolab|qutu)\\S*)?',
  chest: 'chests?(?: of drawers)?|dresser\\S*|sideboard\\S*|cabinets?|комод\\S*|буфет\\S*|тумб(?!оч)\\S*|komod\\S*|bufet\\S*',
  armchair: 'armchair\\S*|крес\\S*|kreslo\\S*', sofa: 'sofa\\S*|couch\\S*|диван\\S*|divan(?!\\S*bar)\\S*', bed: 'beds?|кроват\\S*|çarpayı\\S*|yataq (?!ota)\\S*',
  wardrobe: 'wardrobe\\S*|closet\\S*|шкаф\\S*|dolab\\S*|şkaf\\S*', shelf: 'bookcase\\S*|shel(?:f|ves)|стеллаж\\S*|пол(?:к\\S*|ок)|rəf\\S*',
  chair: 'chairs?|стул\\S*|stul\\S*', rug: 'rugs?|carpet\\S*|ков[её]р\\S*|ковр\\S*|xalça\\S*', lamp: 'floor lamp\\S*|торшер\\S*|torşer\\S*',
  plant: 'plants?|растени\\S*|bitki\\S*', socket: 'sockets?|outlets?|розетк\\S*|розеток|rozetka\\S*', switch: '(?:light )?switch\\S*|выключател\\S*|(?:işıq )?açar\\S*',
  gas: 'gas(?: pipe)?|газов\\S*(?: труб\\S*)?|газ\\S?|qaz(?: borusu\\S*)?', sink: 'sink|мойк\\S*',
  window: 'windows?|окн\\S*|окон\\S*|pəncərə\\S*', door: 'doors?|двер\\S*|вход\\S*|qapı\\S*',
};
const word = src => new RegExp(`(?<![\\p{L}\\d])(?:${src})(?![\\p{L}\\d])`, 'iu');
const PRE = { on: 'above|over|над|прямо над', near: '(?:to the )?(?:left|right) of|с?(?:права|лева) от|by|near|next to|beside|under|below|in front of|close to|at|у|возле|около|рядом с|рядом со|под|перед|к', facing: 'opposite|across from|facing|напротив' };
const POST = { on: 'üstündə|üstünə', near: 'yanında|yanına|altında|altına|qabağında|qabağına|önündə|kənarında', facing: 'qarşısında|qarşısına|qarşı' };
const SIDES = { wall3: 'left|с?лев\\S*|sol', wall1: 'right|с?прав\\S*|sağ', wall0: 'top|верхн\\S*|yuxarı', wall2: 'bottom|нижн\\S*|aşağı' };
const WAYS = { hinge: 'hinge\\S*|other side|петл\\S*|другую сторону|həncama\\S*|o biri tərəf\\S*', out: 'outwards?|наружу|bayıra|xaricə', slide: 'slid\\S*|раздвижн\\S*|сдвижн\\S*|sürüş\\S*', in: 'inwards?|внутрь|içəri' };
const REMOVE = "without|remove|no|don['’]t want|без|убра\\S*|убер\\S*|не нуж\\S*|не хо\\S*|olmasın|istəmir\\S*|çıxar\\S*|lazım deyil";
// «Не ставить шкаф у окна»: такое пожелание не выполняем наоборот, а честно говорим, что не проверили
const NOT = "not|no|never|don['’]t|не|нельзя|без|olmasın|qoymayın|qoyma|istəmir\\S*|açılmasın";
const MIDDLE = 'cent(?:er|re)|middle|центр\\S*|посередине|посреди|середин\\S*|ortada|ortasında|mərkəz\\S*', CORNER = 'corner|угл\\S*|угол|künc\\S*';
const DARK = 'dark|black|т[её]мн\\S*|темно|ч[её]рн\\S*|tünd\\S*|qara|qaranlıq\\S*';
const BRIGHT = 'bright\\S*|(?:lots of|plenty of|more|much) (?:natural |day)?light|light (?:walls?|colou?rs?|tones?|shades?|room|interior|furniture|wood)|светл\\S*|(?:много|больше|побольше) (?:дневного |естественного )?света|işıqlı|(?:bol|çox|çoxlu|daha çox) (?:gün )?işıq|açıq (?:rəng|ton|çalar)\\S*';
// «Не люблю тёмные цвета» это просьба о светлых, и наоборот
const DISLIKE = "not|no|never|without|avoid|hate|dislike|don['’]t|doesn['’]t|не|нет|без|ненавиж\\S*|olmasın|istəmir\\S*|sevmir\\S*|xoşlamır\\S*|xoşuma gəlmir|lazım deyil";
const COUNT = { 2: 'two|2|два|две|iki', 3: 'three|3|три|üç', 4: 'four|4|четыре|dörd' };

/** «Раковина» в ванной это умывальник, на кухне мойка. */
export function parseAsk(line, room, said = line) {
  const ask = { ...readAsk(line), text: said.trim() }, [from, to] = room === 'bathroom' ? ['sink', 'basin'] : ['basin', 'sink'];
  if (ask.what === from) ask.what = to;
  if (room === 'hall' && !ask.what && word('mirrors?|зеркал\\S*|güzgü\\S*').test(line)) return parseAsk(line.replace(word('mirrors?|зеркал\\S*|güzgü\\S*'), 'console'), room, line); // зеркало в прихожей висит над консолью
  ask.where = ask.where.replace(`:${from}`, `:${to}`);
  return ask;
}
function readAsk(line) {
  const text = line.trim(), ask = { text, what: '', where: 'auto', size: null, n: 1 };
  let s = ` ${text.replace(/İ/g, 'i').toLowerCase()} `;
  const size = s.match(/(\d+(?:[.,]\d+)?)\s*(cm|см|sm|m|м)(?![\p{L}\d])/u);
  if (size) {
    const v = +size[1].replace(',', '.') / (/^[mм]$/.test(size[2]) ? 1 : 100);
    if (v >= 0.3 && v <= 5) ask.size = v;
    s = s.replace(size[0], ' ');
  }
  // Сначала место: «у окна», «pəncərənin yanında»
  for (const [rel, pre] of Object.entries(PRE)) for (const [type, src] of Object.entries(NAMES)) {
    if (ask.where !== 'auto') break;
    const m = s.match(new RegExp(`(?<![\\p{L}\\d])(?:(?:${pre}) (?:the |a |самого |самой )?(?:${src})|(?:${src}) (?:${POST[rel]}))(?![\\p{L}\\d])`, 'iu'));
    if (!m) continue;
    s = s.replace(m[0], ' ');
    ask.where = type === 'window' && rel !== 'facing' ? 'window' : type === 'door' ? (rel === 'facing' ? 'facingDoor' : 'door') : `${rel}:${type}`;
  }
  // Что: предмет, который назван раньше других
  let first = Infinity;
  for (const [type, src] of Object.entries(NAMES)) {
    const m = s.match(word(src));
    if (m && m.index < first) { first = m.index; ask.what = type; }
  }
  if (ask.what === 'door') for (const [way, src] of Object.entries(WAYS)) if (ask.where === 'auto' && word(src).test(s)) ask.where = way;
  if (ask.where === 'auto') for (const [side, src] of Object.entries(SIDES)) if (word(src).test(s)) { ask.where = side; break; }
  if (ask.where === 'auto' && word(CORNER).test(s)) ask.where = 'corner';
  if (ask.where === 'auto' && word(MIDDLE).test(s)) ask.where = 'center';
  if (ask.what && ask.where === 'auto' && word(REMOVE).test(s)) ask.where = 'remove';
  if (!['auto', 'remove'].includes(ask.where) && word(NOT).test(s)) return { ...ask, what: '', where: 'auto' };
  if (ask.what === 'bunk') s = s.replace(word(NAMES.bunk), ' '); // «iki mərtəbəli» это не две кровати
  if (ITEMS[ask.what]) for (const [n, src] of Object.entries(COUNT)) if (word(src).test(s)) ask.n = +n;
  if (!ask.what) {
    const dark = word(DARK).test(s), bright = word(BRIGHT).test(s);
    if (dark !== bright) ask.what = dark !== word(DISLIKE).test(s) ? 'dark' : 'bright';
    else if (dark) ask.what = 'bright'; // «светлые, не тёмные»: оба слова сразу
  }
  return ask;
}

// ---------- применить к плану ----------
const TURN = [0, 90, 180, 270]; // спинкой к стене с этим номером
const lengthOf = (plan, wall) => (wall % 2 ? plan.l : plan.w);
const clamp = (v, a, b) => (a > b ? (a + b) / 2 : Math.min(b, Math.max(a, v)));
function against(plan, it, wall, t) {
  const len = lengthOf(plan, wall), at = clamp(t, it.w / 2, len - it.w / 2), d = it.d / 2 + 0.02;
  const [x, y] = [[at, d], [plan.w - d, at], [at, plan.l - d], [d, at]][wall];
  return { x, y, rot: TURN[wall] };
}
/** Предмет целиком в комнате, а не сквозь стену. Сантиметр прощаем. */
const inRoom = (plan, it, { x, y, rot } = it) => {
  const a = rot * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), hw = (it.w * c + it.d * s) / 2 - 0.01, hd = (it.w * s + it.d * c) / 2 - 0.01;
  return x >= hw && y >= hd && x <= plan.w - hw && y <= plan.l - hd;
};
const nearWall = (plan, it) => { const d = [it.y, plan.w - it.x, plan.l - it.y, it.x]; return d.indexOf(Math.min(...d)); };
const FRIENDS = { bed: ['night', 'rug'], desk: ['chair'], dining: ['chair', 'rug'], sofa: ['coffee', 'rug'] };
const friendsOf = (plan, it) => it.fresh ? [] : plan.items.filter(o => o !== it && FRIENDS[it.type]?.includes(o.type) && Math.hypot(o.x - it.x, o.y - it.y) < 2);

/** Переносит предмет вместе с тем, что к нему относится: тумбы у кровати, стулья у стола. */
function move(plan, it, to) {
  const turn = ((to.rot - it.rot) * Math.PI) / 180, c = Math.cos(turn), s = Math.sin(turn);
  for (const o of friendsOf(plan, it)) {
    const dx = o.x - it.x, dy = o.y - it.y, side = (o.rot + to.rot - it.rot) % 180 ? [o.d, o.w] : [o.w, o.d];
    o.x = clamp(to.x + dx * c - dy * s, side[0] / 2, plan.w - side[0] / 2);
    o.y = clamp(to.y + dx * s + dy * c, side[1] / 2, plan.l - side[1] / 2);
    o.rot = (o.rot + to.rot - it.rot + 360) % 360;
  }
  Object.assign(it, { x: to.x, y: to.y, rot: to.rot });
}
/** Стулья вокруг стола: сначала длинные стороны, потом торцы; занятые места пропускаем. */
function seatChairs(plan, table, chairs) {
  const pair = chairs.length > 2 ? [-0.26, 0.26] : [0], { w, d } = table, a = table.rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const seats = [...pair.flatMap(k => [[k * w, -d / 2, 0], [k * w, d / 2, 180]]), [-w / 2, 0, 270], [w / 2, 0, 90]].map(([u, v, rot], i) => ({ u, v, rot, i }));
  const put = (chair, { u, v, rot }) => {
    const out = chair.d / 2, x = u + (rot === 270 ? -out : rot === 90 ? out : 0), y = v + (rot === 0 ? -out : rot === 180 ? out : 0);
    return Object.assign(chair, { x: table.x + x * c - y * s, y: table.y + x * s + y * c, rot: (rot + table.rot) % 360 });
  };
  const free = o => o.x > 0.25 && o.y > 0.25 && o.x < plan.w - 0.25 && o.y < plan.l - 0.25 && !plan.items.some(q => q.type !== 'rug' && q !== table && !chairs.includes(q) && collide(q, o));
  const good = seats.filter(seat => free(put({ ...chairs[0] }, seat))), rest = seats.filter(seat => !good.includes(seat));
  chairs.forEach((chair, i) => {
    put(chair, [...good, ...rest][i % seats.length]);
    chair.x = clamp(chair.x, chair.w / 2, plan.w - chair.w / 2); chair.y = clamp(chair.y, chair.d / 2, plan.l - chair.d / 2); // не сквозь стену
  });
}
/** Обеденный стол нового размера: по возможности остаётся на месте, стулья садятся вокруг. */
export function placeTable(plan, room, table) {
  const chairs = plan.items.filter(o => o.type === 'chair' && friendsOf(plan, table).includes(o)), rug = plan.items.find(o => o.type === 'rug' && Math.hypot(o.x - table.x, o.y - table.y) < 0.5);
  if (!chairs.length) return false;
  let best = null;
  const attempt = (x, y, rot) => {
    const side = rot % 180 ? [table.d, table.w] : [table.w, table.d];
    if (best?.cost <= 0 || side[0] > plan.w || side[1] > plan.l) return;
    Object.assign(table, { x: clamp(x, side[0] / 2, plan.w - side[0] / 2), y: clamp(y, side[1] / 2, plan.l - side[1] / 2), rot });
    seatChairs(plan, table, chairs);
    const far = Math.hypot(table.x - from.x, table.y - from.y) * 0.01, cost = planScore(plan, room, best ? best.cost - far + base : Infinity) - base + far;
    if (!best || cost < best.cost - 1e-6) best = { cost, pose: [table, ...chairs].map(({ x, y, rot }) => ({ x, y, rot })) };
  };
  const from = { ...table }, others = plan.items.filter(o => o !== table && !chairs.includes(o)), base = planScore({ ...plan, items: others }, room);
  attempt(table.x, table.y, table.rot);
  for (const rot of [table.rot, (table.rot + 90) % 360]) for (let x = 0.35; x < plan.w; x += 0.3) for (let y = 0.35; y < plan.l; y += 0.3) attempt(x, y, rot);
  [table, ...chairs].forEach((o, i) => Object.assign(o, best.pose[i]));
  if (rug) Object.assign(rug, { x: table.x, y: table.y });
  return true;
}
/** Отодвигает мебель, о которой клиент ничего не говорил, если она мешает новой. */
function makeRoom(plan, room, it) {
  const own = friendsOf(plan, it);
  for (const o of plan.items) {
    if (o === it || o.asked || isBuilt(o) || o.type === 'rug' || own.includes(o) || !collide(o, it)) continue;
    const spot = findPlace(plan, room, o);
    if (spot?.ok) move(plan, o, spot);
  }
}
const search = (plan, room, it) => findPlace({ ...plan, items: plan.items.filter(o => !friendsOf(plan, it).includes(o)) }, room, it);

/** Место, о котором просит клиент. null: на плане нет того, рядом с чем просят поставить. */
function target(plan, it, where) {
  const [rel, ref] = where.split(':'), door = plan.openings.find(o => o.type === 'door'), window = plan.openings.find(o => o.type === 'window');
  if (where === 'window') return window ? against(plan, it, window.wall, window.t) : null;
  if (where === 'door') {
    if (!door) return null;
    const len = lengthOf(plan, door.wall), gap = door.w / 2 + it.w / 2 + 0.05, after = door.t + gap + it.w / 2 <= len;
    return against(plan, it, door.wall, after ? door.t + gap : door.t - gap);
  }
  if (where === 'facingDoor') return door ? against(plan, it, (door.wall + 2) % 4, door.t) : null;
  if (where === 'center') return { x: plan.w / 2, y: plan.l / 2, rot: it.rot };
  if (where === 'corner') {
    const far = [0, 1, 2, 3].map(wall => against(plan, it, wall, 0)).concat([0, 1, 2, 3].map(wall => against(plan, it, wall, 99)));
    if (!door) return far[0];
    const [x, y] = wallPoint(plan, door, 0, 0);
    return far.sort((a, b) => Math.hypot(b.x - x, b.y - y) - Math.hypot(a.x - x, a.y - y))[0];
  }
  if (where.startsWith('wall')) return against(plan, it, +where[4], lengthOf(plan, +where[4]) / 2);
  if (ref === 'window') return window ? against(plan, it, (window.wall + 2) % 4, window.t) : null;
  const other = plan.items.find(o => o.type === ref && o !== it), point = (plan.points || []).find(p => p.type === ref);
  if (!other && !point) return null;
  const wall = point ? point.wall : nearWall(plan, other), t = point ? point.t : wall % 2 ? other.y : other.x;
  if (rel === 'facing') return against(plan, it, (wall + 2) % 4, t);
  const side = (point || other).w / 2 + it.w / 2 + 0.05, len = lengthOf(plan, wall);
  return against(plan, it, wall, t + side + it.w / 2 <= len ? t + side : t - side);
}
function pointTarget(plan, p, where) {
  const [rel, ref] = where.split(':'), door = plan.openings.find(o => o.type === 'door'), window = plan.openings.find(o => o.type === 'window');
  const fit = (wall, t) => ({ wall, t: clamp(t, p.w / 2, lengthOf(plan, wall) - p.w / 2) });
  if (where === 'window') return window ? fit(window.wall, window.t) : null;
  if (where === 'door') return door ? fit(door.wall, door.t + (door.wall < 2 ? 1 : -1) * (door.hinge ? -1 : 1) * (door.w / 2 + 0.15)) : null;
  if (where === 'facingDoor') return door ? fit((door.wall + 2) % 4, door.t) : null;
  if (where.startsWith('wall')) return fit(+where[4], lengthOf(plan, +where[4]) / 2);
  if (!ref) return fit(0, plan.w / 2);
  const other = plan.items.find(o => o.type === ref), point = plan.points.find(o => o.type === ref && o !== p);
  if (!other && !point) return null;
  const wall = point ? point.wall : nearWall(plan, other), t = point ? point.t : wall % 2 ? other.y : other.x;
  const side = rel === 'on' ? 0 : (point || other).w / 2 + p.w / 2 + 0.1;
  return fit(rel === 'facing' ? (wall + 2) % 4 : wall, t + side <= lengthOf(plan, wall) ? t + side : t - side);
}

/** План, где пожелание выполнено буквально. {plan, kind, i} или {missing} или {same: true}. */
function literal(plan0, room, ask) {
  const plan = structuredClone(plan0), { what, where } = ask;
  plan.points ??= [];
  if (!what || what === 'dark' || what === 'bright' || ITEMS[what]?.built) return { plan, same: true };
  const kind = ITEMS[what] ? 'item' : OPENINGS[what] ? 'opening' : 'point', list = plan[{ item: 'items', opening: 'openings', point: 'points' }[kind]];
  if (where === 'remove') {
    const key = { item: 'items', opening: 'openings', point: 'points' }[kind];
    plan[key] = list.filter(o => o.type !== what);
    return { plan, removed: true };
  }
  if (kind === 'opening') {
    let o = list.find(x => x.type === what);
    if (!o) { o = { type: what, wall: what === 'door' ? 1 : 3, t: 1.2, w: OPENINGS[what].w }; list.push(o); }
    if (ask.size) o.w = clamp(ask.size, 0.5, 5);
    if (['in', 'out', 'slide'].includes(where)) o.swing = where;
    if (where === 'hinge') { ask.hinge ??= o.hinge ? 0 : 1; o.hinge = ask.hinge; } // при повторной проверке не перевешиваем обратно
    if (where.startsWith('wall')) { o.wall = +where[4]; o.t = lengthOf(plan, o.wall) / 2; }
    o.w = Math.min(o.w, lengthOf(plan, o.wall) - 0.2);
    o.t = clamp(o.t, o.w / 2 + 0.05, lengthOf(plan, o.wall) - o.w / 2 - 0.05);
    return { plan, kind, i: list.indexOf(o) };
  }
  if (kind === 'point') {
    const p = { type: what, w: POINTS[what].w, wall: 0, t: plan.w / 2 };
    list.push(p);
    const to = pointTarget(plan, p, where);
    if (!to) return { plan: plan0, missing: where.split(':')[1] || where.replace('facingDoor', 'door') };
    Object.assign(p, to);
    // Повторная проверка не должна добавлять вторую такую же точку
    const twin = list.findIndex(o => o !== p && o.type === what && o.wall === p.wall && Math.abs(o.t - p.t) < 0.05);
    if (twin >= 0) { list.pop(); return { plan, kind, i: twin }; }
    if (['gas', 'sink', 'riser'].includes(what)) plan.points = list.filter(o => o === p || o.type !== what);
    return { plan, kind, i: plan.points.indexOf(p) };
  }
  while (list.filter(o => o.type === what).length < ask.n) {
    const twin = list.find(o => o.type === what) || ITEMS[what]; // вторая такая же, как первая
    const extra = { type: what, w: twin.w, d: twin.d, x: plan.w / 2, y: plan.l / 2, rot: 0, fresh: true };
    list.push(extra);
    if (list.filter(o => o.type === what).length > 1) { const spot = findPlace(plan, room, extra); if (spot) move(plan, extra, spot); }
  }
  const it = list.find(o => o.type === what && !o.asked) || list.find(o => o.type === what);
  if (ask.size) it.w = ask.size;
  if (what === 'dining' && where === 'auto' && !it.fresh && it.rot % 90 === 0 && placeTable(plan, room, it)) { it.asked = true; return { plan, kind, i: list.indexOf(it) }; }
  const spot = () => (where === 'auto' ? search(plan, room, it) : target(plan, it, where)), wanted = it.w;
  let to = spot();
  if (!to && where !== 'auto') return { plan: plan0, missing: where.split(':')[1] || where.replace('facingDoor', 'door') };
  // Сквозь стену ничего не ставим: берём самый длинный размер, какой войдёт на этом месте или у другой стены
  if (!to || !inRoom(plan, it, to)) {
    const least = Math.min(ITEMS[what].w, wanted) * 0.6, span = rot => (rot % 180 ? plan.l : plan.w) - 0.04;
    const tries = [...(to ? [span(to.rot)] : []), Math.min(wanted, Math.max(plan.w, plan.l) - 0.04)];
    to = null;
    for (const w of tries) {
      if (to || w < least) continue;
      it.w = Math.min(wanted, w === wanted ? w : Math.floor(w * 20 + 0.001) / 20);
      to = [spot(), search(plan, room, it), ...[0, 1, 2, 3].map(wall => against(plan, it, wall, lengthOf(plan, wall) / 2))].find(p => p && inRoom(plan, it, p));
    }
    if (!to) return { plan: plan0, missing: what, nofit: true };
  }
  const chairs = what === 'dining' ? plan.items.filter(o => o.type === 'chair' && friendsOf(plan, it).includes(o)) : [];
  move(plan, it, to);
  if (chairs.length) seatChairs(plan, it, chairs); // у стены и у окна стул не прячется под стол
  it.asked = true;
  makeRoom(plan, room, it);
  plan.items = plan.items.filter(o => o === it || !o.fresh || inRoom(plan, o)); // второй такой же может и не войти
  return { plan, kind, i: plan.items.indexOf(it), ...(it.w < wanted - 0.01 && { fitted: it.w }) };
}

// ---------- оценка ----------
/** Как это смотрится. Советы, не нормы: [{ok, key, vars}]. */
export function looks(plan, it) {
  if (it.type === 'rug' || isBuilt(it)) return [];
  const out = [], tall = ITEMS[it.type].tall, windows = plan.openings.filter(o => o.type === 'window'), doors = plan.openings.filter(o => o.type === 'door');
  const at = o => toLocal(it, ...wallPoint(plan, o, 0, 0));
  const covers = tall && windows.some(o => { const [x, y] = wallPoint(plan, o, 0, 0.15); const [a, b] = toLocal(it, x, y); return Math.abs(a) < (it.w + o.w) / 2 && Math.abs(b) < it.d / 2 + 0.1; });
  if (covers) out.push({ ok: false, key: 'dark' });
  if (tall && it.type !== 'kitchen' && doors.length && seenFromDoor(plan, it) && doors.some(o => { const [x, y] = wallPoint(plan, o, 0, 0); return Math.hypot(it.x - x, it.y - y) < 2.5; })) out.push({ ok: false, key: 'entry' });
  if (['sofa', 'armchair'].includes(it.type) && doors.some(o => at(o)[1] < -it.d / 2 - 0.05)) out.push({ ok: false, key: 'back' });
  if (['tv', 'desk'].includes(it.type) && windows.some(o => { const [x, y] = at(o); return y > 1 && Math.abs(x) < y; })) out.push({ ok: false, key: 'glare' });
  const share = plan.items.filter(o => o.type !== 'rug' && !isBuilt(o)).reduce((a, o) => a + o.w * o.d, 0) / (plan.w * plan.l) * 100;
  if (share > 45) out.push({ ok: false, key: 'crowd', vars: { n: Math.round(share) } });
  return out;
}

const sign = i => [i.key, (i.names || []).join(), Math.round((i.vars.have || 0) * 100)].join('|');
function problems(old, res, room) {
  const { issues } = checkPlan(res.plan, room);
  const fresh = issues.filter(i => !old.has(sign(i)));
  if (res.kind) for (const i of causedBy(res.plan, room, res.kind, res.i)) if (!fresh.some(x => sign(x) === sign(i))) fresh.push(i);
  return fresh;
}
const weight = (list, views) => list.reduce((s, i) => s + ({ fact: 5, must: 5, own: 5 }[i.level] || 2), 0) + views.length;

// ---------- новая расстановка, если пожелание наезжает на мебель или дверь ----------
const PHYSICAL = ['overlap', 'doorway', 'swing', 'big'];
const bump = i => `${i.key}:${[...(i.names || [])].sort()}`;
/** Чего не бывает: предмет на предмете или в дверях. known: то, что было на плане ещё до пожелания. */
const clash = (plan, room, known = new Set()) => checkPlan(plan, room, PHYSICAL).issues.filter(i => PHYSICAL.includes(i.key) && !known.has(bump(i)));
// Размеры меньше обычных: [ширина, глубина]. Нужны, только когда иначе предмет не войдёт
const LESS = { dining: [[1, 0.8], [0.8, 0.8], [0.7, 0.6]], coffee: [[0.6, 0.5], [0.45, 0.45]], sofa: [[1.4, 0.85]], armchair: [[0.7, 0.7], [0.6, 0.6]], desk: [[1, 0.6], [0.8, 0.5]], wardrobe: [[0.9, 0.6], [0.6, 0.6]], shelf: [[0.8, 0.35], [0.6, 0.3]], tv: [[0.9, 0.4]], chest: [[0.6, 0.4]], console: [[0.6, 0.3]], coat: [[0.6, 0.35]], plant: [[0.35, 0.35]], toys: [[0.6, 0.35]], washer: [[0.6, 0.45]], basin: [[0.45, 0.35]], shower: [[0.8, 0.8]] };
const sizesOf = it => [[it.w, it.d], ...(SIZES[it.type] || []).filter(v => v < it.w - 0.01).sort((a, b) => b - a).map(w => [w, it.d]), ...(LESS[it.type] || []).filter(([w, d]) => w < it.w - 0.01 || w < it.w + 0.01 && d < it.d - 0.01).map(([w, d]) => [w, Math.min(d, it.d)])];
const HOST = { chair: ['dining', 'desk'], night: ['bed'], coffee: ['sofa', 'armchair'] };

/** Ставит все предметы заново так, чтобы ничего не наезжало: сначала first на его место, остальные остаются или сдвигаются на ближайшее свободное.
 *  Не вошло: берём размер меньше, а то, о чём клиент не просил, убираем. null: не вышло. */
function pack(plan, room, known, first) {
  const next = { ...plan, items: plan.items.filter(isBuilt) }, gone = [];
  const rank = it => (it === first ? 0 : it.asked ? 1 : HOST[it.type] ? 3 : 2);
  const queue = plan.items.filter(it => !isBuilt(it) && it.type !== 'rug').sort((a, b) => rank(a) - rank(b) || b.w * b.d - a.w * a.d);
  const fits = it => inRoom(plan, it) && !clash({ ...next, items: [...next.items, it] }, room, known).length;
  for (const it of queue) {
    const host = HOST[it.type] && plan.items.filter(o => HOST[it.type].includes(o.type)).sort((a, b) => Math.hypot(a.x - it.x, a.y - it.y) - Math.hypot(b.x - it.x, b.y - it.y))[0];
    const now = host && next.items.find(o => o.tag === host.tag), from = now ? { x: it.x + now.x - host.x, y: it.y + now.y - host.y } : it;
    let done = null;
    for (const [w, d] of sizesOf(it)) {
      const o = { ...it, w, d }, spots = [{ x: from.x, y: from.y, rot: it.rot }];
      // У стены: прижимаем и к той же стене, если предмет стал мельче
      for (let wall = 0; wall < 4; wall++) for (let t = 0; t <= lengthOf(plan, wall) + 0.05; t += 0.15) spots.push(against(plan, o, wall, t));
      if (HOST[it.type] || ['dining', 'plant', 'lamp', 'armchair'].includes(it.type)) for (let x = w / 2; x <= plan.w; x += 0.2) for (let y = d / 2; y <= plan.l; y += 0.2) spots.push({ x, y, rot: it.rot });
      const far = s => Math.hypot(s.x - from.x, s.y - from.y) + (s.rot === it.rot ? 0 : 0.3);
      const at = spots.filter(s => inRoom(plan, o, s) && (!now || far(s) < 1)).sort((a, b) => far(a) - far(b)).find(s => fits({ ...o, ...s }));
      if (at) { done = { ...o, ...at }; break; }
    }
    if (done) next.items.push(done);
    else if (it === first || it.asked || !SPARE.includes(it.type)) return null;
    else gone.push(it.type);
  }
  next.items.push(...plan.items.filter(it => it.type === 'rug'));
  next.items.sort((a, b) => a.tag - b.tag);
  return { plan: next, gone };
}
/** Новая расстановка вместо наезда: {plan, kind, i, key: 'rebuilt', dropped, resized, moved, left} или null. */
function rebuild(own, room, known, value) {
  const base = structuredClone(own.plan);
  base.items.forEach((it, i) => { it.tag = i; });
  const it = own.kind === 'item' ? base.items[own.i] : null, found = [];
  const add = got => {
    if (!got) return;
    const locked = it ? [it.type] : [], better = conform(got.plan, room, locked), next = better ? { ...got.plan, items: better } : got.plan;
    for (const plan of new Set([got.plan, next])) {
      if (clash(plan, room, known).length || !plan.items.every(o => isBuilt(o) || inRoom(plan, o) || !inRoom(own.plan, own.plan.items[o.tag]))) continue;
      const was = o => own.plan.items[o.tag], i = it ? plan.items.findIndex(o => o.tag === it.tag) : own.i;
      const resized = plan.items.filter(o => o.w < was(o).w - 0.01 || o.d < was(o).d - 0.01), moved = plan.items.filter(o => o.tag !== it?.tag && o.type !== 'rug' && Math.hypot(o.x - was(o).x, o.y - was(o).y) > 0.05);
      const res = { ...own, plan, i, key: 'rebuilt', dropped: [...new Set(got.gone)], resized: resized.map(({ type, w, d }) => ({ type, w, d })), moved: [...new Set(moved.map(o => o.type))] };
      const shrink = resized.reduce((s, o) => s + 1 - o.w * o.d / (was(o).w * was(o).d), 0);
      res.left = value(res); res.cost = res.left + got.gone.length * 3 + shrink * 4 + moved.length * 0.1 + (it ? Math.min(1, Math.hypot(plan.items[i].x - it.x, plan.items[i].y - it.y)) : 0);
      found.push(res);
    }
  };
  add(pack(base, room, known, it));
  if (it) { // просимое стоит там, где есть место, остальное не трогаем
    const { asked } = it;
    it.asked = false;
    const rest = pack({ ...base, items: base.items.filter(o => o !== it) }, room, known);
    it.asked = asked;
    if (rest) {
      const fixed = { ...rest.plan, items: rest.plan.items.map(o => ({ ...o })) };
      for (const [w, d] of sizesOf(it)) {
        const o = { ...it, w, d }, spot = findPlace(fixed, room, o);
        if (!spot) continue;
        const plan = { ...fixed, items: [...fixed.items, { ...o, x: spot.x, y: spot.y, rot: spot.rot }].sort((a, b) => a.tag - b.tag) };
        if (!clash(plan, room, known).length) { add({ plan, gone: rest.gone }); break; }
      }
    }
  }
  return found.sort((a, b) => a.cost - b.cost)[0] || null;
}

/**
 * Проверяет пожелание на плане. Возвращает {own, issues, looks, advice}.
 * own.clash: буквально выполнить нельзя, предметы наехали бы друг на друга; тогда берётся advice.
 * own: план, как просит клиент. advice: {plan, kind, i, key, vars} или null, если лучшего варианта нет.
 */
export function judge(plan, room, ask) {
  const first = judgeOne(plan, room, ask), other = { shower: 'bath', bath: 'shower', ...(room === 'kids' && { crib: 'bed', bunk: 'bed' }) }[ask.what];
  // Ванна и душ редко помещаются вместе: просят одно, значит, вместо другого. Так же с кроватями в детской
  if (!other || ask.where === 'remove' || first.own.missing && !first.own.nofit || !first.issues.length || !plan.items.some(it => it.type === other && !it.asked) || plan.items.some(it => it.type === ask.what)) return first;
  const second = judgeOne({ ...plan, items: plan.items.filter(it => it.type !== other) }, room, ask);
  const left = v => (v.own.nofit ? 1000 : v.advice ? v.advice.left + 3 * (v.advice.dropped?.length || 0) + (v.advice.key === 'rebuilt' ? 4 : 0) : weight(v.issues, v.looks));
  if (left(second) >= left(first)) return first;
  second.own.swapped = other;
  if (second.advice) second.advice.swapped = other;
  return second;
}
function judgeOne(plan, room, ask) {
  const own = literal(plan, room, ask);
  if (own.missing || own.same) return { own, issues: [], looks: [], advice: null };
  const old = new Set(checkPlan(plan, room).issues.map(sign));
  const issues = problems(old, own, room), it = own.kind === 'item' ? own.plan.items[own.i] : null, views = it ? looks(own.plan, it) : [];
  const now = weight(issues, views);
  if (!now) return { own, issues, looks: views, advice: null };
  const options = [], offer = (res, key, vars) => {
    const left = weight(problems(old, res, room), res.kind === 'item' ? looks(res.plan, res.plan.items[res.i]) : []);
    // Что ещё из мебели пришлось переставить: чем меньше, тем лучше совет
    const mine = it ? friendsOf(own.plan, it) : [];
    const moved = own.plan.items.filter((o, i) => { const p = res.plan.items[i]; return o !== it && !mine.includes(o) && p.type !== 'rug' && Math.hypot(p.x - o.x, p.y - o.y) > 0.05; }).map(o => o.type);
    if (left < now) options.push({ ...res, key, vars, left, moved: [...new Set(moved)], cost: left + moved.length / 100 });
  };
  if (own.kind === 'opening' && ask.what === 'door') {
    for (const way of doorWays(own.plan, own.i)) {
      if (way.now || way.names.length || way.doors) continue;
      const p = structuredClone(own.plan);
      Object.assign(p.openings[own.i], { swing: way.swing, hinge: way.hinge });
      offer({ ...own, plan: p }, 'door', { way: way.swing + (way.swing === 'in' ? way.hinge : '') });
    }
  }
  if (own.kind === 'point') {
    const p = own.plan.points[own.i], len = lengthOf(plan, p.wall);
    for (let d = 0.1; d <= 2 && !options.length; d += 0.1) for (const t of [p.t + d, p.t - d]) {
      if (t < p.w / 2 || t > len - p.w / 2) continue;
      const q = structuredClone(own.plan);
      q.points[own.i].t = t;
      offer({ ...own, plan: q }, 'shift', { by: between(plan, p, q.points[own.i]) });
    }
  }
  if (it) {
    const widths = [it.w, ...(SIZES[it.type] || []).filter(v => v < it.w - 0.01).reverse()];
    for (const w of widths) {
      const base = structuredClone(own.plan), o = base.items[own.i];
      o.w = w;
      const spots = [];
      const best = search(base, room, o);
      if (best?.ok) spots.push(best);
      // Поиск знает только про замечания, а нам важен и вид: пробуем ещё середины и края стен
      for (let wall = 0; wall < 4; wall++) for (const k of [0.5, 0.25, 0.75, 0, 1]) spots.push(against(base, o, wall, k * lengthOf(base, wall)));
      for (const to of spots) {
        if (options.some(x => !x.cost)) break;
        if (!inRoom(base, o, to)) continue;
        const p = structuredClone(base), q = p.items[own.i];
        move(p, q, to);
        makeRoom(p, room, q);
        offer({ ...own, plan: p }, w === it.w ? 'place' : 'smaller', { wall: TURN.indexOf(to.rot), size: w });
      }
      if (options.some(x => !x.left)) break;
    }
  }
  const best = list => list.sort((a, b) => a.cost - b.cost)[0] || null, known = new Set(checkPlan(plan, room).issues.map(bump));
  if (own.kind === 'point' || !clash(own.plan, room, known).length) return { own, issues, looks: views, advice: best(options) };
  // Мебель на мебели и в дверях не рисуем: переставляем, уменьшаем, а если и это не помогло, просимое на план не попадает
  own.clash = true;
  const clean = best(options.filter(o => !clash(o.plan, room, known).length)), value = res => weight(problems(old, res, room), res.kind === 'item' ? looks(res.plan, res.plan.items[res.i]) : []);
  const other = clean && !clean.left ? null : rebuild(own, room, known, value), advice = best([clean, other].filter(Boolean));
  if (advice) return { own, issues, looks: views, advice };
  if (ask.n > 1) { const fewer = judgeOne(plan, room, { ...ask, n: ask.n - 1 }); if (!fewer.own.nofit) { fewer.own.fewer ??= ask.n - 1; return fewer; } }
  if (!it) return { own: { plan, missing: ask.what, nofit: true, stays: true }, issues, looks: [], advice: null };
  return { own: { plan, missing: ask.what, nofit: true }, issues, looks: [], advice: null };
}

/** Проверяет пожелания по порядку: каждое следующее видит план после решений по предыдущим. */
export function judgeAll(plan, room, asks) {
  let now = plan;
  const list = asks.map(ask => {
    const verdict = judge(now, room, ask), choice = verdict.advice && (ask.choice !== 'own' || verdict.own.clash) ? 'advice' : 'own';
    if (!verdict.own.missing) now = (choice === 'advice' ? verdict.advice : verdict.own).plan;
    return { ...verdict, ask, choice };
  });
  const done = structuredClone(now);
  for (const it of done.items) { delete it.asked; delete it.fresh; delete it.tag; }
  return { list, plan: done };
}
