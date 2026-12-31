// Обмен с AutoCAD через DXF. Сам чертёж собирает drawing.js.
// Мебель, двери, окна и розетки записаны блоками с размерами в имени: после правки в AutoCAD их можно прочитать обратно.
import { ITEMS } from './catalog.js';
import { drawing, modelToDxf } from './drawing.js';
import { POINTS } from './power.js';

export const planToDxf = (plan, options) => modelToDxf(drawing(plan, options));
// ---------- чтение ----------
// Чертёж может быть и чужим: стены на любом слое, мебель чужими блоками, вся квартира в одном файле.
const UNITS = { 1: 0.0254, 2: 0.3048, 4: 0.001, 5: 0.01, 6: 1, 14: 0.1 };
const MIN = 1.2, MAX = 9;           // стороны комнаты, м
const RAD = Math.PI / 180;

/** Для сравнения названий: строчные буквы без надстрочных знаков, слова через пробел. */
const plain = s => String(s || '').replace(/([a-zа-я])([A-ZА-Я])/g, '$1 $2').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/ı/g, 'i').replace(/ə/g, 'e').replace(/[^a-zа-я]+/g, ' ').trim();
const isWall = s => /wall(?!paper)|стен|divar|duvar/.test(plain(s)), isWindow = s => /window|glaz|окн|okn|pencer/.test(plain(s));
const isDoor = s => /door|двер|\bqapi|\bkapi/.test(plain(s));
const isHelper = s => /\bdim|размер|\bolcu|text|текст|\bax[ie]s\b|(^| )ос[ьи]( |$)|\baks\b|defpoints|hatch|штрих/.test(plain(s)) || isFurniture(s);

const isFurniture = s => /furn|мебел|mebel|mobilya|tefris/.test(plain(s));

// Порядок важен: «журнальный стол» раньше стола, «кресло» раньше стула
const FURNITURE = [
  ['coat', /coat|вешалк|обувниц|\baskilik|asilqan|portmanto|ayaqqabi/], ['console', /\bconsole|консол|konsol/],
  ['column', /\bcolumn|колонн|\bsutun|\bkolon/], ['pier', /pilaster|пилястр|выступ|cixinti/], ['duct', /\bshaft|\bduct|вент ?(канал|шахт|блок)|шахт|короб(?!к)|\bsaxta|\bsaft/],
  ['night', /night|bedside|тумбоч|прикроват|komodin|\btumba/], ['tv', /\btv\b|телевиз|televiz/], ['coffee', /coffee|журнальн|sehpa|jurnal/],
  ['chest', /^(?!.*(toy|игруш|oyuncaq)).*(\bchest|commode|dresser|sideboard|комод|\bkomod|буфет|\bbufet|тумб)/],
  ['armchair', /arm ?chair|кресл|berjer|kreslo|koltuk/], ['sofa', /sofa|couch|диван|\bdivan|kanepe/],
  ['wardrobe', /wardrobe|closet|шкаф|гардероб|dolab|dolap|gardirop|skaf|qarderob/],
  ['basin', /basin|lavabo|lavatory|умывальн|раковин|eluzyuyan|rakovina/], ['toilet', /toilet|\bwc\b|унитаз|klozet|unitaz/],
  ['washer', /washer|washing|стирал|camasir mak|paltaryuyan/], ['shower', /shower|душ|\bdus/], ['bath', /bath ?tub|\bbath\b|ванна|kuvet|vanna/],
  ['crib', /\bcrib|\bcot\b|детск.* кроват|кроватк|колыбел|besik/], ['bunk', /\bbunk|двухъярус|ranza|iki ?mertebeli/], ['toys', /\btoy|игруш|oyuncaq/],
  ['chair', /^(?!.*(table|masa|(^| )стол( |$))).*(chair|(^| )стул|sandalye|\bstul)/], ['bed', /\bbed\b|кроват|\byatak\b|carpayi|krovat/],
  ['desk', /desk|письменн|calisma masa|yazi masa/], ['shelf', /shelf|bookcase|стеллаж|полк|kitaplik|\breff?\b/],
  ['dining', /dining|обеден|\btable\b|(^| )стол( |$)|\bmasa/], ['kitchen', /kitchen|кух[он]|mutfak|metbex/],
  ['rug', /\brug\b|carpet|ковер|\bhali\b|xalca/], ['lamp', /floor lamp|торшер|lambader|torser/], ['plant', /plant|растени|bitki/],
];
const furnitureOf = name => FURNITURE.find(([, re]) => re.test(plain(name)))?.[0];
const LABELS = [
  ['bathroom', /bath|\bwc\b|ванн|сануз|hamam|banyo|\bvanna|sanitar/], ['kitchen', /kitchen|кух[он]|mutfak|metbex/], ['hall', /\bhall(way)?\b|corridor|entrance|entry|прихож|коридор|холл|dehliz|koridor|\bantre|\bgiris|\bhol\b/], ['balcony', /balcon|loggia|балкон|лоджи|\bbalkon|lociya|eyvan/], ['kids', /kids|child|nursery|детск|\busaq|\bcocuk/], ['bedroom', /bed ?room|спальн|yatak|yataq/],
  ['office', /office|study|кабинет|\bofis|calisma|kabinet|\bis otagi/], ['living', /living|lounge|гостин|(^| )зал( |$)|salon|oturma|qonaq/],
];

/** Файл в текст: старые версии AutoCAD пишут буквы в кодировке Windows. */
export function decodeDxf(buffer) {
  const bytes = new Uint8Array(buffer), start = String.fromCharCode(...bytes.subarray(0, 22));
  if (/^AC10\d\d/.test(start)) throw Object.assign(new Error('DWG'), { reason: 'dwg' });
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 20000)), version = /\$ACADVER\s+1\s+AC(\d+)/.exec(head)?.[1];
  const page = /\$DWGCODEPAGE\s+3\s+ansi_(125\d)/i.exec(head)?.[1];
  return new TextDecoder(version && +version < 1021 && page ? `windows-${page}` : 'utf-8').decode(bytes);
}

// ---------- разбор файла ----------
const unescape = s => s.replace(/\\U\+([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
const mtext = s => s.replace(/\\P/g, '\n').replace(/\\[X~]/g, ' ').replace(/\\[ACcFfHhQTWp][^;\\]*;/g, '').replace(/\\S([^;]*);/g, '$1').replace(/\\[LlOoKk]/g, '').replace(/[{}]/g, '');

function parse(text) {
  const rows = text.split(/\r\n|\r|\n/), blocks = new Map(), entities = [], hidden = new Set(), records = new Map(), layers = [], links = [];
  let section = '', unit = 0, list = null, e = null, block = null, header = '', seen = false;
  for (let i = 0; i + 1 < rows.length; i += 2) {
    const c = +rows[i], v = unescape(rows[i + 1].trim());
    if (c === 0) {
      e = { type: v, codes: [] };
      if (v === 'SECTION') { section = rows[i + 3]?.trim(); if (section === 'ENTITIES') seen = true; }
      else if (section === 'ENTITIES') entities.push(e);
      else if (section === 'BLOCKS') {
        if (v === 'BLOCK') { block = e; list = []; } else if (v === 'ENDBLK') { if (block) blocks.set(get(block, 2), { x: +get(block, 10) || 0, y: +get(block, 20) || 0, list }); list = null; } else list?.push(e);
      } else if (section === 'TABLES') { if (v === 'LAYER') layers.push(e); if (v === 'BLOCK_RECORD') links.push(e); }
      continue;
    }
    if (section === 'HEADER') { if (c === 9) header = v; else if (header === '$INSUNITS') unit = +v; }
    e?.codes.push([c, v]);
  }
  for (const l of layers) if (get(l, 70) & 1 || get(l, 62) < 0) hidden.add(get(l, 2));
  // Динамические блоки записаны как *U12: настоящее имя хранит запись исходного блока
  for (const r of links) records.set(get(r, 5), get(r, 2));
  const names = new Map(links.map(r => [get(r, 2), records.get(get(r, 1005))]));
  return { entities, blocks, unit, hidden, names, seen };
}
const apply = (m, [x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const least = list => list.reduce((a, b) => Math.min(a, b), Infinity), most = list => list.reduce((a, b) => Math.max(a, b), -Infinity);
const get = (e, code) => e.codes.find(([c]) => c === code)?.[1];
/** Точки подряд: x в code, y в code + 10. */
const points = (e, code) => {
  const out = [];
  for (const [c, v] of e.codes) { if (c === code) out.push([+v, 0]); if (c === code + 10 && out.length) out.at(-1)[1] = +v; }
  return out;
};

const times = ([a, b, c, d, x, y], [e, f, g, h, i, j]) => [a * e + c * f, b * e + d * f, a * g + c * h, b * g + d * h, a * i + c * j + x, b * i + d * j + y];
const turn = deg => [Math.cos(deg * RAD), Math.sin(deg * RAD), -Math.sin(deg * RAD), Math.cos(deg * RAD), 0, 0];
const OWN = /^(?:[A-Z]+_\d+X\d+|(?:SOCKET|SWITCH|GAS|SINK|RISER|DOOR|WINDOW)_\d+)/;

/** Раскладывает вложенные блоки в отрезки, дуги, надписи и вставки. */
function flatten({ entities, blocks, hidden, names }, matrix) {
  const out = { segs: [], arcs: [], texts: [], inserts: [] };
  const walk = (list, m, parent, depth, to) => {
    let open = null;
    for (const e of list) {
      const own = get(e, 8) || '0', layer = own === '0' && parent ? parent : own;
      if (hidden.has(own) || get(e, 67) === '1' || get(e, 60) === '1') continue;
      const mm = get(e, 230) < 0 && e.type !== 'LINE' && e.type !== 'MLINE' ? times(m, [-1, 0, 0, 1, 0, 0]) : m; // отражённые предметы
      const at = p => apply(mm, p);
      const arc = (c, p, q) => to.arcs.push({ layer, c: at(c), ends: [at(p), at(q)] });
      const chain = (pts, closed) => pts.forEach((p, i) => {
        const q = pts[i + 1] || (closed && pts.length > 2 ? pts[0] : null);
        if (!q) return;
        const bulge = Math.abs(p[2] || 0);
        if (bulge < 0.05) return to.segs.push({ layer, a: at(p), b: at(q) });
        const k = (1 - bulge * bulge) / (4 * bulge) * Math.sign(p[2]), dx = q[0] - p[0], dy = q[1] - p[1]; // выпуклый участок полилинии
        const c = [(p[0] + q[0]) / 2 - dy * k, (p[1] + q[1]) / 2 + dx * k];
        if (bulge > 0.35 && bulge < 0.48) arc(c, p, q);
        else to.curves?.push(at(p), at(q));
      });
      if (e.type === 'LINE') { const a = points(e, 10)[0], b = points(e, 11)[0]; if (a && b) to.segs.push({ layer, a: at(a), b: at(b) }); }
      if (e.type === 'LWPOLYLINE') {
        const pts = [];
        for (const [c, v] of e.codes) { if (c === 10) pts.push([+v, 0, 0]); if (c === 20 && pts.length) pts.at(-1)[1] = +v; if (c === 42 && pts.length) pts.at(-1)[2] = +v; }
        chain(pts, get(e, 70) & 1);
        // Мебель линиями без блока: узнать её нельзя, но сказать о ней надо
        if (depth === 0 && get(e, 70) & 1 && isFurniture(layer)) {
          const all = pts.map(at), xs = all.map(p => p[0]), ys = all.map(p => p[1]);
          to.inserts.push({ name: '', layer, kind: 'other', p: all[0], m, c: [(least(xs) + most(xs)) / 2, (least(ys) + most(ys)) / 2], w: most(xs) - least(xs), d: most(ys) - least(ys) });
        }
      }
      if (e.type === 'POLYLINE') open = { pts: [], closed: get(e, 70) & 1 };
      if (e.type === 'VERTEX' && open) open.pts.push([+get(e, 10), +get(e, 20), +get(e, 42) || 0]);
      if (e.type === 'SEQEND' && open) { chain(open.pts, open.closed); open = null; }
      if (e.type === 'MLINE') {
        // Мультилиния: у каждой вершины направление среза и отступы линий вдоль него
        const lines = [];
        let p = null, dir = null, line = 0;
        for (const [c, v] of e.codes) {
          if (c === 11) { p = [+v, 0]; line = 0; }
          if (c === 21 && p) p[1] = +v;
          if (c === 13) dir = [+v, 0];
          if (c === 23 && dir) dir[1] = +v;
          if (c === 74) line = [line];
          if (c === 41 && p && dir && Array.isArray(line)) { const n = line[0]; (lines[n] ||= []).push([p[0] + dir[0] * v, p[1] + dir[1] * v, 0]); line = n + 1; }
        }
        lines.forEach(pts => chain(pts, get(e, 71) & 2));
      }
      if (e.type === 'ARC' || e.type === 'CIRCLE') {
        const [x, y] = points(e, 10)[0] || [0, 0], r = +get(e, 40), a = +get(e, 50) || 0, b = +get(e, 51) || 0, on = deg => [x + r * Math.cos(deg * RAD), y + r * Math.sin(deg * RAD)];
        if (e.type === 'ARC' && Math.abs((((b - a) % 360) + 360) % 360 - 90) < 12) arc([x, y], on(a), on(b));
        to.curves?.push(...(e.type === 'CIRCLE' ? [0, 90, 180, 270].map(on) : [on(a), on(b)]).map(at));
      }
      if (e.type === 'ELLIPSE') {
        const c = points(e, 10)[0], major = points(e, 11)[0], r = +get(e, 40) || 1;
        if (c && major) to.curves?.push(...[[1, 0], [-1, 0], [0, r], [0, -r]].map(([u, s]) => at([c[0] + major[0] * u - major[1] * s, c[1] + major[1] * u + major[0] * s])));
      }
      if (e.type === 'SPLINE') to.curves?.push(...points(e, 10).map(at));
      if (/^(M?TEXT|ATTRIB)$/.test(e.type) && points(e, 10)[0]) {
        const raw = e.type === 'MTEXT' ? mtext(e.codes.filter(([c]) => c === 3 || c === 1).map(([, v]) => v).join('')) : get(e, 1);
        const p = e.type !== 'MTEXT' && (+get(e, 72) || +get(e, 73)) && points(e, 11)[0];
        to.texts.push({ text: (raw || '').trim(), p: at(p || points(e, 10)[0]) });
      }
      if (e.type === 'INSERT' && points(e, 10)[0]) {
        const id = get(e, 2) || '', name = names.get(id) || id, block = blocks.get(id), [x, y] = points(e, 10)[0], sx = +(get(e, 41) ?? 1) || 1, sy = +(get(e, 42) ?? 1) || 1;
        const base = times(mm, times([1, 0, 0, 1, x, y], times(turn(+get(e, 50) || 0), [sx, 0, 0, sy, 0, 0])));
        const insert = { name, layer, p: [base[4], base[5]], m: base };
        if (OWN.test(name.toUpperCase())) { to.inserts.push(insert); continue; }
        if (!block || depth > 7) continue;
        const inner = times(base, [1, 0, 0, 1, -block.x, -block.y]), type = furnitureOf(name);
        if (to.curves) { walk(block.list, inner, layer, depth + 1, to); continue; } // только размеры внешнего блока
        // Размер берём в осях самого блока, чтобы поворот его не искажал
        const probe = { segs: [], arcs: [], texts: [], inserts: [], curves: [] };
        walk(block.list, [1, 0, 0, 1, -block.x, -block.y], layer, depth + 1, probe);
        const all = [...probe.segs.flatMap(s => [s.a, s.b]), ...probe.arcs.flatMap(a => [a.c, ...a.ends]), ...probe.curves];
        if (all.length) {
          const xs = all.map(p => p[0]), ys = all.map(p => p[1]), [x0, x1, y0, y1] = [least(xs), most(xs), least(ys), most(ys)];
          Object.assign(insert, { c: apply(base, [(x0 + x1) / 2, (y0 + y1) / 2]), w: (x1 - x0) * Math.hypot(base[0], base[1]), d: (y1 - y0) * Math.hypot(base[2], base[3]) });
        }
        const walls = probe.segs.some(s => isWall(s.layer)), kind = walls ? null : isWindow(name) ? 'window' : isDoor(name) ? 'door' : type ? 'item' : null;
        if (insert.c && kind) to.inserts.push({ ...insert, kind, type });
        if (kind === 'item' || kind === 'window') continue;
        const before = to.inserts.length;
        walk(block.list, inner, layer, depth + 1, to);
        if (insert.c && !kind && !walls && !probe.arcs.length && to.inserts.length === before) to.inserts.push({ ...insert, kind: 'other' });
      }
    }
  };
  walk(entities, matrix, '', 0, out);
  return out;
}

// ---------- комнаты ----------
const FACE = 0.006;                 // линии одной грани стены могут расходиться на миллиметры
/** Линии вдоль одной оси: место и закрытые участки. axis 0: вертикальные. */
function lines(segs, axis) {
  const flat = segs.filter(s => Math.abs(s.a[axis] - s.b[axis]) < 0.01).map(s => ({ at: (s.a[axis] + s.b[axis]) / 2, span: [s.a[1 - axis], s.b[1 - axis]].sort((p, q) => p - q) }))
    .filter(s => s.span[1] - s.span[0] > 0.02).sort((p, q) => p.at - q.at);
  const out = [];
  for (const s of flat) {
    const last = out.at(-1);
    if (last && s.at - last.at <= FACE) last.spans.push(s.span); else out.push({ at: s.at, spans: [s.span] });
  }
  for (const l of out) l.spans = union(l.spans);
  return out;
}
function union(spans) {
  const out = [];
  for (const [a, b] of [...spans].sort((p, q) => p[0] - q[0])) {
    if (out.length && a <= out.at(-1)[1] + 0.001) out.at(-1)[1] = Math.max(out.at(-1)[1], b); else out.push([a, b]);
  }
  return out;
}
const covered = (spans, a, b) => spans.reduce((sum, [p, q]) => sum + Math.max(0, Math.min(q, b) - Math.max(p, a)), 0);
function longestGap(spans, a, b) {
  let from = a, gap = 0;
  for (const [p, q] of union(spans)) if (q > a && p < b) { gap = Math.max(gap, p - from); from = Math.max(from, q); }
  return Math.max(gap, b - from);
}

/** Прямоугольники, у которых все четыре стороны идут по стенам, а внутри стен нет. */
function findRooms(walls, soft) {
  const V = lines(walls, 0), H = lines(walls, 1), softV = lines(soft, 0), softH = lines(soft, 1);
  // Окна и двери стоят в толще стены: считаем их частью стороны
  const side = (line, list, out, a, b) => line.spans.concat(list.filter(s => (s.at - line.at) * out > -0.1 && (s.at - line.at) * out < 0.5).flatMap(s => s.spans)).filter(([p, q]) => q > a && p < b);
  const share = (spans, a, b) => covered(union(spans), a, b) / (b - a);
  const crossed = (list, p, q, a, b) => list.some(s => s.at > p + 0.01 && s.at < q - 0.01 && covered(s.spans, a, b) > Math.min(0.8, 0.3 * (b - a)));
  const found = [];
  for (let i = 0; i < V.length; i++) for (let j = i + 1; j < V.length; j++) {
    const x0 = V[i].at, x1 = V[j].at;
    if (x1 - x0 < MIN) continue;
    if (x1 - x0 > MAX) break;
    const across = H.filter(h => covered(h.spans, x0, x1) > 0.1);
    for (let k = 0; k < across.length; k++) for (let n = k + 1; n < across.length; n++) {
      const y0 = across[k].at, y1 = across[n].at;
      if (y1 - y0 < MIN) continue;
      if (y1 - y0 > MAX || crossed(across, y0, y1, x0, x1)) break;
      if (covered(V[i].spans, y0, y1) < 0.1 || covered(V[j].spans, y0, y1) < 0.1) continue;
      const sides = [[side(V[i], softV, -1, y0, y1), y0, y1], [side(V[j], softV, 1, y0, y1), y0, y1], [side(across[k], softH, -1, x0, x1), x0, x1], [side(across[n], softH, 1, x0, x1), x0, x1]];
      const shares = sides.map(s => share(...s));
      if (Math.min(...shares) < 0.35 || crossed(V, x0, x1, y0, y1)) continue;
      found.push({ x0, x1, y0, y1, score: (x1 - x0) * (y1 - y0) * shares.reduce((p, q) => p + q) / 4, rough: Math.max(...sides.map(s => longestGap(...s))) > 1.6 });
    }
  }
  const rooms = [], area = r => (r.x1 - r.x0) * (r.y1 - r.y0);
  for (const r of found.sort((p, q) => q.score - p.score)) {
    const shared = o => Math.max(0, Math.min(r.x1, o.x1) - Math.max(r.x0, o.x0)) * Math.max(0, Math.min(r.y1, o.y1) - Math.max(r.y0, o.y0));
    if (!rooms.some(o => shared(o) > 0.1 * Math.min(area(r), area(o)))) rooms.push(r);
  }
  return rooms;
}

/** Запасной способ для чертежа без слоёв с одной комнатой: внутренние грани у краёв чертежа. */
function outline(segs) {
  const xs = segs.flatMap(s => [s.a[0], s.b[0]]), ys = segs.flatMap(s => [s.a[1], s.b[1]]), box = [least(xs), most(xs), least(ys), most(ys)];
  const face = (axis, edge, dir, len) => {
    const near = lines(segs, axis).filter(s => (s.at - edge) * dir > -FACE && (s.at - edge) * dir < 0.6).map(s => ({ at: s.at, sum: s.spans.reduce((n, [p, q]) => n + q - p, 0) }));
    const longest = most(near.map(s => s.sum)), spots = near.filter(s => s.sum > len * 0.25 && s.sum > longest * 0.6); // короткие линии у стены: мебель
    return spots.length ? spots.at(dir > 0 ? -1 : 0).at : null;
  };
  const [x0, x1, y0, y1] = [face(0, box[0], 1, box[3] - box[2]), face(0, box[1], -1, box[3] - box[2]), face(1, box[2], 1, box[1] - box[0]), face(1, box[3], -1, box[1] - box[0])];
  return [x0, x1, y0, y1].includes(null) ? null : { x0, x1, y0, y1 };
}

/** Угол, под которым стоит весь план, градусы. */
function tilt(segs) {
  const bins = new Map(), size = s => Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
  const angle = s => ((Math.atan2(s.b[1] - s.a[1], s.b[0] - s.a[0]) / RAD % 90) + 90) % 90;
  for (const s of segs) { const key = Math.round(angle(s) * 2) % 180; bins.set(key, (bins.get(key) || 0) + size(s)); }
  if (!bins.size) return 0;
  const best = [...bins].reduce((m, b) => (b[1] > m[1] ? b : m))[0] / 2;
  let sum = 0, all = 0;
  for (const s of segs) { const off = ((angle(s) - best + 135) % 90) - 45; if (Math.abs(off) < 0.6) { sum += off * size(s); all += size(s); } }
  const deg = best + sum / all;
  return deg > 45 ? deg - 90 : deg;
}

const isDoorArc = a => { const r = Math.hypot(a.ends[0][0] - a.c[0], a.ends[0][1] - a.c[1]); return r >= 0.55 && r <= 1.3; };

/** Комнаты чертежа от большей к меньшей. Ошибка с reason: 'dwg' | 'format' | 'room' | 'size' (тогда w и l). */
export function dxfToPlans(text) {
  const fail = (reason, more = {}) => { throw Object.assign(new Error('DXF: ' + reason), { reason, ...more }); };
  const file = parse(text);
  if (!file.seen) fail('format');
  const raw = flatten(file, [1, 0, 0, 1, 0, 0]), named = raw.segs.filter(s => isWall(s.layer));
  if (!raw.segs.length) fail('room');
  const deg = tilt(named.length ? named : raw.segs), level = turn(Math.abs(deg) < 0.05 ? 0 : -deg);

  // Единицы в чужих файлах часто не заданы или неверны: проверяем, выходят ли комнаты и двери обычных размеров
  const reach = segs => Math.max(most(segs.flatMap(s => [s.a[0], s.b[0]])) - least(segs.flatMap(s => [s.a[0], s.b[0]])), most(segs.flatMap(s => [s.a[1], s.b[1]])) - least(segs.flatMap(s => [s.a[1], s.b[1]])));
  const big = reach(named.length ? named : raw.segs), guess = UNITS[file.unit] || (big > 1000 ? 0.001 : big > 60 ? 0.01 : 1);
  const at = k => {
    const m = level.map(v => v * k), move = p => apply(m, p);
    const segs = raw.segs.map(s => ({ ...s, a: move(s.a), b: move(s.b) })), arcs = raw.arcs.map(a => ({ ...a, c: move(a.c), ends: a.ends.map(move) }));
    const inserts = raw.inserts.map(i => ({ ...i, p: move(i.p), m: times(m, i.m), ...(i.c && { c: move(i.c), w: i.w * k, d: i.d * k }) }));
    const doors = arcs.filter(isDoorArc), windows = segs.filter(s => isWindow(s.layer));
    const soft = windows.concat(doors.flatMap(d => d.ends.map(b => ({ a: d.c, b }))), inserts.filter(i => i.kind === 'window' || i.kind === 'door' || /^(DOOR|WINDOW)_\d/i.test(i.name)).map(i => {
      if (!i.kind) i = { ...i, c: i.p, w: /\d+/.exec(i.name)[0] / 100, d: 0 }; // наш собственный блок
      const half = Math.max(i.w, i.d) / 2, axis = i.w >= i.d ? [i.m[0], i.m[1]] : [i.m[2], i.m[3]], len = Math.hypot(...axis), [dx, dy] = axis.map(v => v / len * half);
      return { a: [i.c[0] - dx, i.c[1] - dy], b: [i.c[0] + dx, i.c[1] + dy] };
    }));
    let walls = segs.filter(s => isWall(s.layer)), rooms = [];
    if (walls.length) rooms = findRooms(walls, soft);
    if (!rooms.length) {
      // Слой стен назван иначе: берём тот, из которого складывается больше всего комнат
      const total = list => list.reduce((n, r) => n + (r.x1 - r.x0) * (r.y1 - r.y0), 0);
      for (const layer of new Set(segs.map(s => s.layer))) {
        if (isWindow(layer) || isDoor(layer) || isHelper(layer)) continue;
        const list = segs.filter(s => s.layer === layer), got = findRooms(list, soft);
        if (total(got) > total(rooms)) { rooms = got; walls = list; }
      }
      // Мебель линиями на том же слое режет одну комнату на части
      const box = rooms.length && outline(walls);
      if (box && Math.max(box.x1 - box.x0, box.y1 - box.y0) <= MAX && total(rooms) < 0.7 * total([box])) rooms = [box];
    }
    return { k, named: walls.length > 0 && walls.every(s => isWall(s.layer)), leaves: segs.filter(s => isDoor(s.layer)), segs, inserts, doors, windows, walls, rooms, fits: rooms.length > 0 && (doors.length > 0 || !arcs.length) };
  };
  const tries = [guess, ...[0.001, 0.01, 1, 0.0254, 0.3048].filter(k => Math.abs(k - guess) > 1e-9)].filter((k, i) => !i || (big * k > MIN && big * k < 500));
  let pick = null, first = null;
  for (const k of tries) {
    const now = at(k);
    first ||= now;
    if (now.fits) { pick = now; break; }
    if (now.rooms.length && !pick) pick = now;
  }
  if (!pick) {
    const segs = first.segs.filter(s => isWall(s.layer)), box = outline(segs.length ? segs : first.segs.filter(s => !isWindow(s.layer) && !isHelper(s.layer)));
    if (!box) fail('room');
    const w = round(box.x1 - box.x0), l = round(box.y1 - box.y0);
    if (!(w >= MIN && w <= MAX && l >= MIN && l <= MAX)) fail('size', { w, l });
    pick = { ...first, rooms: [box] };
  }
  const texts = raw.texts.map(x => ({ ...x, p: apply(level.map(v => v * pick.k), x.p) }));
  // У непрямоугольной комнаты часть мебели остаётся за её прямоугольником
  const lost = pick.inserts.filter(i => i.kind === 'item' && !pick.rooms.some(r => i.c[0] > r.x0 && i.c[0] < r.x1 && i.c[1] > r.y0 && i.c[1] < r.y1));
  const near = (r, [x, y]) => Math.max(r.x0 - x, x - r.x1, r.y0 - y, y - r.y1) < 4;
  return pick.rooms.map(r => { const plan = roomPlan(r, pick, texts); return { ...plan, unknown: plan.unknown + (r.rough ? lost.filter(i => near(r, i.c)).length : 0) }; }).sort((p, q) => q.w * q.l - p.w * p.l);
}
const round = v => Math.round(v * 100) / 100;

/** Одна комната чертежа в виде плана: x вправо, y вниз от верхнего левого угла. */
function roomPlan(r, { inserts, doors, windows, walls, leaves, named }, texts) {
  const w = round(r.x1 - r.x0), l = round(r.y1 - r.y0), at = ([x, y]) => [x - r.x0, r.y1 - y];
  const items = [], openings = [], points = [], unknown = [];
  const inside = ([x, y], gap = 0) => x > -gap && y > -gap && x < w + gap && y < l + gap;
  const depth = ([x, y]) => [y, w - x, l - y, x];                 // расстояния до стен внутрь комнаты
  const wallOf = (p, only) => { const d = depth(p).map((v, i) => (only !== undefined && i % 2 !== only ? Infinity : Math.abs(v))), wall = d.indexOf(Math.min(...d)); return { wall, far: d[wall], t: wall % 2 ? p[1] : p[0] }; };
  const addOpening = (type, p, size, more = {}, only) => {
    const { wall, far, t } = wallOf(p, only), len = wall % 2 ? l : w;
    // Проём в толще стены этой комнаты, а не соседней
    if (far > 0.5 || depth(p)[wall] > 0.15 || t < 0.1 || t > len - 0.1) return;
    if (openings.some(o => o.wall === wall && Math.abs(o.t - t) < Math.max(0.3, (o.w + size) / 2 - 0.1))) return;
    openings.push({ type, wall, t: round(t), w: round(size), ...more });
  };
  for (const e of inserts) {
    const name = e.name.toUpperCase(), p = at(e.p), item = /^([A-Z]+)_(\d+)X(\d+)/.exec(name), type = item?.[1].toLowerCase();
    const rot = -Math.atan2(e.m[1], e.m[0]) / RAD;
    if (item && ITEMS[type]) {
      const own = Math.hypot(e.m[0], e.m[1]) / Math.hypot(e.m[2], e.m[3]);
      if (inside(p)) items.push({ type, x: p[0], y: p[1], rot: ((Math.round(rot) % 360) + 360) % 360, w: item[2] / 100 * own, d: item[3] / 100 });
      continue;
    }
    const spot = /^(SOCKET|SWITCH|GAS|SINK|RISER)_/.exec(name)?.[1].toLowerCase();
    if (spot) { const { wall, far, t } = wallOf(p); if (far < 0.3 && inside(p, 0.05)) points.push({ type: spot, wall, t: round(t), w: POINTS[spot].w }); continue; }
    const own = /^(DOOR|WINDOW)_(\d+)(?:_([LR])_(IN|OUT|SLIDE)(.*))?/.exec(name);
    if (own) { addOpening(own[1].toLowerCase(), p, own[2] / 100, own[3] ? { hinge: own[3] === 'R' ? 1 : 0, swing: own[4].toLowerCase(), ...(/_2(_|$)/.test(own[5]) && { leaves: 2 }), ...(/_G(_|$)/.test(own[5]) && { glass: true }) } : {}); continue; }
    if (!e.c || !inside(at(e.c))) continue;
    if (e.kind === 'other' && Math.min(e.w, e.d) > 0.25 && Math.max(e.w, e.d) < 4) unknown.push(e.name);
    if (e.kind === 'item') items.push(furniture(e, at(e.c), rot, [w, l]));
  }
  // Стул спинкой от ближайшего стола
  for (const c of items.filter(i => i.type === 'chair' && i.free)) {
    const table = items.filter(i => i.type === 'dining' || i.type === 'desk').sort((p, q) => Math.hypot(p.x - c.x, p.y - c.y) - Math.hypot(q.x - c.x, q.y - c.y))[0];
    if (!table || Math.hypot(table.x - c.x, table.y - c.y) > 1.8) continue;
    const a = table.rot * RAD, dx = c.x - table.x, dy = c.y - table.y, u = dx * Math.cos(a) + dy * Math.sin(a), v = dy * Math.cos(a) - dx * Math.sin(a);
    const along = Math.abs(u) / table.w > Math.abs(v) / table.d;
    c.rot = (((along ? (u > 0 ? 90 : 270) : (v > 0 ? 180 : 0)) + table.rot) % 360 + 360) % 360;
  }
  for (const i of items) delete i.free;

  // Дверь: дуга в четверть круга, центр у петель. Закрытое полотно лежит в проёме, где стены нет
  const closed = wallShare(walls, at);
  for (const d of doors) {
    const c = at(d.c), ends = d.ends.map(at), size = Math.hypot(ends[0][0] - c[0], ends[0][1] - c[1]);
    const mark = p => { const axis = Math.abs(p[0] - c[0]) > Math.abs(p[1] - c[1]) ? 0 : 1, { far } = wallOf(c, axis); return (far > 0.5 ? 10 : 0) + closed(axis, c, p) * 5 + far; };
    const [shut, wide] = mark(ends[0]) <= mark(ends[1]) ? ends : [ends[1], ends[0]], only = Math.abs(shut[0] - c[0]) > Math.abs(shut[1] - c[1]) ? 0 : 1, { wall } = wallOf(c, only);
    const along = p => (wall % 2 ? p[1] : p[0]), forward = wall < 2 ? 1 : -1, inward = depth(wide)[wall] > depth(c)[wall];
    addOpening('door', [(c[0] + shut[0]) / 2, (c[1] + shut[1]) / 2], size, { hinge: (along(shut) - along(c)) * forward > 0 ? 0 : 1, swing: inward ? 'in' : 'out' }, only);
  }
  // Две створки рядом: одна двустворчатая дверь
  for (let i = 0; i < openings.length; i++) for (let j = openings.length - 1; j > i; j--) {
    const [a, b] = [openings[i], openings[j]].sort((p, q) => p.t - q.t), start = o => (o.wall < 2) === !o.hinge; // петли со стороны меньшего t
    if (a.type !== 'door' || b.type !== 'door' || a.wall !== b.wall || a.swing !== b.swing || Math.abs(b.t - a.t - (a.w + b.w) / 2) > 0.06 || !start(a) || start(b)) continue;
    openings[i] = { ...openings[i], t: round((a.t - a.w / 2 + b.t + b.w / 2) / 2), w: round(a.w + b.w), hinge: 0, leaves: 2 };
    openings.splice(j, 1);
  }
  const wide = e => Math.max(e.w, e.d), level = e => { const v = e.w >= e.d ? [e.m[0], e.m[1]] : [e.m[2], e.m[3]]; return Math.abs(v[0]) > Math.abs(v[1]) ? 0 : 1; };
  for (const e of inserts) if (e.c && e.kind === 'door' && wide(e) >= 0.55) addOpening('door', at(e.c), Math.min(wide(e), 2.4), {}, level(e));
  for (const e of inserts) if (e.c && e.kind === 'window' && wide(e) >= 0.4) addOpening('window', at(e.c), wide(e), {}, level(e));
  const panes = windows.map(s => ({ a: at(s.a), b: at(s.b) })).map(s => ({ ...s, only: Math.abs(s.a[1] - s.b[1]) < 0.05 ? 0 : Math.abs(s.a[0] - s.b[0]) < 0.05 ? 1 : null, size: Math.hypot(s.a[0] - s.b[0], s.a[1] - s.b[1]) }));
  for (const s of panes.filter(q => q.only !== null && q.size >= 0.4).sort((p, q) => q.size - p.size)) addOpening('window', [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2], s.size, {}, s.only);
  // Раздвижная дверь: дуги нет, створки лежат в проёме вдоль стены
  for (const only of [0, 1]) for (const wall of [only, only + 2]) {
    const flat = leaves.map(s => [at(s.a), at(s.b)]).filter(([a, b]) => Math.abs(a[1 - only] - b[1 - only]) < 0.02 && depth(a)[wall] < 0.02 && depth(a)[wall] > -0.5);
    for (const [a, b] of union(flat.map(([p, q]) => [p[only], q[only]].sort((u, v) => u - v)))) {
      const face = [0, w, l, 0][wall], on = v => (only ? [face, v] : [v, face]);
      if (b - a >= 0.6 && closed(only, on(a), on(b)) < 0.2) addOpening('door', on((a + b) / 2), b - a, { hinge: 0, swing: 'slide', ...(b - a >= 1.4 && { glass: true }) }, only);
    }
  }

  let room = null, label = '';
  // Подпись «Спальня 12 м²»; в нашем чертеже подписаны предметы, а не комнаты
  if (!inserts.some(e => !e.kind && inside(at(e.p), 0.3))) for (const { text, p } of texts) if (!label && inside(at(p))) for (const row of text.split('\n')) {
    const kind = LABELS.find(([, re]) => re.test(plain(row)))?.[0];
    if (kind && !label) { room = kind; label = row.replace(/[\d(].*$/, '').trim().slice(0, 40); }
  }
  if (named) items.push(...built(walls.map(s => [at(s.a), at(s.b)]), [w, l], room));
  return { x: round(r.x0), y: round(-r.y1), w, l, items, openings, points, room, label, rough: !!r.rough, unknown: unknown.length };
}
/** Колонны, выступы и шахты: небольшие фигуры из линий стен внутри комнаты. */
function built(segs, [w, l], room) {
  const inside = p => p[0] > -0.02 && p[1] > -0.02 && p[0] < w + 0.02 && p[1] < l + 0.02, edge = p => Math.min(p[0], p[1], w - p[0], l - p[1]);
  const groups = [], near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.01;
  for (const s of segs) {
    if (!s.every(inside) || edge([(s[0][0] + s[1][0]) / 2, (s[0][1] + s[1][1]) / 2]) < 0.03) continue;
    const joined = groups.filter(g => g.some(p => s.some(q => near(p, q))));
    for (const g of joined) groups.splice(groups.indexOf(g), 1);
    groups.push([...joined.flat(), ...s]);
  }
  return groups.map(g => [least(g.map(p => p[0])), most(g.map(p => p[0])), least(g.map(p => p[1])), most(g.map(p => p[1]))])
    .filter(([x0, x1, y0, y1]) => Math.min(x1 - x0, y1 - y0) >= 0.1 && Math.max(x1 - x0, y1 - y0) <= 2)
    .map(([x0, x1, y0, y1]) => {
      // Выступ стоит спинкой к ближайшей стене, глубина считается от неё
      const x = (x0 + x1) / 2, y = (y0 + y1) / 2, far = [y, w - x, l - y, x], wall = far.indexOf(Math.min(...far)), size = [round(x1 - x0), round(y1 - y0)];
      if (Math.min(x0, y0, w - x1, l - y1) > 0.03) return { type: 'column', x, y, rot: 0, w: size[0], d: size[1] };
      return { type: room === 'bathroom' || room === 'kitchen' ? 'duct' : 'pier', x, y, rot: wall * 90, w: size[wall % 2], d: size[1 - wall % 2] };
    });
}
/** Какая доля отрезка от c до p закрыта стеной. */
const wallShare = (walls, at) => {
  const segs = walls.map(s => ({ a: at(s.a), b: at(s.b) }));
  return (axis, c, p) => {
    const [a, b] = [c[axis], p[axis]].sort((u, v) => u - v);
    const spans = segs.filter(s => Math.abs(s.a[1 - axis] - s.b[1 - axis]) < 0.01 && Math.abs(s.a[1 - axis] - c[1 - axis]) < 0.12).map(s => [s.a[axis], s.b[axis]].sort((u, v) => u - v));
    return covered(union(spans), a, b) / (b - a);
  };
};

/** Чужой блок: размеры из чертежа, спинка к ближайшей стене. */
function furniture(e, [x, y], rot, [w, l]) {
  const ideal = ITEMS[e.type], ratio = e.w / e.d, turned = ideal.w >= ideal.d ? ratio < 0.95 : ratio > 1.05, even = ratio > 0.85 && ratio < 1.18;
  const size = turned ? [e.d, e.w] : [e.w, e.d], base = rot + (turned ? 90 : 0);
  const back = deg => {
    const dx = Math.sin(deg * RAD), dy = -Math.cos(deg * RAD), far = [dx > 0.01 ? (w - x) / dx : dx < -0.01 ? -x / dx : Infinity, dy > 0.01 ? (l - y) / dy : dy < -0.01 ? -y / dy : Infinity];
    return Math.min(...far);
  };
  const best = (even ? [0, 90, 180, 270] : [0, 180]).map(add => base + add).reduce((m, deg) => (back(deg) < back(m) - 0.01 ? deg : m));
  const type = e.type === 'armchair' && Math.max(...size) > 1.3 ? 'sofa' : e.type; // «угловой koltuk» это диван
  const swap = even && Math.round((best - base) / 90) % 2;
  return { type, x, y, rot: ((Math.round(best) % 360) + 360) % 360, w: round(size[swap ? 1 : 0]), d: round(size[swap ? 0 : 1]), free: true };
}
