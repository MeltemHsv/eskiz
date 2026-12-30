// Обмен с AutoCAD через DXF. Пишем самый простой вариант формата (R12), в миллиметрах.
// Мебель, двери и окна записаны блоками с размерами в имени: после правки в AutoCAD их можно прочитать обратно.
import { ITEMS, OPENINGS } from './catalog.js';
import { wallPoint } from './check.js';

const MM = 1000, WALL = 180;
const ANGLE = [0, 270, 180, 90]; // поворот блока проёма на каждой стене; в DXF ось Y смотрит вверх
const cm = v => Math.round(v * 100);

export function planToDxf(plan) {
  const { w, l } = plan, W = w * MM, L = l * MM, out = [], blocks = new Map();
  const put = (...pairs) => { for (let i = 0; i < pairs.length; i += 2) out.push(pairs[i], pairs[i + 1]); };
  const n = v => (Math.round(v * 1000) / 1000).toString();
  const line = (layer, x1, y1, x2, y2) => ['0', 'LINE', '8', layer, '10', n(x1), '20', n(y1), '30', '0', '11', n(x2), '21', n(y2), '31', '0'];
  const box = (layer, x0, y0, x1, y1) => [...line(layer, x0, y0, x1, y0), ...line(layer, x1, y0, x1, y1), ...line(layer, x1, y1, x0, y1), ...line(layer, x0, y1, x0, y0)];
  const label = (layer, x, y, size, value) => ['0', 'TEXT', '8', layer, '10', n(x), '20', n(y), '30', '0', '40', n(size), '1', value];
  const inserts = [];
  const insert = (name, layer, x, y, rot, shape) => {
    blocks.set(name, { layer, shape });
    inserts.push('0', 'INSERT', '8', layer, '2', name, '10', n(x), '20', n(y), '30', '0', '50', n(((rot % 360) + 360) % 360));
  };

  for (const it of plan.items) {
    const a = it.w * MM / 2, b = it.d * MM / 2, type = it.type.toUpperCase();
    const shape = box('FURNITURE', -a, -b, a, b);
    if (['sofa', 'armchair', 'chair'].includes(it.type)) shape.push(...line('FURNITURE', -a, b - it.d * 220, a, b - it.d * 220)); // спинка
    shape.push(...label('FURNITURE', -a + 40, -60, Math.min(120, a / 4), type));
    insert(`${type}_${cm(it.w)}X${cm(it.d)}`, 'FURNITURE', it.x * MM, L - it.y * MM, -it.rot, shape);
  }
  for (const o of plan.openings) {
    const h = o.w * MM / 2, [x, y] = wallPoint(plan, o, 0, 0), door = o.type === 'door';
    const layer = door ? 'DOORS' : 'WINDOWS', shape = box(layer, -h, 0, h, WALL);
    let name = `WINDOW_${cm(o.w)}`;
    if (door) {
      const swing = o.swing || 'in', s = o.hinge ? 1 : -1, d = swing === 'out' ? 1 : -1, r = o.w * MM;
      name = `DOOR_${cm(o.w)}_${o.hinge ? 'R' : 'L'}_${swing.toUpperCase()}`;
      if (swing === 'slide') shape.push(...line(layer, -h, -40, h, -40));
      else {
        // От закрытого полотна к открытому, против часовой стрелки
        const shut = s < 0 ? 0 : 180, open = d > 0 ? 90 : 270, ccw = (open - shut + 360) % 360 === 90;
        shape.push(...line(layer, s * h, 0, s * h, d * r));
        shape.push('0', 'ARC', '8', layer, '10', n(s * h), '20', '0', '30', '0', '40', n(r), '50', n(ccw ? shut : open), '51', n(ccw ? open : shut));
      }
    } else shape.push(...line(layer, -h, WALL / 2, h, WALL / 2));
    insert(name, layer, x * MM, L - y * MM, ANGLE[o.wall], shape);
  }

  put('0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '9', '$EXTMIN', '10', n(-WALL), '20', n(-WALL), '30', '0', '9', '$EXTMAX', '10', n(W + WALL), '20', n(L + WALL), '30', '0', '0', 'ENDSEC');
  const layers = [['WALLS', 7], ['DOORS', 1], ['WINDOWS', 5], ['FURNITURE', 8], ['DIMENSIONS', 3]];
  put('0', 'SECTION', '2', 'TABLES', '0', 'TABLE', '2', 'LTYPE', '70', '1', '0', 'LTYPE', '2', 'CONTINUOUS', '70', '0', '3', 'Solid line', '72', '65', '73', '0', '40', '0', '0', 'ENDTAB');
  put('0', 'TABLE', '2', 'LAYER', '70', String(layers.length));
  for (const [name, color] of layers) put('0', 'LAYER', '2', name, '70', '0', '62', String(color), '6', 'CONTINUOUS');
  put('0', 'ENDTAB', '0', 'ENDSEC', '0', 'SECTION', '2', 'BLOCKS');
  for (const [name, { layer, shape }] of blocks) {
    put('0', 'BLOCK', '8', layer, '2', name, '70', '0', '10', '0', '20', '0', '30', '0', '3', name);
    out.push(...shape);
    put('0', 'ENDBLK', '8', layer);
  }
  put('0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES');
  out.push(...box('WALLS', 0, 0, W, L), ...box('WALLS', -WALL, -WALL, W + WALL, L + WALL), ...inserts);
  out.push(...label('DIMENSIONS', W / 2 - 200, L + WALL + 120, 160, String(Math.round(W))), ...label('DIMENSIONS', W + WALL + 120, L / 2, 160, String(Math.round(L))));
  put('0', 'ENDSEC', '0', 'EOF');
  return out.join('\r\n') + '\r\n';
}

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
    const spots = walls.filter(s => Math.abs(s.a[axis] - s.b[axis]) * k < 0.01 && Math.abs(s.a[1 - axis] - s.b[1 - axis]) > len * 0.25)
      .map(s => s.a[axis]).filter(v => (v - edge) * dir * k >= -0.001 && (v - edge) * dir * k <= 0.6);
    return spots.length ? spots.reduce((m, v) => ((v - m) * dir > 0 ? v : m)) : null;
  };
  const left = face(0, x0, 1), right = face(0, x1, -1), low = face(1, y0, 1), high = face(1, y1, -1);
  if ([left, right, low, high].includes(null)) fail('room');
  const round = v => Math.round(v * 100) / 100, w = round((right - left) * k), l = round((high - low) * k);
  if (!(w >= 2 && w <= 9 && l >= 2 && l <= 9)) fail('size', { w, l });
  const at = ([x, y]) => [(x - left) * k, (high - y) * k];

  const items = [], openings = [];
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
  return { w, l, items, openings };
}
