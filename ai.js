// Запросы к ИИ: чтение наброска, оформление комнаты и фотореалистичная картинка. Ключ хранится только на сервере (server/worker.js).
import { ITEMS, OPENINGS } from './catalog.js';
import { wishText, wishWords } from './design.js';

/** Что умеет сервер: photo — фотореалистичные картинки, layout — чтение наброска, design — выбор оформления. */
export async function aiStatus() {
  try {
    const r = await fetch('api/status'), s = r.ok ? await r.json() : {};
    return { photo: s.ai === true, layout: s.layout === true, design: s.design === true };
  } catch { return { photo: false, layout: false, design: false }; }
}

/** Предел ожидания в секундах, пока страница жива. Рендер может заморозить её надолго, и готовый ответ отменять нельзя. */
function patience(seconds) {
  const stop = new AbortController(), timer = setInterval(() => { if (--seconds <= 0) { clearInterval(timer); stop.abort(new DOMException('AI is too slow', 'TimeoutError')); } }, 1000);
  return { signal: stop.signal, done: () => clearInterval(timer) };
}

/** Четыре идеи оформления. Уходят размеры, стиль, список предметов и пожелания: известные темы и текст без имени и контактов клиента. */
export async function askDesigns({ room, style, plan, wishes, client, avoid }, seconds = 28) {
  const wait = patience(seconds);
  try {
    const r = await fetch('api/design', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ room, style, w: plan.w, l: plan.l, items: [...new Set(plan.items.map(it => it.type))], wishes: wishWords(wishes, client), text: wishText(wishes, client), avoid }),
      signal: wait.signal,
    });
    if (!r.ok) throw new Error(`AI ${r.status}`);
    return (await r.json()).designs;
  } finally { wait.done(); }
}

/** image: data URL распрямлённой комнаты с полем margin метров вокруг. Возвращает { items, openings } в метрах. */
export async function readSketch(image, { room, w, l, margin }, signal) {
  const r = await fetch('api/layout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image: image.split(',')[1], room, w, l }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]),
  });
  if (!r.ok) throw new Error(`AI ${r.status}`);
  const found = sketchToPlan(await r.json(), w, l, margin);
  if (!found.items.length) throw new Error('AI: no furniture found');
  return found;
}

const TURN = { down: 0, left: 90, up: 180, right: 270 }; // куда смотрит предмет -> поворот на плане
const near = (v, base) => Math.min(base * 1.8, Math.max(base * 0.6, v)); // рамка неточная, далеко от обычного размера не уходим
const BACKED = ['night', 'toilet', 'basin', 'washer', 'wardrobe', 'kitchen', 'tv', 'chest']; // спинкой к стене
const BED_MAX = 2.2; // длиннее и шире кроватей не бывает: в рамку попал край ковра

// Два узких куска рядом на одной стене — это края одной двери: косяк с полотном и конец дуги
function joinDoors(list) {
  const out = [];
  for (const { drawn, ...o } of [...list].sort((a, b) => a.t - b.t)) {
    const a = out.find(p => p.o.type === 'door' && o.type === 'door' && p.o.wall === o.wall && !p.joined && p.drawn < 0.55 && drawn < 0.55
      && o.t + drawn / 2 - (p.o.t - p.drawn / 2) < 1.4);
    if (a) { a.o.t = (a.o.t - a.drawn / 2 + o.t + drawn / 2) / 2; a.o.w = OPENINGS.door.w; a.joined = true; } else out.push({ o, drawn });
  }
  return out.map(p => p.o);
}

/** Рамки [ymin, xmin, ymax, xmax] в долях 0–1000 -> предметы и проёмы плана в метрах. */
export function sketchToPlan({ items, openings }, w, l, margin) {
  const rows = list => (Array.isArray(list) ? list : []).filter(o => Array.isArray(o?.box) && o.box.length === 4 && o.box.every(Number.isFinite));
  const place = ({ box: [y0, x0, y1, x1] }) => {
    const X = v => v / 1000 * (w + 2 * margin) - margin, Y = v => v / 1000 * (l + 2 * margin) - margin;
    return { x: (X(x0) + X(x1)) / 2, y: (Y(y0) + Y(y1)) / 2, bw: X(x1) - X(x0), bh: Y(y1) - Y(y0) };
  };
  const nights = rows(items).filter(o => o.type === 'night').map(place);
  // Рамка кровати накрыла тумбу: край кровати там, где начинается тумба
  const beside = (c, size, at, half) => {
    let a = c - size / 2, b = c + size / 2;
    for (const n of nights) {
      const m = at(n), h = half(n);
      if (m + h <= a || m - h >= b) continue;
      if (m > c) b = Math.min(b, m - h); else a = Math.max(a, m + h);
    }
    return b - a > 0.8 ? [(a + b) / 2, b - a] : [c, size];
  };
  return {
    items: rows(items).filter(o => Object.hasOwn(ITEMS, o.type)).map(o => {
      let { x, y, bw, bh } = place(o), rot = TURN[o.facing] ?? 0;
      const base = ITEMS[o.type];
      if (o.type === 'bed') {
        if (rot % 180) [y, bh] = beside(y, bh, n => n.y, n => n.bh / 2);
        else [x, bw] = beside(x, bw, n => n.x, n => n.bw / 2);
      }
      // Вытянутый предмет нарисован поперёк названного направления: верим рисунку, спинка к ближней стене
      const long = base.w / base.d, drawn = rot % 180 ? bh / bw : bw / bh;
      if (long > 1.3 && drawn < 0.77) rot = rot % 180 ? (y < l / 2 ? 0 : 180) : (x < w / 2 ? 270 : 90);
      // Спинка не у стены, а другой бок вплотную к ней: разворачиваем, если форма рисунка это допускает
      if (BACKED.includes(o.type)) {
        const gap = { 0: y - bh / 2, 90: w - x - bw / 2, 180: l - y - bh / 2, 270: x - bw / 2 };
        const fits = r => { const k = (r % 180 ? bh / bw : bw / bh) / long; return k > 0.6 && k < 1.67; };
        const back = Object.keys(gap).map(Number).filter(r => gap[r] < 0.12 && fits(r)).sort((a, b) => gap[a] - gap[b])[0];
        if (gap[rot] > 0.2 && back !== undefined) rot = back;
      }
      const [iw, id] = rot % 180 ? [bh, bw] : [bw, bh];
      const item = { type: o.type, x, y, rot, w: near(iw, base.w), d: near(id, base.d) };
      if (o.type === 'bed') item.w = Math.min(item.w, BED_MAX);
      if (o.type === 'bed' && item.d > BED_MAX) { // изголовье остаётся на месте
        const extra = (id - BED_MAX) / 2, a = rot * Math.PI / 180;
        item.x += Math.sin(a) * extra; item.y -= Math.cos(a) * extra; item.d = BED_MAX;
      }
      return item;
    }),
    openings: joinDoors(rows(openings).filter(o => Object.hasOwn(OPENINGS, o.type)).map(o => {
      const { x, y, bw, bh } = place(o);
      const gap = [Math.abs(y), Math.abs(w - x), Math.abs(l - y), Math.abs(x)];
      // Вытянутый проём лежит вдоль своей стены, даже если нарисован у угла. Если та стена далеко, рамка обвела полотно двери: берём ближнюю
      const nearest = walls => walls.reduce((a, b) => (gap[b] < gap[a] ? b : a));
      const along = nearest(bw > bh * 1.5 ? [0, 2] : bh > bw * 1.5 ? [1, 3] : [0, 1, 2, 3]), closest = nearest([0, 1, 2, 3]);
      const leaf = gap[along] > 0.6 && gap[closest] < gap[along] / 2;
      const wall = leaf ? closest : along;
      const t = wall % 2 ? y : x, base = OPENINGS[o.type].w, drawn = leaf ? base : wall % 2 ? bh : bw;
      return { type: o.type, wall, t, w: leaf ? base : near(drawn, base), drawn };
    })),
  };
}

function prompt({ room, style, look, evening, wishes }) {
  return [
    `Turn this simple 3D render into a photorealistic interior photograph of a ${room.toLowerCase()}, at the level of a premium 3ds Max and Corona Renderer visualisation.`,
    'Keep exactly: the camera position and framing, the room shape, columns, wall projections and boxed shafts, windows and doors, and the position, size, count and colour of every piece of furniture. Do not add, move or remove furniture.',
    `Style: ${style}, palette "${look}".`,
    'Replace simplified shapes with believable real furniture. Show fine material detail: fabric weave and soft folds, wood grain, natural plant leaves, curtains with real drape, subtle surface imperfections.',
    evening
      ? 'Lighting: evening, dark sky outside, warm lamps, soft realistic falloff and shadows.'
      : 'Lighting: soft daylight from the window, realistic global illumination, contact shadows, natural exposure.',
    'If part of the picture lies outside the room walls, continue the wall and floor there naturally.',
    wishes && `Client wishes, to follow only through materials, light and small decor: ${wishes}`,
    'No people, text, logos or watermarks.',
  ].filter(Boolean).join('\n');
}

/** source: data URL кадра JPEG. Возвращает data URL готовой картинки. */
export async function makePhoto(source, brief) {
  const r = await fetch('api/photo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image: source.split(',')[1], prompt: prompt(brief) }),
  });
  const data = await r.json().catch(() => null);
  if (!r.ok) {
    const reason = r.status === 429 ? 'limit' : [400, 401, 402, 403].includes(r.status) ? 'key' : 'other';
    throw Object.assign(new Error(`AI ${r.status}: ${JSON.stringify(data)?.slice(0, 500)}`), { reason });
  }
  // Черновые картинки приходят в шагах thought, готовая только в model_output
  const image = (data?.steps ?? []).filter(s => s.type === 'model_output')
    .flatMap(s => s.content ?? []).filter(c => c.type === 'image' && c.data).pop();
  if (!image) throw new Error('AI: no image in the answer');
  return `data:${image.mime_type || 'image/png'};base64,${image.data}`;
}
