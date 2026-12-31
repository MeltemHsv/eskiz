// Рабочий чертёж с размерами. Одна модель, два вида: DXF для AutoCAD и SVG для экрана и печати.
// Миллиметры, ось Y вверх, как в AutoCAD. Начало координат: левый нижний угол комнаты внутри.
import { leavesOf, wallPoint } from './check.js';
import { isBuilt, kitchenParts } from './catalog.js';

const MM = 1000, WALL = 180, BIG = 120, SMALL = 95; // толщина стены, высота размерного текста
const ANGLE = [0, 270, 180, 90]; // поворот блока проёма на каждой стене
const cm = v => Math.round(v * 100);
const ROUND = ['plant', 'lamp'];

// Простые фигуры: ['line', слой, x1, y1, x2, y2], ['arc', слой, x, y, r, от, до], ['text', слой, x, y, высота, текст, угол], ['solid', слой, 4 точки]
const line = (layer, ...p) => ['line', layer, ...p];
const box = (layer, x0, y0, x1, y1) => [line(layer, x0, y0, x1, y0), line(layer, x1, y0, x1, y1), line(layer, x1, y1, x0, y1), line(layer, x0, y1, x0, y0)];
const text = (layer, x, y, h, value, angle = 0, left = false) => ['text', layer, x, y, h, String(value), angle, left];
const DIGIT = 0.78; // ширина знака относительно высоты

/** Условные обозначения мебели. Спинка сверху (+b), лицо вниз. */
function symbol(it, plan) {
  const { type, w, d } = it;
  const F = 'FURNITURE', a = w * MM / 2, b = d * MM / 2, l = (...p) => line(F, ...p);
  if (ROUND.includes(type)) return [['arc', F, 0, 0, a, 0, 360], ...(type === 'lamp' ? [['arc', F, 0, 0, a * 0.45, 0, 360]] : [0, 45, 90, 135, 180, 225, 270, 315].map(q => { const c = Math.cos(q * Math.PI / 180) * a, s = Math.sin(q * Math.PI / 180) * a; return l(c * 0.6, s * 0.6, c, s); }))];
  if (type === 'column' || type === 'pier') return [['solid', 'WALLS_FILL', [-a, -b], [a, -b], [a, b], [-a, b]], ...box('STRUCTURE', -a, -b, a, b)];
  if (type === 'duct') return [...box('STRUCTURE', -a, -b, a, b), line('STRUCTURE', -a, -b, -a * 0.45, b * 0.55), line('STRUCTURE', -a * 0.45, b * 0.55, a, b)]; // шахта: ломаная через пустоту
  const s = box(F, -a, -b, a, b);
  if (type === 'sofa' || type === 'armchair') {
    const back = b - Math.min(220, b * 0.5), arm = Math.min(180, a * 0.22), seats = type === 'armchair' ? 1 : w >= 2 ? 3 : 2;
    s.push(l(-a, back, a, back), l(-a + arm, -b, -a + arm, back), l(a - arm, -b, a - arm, back));
    for (let i = 1; i < seats; i++) { const x = -a + arm + (2 * a - 2 * arm) * i / seats; s.push(l(x, -b, x, back)); }
  }
  if (type === 'bed') {
    const n = w >= 1.3 ? 2 : 1, step = 2 * a / n;
    for (let i = 0; i < n; i++) s.push(...box(F, -a + step * i + 80, b - 480, -a + step * (i + 1) - 80, b - 100));
    s.push(l(-a, b - 620, a, b - 620));
  }
  if (type === 'bunk') s.push(l(-a, b - 450, a, b - 450), l(-a, b - 450, a, -b));
  if (type === 'crib') s.push(...box(F, -a + 60, -b + 60, a - 60, b - 60), l(-a + 350, -b + 60, -a + 350, b - 60));
  if (type === 'coat') { s.push(l(-a, 0, a, 0)); for (let x = -a + 150; x < a - 50; x += 180) s.push(['arc', F, x, b * 0.5, 25, 0, 360]); }
  if (type === 'console') s.push(l(-a + 120, b - 60, a - 120, b - 60));
  if (type === 'toys') s.push(l(-a / 3, -b, -a / 3, b), l(a / 3, -b, a / 3, b));
  if (type === 'wardrobe') { s.push(l(-a, 0, a, 0)); for (let x = -a + 100; x < a - 40; x += 120) if (Math.abs(x) > 330) s.push(l(x, -b * 0.6, x, b * 0.6)); }
  if (type === 'shelf' || type === 'tv') s.push(l(-a, -b + 40, a, -b + 40));
  if (type === 'chest') { s.push(l(-a, -b + 30, a, -b + 30)); const n = w > 0.95 ? 3 : 2; for (let i = 1; i < n; i++) s.push(l(-a + 2 * a * i / n, -b, -a + 2 * a * i / n, b)); }
  if (type === 'chair') s.push(l(-a, b - 70, a, b - 70));
  if (type === 'night') s.push(['arc', F, 0, 0, Math.min(a, b) * 0.5, 0, 360]);
  if (type === 'kitchen') {
    const k = kitchenParts(it, plan), sx = (k.x + k.at(k.sink)) * MM, hx = (k.x + k.at(k.hob)) * MM;
    s.push(...box(F, sx - 220, -190, sx + 220, 190)); // мойка
    for (const [x, y] of [[-130, -110], [130, -110], [-130, 110], [130, 110]]) s.push(['arc', F, hx + x, y, 80, 0, 360]); // плита
    if (k.fridge) { const x0 = (k.fridge.x - k.fridge.w / 2) * MM, x1 = (k.fridge.x + k.fridge.w / 2) * MM; s.push(...box(F, x0, -b, x1, b), l(x0, -b, x1, b), l(x0, b, x1, -b)); }
  }
  if (type === 'toilet') s.push(l(-a, b - 170, a, b - 170), ['arc', F, 0, -b + a + 30, a * 0.72, 0, 360]);
  if (type === 'basin') s.push(['arc', F, 0, -20, Math.min(a, b) * 0.7, 0, 360], ['arc', F, 0, -20, 22, 0, 360]);
  if (type === 'bath') s.push(...box(F, -a + 60, -b + 60, a - 60, b - 60), ['arc', F, a - 200, 0, 28, 0, 360]);
  if (type === 'shower') s.push(l(-a, -b, a, b), l(-a, b, a, -b), ['arc', F, 0, 0, 45, 0, 360]);
  if (type === 'washer') s.push(['arc', F, 0, 0, Math.min(a, b) * 0.6, 0, 360], l(-a, -b + 50, a, -b + 50));
  if (type === 'rug') s.push(...box(F, -a + 80, -b + 80, a - 80, b - 80));
  return s;
}

/** Место для подписи внутри предмета, где её меньше всего пересекают линии знака. */
function clearest({ shape, rot }, boxAt, x, y, hw, hh) {
  const r = rot * Math.PI / 180, c = Math.cos(r), s = Math.sin(r), dots = [];
  const dot = (u, v) => dots.push([x + u * c - v * s, y + u * s + v * c]);
  for (const [kind, , ...p] of shape) {
    if (kind === 'line') { const n = Math.ceil(Math.hypot(p[2] - p[0], p[3] - p[1]) / 25); for (let i = 0; i <= n; i++) dot(p[0] + (p[2] - p[0]) * i / n, p[1] + (p[3] - p[1]) * i / n); }
    if (kind === 'arc') for (let q = 0; q < 360; q += 15) dot(p[0] + p[2] * Math.cos(q * Math.PI / 180), p[1] + p[2] * Math.sin(q * Math.PI / 180));
  }
  let best = [x, y], low = Infinity;
  const steps = [0, 0.2, -0.2, 0.4, -0.4, 0.6, -0.6, 0.75, -0.75];
  for (const kx of steps) for (const ky of steps) {
    const at = [x + kx * hw, y + ky * hh], b = boxAt(...at);
    if (b[0] < x - hw + 20 || b[2] > x + hw - 20 || b[1] < y - hh + 20 || b[3] > y + hh - 20) continue;
    const cost = dots.filter(([u, v]) => u > b[0] - 25 && u < b[2] + 25 && v > b[1] - 25 && v < b[3] + 25).length + Math.abs(kx) + Math.abs(ky);
    if (cost < low) { low = cost; best = at; }
  }
  return best;
}

/** Размер между p1 и p2. q1, q2: концы размерной линии. wall: у какого конца стена (для узких зазоров). */
function dim(layer, p1, p2, q1, q2, h, prefix = '', wall = 0) {
  const len = Math.hypot(q2[0] - q1[0], q2[1] - q1[1]), ux = (q2[0] - q1[0]) / len, uy = (q2[1] - q1[1]) / len;
  let angle = Math.round(Math.atan2(uy, ux) * 180 / Math.PI * 1000) / 1000;
  if (angle > 90.01) angle -= 180;
  if (angle <= -89.99) angle += 180;
  const r = angle * Math.PI / 180, value = `${prefix}${Math.round(len)}`, wide = value.replace('%%c', 'O').length * h * DIGIT;
  const fits = len > wide + h * 0.4, up = h * 0.85; // текст над линией; если не помещается, сдвигаем выше
  const lift = fits ? up : up + h * 1.35, m = [(q1[0] + q2[0]) / 2 - Math.sin(r) * lift, (q1[1] + q2[1]) / 2 + Math.cos(r) * lift];
  let turn = angle;
  if (typeof wall === 'string' && !fits) { // короткий кусок цепочки: число за краем или под линией
    const k = wall === 'before' ? -wide / 2 - h * 0.7 : wall === 'after' ? len + wide / 2 + h * 0.7 : len / 2, side = wall === 'under' ? -h * 1.1 : h * 0.85;
    m[0] = q1[0] + ux * k - Math.sin(r) * side; m[1] = q1[1] + uy * k + Math.cos(r) * side;
  } else if (wall && !fits) { // узкий зазор у стены: число поперёк линии, а совсем узкий подписываем на самой стене
    const side = wide / 2 + h * 0.45, k = len >= h * 1.15 ? len / 2 : wall === 1 ? -WALL / 2 : len + WALL / 2;
    m[0] = q1[0] + ux * k - uy * side; m[1] = q1[1] + uy * k + ux * side;
    turn = Math.abs(angle) > 45 ? 0 : 90;
  }
  const shape = [line(layer, q1[0] - ux * h * 0.5, q1[1] - uy * h * 0.5, q2[0] + ux * h * 0.5, q2[1] + uy * h * 0.5)];
  for (const [p, q] of [[p1, q1], [p2, q2]]) {
    const e = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (e > 1) { const ex = (q[0] - p[0]) / e, ey = (q[1] - p[1]) / e, gap = Math.min(40, e / 3); shape.push(line(layer, p[0] + ex * gap, p[1] + ey * gap, q[0] + ex * h * 0.5, q[1] + ey * h * 0.5)); }
    const t = h * 0.38, tx = (ux - uy) * t * 0.71, ty = (uy + ux) * t * 0.71;
    shape.push(line(layer, q[0] - tx, q[1] - ty, q[0] + tx, q[1] + ty)); // засечка
  }
  shape.push(text(layer, m[0], m[1], h, value, turn));
  const v = turn * Math.PI / 180, hw = Math.abs(Math.cos(v)) * wide / 2 + Math.abs(Math.sin(v)) * h / 2, hh = Math.abs(Math.sin(v)) * wide / 2 + Math.abs(Math.cos(v)) * h / 2;
  return { layer, p1, p2, q1, q2, m, angle, turn, fits, prefix, shape,
    label: [m[0] - hw, m[1] - hh, m[0] + hw, m[1] + hh],
    span: [Math.min(q1[0], q2[0]) - 8, Math.min(q1[1], q2[1]) - 8, Math.max(q1[0], q2[0]) + 8, Math.max(q1[1], q2[1]) + 8] };
}
const common = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
const areaOf = a => (a[2] - a[0]) * (a[3] - a[1]);

/**
 * Модель чертежа. names(type): подпись предмета. info: строки основной надписи [[что, значение]].
 * words: заголовки таблицы. Возвращает {shapes, inserts, dims, box}.
 */
export function drawing(plan, { names = t => t.toUpperCase(), info = [], words = ['No', 'ITEM', 'QTY', 'W', 'D'] } = {}) {
  const W = plan.w * MM, L = plan.l * MM, shapes = [], inserts = [], dims = [], points = plan.points || [];
  const up = ([x, y]) => [x * MM, L - y * MM];

  // ---------- стены, проёмы, точки ----------
  for (let wall = 0; wall < 4; wall++) {
    const len = wall % 2 ? plan.l : plan.w, holes = plan.openings.filter(o => o.wall === wall).sort((a, b) => a.t - b.t);
    // Вдоль стены: s от начала, вглубь стены: глубина наружу
    const at = (s, out) => up([[s, -out], [plan.w + out, s], [s, plan.l + out], [-out, s]][wall]);
    let from = 0;
    const cuts = [];
    for (const o of holes) { cuts.push([from, Math.max(from, o.t - o.w / 2)]); from = Math.max(from, o.t + o.w / 2); }
    cuts.push([from, len]);
    cuts.forEach(([s0, s1], i) => {
      if (s1 - s0 < 0.001) return;
      const corner0 = i === 0 ? WALL / MM : 0, corner1 = i === cuts.length - 1 ? WALL / MM : 0;
      shapes.push(line('WALLS', ...at(s0, 0), ...at(s1, 0)), line('WALLS', ...at(s0 - corner0, WALL / MM), ...at(s1 + corner1, WALL / MM)));
      shapes.push(['solid', 'WALLS_FILL', at(s0 - (wall % 2 ? 0 : corner0), 0), at(s1 + (wall % 2 ? 0 : corner1), 0), at(s1 + (wall % 2 ? 0 : corner1), WALL / MM), at(s0 - (wall % 2 ? 0 : corner0), WALL / MM)]);
    });
  }
  for (const o of plan.openings) {
    const h = o.w * MM / 2, [x, y] = up(wallPoint(plan, o, 0, 0)), door = o.type === 'door', layer = door ? 'DOORS' : 'WINDOWS';
    let name = `WINDOW_${cm(o.w)}`;
    const shape = [line(layer, -h, 0, -h, WALL), line(layer, h, 0, h, WALL)];
    if (door) {
      const swing = o.swing || 'in', s = o.hinge ? 1 : -1, dir = swing === 'out' ? 1 : -1, y0 = swing === 'out' ? WALL : 0;
      name = `DOOR_${cm(o.w)}_${o.hinge ? 'R' : 'L'}_${swing.toUpperCase()}${o.leaves === 2 ? '_2' : ''}${o.glass ? '_G' : ''}`;
      if (swing === 'slide' && o.glass) shape.push(...box(layer, -h, WALL / 2 - 50, h * 0.06, WALL / 2), ...box(layer, -h * 0.06, WALL / 2, h, WALL / 2 + 50));
      else if (swing === 'slide') shape.push(...box(layer, -h + s * -h * 0.6, -70, h + s * -h * 0.6, -30));
      else for (const s of o.leaves === 2 ? [-1, 1] : [o.hinge ? 1 : -1]) {
        // От закрытого полотна к открытому, против часовой стрелки
        const r = o.w * MM / (o.leaves === 2 ? 2 : 1), shut = s < 0 ? 0 : 180, open = dir > 0 ? 90 : 270, ccw = (open - shut + 360) % 360 === 90, leaf = 40;
        shape.push(...box(layer, s * h, y0, s * (h - leaf), y0 + dir * r), ['arc', layer, s * h, y0, r, ccw ? shut : open, ccw ? open : shut]);
      }
    } else shape.push(line(layer, -h, 0, h, 0), line(layer, -h, WALL, h, WALL), line(layer, -h, WALL / 2 - 15, h, WALL / 2 - 15), line(layer, -h, WALL / 2 + 15, h, WALL / 2 + 15));
    inserts.push({ name, layer, x, y, rot: ANGLE[o.wall], shape });
  }
  const signs = {
    socket: [['arc', 'ELECTRIC', 0, -110, 70, 0, 180], line('ELECTRIC', -70, -110, 70, -110), line('ELECTRIC', 0, 0, 0, -40)],
    switch: [['arc', 'ELECTRIC', 0, -90, 45, 0, 360], line('ELECTRIC', 0, 0, 0, -45), line('ELECTRIC', 32, -122, 110, -200)],
    riser: [['arc', 'PLUMBING', 0, -75, 75, 0, 360], ['arc', 'PLUMBING', 0, -75, 50, 0, 360]],
    gas: [line('GAS', 0, 0, 80, -80), line('GAS', 80, -80, 0, -160), line('GAS', 0, -160, -80, -80), line('GAS', -80, -80, 0, 0)],
  };
  for (const p of points) {
    const [x, y] = up(wallPoint(plan, p, 0, 0)), h = p.w * MM / 2;
    const shape = signs[p.type] || [...box('PLUMBING', -h, -480, h, -40), ['arc', 'PLUMBING', 0, -260, 40, 0, 360]];
    inserts.push({ name: `${p.type.toUpperCase()}_${cm(p.w)}`, layer: shape[0][1], x, y, rot: ANGLE[p.wall], shape });
  }

  // ---------- мебель и подписи ----------
  const kinds = new Map(), bodies = [], labels = [], lines = [];
  for (const it of plan.items) {
    const key = `${it.type}_${cm(it.w)}X${cm(it.d)}`.toUpperCase(), kind = kinds.get(key) || { no: kinds.size + 1, it, n: 0 };
    kind.n++; kinds.set(key, kind);
    const [x, y] = up([it.x, it.y]), turn = it.rot * Math.PI / 180, c = Math.abs(Math.cos(turn)), s = Math.abs(Math.sin(turn));
    const hw = (it.w * c + it.d * s) * MM / 2, hh = (it.w * s + it.d * c) * MM / 2;
    const parts = it.type === 'kitchen' ? kitchenParts(it, plan) : null; // у кухонь одного размера порядок шкафов может быть разным
    inserts.push({ name: parts ? `${key}_${parts.x < 0 ? 'L' : 'R'}${parts.sink}${parts.hob}` : key, layer: isBuilt(it) ? 'STRUCTURE' : 'FURNITURE', x, y, rot: -it.rot, shape: symbol(it, plan) });
    const flat = it.type === 'rug', long = `${kind.no} ${names(it.type)}`, side = hh > hw * 1.4, room = (side ? hh : hw) * 2 - 80;
    const whole = !ROUND.includes(it.type) && !isBuilt(it) && it.type !== 'chair' && it.type !== 'night', value = whole ? long : String(kind.no);
    const h = Math.min(SMALL, room / (value.length * DIGIT)), len = value.length * h * DIGIT;
    const boxAt = (lx, ly) => (side ? [lx - h / 2, ly - len / 2, lx + h / 2, ly + len / 2] : [lx - len / 2, ly - h / 2, lx + len / 2, ly + h / 2]);
    const [lx, ly] = flat ? [x, y - hh + 170] : whole ? clearest(inserts.at(-1), boxAt, x, y, hw, hh) : [x, y];
    shapes.push(text('LABELS', lx, ly, h, value, side ? 90 : 0));
    labels.push(boxAt(lx, ly));
    if (!flat) bodies.push([x - hw, y - hh, x + hw, y + hh]);
  }

  // Из нескольких мест для размера берём то, где он меньше всего мешает
  const settle = options => {
    let best = null, low = Infinity;
    options.forEach((o, i) => {
      const t = o.label, k = areaOf(t);
      let cost = i * 0.05;
      if (t[0] < 0 || t[1] < 0 || t[2] > W || t[3] > L || o.span[0] < -10 || o.span[1] < -10 || o.span[2] > W + 10 || o.span[3] > L + 10) cost += 60;
      for (const z of labels) cost += common(t, z) / k * 14 + (common(o.span, z) ? 4 : 0);
      for (const z of lines) cost += common(t, z) ? 5 : 0;
      for (const z of bodies) cost += common(t, z) / k * 1.5;
      if (!best || cost < low) { low = cost; best = o; }
    });
    dims.push(best); labels.push(best.label); lines.push(best.span);
  };
  const chairs = new Set();
  for (const it of plan.items) {
    const key = `${it.type}${cm(it.w)}${cm(it.d)}`;
    if (it.type === 'chair') { if (chairs.has(key)) continue; chairs.add(key); } // одинаковые стулья: размер один раз, остальное в таблице
    const c = up([it.x, it.y]), a = it.w * MM / 2, b = it.d * MM / 2, r = -it.rot * Math.PI / 180, ux = Math.cos(r), uy = Math.sin(r);
    const at = (x, y) => [c[0] + x * ux - y * uy, c[1] + x * uy + y * ux];
    if (ROUND.includes(it.type)) { settle([0, -a * 1.35, a * 1.35].map(y => dim('DIM_FURNITURE', [c[0] - a, c[1]], [c[0] + a, c[1]], [c[0] - a, c[1] + y], [c[0] + a, c[1] + y], SMALL, '%%c'))); continue; }
    const steps = [130, -150, 260, -280];
    settle(steps.flatMap(o => [-1, 1].map(s => dim('DIM_FURNITURE', at(-a, s * b), at(a, s * b), at(-a, s * (b + o)), at(a, s * (b + o)), SMALL))));
    settle(steps.flatMap(o => [1, -1].map(s => dim('DIM_FURNITURE', at(s * a, -b), at(s * a, b), at(s * (a + o), -b), at(s * (a + o), b), SMALL))));
  }
  // Привязка: сколько от предмета до ближайшей стены
  for (const it of plan.items) {
    if (it.type === 'rug' || it.type === 'chair') continue;
    const [x, y] = up([it.x, it.y]), turn = it.rot * Math.PI / 180, c = Math.abs(Math.cos(turn)), s = Math.abs(Math.sin(turn));
    const hw = (it.w * c + it.d * s) * MM / 2, hh = (it.w * s + it.d * c) * MM / 2, spots = [0, 0.5, -0.5, 0.8, -0.8];
    const [x0, x1] = x - hw <= W - x - hw ? [0, x - hw] : [x + hw, W], [y0, y1] = y - hh <= L - y - hh ? [0, y - hh] : [y + hh, L];
    if (x1 - x0 >= 10) settle(spots.map(k => [[x0, y + k * hh], [x1, y + k * hh]]).map(([p, q]) => dim('DIM_POSITION', p, q, p, q, SMALL, '', x0 === 0 ? 1 : 2)));
    if (y1 - y0 >= 10) settle(spots.map(k => [[x + k * hw, y0], [x + k * hw, y1]]).map(([p, q]) => dim('DIM_POSITION', p, q, p, q, SMALL, '', y0 === 0 ? 1 : 2)));
  }

  // ---------- размерные цепочки снаружи ----------
  const reach = [0, 0, 0, 0];
  const start = reach.map((_, i) => WALL + 330 + Math.max(0, ...plan.openings.filter(o => o.wall === i && o.type === 'door' && o.swing === 'out').map(o => leavesOf(o)[0].w * MM))); // место для двери наружу
  const chain = (wall, layer, stops) => {
    const off = start[wall] + reach[wall]++ * 380;
    const at = (s, o) => [[s, L + o], [W + o, L - s], [s, -o], [-o, L - s]][wall];
    const list = [...new Set(stops.map(v => Math.round(v)))].sort((a, b) => a - b);
    for (let i = 1; i < list.length; i++) {
      const [s0, s1] = [list[i - 1], list[i]];
      if (s1 - s0 >= 10) dims.push(dim(layer, at(s0, WALL), at(s1, WALL), at(s0, off), at(s1, off), BIG, '', i === 1 ? 'before' : i === list.length - 1 ? 'after' : 'under'));
    }
  };
  for (let wall = 0; wall < 4; wall++) {
    const len = wall % 2 ? L : W, on = list => list.filter(o => o.wall === wall);
    if (on(plan.openings).length) chain(wall, 'DIM_OPENINGS', [0, len, ...on(plan.openings).flatMap(o => [(o.t - o.w / 2) * MM, (o.t + o.w / 2) * MM])]);
    if (on(points).length) chain(wall, 'DIM_POINTS', [0, len, ...on(points).map(p => p.t * MM)]);
  }
  chain(0, 'DIM_ROOM', [0, W]); chain(3, 'DIM_ROOM', [0, L]);
  chain(0, 'DIM_ROOM', [-WALL, W + WALL]); chain(3, 'DIM_ROOM', [-WALL, L + WALL]);

  // ---------- основная надпись и таблица ----------
  const edge = wall => (reach[wall] ? start[wall] + (reach[wall] - 1) * 380 + 330 : WALL + 260), row = 190, rows = [...kinds.values()];
  const x0 = -edge(3), x1 = Math.max(W + edge(1), x0 + 6400), top = -edge(2) - 120, mid = x0 + (x1 - x0) * 0.42, T = 'TITLE';
  const cols = [0, 0.11, 0.62, 0.74, 0.87].map(k => mid + (x1 - mid) * k), count = Math.max(info.length, rows.length + 1), low = top - count * row;
  shapes.push(...box(T, x0, low, x1, top), line(T, mid, low, mid, top));
  const put = (x, y, value, h = 85, room = Infinity) => { const v = String(value); shapes.push(text(T, x, y, Math.min(h, room / Math.max(1, v.length * DIGIT)), v, 0, true)); };
  info.forEach(([k, v], i) => { const y = top - (i + 0.5) * row; put(x0 + 70, y, k, 75, (mid - x0) * 0.38); put(x0 + (mid - x0) * 0.42, y, v, 85, (mid - x0) * 0.55); if (i) shapes.push(line(T, x0, y + row / 2, mid, y + row / 2)); });
  words.forEach((v, i) => put(cols[i] + 60, top - row / 2, v, 75));
  rows.forEach(({ no, it, n }, i) => {
    const y = top - (i + 1.5) * row;
    shapes.push(line(T, mid, y + row / 2, x1, y + row / 2));
    [no, names(it.type), n, cm(it.w) * 10, cm(it.d) * 10].forEach((v, k) => put(cols[k] + 60, y, v, 85, k === 1 ? cols[2] - cols[1] - 100 : 600));
  });
  cols.slice(1).forEach(x => shapes.push(line(T, x, low, x, top)));
  const frame = [x0 - 160, low - 160, x1 + 160, L + edge(0) + 60];
  shapes.push(...box(T, ...frame));
  return { shapes, inserts, dims, box: frame };
}

// ---------- вид для экрана и печати ----------
export function drawingSvg(model) {
  const n = v => Math.round(v * 10) / 10, safe = s => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
  const draw = ([kind, layer, ...p], turn = 0) => {
    const c = `class="${layer}"`;
    if (kind === 'line') return `<path ${c} d="M${n(p[0])} ${n(-p[1])}L${n(p[2])} ${n(-p[3])}"/>`;
    if (kind === 'solid') return `<polygon ${c} points="${p.map(([x, y]) => `${n(x)},${n(-y)}`).join(' ')}"/>`;
    if (kind === 'text') return `<text ${c}${p[5] ? ' style="text-anchor:start"' : ''} font-size="${n(p[2] * 1.32)}" transform="translate(${n(p[0])} ${n(-p[1])}) rotate(${-p[4] - turn})">${safe(p[3].replace('%%c', '⌀'))}</text>`;
    const [x, y, r, a, b] = p;
    if (b - a === 360) return `<circle ${c} cx="${n(x)}" cy="${n(-y)}" r="${n(r)}"/>`;
    const at = q => `${n(x + r * Math.cos(q * Math.PI / 180))} ${n(-y - r * Math.sin(q * Math.PI / 180))}`;
    return `<path ${c} d="M${at(a)}A${n(r)} ${n(r)} 0 0 0 ${at(b)}"/>`;
  };
  const [x0, y0, x1, y1] = model.box;
  return { box: `${n(x0 - 20)} ${n(-y1 - 20)} ${n(x1 - x0 + 40)} ${n(y1 - y0 + 40)}`,
    markup: model.shapes.filter(s => s[0] === 'solid').map(s => draw(s)).join('')
      + model.inserts.map(i => `<g transform="translate(${n(i.x)} ${n(-i.y)}) rotate(${-i.rot})">${i.shape.map(s => draw(s)).join('')}</g>`).join('')
      + [...model.shapes.filter(s => s[0] !== 'solid'), ...model.dims.flatMap(d => d.shape)].sort((a, b) => (a[0] === 'text') - (b[0] === 'text')).map(s => draw(s)).join('') }; // надписи поверх линий
}

// ---------- DXF ----------
const LAYERS = [['WALLS', 7], ['WALLS_FILL', 8], ['STRUCTURE', 7], ['DOORS', 1], ['WINDOWS', 5], ['FURNITURE', 9], ['LABELS', 7], ['ELECTRIC', 4], ['GAS', 2], ['PLUMBING', 5],
  ['DIM_ROOM', 3], ['DIM_OPENINGS', 3], ['DIM_POINTS', 4], ['DIM_FURNITURE', 6], ['DIM_POSITION', 30], ['TITLE', 7]];

/** Самый простой вариант формата (R12). Размеры: настоящие объекты DIMENSION, их можно править в AutoCAD. */
export function modelToDxf(model) {
  const out = [], put = (...p) => { for (const v of p) out.push(String(v)); }, n = v => (Math.round(v * 1000) / 1000).toString();
  const code = v => String(v).replace(/[^\x20-\x7e]/g, c => `\\U+${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}`); // буквы вне ASCII
  const pt = (code, [x, y]) => [code, n(x), code + 10, n(y), code + 20, '0'];
  const write = ([kind, layer, ...p]) => {
    if (kind === 'line') put(0, 'LINE', 8, layer, ...pt(10, p), ...pt(11, p.slice(2)));
    if (kind === 'solid') put(0, 'SOLID', 8, layer, ...pt(10, p[0]), ...pt(11, p[1]), ...pt(12, p[3]), ...pt(13, p[2]));
    if (kind === 'text') put(0, 'TEXT', 8, layer, ...pt(10, p), 40, n(p[2]), 1, code(p[3]), 50, n(p[4]), 7, 'STANDARD', 72, p[5] ? 0 : 1, ...pt(11, p), 73, 2);
    if (kind === 'arc' && p[4] - p[3] === 360) put(0, 'CIRCLE', 8, layer, ...pt(10, p), 40, n(p[2]));
    else if (kind === 'arc') put(0, 'ARC', 8, layer, ...pt(10, p), 40, n(p[2]), 50, n(p[3]), 51, n(p[4]));
  };
  const [x0, y0, x1, y1] = model.box, height = d => d.shape.at(-1)[4];
  put(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$DWGCODEPAGE', 3, 'ansi_1252', 9, '$INSBASE', ...pt(10, [0, 0]), 9, '$EXTMIN', ...pt(10, [x0, y0]), 9, '$EXTMAX', ...pt(10, [x1, y1]),
    9, '$LUNITS', 70, 2, 9, '$LUPREC', 70, 0, 9, '$DIMSTYLE', 2, 'ESKIZ', 0, 'ENDSEC');
  put(0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LTYPE', 70, 1, 0, 'LTYPE', 2, 'CONTINUOUS', 70, 0, 3, 'Solid line', 72, 65, 73, 0, 40, 0, 0, 'ENDTAB');
  put(0, 'TABLE', 2, 'LAYER', 70, LAYERS.length + 1, 0, 'LAYER', 2, '0', 70, 0, 62, 7, 6, 'CONTINUOUS');
  for (const [name, color] of LAYERS) put(0, 'LAYER', 2, name, 70, 0, 62, color, 6, 'CONTINUOUS');
  put(0, 'ENDTAB', 0, 'TABLE', 2, 'STYLE', 70, 1, 0, 'STYLE', 2, 'STANDARD', 70, 0, 40, 0, 41, 1, 50, 0, 71, 0, 42, 100, 3, 'arial.ttf', 4, '', 0, 'ENDTAB');
  // Засечки вместо стрелок, текст над линией, целые миллиметры
  const styles = [['ESKIZ', BIG], ['ESKIZ_SMALL', SMALL]];
  put(0, 'TABLE', 2, 'DIMSTYLE', 70, styles.length);
  for (const [name, h] of styles) put(0, 'DIMSTYLE', 2, name, 70, 0, 3, '', 4, '', 5, '', 6, '', 7, '', 40, 1, 41, h * 0.6, 42, 40, 43, 380, 44, h * 0.5, 45, 1, 46, h * 0.5, 47, 0, 48, 0,
    140, h, 141, 0, 142, h * 0.27, 143, 25.4, 144, 1, 145, 0, 146, 1, 147, h * 0.35, 71, 0, 72, 0, 73, 0, 74, 0, 75, 0, 76, 0, 77, 1, 78, 8, 170, 0, 171, 2, 172, 1, 173, 0, 174, 1, 175, 0, 176, 0, 177, 0, 178, 0);
  put(0, 'ENDTAB', 0, 'ENDSEC', 0, 'SECTION', 2, 'BLOCKS');
  const block = (name, layer, flag, shape) => { put(0, 'BLOCK', 8, layer, 2, name, 70, flag, ...pt(10, [0, 0]), 3, name); shape.forEach(write); put(0, 'ENDBLK', 8, layer); };
  const done = new Set();
  for (const i of model.inserts) if (!done.has(i.name)) { done.add(i.name); block(i.name, i.layer, 0, i.shape); }
  model.dims.forEach((d, i) => block(`*D${i + 1}`, d.layer, 1, d.shape));
  put(0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES');
  model.shapes.forEach(write);
  for (const i of model.inserts) put(0, 'INSERT', 8, i.layer, 2, i.name, ...pt(10, [i.x, i.y]), 50, n(((i.rot % 360) + 360) % 360));
  model.dims.forEach((d, i) => put(0, 'DIMENSION', 8, d.layer, 2, `*D${i + 1}`, ...pt(10, d.q2), ...pt(11, d.m), 70, d.fits ? 0 : 128, 1, d.prefix ? `${d.prefix}<>` : '', ...(d.turn === d.angle ? [] : [53, n(d.turn - d.angle)]),
    3, height(d) === BIG ? 'ESKIZ' : 'ESKIZ_SMALL', ...pt(13, d.p1), ...pt(14, d.p2), 50, n(d.angle)));
  put(0, 'ENDSEC', 0, 'EOF');
  return out.join('\r\n') + '\r\n';
}
