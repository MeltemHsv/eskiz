// Фото наброска: загрузка, пример и выравнивание по четырём углам.
import { isBuilt } from './catalog.js';
import { leavesOf } from './check.js';
import { getLang, t } from './i18n.js';

const MAX = 1400;

export async function loadPhoto(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return c;
}

// Матрица, переводящая единичный квадрат в четырёхугольник q (по часовой от левого верхнего).
function quadMap(q) {
  const [p0, p1, p2, p3] = q;
  const sx = p0[0] - p1[0] + p2[0] - p3[0], sy = p0[1] - p1[1] + p2[1] - p3[1];
  const dx1 = p1[0] - p2[0], dx2 = p3[0] - p2[0], dy1 = p1[1] - p2[1], dy2 = p3[1] - p2[1];
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / det, h = (dx1 * sy - sx * dy1) / det;
  const a = p1[0] - p0[0] + g * p1[0], b = p3[0] - p0[0] + h * p3[0];
  const d = p1[1] - p0[1] + g * p1[1], e = p3[1] - p0[1] + h * p3[1];
  return (u, v) => {
    const z = g * u + h * v + 1;
    return [(a * u + b * v + p0[0]) / z, (d * u + e * v + p0[1]) / z];
  };
}

export function isConvex(q) {
  return q.every((p, i) => {
    const a = q[(i + 1) % 4], b = q[(i + 2) % 4];
    return (a[0] - p[0]) * (b[1] - a[1]) - (a[1] - p[1]) * (b[0] - a[0]) > 100;
  });
}

/** Вырезает комнату из фото и распрямляет её до пропорций w×l. margin: поле вокруг комнаты в метрах. */
export function straighten(photo, quad, w, l, margin = 0) {
  const fw = w + 2 * margin, fl = l + 2 * margin;
  const map = quadMap(quad), W = Math.round(900 * Math.min(1, fw / fl)), H = Math.round(W * fl / fw);
  const src = photo.getContext('2d').getImageData(0, 0, photo.width, photo.height);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d'), out = g.createImageData(W, H);
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) {
    const [px, py] = map(((x + 0.5) / W * fw - margin) / w, ((y + 0.5) / H * fl - margin) / l);
    const sx = Math.round(px), sy = Math.round(py);
    if (sx < 0 || sy < 0 || sx >= src.width || sy >= src.height) { out.data[i + 3] = 0; continue; }
    const j = (sy * src.width + sx) * 4;
    out.data[i] = src.data[j]; out.data[i + 1] = src.data[j + 1];
    out.data[i + 2] = src.data[j + 2]; out.data[i + 3] = 255;
  }
  g.putImageData(out, 0, 0);
  return c.toDataURL('image/jpeg', 0.85);
}

/** Рисует пример наброска на листе в клетку, снятого под углом. */
export function samplePhoto(plan) {
  const c = document.createElement('canvas');
  c.width = 1200; c.height = 1000;
  const g = c.getContext('2d');
  g.fillStyle = '#5d4a3a'; g.fillRect(0, 0, 1200, 1000);
  const page = quadMap([[150, 60], [1070, 90], [1160, 950], [50, 915]]);
  const path = pts => { g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); };
  path([[0, 0], [1, 0], [1, 1], [0, 1]].map(p => page(...p))); g.closePath();
  g.shadowColor = '#0008'; g.shadowBlur = 30; g.shadowOffsetY = 12;
  g.fillStyle = '#f2f1ea'; g.fill();
  g.shadowColor = 'transparent';
  g.strokeStyle = '#a9c0d6'; g.lineWidth = 1;
  for (let i = 1; i < 34; i++) {
    path([page(i / 34, 0), page(i / 34, 1)]); g.stroke();
    path([page(0, i / 34), page(1, i / 34)]); g.stroke();
  }
  // комната вписана в центр листа
  const k = 0.76 / Math.max(plan.w, plan.l), ox = 0.5 - plan.w * k / 2, oy = 0.5 - plan.l * k / 2;
  const P = (x, y) => page(ox + x * k, oy + y * k);
  const wob = () => (Math.random() - 0.5) * 0.045;
  const line = (x1, y1, x2, y2) => {
    const n = 6, pts = [];
    for (let i = 0; i <= n; i++) pts.push(P(x1 + (x2 - x1) * i / n + wob(), y1 + (y2 - y1) * i / n + wob()));
    path(pts); g.stroke();
  };
  g.strokeStyle = '#2b3a67'; g.lineCap = g.lineJoin = 'round';
  const { w, l } = plan;
  g.lineWidth = 7;
  line(0, 0, w, 0); line(w, 0, w, l); line(w, l, 0, l); line(0, l, 0, 0);
  g.lineWidth = 3;
  // Подпись по ширине предмета; длинная делится на строки, слишком мелкая не читается
  const write = (type, x, y, wide) => {
    const label = t('item.' + type).toLocaleLowerCase(getLang()), [tx, ty] = P(x, y);
    const room = 0.9 * (P(x + wide / 2, y)[0] - P(x - wide / 2, y)[0]);
    const font = px => { g.font = `italic ${px}px "Segoe Print", "Comic Sans MS", cursive`; };
    const fits = lines => { font(19); return Math.min(19, 19 * room / Math.max(...lines.map(s => g.measureText(s).width))); };
    const lines = fits([label]) < 15 ? label.split(' ') : [label], px = Math.max(11, fits(lines));
    font(px);
    g.fillStyle = '#2b3a67'; g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((s, i) => g.fillText(s, tx, ty + (i - (lines.length - 1) / 2) * px * 1.1));
  };
  // Дверь: разрыв в стене, полотно и дуга, раздвижная — полотно вдоль стены. Так её не спутать с окном
  const door = o => {
    if (leavesOf(o).length > 1) return leavesOf(o).forEach(door);
    const h = o.w / 2, sx = o.hinge ? -1 : 1, sy = o.swing === 'out' ? -1 : 1;
    const at = (u, v) => [[o.t + u, v], [w - v, o.t + u], [o.t - u, l - v], [v, o.t - u]][o.wall];
    g.save(); g.strokeStyle = '#f2f1ea'; g.lineWidth = 16; g.lineCap = 'butt';
    path([P(...at(-h, 0)), P(...at(h, 0))]); g.stroke();
    g.restore();
    if (o.swing === 'slide' && o.glass) { line(...at(-h, -0.06), ...at(h * 0.06, -0.06)); return line(...at(-h * 0.06, 0.02), ...at(h, 0.02)); }
    if (o.swing === 'slide') return line(...at(-h * 0.4, 0.06), ...at(h * 1.4, 0.06));
    line(...at(-h * sx, 0), ...at(-h * sx, o.w * sy));
    path(Array.from({ length: 13 }, (_, i) => i / 12 * Math.PI / 2).map(r => P(...at((-h + o.w * Math.sin(r)) * sx, o.w * Math.cos(r) * sy))));
    g.stroke();
  };
  const covered = (x, y) => plan.items.some(o => {
    if (o.type === 'rug') return false;
    const a = o.rot * Math.PI / 180, dx = x - o.x, dy = y - o.y;
    return Math.abs(dx * Math.cos(a) + dy * Math.sin(a)) < o.w / 2 && Math.abs(dy * Math.cos(a) - dx * Math.sin(a)) < o.d / 2;
  });
  // Край ковра под мебелью не рисуем: линия поперёк кровати читается как её край
  const rugEdge = (x1, y1, x2, y2) => {
    const n = 60, at = i => [x1 + (x2 - x1) * i / n, y1 + (y2 - y1) * i / n];
    for (let i = 0, from = null; i <= n + 1; i++) {
      const seen = i <= n && !covered(...at(i));
      if (seen) from ??= i;
      else if (from !== null) { if (i - 1 > from) line(...at(from), ...at(i - 1)); from = null; }
    }
  };
  for (const it of plan.items) {
    const a = it.rot * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
    const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
      const x = sx * it.w / 2, y = sy * it.d / 2;
      return [it.x + x * cos - y * sin, it.y + x * sin + y * cos];
    });
    q.forEach((p, i) => (it.type === 'rug' ? rugEdge : line)(...p, ...q[(i + 1) % 4]));
    if (it.type === 'duct') { line(...q[0], ...q[2]); line(...q[1], ...q[3]); continue; } // короб перечёркнут крест-накрест
    if (isBuilt(it)) { // колонна и выступ стены на набросках заштрихованы
      for (const k of [0.25, 0.5, 0.75]) line(q[0][0] + (q[1][0] - q[0][0]) * k, q[0][1] + (q[1][1] - q[0][1]) * k, q[3][0] + (q[2][0] - q[3][0]) * k, q[3][1] + (q[2][1] - q[3][1]) * k);
      continue;
    }
    const xs = q.map(p => p[0]), ys = q.map(p => p[1]), left = Math.min(...xs), wide = Math.max(...xs) - left;
    // На ковре обычно стоит мебель, поэтому его подпись в углу
    if (it.type === 'rug') write(it.type, left + 0.22, Math.min(...ys) + 0.13, 0.6); else write(it.type, it.x, it.y, wide);
  }
  for (const o of plan.openings) {
    if (o.type === 'door') { door(o); continue; }
    const a = o.t - o.w / 2, b = o.t + o.w / 2, s = 0.13;
    const [x1, y1, x2, y2, nx, ny] = [[a, 0, b, 0, 0, -s], [w, a, w, b, s, 0], [a, l, b, l, 0, s], [0, a, 0, b, -s, 0]][o.wall];
    line(x1 + nx, y1 + ny, x2 + nx, y2 + ny);
    line(x1, y1, x1 + nx, y1 + ny); line(x2, y2, x2 + nx, y2 + ny);
  }
  return { canvas: c, quad: [P(0, 0), P(w, 0), P(w, l), P(0, l)] };
}
