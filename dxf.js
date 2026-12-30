// Обмен с AutoCAD через DXF. Сам чертёж собирает drawing.js.
// Мебель, двери, окна и розетки записаны блоками с размерами в имени: после правки в AutoCAD их можно прочитать обратно.
import { ITEMS, OPENINGS } from './catalog.js';
import { drawing, modelToDxf } from './drawing.js';
import { POINTS } from './power.js';

export const planToDxf = (plan, options) => modelToDxf(drawing(plan, options));
// ---------- чтение ----------
const UNITS = { 1: 0.0254, 2: 0.3048, 4: 0.001, 5: 0.01, 6: 1 };
const isWall = s => /wall|стен|divar|duvar/i.test(s), isWindow = s => /window|glaz|окн|okn|p[əe]nc[əe]r[əe]/i.test(s);

/** Читает чертёж одной прямоугольной комнаты. Ошибка с reason: 'format' | 'room' | 'size' (тогда w и l). */
export function dxfToPlan(text) {
  const fail = (reason, more = {}) => { throw Object.assign(new Error('DXF: ' + reason), { reason, ...more }); };
  const rows = text.split(/\r\n|\r|\n/), pairs = [];
  for (let i = 0; i + 1 < rows.length; i += 2) pairs.push([+rows[i], rows[i + 1].trim()]);
  if (!pairs.some(([c, v]) => c === 2 && v === 'ENTITIES')) fail('format');

  let section = '', unit = 0;
  const found = [];
  pairs.forEach(([c, v], i) => {
    if (c === 0 && v === 'SECTION') section = pairs[i + 1]?.[1];
    if (section === 'HEADER' && c === 9 && v === '$INSUNITS') unit = +pairs[i + 1]?.[1];
    if (section !== 'ENTITIES') return;
    if (c === 0) found.push({ type: v, layer: '', pts: [] });
    const e = found.at(-1);
    if (!e || c === 0) return;
    if (c === 8) e.layer = v;
    if (c === 2) e.name = v;
    if (c === 10 || c === 11) e.pts.push([+v, 0]);
    if ((c === 20 || c === 21) && e.pts.length) e.pts.at(-1)[1] = +v;
    if (c === 40) e.r = +v;
    if (c === 41) e.sx = +v;
    if (c === 50) e.a = +v;
    if (c === 51) e.b = +v;
    if (c === 70) e.flag = +v;
  });

  const segs = [];
  let open = null;
  for (const e of found) {
    if (e.type === 'LINE' && e.pts.length === 2) segs.push({ layer: e.layer, a: e.pts[0], b: e.pts[1] });
    if (e.type === 'POLYLINE') open = { layer: e.layer, flag: e.flag, pts: [] };
    if (e.type === 'VERTEX' && open) open.pts.push(e.pts[0]);
    const poly = e.type === 'LWPOLYLINE' ? e : e.type === 'SEQEND' && open ? open : null;
    if (poly) {
      poly.pts.forEach((p, i) => { if (i) segs.push({ layer: poly.layer, a: poly.pts[i - 1], b: p }); });
      if (poly.flag & 1 && poly.pts.length > 2) segs.push({ layer: poly.layer, a: poly.pts.at(-1), b: poly.pts[0] });
      if (poly === open) open = null;
    }
  }
  const walls = segs.some(s => isWall(s.layer)) ? segs.filter(s => isWall(s.layer)) : segs.filter(s => !isWindow(s.layer));
  if (!walls.length) fail('room');
  const xs = walls.flatMap(s => [s.a[0], s.b[0]]), ys = walls.flatMap(s => [s.a[1], s.b[1]]);
  const range = v => v.reduce(([a, b], x) => [Math.min(a, x), Math.max(b, x)], [Infinity, -Infinity]);
  const [x0, x1] = range(xs), [y0, y1] = range(ys), big = Math.max(x1 - x0, y1 - y0);
  const k = UNITS[unit] || (big > 1000 ? 0.001 : big > 60 ? 0.01 : 1);

  // Внутренняя грань стены: самая дальняя от края длинная линия не глубже 60 см
  const face = (axis, edge, dir) => {
    const len = axis ? x1 - x0 : y1 - y0;
    const sums = new Map(); // окна и двери рвут линию стены, поэтому складываем куски на одной прямой
    for (const s of walls) if (Math.abs(s.a[axis] - s.b[axis]) * k < 0.01) {
      const at = Math.round(s.a[axis] * k * 200) / 200 / k;
      sums.set(at, (sums.get(at) || 0) + Math.abs(s.a[1 - axis] - s.b[1 - axis]));
    }
    const spots = [...sums].filter(([, sum]) => sum > len * 0.25).map(([v]) => v).filter(v => (v - edge) * dir * k >= -0.006 && (v - edge) * dir * k <= 0.6);
    return spots.length ? spots.reduce((m, v) => ((v - m) * dir > 0 ? v : m)) : null;
  };
  const left = face(0, x0, 1), right = face(0, x1, -1), low = face(1, y0, 1), high = face(1, y1, -1);
  if ([left, right, low, high].includes(null)) fail('room');
  const round = v => Math.round(v * 100) / 100, w = round((right - left) * k), l = round((high - low) * k);
  if (!(w >= 2 && w <= 9 && l >= 2 && l <= 9)) fail('size', { w, l });
  const at = ([x, y]) => [(x - left) * k, (high - y) * k];

  const items = [], openings = [], points = [];
  const wallOf = ([x, y]) => { const d = [Math.abs(y), Math.abs(w - x), Math.abs(l - y), Math.abs(x)], wall = d.indexOf(Math.min(...d)); return { wall, far: d[wall], t: wall % 2 ? y : x }; };
  const addOpening = (type, p, size, more = {}) => {
    const { wall, far, t } = wallOf(p);
    if (far > 0.5 || openings.some(o => o.type === type && o.wall === wall && Math.abs(o.t - t) < 0.3)) return;
    openings.push({ type, wall, t: round(t), w: round(size), ...more });
  };
  for (const e of found) {
    if (e.type === 'INSERT' && e.pts[0]) {
      const name = (e.name || '').toUpperCase(), p = at(e.pts[0]), item = /^([A-Z]+)_(\d+)X(\d+)/.exec(name), type = item?.[1].toLowerCase();
      if (item && ITEMS[type]) {
        if (p[0] > -0.5 && p[1] > -0.5 && p[0] < w + 0.5 && p[1] < l + 0.5)
          items.push({ type, x: p[0], y: p[1], rot: ((Math.round(-(e.a || 0)) % 360) + 360) % 360, w: item[2] / 100 * Math.abs(e.sx || 1), d: item[3] / 100 });
        continue;
      }
      const spot = /^(SOCKET|SWITCH|GAS|SINK|RISER)_/.exec(name)?.[1].toLowerCase();
      if (spot) { const { wall, far, t } = wallOf(p); if (far < 0.3) points.push({ type: spot, wall, t: round(t), w: POINTS[spot].w }); continue; }
      const own = /^(DOOR|WINDOW)_(\d+)(?:_([LR])_(IN|OUT|SLIDE))?/.exec(name);
      if (own) addOpening(own[1].toLowerCase(), p, own[2] / 100, own[3] ? { hinge: own[3] === 'R' ? 1 : 0, swing: own[4].toLowerCase() } : {});
    }
    // Дверь в чужом чертеже: дуга в четверть круга, центр у петель
    if (e.type === 'ARC' && e.pts[0] && Math.abs((((e.b - e.a) % 360) + 360) % 360 - 90) < 12 && e.r * k >= 0.55 && e.r * k <= 1.3) {
      const ends = [e.a, e.b].map(a => at([e.pts[0][0] + e.r * Math.cos(a * Math.PI / 180), e.pts[0][1] + e.r * Math.sin(a * Math.PI / 180)]));
      const c = at(e.pts[0]), { wall } = wallOf(c), off = p => Math.abs([p[1], w - p[0], l - p[1], p[0]][wall] - [c[1], w - c[0], l - c[1], c[0]][wall]);
      const [shut, wide] = off(ends[0]) < off(ends[1]) ? ends : [ends[1], ends[0]];
      const along = p => (wall % 2 ? p[1] : p[0]), forward = wall < 2 ? 1 : -1, inward = [wide[1] - c[1], c[0] - wide[0], c[1] - wide[1], wide[0] - c[0]][wall] > 0;
      addOpening('door', [(c[0] + shut[0]) / 2, (c[1] + shut[1]) / 2], e.r * k, { hinge: (along(shut) - along(c)) * forward > 0 ? 0 : 1, swing: inward ? 'in' : 'out' });
    }
  }
  for (const s of segs.filter(q => isWindow(q.layer))) {
    const a = at(s.a), b = at(s.b), size = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (size >= 0.4 && size <= OPENINGS.window.w * 3) {
      const p = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], { wall } = wallOf(p);
      if (Math.abs(wall % 2 ? a[0] - b[0] : a[1] - b[1]) < 0.05) addOpening('window', p, size);
    }
  }
  return { w, l, items, openings, points };
}
