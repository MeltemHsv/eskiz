import { ITEMS, OPENINGS, ROOMS, STYLES } from './catalog.js';
import { loadPhoto, samplePhoto, straighten, isConvex } from './photo.js';
import { renderRoom, traceRoom, bestCorner } from './scene.js';
import { getLang, locale, setLang, t, translatePage } from './i18n.js';
import { loadAssets } from './assets.js';
import { aiStatus, makePhoto, readSketch } from './ai.js';
import { byCountry, causedBy, checkPlan, doorWays, findPlace, frontSpace, ROOM_H, seenFromDoor, windowHeight } from './check.js';
import { ownDefaults, RULES, SIZES, STANDARDS } from './standards.js';
import { LIGHT, LIGHT_SOURCES, lumens } from './light.js';
import { between, placePower, POINTS, POWER_SOURCES, socketNeeds } from './power.js';
import { judgeAll, looks, parseAsk } from './wishes.js';
import { dxfToPlan, planToDxf } from './dxf.js';
import { drawing, drawingSvg } from './drawing.js';
import { deleteMeeting, getMeeting, listMeetings, putMeeting } from './store.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const tick = () => new Promise(r => setTimeout(r, 30));

const state = {
  id: null, created: 0, notes: '',        // карточка встречи
  room: 'living', style: 'scandi', client: '', wishes: '',
  asks: [], verdicts: null,               // разобранные пожелания и ответы на них
  base: null, applied: '',                // план до пожеланий и отпечаток плана после них
  plan: { w: 5, l: 4, h: ROOM_H, std: 'az', own: null, items: [], openings: [], points: [] },
  imported: false, fit: null,             // план взят из чертежа; ответ «поместится ли»
  screen: 'home', ai: false, canRead: false, isSample: false, planReady: false,
  photo: null, quad: null, under: null,   // исходное фото, углы, распрямлённое фото
  read: null, reading: null,              // итог чтения наброска ('ok' | 'failed') и текущий запрос
  sel: null, variants: [], fav: null, open: null, run: 0,
  offer: { pack: 'full', area: null, next: '' }, // area: null значит площадь этой комнаты
};

// ---------- навигация ----------
const reachable = {
  photo: () => true, brief: () => !!state.photo, talk: () => state.planReady, plan: () => state.planReady, result: () => state.variants.length > 0,
  offer: () => state.variants.length > 0 && state.variants.every(v => v.url),
};
function markSteps() {
  const tab = state.screen === 'detail' ? 'result' : state.screen;
  document.querySelectorAll('#steps button').forEach(b => {
    b.toggleAttribute('aria-current', b.dataset.go === tab);
    b.disabled = state.screen !== 'home' && !reachable[b.dataset.go]();
  });
  $('toOffer').disabled = !reachable.offer();
}
function go(name) {
  state.screen = name;
  document.body.classList.toggle('at-home', name === 'home');
  document.querySelectorAll('.screen').forEach(s => { s.hidden = s.id !== name; });
  markSteps();
  if (name === 'photo') showPhoto();
  if (name === 'talk') drawTalk();
  if (name === 'plan') drawPlan();
  if (name === 'result') drawVariants();
  if (name === 'offer') drawOffer();
  if (name === 'clients') drawClients();
  $('steps').hidden = name === 'clients' && !state.id;
  // На узком телефоне шаги прокручиваются: показываем текущий
  const current = $('steps').querySelector('[aria-current]');
  if (current) $('steps').scrollLeft = current.offsetLeft - $('steps').offsetLeft - 16;
  scrollTo(0, 0);
}
$('steps').onclick = e => {
  const to = e.target.dataset.go;
  if (!to) return;
  if (!$('brief').hidden && ['talk', 'plan', 'result', 'offer'].includes(to) && !saveBrief()) return;
  if (!reachable[to]()) return go('plan'); // комната изменилась, варианты устарели
  go(to);
};

// ---------- пожелания ----------
const roomName = () => t('room.' + state.room);
const lookName = i => t(`look.${state.variants[i].style}.${i}`);

// Всё, что зависит от языка. Вызывается при запуске и при смене языка.
function renderTexts() {
  translatePage();
  themeLabel();
  document.querySelectorAll('#langs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === getLang()));
  const f = $('briefForm').elements, room = f.room?.value || state.room, style = f.style?.value || state.style;
  $('rooms').innerHTML = Object.keys(ROOMS).map(k =>
    `<label><input type="radio" name="room" value="${k}" ${k === room ? 'checked' : ''}><span>${t('room.' + k)}</span></label>`).join('');
  $('styles').innerHTML = Object.entries(STYLES).map(([k, s]) => {
    const v = s.variants[1];
    return `<label><input type="radio" name="style" value="${k}" ${k === style ? 'checked' : ''}><span><i>${
      [v.wall, v.accent, v.sofa, v.wood, v.pop].map(c => `<b style="background:${c}"></b>`).join('')}</i><em>${t('style.' + k)}</em></span></label>`;
  }).join('');
  $('styleSwitch').innerHTML = Object.keys(STYLES).map(k => `<option value="${k}">${t('style.' + k)}</option>`).join('');
  $('palette').innerHTML = [['items', ITEMS], ['openings', OPENINGS], ['points', POINTS]].map(([key, list]) => `<h3>${t('add.' + key)}</h3><div>${
    Object.keys(list).map(k => `<button type="button" data-add="${k}">${glyph(k)}<span>${t('item.' + k)}</span></button>`).join('')}</div>`).join('');
  $('stdSwitch').innerHTML = $('talkStd').innerHTML = Object.keys(STANDARDS).map(k => `<option value="${k}">${t('std.' + k)}</option>`).join('');
  $('heroStyles').innerHTML = Object.keys(STYLES)
    .map(k => `<button data-style="${k}" aria-pressed="${k === heroStyle}">${t('style.' + k)}</button>`).join('');
  $('storyPlan').setAttribute('viewBox', planBox(heroPlan));
  $('storyPlan').innerHTML = planMarkup(false, heroPlan);
  $('storySketch').src = $('pickSketch').src = samplePhoto(heroPlan).canvas.toDataURL('image/jpeg', .88);
  $('photoError').textContent = $('planError').textContent = $('resultError').textContent = $('detailError').textContent = '';
  showPhoto();
  if (state.planReady) drawPlan();
  if (state.screen === 'talk') drawTalk();
  drawVariants();
  if (state.screen === 'detail') drawDetail();
  if (state.screen === 'offer') drawOffer();
  if (state.screen === 'clients') drawClients();
}
function themeLabel() {
  const text = t(document.documentElement.dataset.theme === 'dark' ? 'theme.light' : 'theme.dark');
  $('theme').title = text;
  $('theme').setAttribute('aria-label', text);
}
new MutationObserver(themeLabel).observe(document.documentElement, { attributeFilter: ['data-theme'] });
$('theme').onclick = () => {
  const root = document.documentElement, next = root.dataset.theme === 'dark' ? 'light' : 'dark';
  root.dataset.theme = next;
  try { localStorage.setItem('theme', next); } catch { /* тема останется до перезагрузки */ }
};
$('langs').onclick = e => { if (e.target.dataset.lang) { setLang(e.target.dataset.lang); renderTexts(); } };

function roomSize() {
  const r = ROOMS[$('briefForm').elements.room.value];
  $('roomW').value = r.w; $('roomL').value = r.l;
}
$('rooms').onchange = roomSize;

function template() {
  const { w, l } = state.plan, base = ROOMS[state.room].layout(w, l);
  state.plan.items = base.items.map(([type, x, y, rot]) => fit({ type, x, y, rot, w: ITEMS[type].w, d: ITEMS[type].d }));
  state.plan.openings = base.openings.map(([type, wall, at, ow]) => fitOpening({ type, wall, t: at, w: ow }));
  state.plan.points = [];
  state.sel = state.fit = null;
}

function saveBrief() {
  if (!$('briefForm').reportValidity()) return false;
  const f = $('briefForm').elements, w = +$('roomW').value, l = +$('roomL').value, h = +$('roomH').value;
  const resized = w !== state.plan.w || l !== state.plan.l, changed = f.room.value !== state.room || resized;
  const keep = state.imported && !resized; // план из чертежа не заменяем типовым
  if (f.style.value !== state.style || changed || h !== state.plan.h) { state.variants = []; state.fav = null; state.run++; }
  Object.assign(state, { room: f.room.value, style: f.style.value, client: $('client').value.trim() });
  state.plan.h = h;
  const fresh = !keep && (changed || !state.planReady);
  if (fresh) {
    // Новое фото или другая комната: начинаем с типовой расстановки
    Object.assign(state.plan, { w, l, items: [], openings: [] });
    template();
    if (state.isSample) ({ canvas: state.photo, quad: state.quad } = samplePhoto(state.plan));
  }
  state.under = straighten(state.photo, state.quad, w, l);
  state.planReady = true; state.imported = false;
  save();
  if (fresh) readPlan();
  return true;
}

// Поле вокруг комнаты на картинке для ИИ: окна и двери часто рисуют снаружи стен
const MARGIN = 0.3;
/** Расставляет мебель по наброску. Если не вышло, остаётся то, что уже стоит на плане. */
async function readPlan() {
  stopReading();
  state.read = null;
  if (!state.canRead) return;
  const job = state.reading = new AbortController(), { room, plan: { w, l } } = state;
  state.sel = state.fit = null;
  redrawPlan();
  let found = null;
  try {
    await tick();
    if (state.reading !== job) return;
    found = await readSketch(straighten(state.photo, state.quad, w, l, MARGIN), { room, w, l, margin: MARGIN }, job.signal);
  } catch (err) { if (state.reading === job) console.error(err); }
  if (state.reading !== job) return; // не дождались или открыли другую встречу
  state.reading = null;
  if (found) {
    state.plan.items = found.items.map(fit);
    state.plan.openings = found.openings.map(fitOpening);
  }
  state.read = found ? 'ok' : 'failed';
  redrawPlan();
  save();
}
const redrawPlan = () => { if (state.screen === 'plan') drawPlan(); if (state.screen === 'talk') drawTalk(); };
function stopReading() {
  state.reading?.abort();
  state.reading = null;
}
$('briefForm').onsubmit = e => { e.preventDefault(); if (saveBrief()) go('talk'); };

// ---------- пожелания клиента: проверка до плана ----------
// Отпечаток плана без выбранной нормы: по нему видно, правили ли план вручную после проверки
const planPrint = ({ w, l, items, openings, points }) => JSON.stringify([w, l, items, openings, points]);
const askLines = () => $('wishes').value.split(/[\n;]+|,\s+/).map(s => s.trim()).filter(Boolean);
const talkFresh = () => askLines().join('\n') === state.asks.map(a => a.text).join('\n');

function checkWishes() {
  const old = new Map(state.asks.map(a => [a.text, a]));
  state.asks = askLines().map(text => old.get(text) || parseAsk(text));
  state.wishes = $('wishes').value.trim();
  if (!state.base || planPrint(state.plan) !== state.applied) state.base = structuredClone(state.plan);
  const { std, own, h } = state.plan;
  const { list, plan } = judgeAll({ ...state.base, std, own, h }, state.room, state.asks);
  state.verdicts = list; state.plan = plan; state.applied = planPrint(plan);
  state.sel = state.fit = null;
  save();
}
/** Причины «почему нет»: нормы и физика отдельно от того, как смотрится. */
const whyList = v => [
  ...v.issues.map(it => `<li class="no"><b>${issueText(it)}.</b> ${t('fix.' + it.key)}<small>${t('level.' + it.level)}${it.at ? `. ${it.at}` : ''}</small></li>`),
  ...v.looks.map(x => `<li class="no"><b>${t('look2.' + x.key, x.vars)}</b><small>${t('level.look')}</small></li>`),
].join('');
function adviceText({ key, vars }) {
  if (key === 'door') return t('advice.door', { way: t('way.' + vars.way).toLowerCase() });
  if (key === 'shift') return t('advice.shift', { by: size(vars.by) });
  const where = vars.wall < 0 ? t('advice.other') : t('advice.wall.' + vars.wall);
  return t('advice.' + key, { where, size: size(vars.size) });
}
const miniPlan = (res, zones) => `<svg viewBox="${planBox(res.plan)}" aria-hidden="true">${planMarkup(false, res.plan, res.kind && { kind: res.kind, i: res.i })}${zoneMarkup(zones, false)}</svg>`;
/** ask: проверить нельзя, note: только совет, bad: есть замечания, good: можно. */
function verdictState({ own, ask, issues, looks: views }) {
  if (own.missing) return 'ask';
  if (own.same) return ask.what ? 'note' : 'ask';
  return issues.length || views.length ? 'bad' : 'good';
}
function verdictMarkup(v, i) {
  const kind = verdictState(v), { own, ask, advice, choice } = v;
  const text = kind === 'ask' ? (own.missing ? t('talk.missing', { name: t('item.' + own.missing) }) : t('talk.unknown'))
    : kind === 'note' ? t('talk.' + ask.what) : t(kind === 'bad' ? 'talk.bad' : own.removed ? 'talk.removed' : 'talk.good');
  const head = `<header><i>${i + 1}</i><div><strong>${esc(ask.text)}</strong><p class="${kind}">${text}</p></div></header>`;
  if (kind === 'good' && own.kind) {
    const list = own.plan[{ item: 'items', opening: 'openings', point: 'points' }[own.kind]];
    return `<li>${head}<div class="ways"><figure>${miniPlan(own, [])}</figure>${explain(list[own.i], own, own.plan)}</div></li>`;
  }
  if (kind !== 'bad') return `<li>${head}</li>`;
  const way = (key, title, res, zones, label) => `<figure class="${choice === key ? 'on' : ''}"><figcaption>${title}</figcaption>${miniPlan(res, zones)}${
    advice ? `<button type="button" data-choice="${key}" data-ask="${i}" aria-pressed="${choice === key}">${t(label)}</button>` : ''}</figure>`;
  return `<li>${head}<ul class="tell">${whyList(v)}</ul><div class="ways">${way('own', t('talk.own'), own, v.issues, 'talk.keep')}${
    advice ? way('advice', `${adviceText(advice)}.${advice.moved.length ? ` ${t('talk.moved', { names: itemNames(advice.moved) })}` : ''}${advice.left ? ` ${t('talk.partly')}` : ''}`, advice, [], 'talk.take') : `<p>${t('talk.noBetter')}</p>`}</div></li>`;
}
function drawTalk() {
  const reading = !!state.reading, list = state.verdicts && talkFresh() ? state.verdicts : [];
  $('talkLead').textContent = t(reading ? 'plan.leadReading' : 'talk.lead');
  $('talkCheck').disabled = reading || !askLines().length;
  $('talkStd').value = state.plan.std;
  $('egs').innerHTML = ['room.' + state.room, 'wardrobe', 'door', 'socket', 'dark'].map(k => `<button type="button" data-eg>${t('talk.eg.' + k)}</button>`).join('');
  const count = kind => list.filter(v => verdictState(v) === kind).length, bad = count('bad'), unsure = count('ask');
  $('talkSum').textContent = list.length ? [t(bad ? 'talk.sum' : 'talk.sumOk', { n: bad, all: list.length }), unsure ? t('talk.sumAsk', { n: unsure }) : ''].join(' ').trim() : '';
  $('verdicts').innerHTML = list.map(verdictMarkup).join('');
  $('talkNote').hidden = !list.length;
}
$('wishes').oninput = () => { state.wishes = $('wishes').value.trim(); drawTalk(); save(); };
$('egs').onclick = e => {
  if (e.target.dataset.eg === undefined) return;
  $('wishes').value = [$('wishes').value.trimEnd(), e.target.textContent].filter(Boolean).join('\n');
  $('wishes').oninput();
};
$('talkCheck').onclick = () => {
  checkWishes(); drawTalk();
  $('talkSum').focus({ preventScroll: true });
  $('talkSum').scrollIntoView({ block: 'start' });
};
$('talkStd').onchange = e => {
  state.plan.std = e.target.value;
  if (state.plan.std === 'custom') state.plan.own ??= ownDefaults();
  if (state.verdicts && talkFresh()) checkWishes();
  drawTalk(); save();
};
$('verdicts').onclick = e => {
  const { choice, ask } = e.target.dataset;
  if (!choice) return;
  state.asks[+ask].choice = choice;
  checkWishes(); drawTalk();
  $('verdicts').querySelector(`[data-ask="${ask}"][data-choice="${choice}"]`)?.focus({ preventScroll: true });
};
$('talkNext').onclick = () => {
  // Непроверенные пожелания сначала показываем, а не пропускаем молча
  if (!state.reading && askLines().length && !(state.verdicts && talkFresh())) return $('talkCheck').onclick();
  if (!state.reading && !askLines().length && state.asks.length) checkWishes();
  go('plan');
};
/** Что клиент решил оставить по-своему и что из замечаний всё ещё видно на плане. */
function keptAsks() {
  const now = checkPlan(state.plan, state.room).issues, same = planPrint(state.plan) === state.applied;
  return (state.verdicts || []).filter(v => v.choice === 'own' && verdictState(v) === 'bad').map(v => ({
    text: v.ask.text,
    why: [...now.filter(it => v.issues.some(x => x.key === it.key && String(x.names) === String(it.names))).map(it => issueText(it) + '.'),
      ...(same ? v.looks.map(x => t('look2.' + x.key, x.vars)) : [])],
  })).filter(k => k.why.length);
}
function drawKept() {
  const list = keptAsks().map(k => `<li class="no"><b>${esc(k.text)}.</b> ${k.why.join(' ')}</li>`);
  $('kept').innerHTML = list.length ? `<h3>${t('kept.h')}</h3><ul class="tell">${list.join('')}</ul>` : '';
}
// ---------- фото ----------
function showPhoto() {
  $('photoPick').hidden = !!state.photo;
  $('photoAlign').hidden = !state.photo;
  $('photoTitle').textContent = t(state.photo ? 'align.h1' : 'photo.h1');
  $('photoError').textContent = '';
  $('photoAi').hidden = !state.canRead;
  if (state.photo) drawAlign();
}
function newPhoto() {
  stopReading();
  state.read = null;
  dxfNote('');
  state.planReady = false; state.under = null; state.imported = false;
  state.variants = []; state.fav = null; state.run++;
  go('photo');
}
async function takeFile(e) {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    state.photo = await loadPhoto(file);
    const { width: w, height: h } = state.photo;
    state.quad = [[.12, .12], [.88, .12], [.88, .88], [.12, .88]].map(([x, y]) => [x * w, y * h]);
    state.isSample = false;
    newPhoto();
  } catch {
    $('photoError').textContent = t('photo.error');
  }
}
$('camera').onchange = $('gallery').onchange = takeFile;
$('sample').onclick = () => {
  template();
  ({ canvas: state.photo, quad: state.quad } = samplePhoto(state.plan));
  state.isSample = true;
  newPhoto();
};
$('retake').onclick = () => { state.photo = null; newPhoto(); };

function svgPoint(svg, e) {
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
  return [p.x, p.y];
}
function drawAlign() {
  const { width: w, height: h } = state.photo, r = Math.max(w, h) / 45;
  $('align').setAttribute('viewBox', `0 0 ${w} ${h}`);
  $('align').innerHTML = `<image href="${state.photo.toDataURL('image/jpeg', .85)}" width="${w}" height="${h}"/>
    <polygon fill="#2f55e822" stroke="#2f55e8" stroke-width="${r / 5}"/>` +
    state.quad.map((_, i) => `<circle class="handle" data-i="${i}" r="${r}" fill="#fff" fill-opacity=".55" stroke="#2f55e8" stroke-width="${r / 4}"/>`).join('');
  placeHandles();
}
function placeHandles() {
  $('align').querySelector('polygon').setAttribute('points', state.quad.map(p => p.join()).join(' '));
  $('align').querySelectorAll('circle').forEach((c, i) => {
    c.setAttribute('cx', state.quad[i][0]); c.setAttribute('cy', state.quad[i][1]);
  });
}
$('align').onpointerdown = e => {
  const svg = $('align'), p = svgPoint(svg, e);
  // Берём ближайший угол: пальцем не нужно попадать точно в точку
  const dist = state.quad.map(q => Math.hypot(q[0] - p[0], q[1] - p[1]));
  const i = dist.indexOf(Math.min(...dist)), start = state.quad[i];
  svg.setPointerCapture(e.pointerId);
  svg.onpointermove = ev => {
    const n = svgPoint(svg, ev), next = [...state.quad];
    next[i] = [clamp(start[0] + n[0] - p[0], 0, state.photo.width), clamp(start[1] + n[1] - p[1], 0, state.photo.height)];
    if (isConvex(next)) { state.quad = next; placeHandles(); }
  };
  svg.onpointerup = svg.onpointercancel = () => { svg.onpointermove = null; };
};
$('aligned').onclick = () => go('brief');

// ---------- план ----------
function fit(it) {
  const a = it.rot * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
  const hw = (it.w * c + it.d * s) / 2, hd = (it.w * s + it.d * c) / 2, { w, l } = state.plan;
  it.x = hw * 2 > w ? w / 2 : clamp(it.x, hw, w - hw);
  it.y = hd * 2 > l ? l / 2 : clamp(it.y, hd, l - hd);
  return it;
}
function fitOpening(o) {
  const len = o.wall % 2 ? state.plan.l : state.plan.w;
  o.w = Math.min(o.w, len - 0.2);
  o.t = clamp(o.t, o.w / 2 + 0.05, len - o.w / 2 - 0.05);
  return o;
}

const listOf = kind => state.plan[{ item: 'items', opening: 'openings', point: 'points' }[kind]];
function fitPoint(p) {
  const len = p.wall % 2 ? state.plan.l : state.plan.w;
  p.t = clamp(p.t, p.w / 2, len - p.w / 2);
  return p;
}

function itemSvg(it, i, on) {
  const { w, d } = it, x = -w / 2, y = -d / 2;
  const line = (x1, y1, x2, y2) => `<path d="M${x1} ${y1}L${x2} ${y2}"/>`;
  const round = it.type === 'plant' || it.type === 'lamp';
  let s = round ? `<circle r="${w / 2}"/>` : `<rect x="${x}" y="${y}" width="${w}" height="${d}" rx=".04"/>`;
  if (['sofa', 'armchair', 'chair'].includes(it.type)) s += line(x, y + d * .22, -x, y + d * .22);
  if (it.type === 'bed') s += line(x, y + .55, -x, y + .55);
  if (['wardrobe', 'shelf', 'kitchen', 'tv', 'desk'].includes(it.type)) s += line(x, -y - .06, -x, -y - .06);
  const flip = it.rot > 90 && it.rot < 270 ? 180 : 0;
  const name = t('item.' + it.type), size = Math.min(.17, it.w * 1.6 / name.length);
  const label = it.w >= 0.8 ? `<text style="font-size:${size}px" transform="rotate(${flip})" y="${it.type === 'rug' ? d / 2 - .15 : 0}">${name}</text>` : '';
  return `<g class="item ${it.type} ${on ? 'on' : ''}" data-item="${i}" transform="translate(${it.x} ${it.y}) rotate(${it.rot})">${s}${label}</g>`;
}
/** Значок для кнопки «Добавить»: тот же знак, что и на плане. */
function glyph(type) {
  let svg, box;
  if (ITEMS[type]) {
    const { w, d } = ITEMS[type], m = Math.max(w, d) * 1.12;
    svg = itemSvg({ type, x: 0, y: 0, rot: 0, w, d }, 0, false).replace(/<text.*?<\/text>/, ''); box = [-m / 2, -m / 2, m, m];
  } else if (OPENINGS[type]) { svg = openingSvg({ type, wall: 0, t: 0, w: 0.9 }, 0, false, { w: 0, l: 0 }); box = [-.6, -.25, 1.2, 1.2]; }
  else { svg = pointSvg({ type, wall: 0, t: 0, w: POINTS[type].w }, 0, false, { w: 0, l: 0 }).replace(/<title>.*?<\/title>/, ''); box = type === 'sink' ? [-.35, -.08, .7, .7] : [-.17, -.07, .34, .34]; }
  return `<svg viewBox="${box.join(' ')}" aria-hidden="true">${svg.replace(/data-(item|opening|point)="0"/, '')}</svg>`;
}
function openingSvg(o, i, on, { w, l }) {
  const h = o.w / 2;
  const at = [[o.t, 0, 0], [w, o.t, 90], [o.t, l, 180], [0, o.t, 270]][o.wall];
  const mark = o.swing === 'slide'
    ? `<path class="leaf" d="M${-h * .4} .06H${h * 1.4}M${-h * .4} .03V.09M${h * 1.4} .03V.09"/>`
    : o.type === 'window'
    ? `<path class="leaf" d="M${-h} -.09H${h}"/>`
    : `<path class="leaf" d="M${-h} 0V${o.w}A${o.w} ${o.w} 0 0 0 ${h} 0" transform="scale(${o.hinge ? -1 : 1} ${o.swing === 'out' ? -1 : 1})"/>`;
  return `<g class="opening ${on ? 'on' : ''}" data-opening="${i}" transform="translate(${at[0]} ${at[1]}) rotate(${at[2]})">
    <rect class="gap" x="${-h}" y="-.18" width="${o.w}" height=".18"/>${mark}<rect class="hit" x="${-h}" y="-.3" width="${o.w}" height=".5"/></g>`;
}
// Розетка: полукруг у стены, выключатель: кружок с чертой, газ: ромб, мойка: чаша
function pointSvg(p, i, on, { w, l }) {
  const at = [[p.t, 0, 0], [w, p.t, 90], [p.t, l, 180], [0, p.t, 270]][p.wall], h = p.w / 2;
  const mark = {
    socket: '<path d="M-.1 0A.1 .1 0 0 0 .1 0ZM0 .1V.17"/>', switch: '<circle cy=".07" r=".055"/><path d="M.04 .11L.12 .2"/>',
    gas: '<path class="gas" d="M0 -.02L.09 .09L0 .2L-.09 .09Z"/>', sink: `<rect x="${-h}" y=".06" width="${p.w}" height=".42" rx=".1"/><circle cy=".27" r=".035"/>`,
  }[p.type];
  return `<g class="point ${on ? 'on' : ''}" data-point="${i}" transform="translate(${at[0]} ${at[1]}) rotate(${at[2]})"><title>${t('item.' + p.type)}</title>${mark}<rect class="hit" x="${-Math.max(h, .16)}" y="-.18" width="${Math.max(p.w, .32)}" height=".45"/></g>`;
}
function planMarkup(withPhoto, plan = state.plan, sel = withPhoto && state.sel) {
  const { w, l, items, openings } = plan, is = (kind, i) => sel && sel.kind === kind && sel.i === i;
  const order = items.map((it, i) => [it, i]).sort((a, b) => (b[0].type === 'rug') - (a[0].type === 'rug'));
  return `<rect x="-.18" y="-.18" width="${w + .36}" height="${l + .36}" fill="#1a2024"/>
    <rect width="${w}" height="${l}" fill="#fff"/>
    ${withPhoto && state.under ? `<image href="${state.under}" width="${w}" height="${l}" preserveAspectRatio="none" opacity="${$('photoOpacity').value}"/>` : ''}
    ${openings.map((o, i) => openingSvg(o, i, is('opening', i), plan)).join('')}
    ${order.map(([it, i]) => itemSvg(it, i, is('item', i))).join('')}
    ${(plan.points || []).map((p, i) => pointSvg(p, i, is('point', i), plan)).join('')}`;
}
const planBox = (plan = state.plan) => {
  const m = Math.max(.35, ...plan.openings.filter(o => o.swing === 'out').map(o => o.w + .1)); // место для двери наружу
  return `${-m} ${-m} ${plan.w + 2 * m} ${plan.l + 2 * m}`;
};
const size = v => `${Math.round(v * 100)} ${t('cm')}`;
const itemNames = names => names.map(n => t('item.' + n)).join(', ');
const zoneMarkup = (issues, marks = true) => issues.map((it, i) => {
  if (!it.zone) return '';
  const [x, y] = [0, 1].map(k => it.zone.reduce((s, p) => s + p[k], 0) / it.zone.length);
  return `<polygon class="zone" points="${it.zone.map(p => p.join()).join(' ')}"/>` + (marks ? `<g class="mark" transform="translate(${x} ${y})"><circle r=".14"/><text>${i + 1}</text></g>` : '');
}).join('');

/** moving: предмет ещё тащат, тяжёлые подсказки обновим, когда отпустят. */
function drawPlan(moving = false) {
  $('planSvg').setAttribute('viewBox', planBox());
  const checked = checkPlan(state.plan, state.room);
  $('planSvg').innerHTML = planMarkup(true) + zoneMarkup(checked.issues);
  $('planStage').hidden = !!state.sheet; $('sheetStage').hidden = !state.sheet;
  document.querySelectorAll('#planView button').forEach(b => b.setAttribute('aria-pressed', (b.dataset.view === 'sheet') === !!state.sheet));
  if (state.sheet) drawSheet();
  drawCheck(checked);
  drawLight();
  if (moving !== true) { drawPower(); drawCountries(); drawKept(); }
  const reading = !!state.reading;
  $('planLead').textContent = t(reading ? 'plan.leadReading' : state.read === 'ok' ? 'plan.leadRead'
    : state.read === 'failed' ? 'plan.leadFailed' : state.isSample ? 'plan.lead' : 'plan.leadOwn');
  $('planStage').classList.toggle('busy', reading);
  $('planStage').dataset.busy = t('plan.reading');
  $('readSketch').hidden = !state.canRead;
  $('readSketch').textContent = t(reading ? 'plan.skip' : 'plan.read');
  document.querySelectorAll('#palette button, #autofill, #generate, #placePower, #issues button').forEach(b => { b.disabled = reading; });
  const s = state.sel, o = s && listOf(s.kind)[s.i];
  if (moving === true && o) return;
  $('selected').innerHTML = o ? selectedMarkup(o, s) + explain(o, s) : `<p>${t('plan.none')}</p>`;
}
function selectedMarkup(o, s) {
  const act = (name, on) => `<button data-act="${name}" ${on === undefined ? '' : `aria-pressed="${on}"`}>${t('plan.' + name)}</button>`;
  const dim = (key, label, v) => `<label>${t(label)}<input type="number" data-dim="${key}" min="0" step="1" inputmode="numeric" value="${Math.round(v * 100)}"></label>`;
  const sizes = SIZES[o.type]?.map(v => `<button data-size="${v}" aria-pressed="${Math.abs(o.w - v) < 0.005}">${Math.round(v * 100)}</button>`).join('');
  const { fit: result } = state;
  const verdict = result ? `<p class="fit" role="status">${t('fit.' + result.key, { name: t('item.' + o.type), size: Math.round(result.size * 100), other: Math.round(result.other * 100) })}</p>${
    result.key === 'smaller' ? `<div><button data-act="apply">${t('fit.apply', { size: Math.round(result.other * 100) })}</button></div>` : ''}` : '';
  if (s.kind === 'item') return `<strong>${t('item.' + o.type)}</strong>
    ${sizes ? `<div>${sizes}</div>` : ''}<div>${dim('w', 'plan.sizeW', o.w)}${dim('d', 'plan.sizeD', o.d)}</div>
    <div>${act('rotate')}${act('remove')}</div>${o.type === 'rug' ? '' : `<div>${act('place')}</div>`}${verdict}`;
  const swing = o.swing || 'in';
  return `<strong>${t('item.' + o.type)}</strong>${sizes ? `<div>${sizes}</div>` : ''}
    <div><label>${t('plan.wall')}<select data-dim="wall">${[0, 1, 2, 3].map(i => `<option value="${i}" ${i === o.wall ? 'selected' : ''}>${t('wall.' + i)}</option>`).join('')}</select></label></div>
    <div>${dim('from', o.wall % 2 ? 'plan.fromTop' : 'plan.fromLeft', o.t - (s.kind === 'point' ? 0 : o.w / 2))}${s.kind === 'point' ? '' : dim('w', 'plan.sizeW', o.w)}</div>
    ${o.type === 'door' ? `<div>${['in', 'out', 'slide'].map(k => act(k, k === swing)).join('')}${swing === 'slide' ? '' : act('hinge')}</div>` : ''}<div>${act('remove')}</div>`;
}

// ---------- объяснение выбранного ----------
/** Что даёт и чему мешает выбранный предмет, дверь или точка. Строки {ok: true | false | null, text}. */
function explain(o, s, plan = state.plan) {
  const { room } = state, lines = [], say = (ok, key, vars) => lines.push({ ok, text: t('tell.' + key, vars) });
  const caused = causedBy(plan, room, s.kind, s.i), has = (...keys) => caused.some(i => keys.includes(i.key));
  for (const it of caused) lines.push({ ok: false, text: `${issueText(it)}. ${t('fix.' + it.key)}` });
  if (s.kind === 'item') {
    const flat = o.type === 'rug', area = it => it.w * it.d / (plan.w * plan.l) * 100;
    if (!flat && !has('swing', 'doorway', 'overlap', 'big', 'path')) say(true, 'free');
    if (ITEMS[o.type].tall && plan.openings.some(x => x.type === 'window') && !has('window')) say(true, 'window');
    if (['sofa', 'armchair', 'bed', 'wardrobe', 'desk', 'kitchen', 'tv', 'shelf'].includes(o.type)) say(null, 'front', { have: size(frontSpace(plan, o)) });
    const seen = flat ? null : seenFromDoor(plan, o);
    if (seen !== null) say(null, seen ? 'seen' : 'aside');
    for (const x of looks(plan, o)) if (x.key !== 'dark') lines.push({ ok: false, text: t('look2.' + x.key, x.vars) }); // про окно уже сказано выше
    if (!flat) say(null, 'floor', { n: num(area(o)), all: num(plan.items.filter(it => it.type !== 'rug').reduce((a, it) => a + area(it), 0)) });
  } else if (o.type === 'door') {
    if (!has('swing', 'doors', 'doorway')) say(true, 'doorFree');
    if (['out', 'slide'].includes(o.swing)) lines.push({ ok: null, text: t(`way.${o.swing}Now`) });
    for (const way of doorWays(plan, s.i).filter(w => !w.now)) {
      const name = t('way.' + way.swing + (way.swing === 'in' ? way.hinge : '')), bad = way.names.length || way.doors;
      lines.push({ ok: !bad, text: `${name}: ${way.names.length ? t('way.hits', { names: itemNames(way.names) }) : way.doors ? t('way.doors') : t(way.swing === 'in' ? 'way.free' : 'way.' + way.swing + 'Note')}` });
    }
  } else if (o.type === 'window') {
    if (!has('window')) say(true, 'windowFree');
    const glass = plan.openings.filter(x => x.type === 'window').reduce((a, x) => a + x.w * windowHeight(plan.h || ROOM_H), 0);
    say(null, 'glass', { n: num(glass / (plan.w * plan.l) * 100) });
  } else {
    if (!caused.length) say(true, 'pointFree');
    say(null, o.type);
    const gas = plan.points.filter(p => p.type === 'gas');
    if (['socket', 'switch'].includes(o.type) && gas.length) say(null, 'gasFar', { have: size(Math.min(...gas.map(g => between(plan, o, g)))) });
  }
  return `<ul class="tell">${lines.map(x => `<li class="${x.ok === null ? 'info' : x.ok ? 'yes' : 'no'}">${x.text}</li>`).join('')}</ul>`;
}
function planChanged() { $('planError').textContent = ''; drawPlan(); save(); }

const LIMITS = { item: [0.3, 5], opening: [0.5, 5] };
function setSize(o, kind, key, v) {
  o[key] = clamp(v, ...LIMITS[kind]);
  kind === 'item' ? fit(o) : fitOpening(o);
}
function changeDoor(o, act) {
  if (act === 'hinge') o.hinge = o.hinge ? 0 : 1; else o.swing = act;
}
$('selected').onclick = e => {
  const { act, size: preset } = e.target.dataset, s = state.sel;
  if (!s || (!act && !preset)) return;
  const list = listOf(s.kind), o = list[s.i], answer = state.fit;
  state.fit = null;
  if (preset) setSize(o, s.kind, 'w', +preset);
  if (act === 'rotate') { o.rot = (o.rot + 45) % 360; fit(o); }
  if (act === 'remove') { list.splice(s.i, 1); state.sel = null; }
  if (['hinge', 'in', 'out', 'slide'].includes(act)) changeDoor(o, act);
  if (act === 'apply') { Object.assign(o, answer.spot, { w: answer.other }); state.fit = { key: 'yes', size: o.w }; }
  if (act === 'place') tryFit(o);
  planChanged();
};
$('selected').onchange = e => {
  const key = e.target.dataset.dim, s = state.sel, v = +e.target.value;
  if (!key || !s) return;
  const o = listOf(s.kind)[s.i], point = s.kind === 'point';
  state.fit = null;
  if (key === 'wall') { o.wall = v; point ? fitPoint(o) : fitOpening(o); }
  else if (key === 'from' && point) { o.t = v / 100; fitPoint(o); }
  else if (key === 'from') { o.t = v / 100 + o.w / 2; fitOpening(o); }
  else if (v > 0) {
    const from = o.t - o.w / 2;
    if (key === 'w' && s.kind === 'opening') o.t = from + clamp(v / 100, ...LIMITS.opening) / 2; // край проёма остаётся на месте
    setSize(o, s.kind, key, v / 100);
  }
  planChanged();
};

/** Поместится ли предмет: ищем место, а если его нет, пробуем стандартные размеры меньше. */
function tryFit(o) {
  const spot = findPlace(state.plan, state.room, o), at = p => ({ x: p.x, y: p.y, rot: p.rot });
  if (spot?.ok) { Object.assign(o, at(spot)); state.fit = { key: 'yes', size: o.w }; return; }
  for (const w of (SIZES[o.type] || []).filter(v => v < o.w - 0.01).reverse()) {
    const other = findPlace({ ...state.plan, items: state.plan.items.filter(it => it !== o) }, state.room, { ...o, w });
    if (other?.ok) { state.fit = { key: 'smaller', size: o.w, other: w, spot: at(other) }; return; }
  }
  if (spot) Object.assign(o, at(spot));
  state.fit = { key: 'no', size: o.w };
}

// ---------- проверка по нормам ----------
const amount = (v, unit) => (unit === 'm2' ? `${num(v)} ${t('m2')}` : size(v));
const issueText = it => t('issue.' + it.key, { names: itemNames(it.names || []), have: amount(it.vars.have, it.vars.unit), need: amount(it.vars.need, it.vars.unit) });
function drawCheck({ rules, issues }) {
  const { std } = state.plan;
  $('checkBadge').textContent = issues.length || '✓';
  $('checkBadge').className = issues.length ? 'warn' : 'fine-ok';
  $('checkTitle').textContent = issues.length ? t('check.count', { n: issues.length }) : t('check.ok');
  $('stdSwitch').value = std;
  $('stdNote').innerHTML = t('stdNote.' + std) + (STANDARDS[std].url ? ` <a href="${STANDARDS[std].url}" target="_blank" rel="noopener">${t('check.source')}</a>` : '');
  $('issues').innerHTML = issues.map((it, i) => {
    return `<li class="${it.level}"><i>${i + 1}</i><div><strong>${issueText(it)}</strong><p>${t('fix.' + it.key)}</p>${
      it.fix ? `<div class="fixes">${it.fix.filter(f => f !== (it.door.swing || 'in')).map(f => `<button data-fix="${f}" data-door="${state.plan.openings.indexOf(it.door)}">${t('plan.' + f)}</button>`).join('')}</div>` : ''}
      <small>${t('level.' + it.level)}${it.at ? `. ${it.at}` : ''}</small></div></li>`;
  }).join('');
  if ($('ruleTable').contains(document.activeElement)) return; // не сбиваем ввод своих размеров
  const show = (k, v) => (k === 'glazing' ? `${num(v * 100)} %` : amount(v, k.startsWith('area') ? 'm2' : ''));
  $('ruleTable').innerHTML = RULES.filter(k => std === 'custom' || rules[k]).map(k => {
    const area = k.startsWith('area'), unit = k === 'glazing' ? '%' : t(area ? 'm2' : 'cm');
    if (std !== 'custom') return `<div>${t('rule.' + k)}<small>${t('level.' + rules[k].level)}. ${rules[k].at}</small></div><b>${show(k, rules[k].v)}</b>`;
    const v = state.plan.own[k], id = 'own-' + k;
    return `<label for="${id}">${t('rule.' + k)}, ${unit}</label><input id="${id}" type="number" min="0" step="any" inputmode="decimal" data-own="${k}" value="${v ? Math.round(v * (area ? 1 : 100) * 10) / 10 : ''}">`;
  }).join('');
}
const lightSummary = () => t('light.sum', { lux: LIGHT[state.room].lux, lm: num(lumens(state.room, roomArea())), k: LIGHT[state.room].kelvin });
function drawLight() {
  const { layers, at } = LIGHT[state.room];
  $('lightTitle').textContent = t('light.h', { room: roomName() });
  $('lightSum').textContent = `${lightSummary()} (${at})`;
  $('lightLayers').innerHTML = layers.map(k => `<div><dt>${t('light.' + k)}</dt><dd>${t(`light.${state.room}.${k}`)}</dd></div>`).join('');
  $('lightSources').innerHTML = LIGHT_SOURCES.map(([name, url]) => `<a href="${url}" target="_blank" rel="noopener">${name}</a>`).join(' ');
}

// ---------- розетки ----------
const pointCount = type => (state.plan.points || []).filter(p => p.type === type).length;
const powerSummary = () => (state.plan.points?.length ? t('power.sum', { s: pointCount('socket'), k: pointCount('switch') }) : '');
function drawPower() {
  const { have, rows } = socketNeeds(state.plan, state.room);
  $('powerTitle').textContent = t('power.h', { room: roomName() });
  $('powerSum').textContent = have ? powerSummary() : t('power.none');
  $('powerNeeds').innerHTML = rows.map(r => `<li class="${r.ok === null ? 'info' : r.ok ? 'yes' : 'no'}"><b>${t('land.' + r.key)}</b> ${
    t(r.key === 'us' && r.ok ? 'need.usOk' : 'need.' + r.key, { n: r.n, have, miss: num(r.miss || 0) })}</li>`).join('');
  $('powerWhat').textContent = t('power.' + state.room);
  $('powerSources').innerHTML = POWER_SOURCES.map(([name, url]) => `<a href="${url}" target="_blank" rel="noopener">${name}</a>`).join(' ');
}
$('placePower').onclick = () => { state.plan.points = placePower(state.plan, state.room); state.sel = null; planChanged(); };

// ---------- один план, разные страны ----------
function drawCountries() {
  const name = k => t('short.' + k);
  $('countries').innerHTML = byCountry(state.plan, state.room).map(({ std, must, soft }) => `<li class="${must.length ? 'no' : 'yes'}"><button type="button" data-std="${std}" aria-pressed="${std === state.plan.std}">${t('std.' + std)}</button>
    <span>${must.length ? t('land.no', { list: must.map(name).join(', ') }) : t('land.yes')}${soft.length ? ` ${t('land.soft', { list: soft.map(name).join(', ') })}` : ''}</span></li>`).join('');
}
$('countries').onclick = e => {
  const { std } = e.target.dataset;
  if (!std) return;
  state.plan.std = std; state.fit = null;
  planChanged();
  $('countries').querySelector(`[data-std="${std}"]`).focus();
};
$('stdSwitch').onchange = e => {
  state.plan.std = e.target.value; state.fit = null;
  if (state.plan.std === 'custom') { state.plan.own ??= ownDefaults(); $('rulesBox').open = true; }
  planChanged();
};
$('ruleTable').oninput = e => {
  const k = e.target.dataset.own;
  if (!k) return;
  state.plan.own[k] = +e.target.value > 0 ? +e.target.value / (k.startsWith('area') ? 1 : 100) : null;
  state.fit = null;
  planChanged();
};
$('issues').onclick = e => {
  const { fix, door } = e.target.dataset;
  if (!fix) return;
  changeDoor(state.plan.openings[+door], fix);
  planChanged();
};

// ---------- чертёж и AutoCAD ----------
/** Подписи чертежа на языке приложения. */
function sheetOptions() {
  const { w, l, h } = state.plan, mm = v => Math.round(v * 1000), made = new Date().toLocaleDateString(locale(), { day: '2-digit', month: '2-digit', year: 'numeric' });
  const info = [[t('draw.project'), [roomName(), state.client].filter(Boolean).join(', ')], [t('draw.room'), `${mm(w)} x ${mm(l)} x ${mm(h || ROOM_H)}`], [t('draw.area'), `${num(roomArea())} ${t('m2').replace('²', '2')}`]];
  const { name, contact } = studio;
  if (name) info.push([t('draw.studio'), [name, contact].filter(Boolean).join(', ')]);
  info.push([t('draw.date'), made], [t('draw.scale'), '1:50'], [t('draw.note'), t('draw.noteText')]);
  return { names: k => t('item.' + k), info, words: ['no', 'item', 'n', 'w', 'd'].map(k => t('draw.' + k)) };
}
function drawSheet() {
  const { box, markup } = drawingSvg(drawing(state.plan, sheetOptions()));
  $('sheetSvg').setAttribute('viewBox', box);
  $('sheetSvg').innerHTML = markup;
}
/** Печать в масштабе 1:50: лист A4, если чертёж на него помещается, иначе A3. */
$('sheetPrint').onclick = () => {
  const { box, markup } = drawingSvg(drawing(state.plan, sheetOptions())), [, , w, h] = box.split(' ').map(v => v / 50), wide = w > h;
  const small = Math.max(w, h) <= 281 && Math.min(w, h) <= 194;
  $('sheet').innerHTML = `<style>@page { size: ${small ? 'A4' : 'A3'} ${wide ? 'landscape' : 'portrait'}; margin: 7mm; } #sheet svg.sheet { width: ${w}mm; height: ${h}mm; max-height: none; }</style><svg class="sheet" viewBox="${box}">${markup}</svg>`;
  print();
};
/** Под планом один раздел за раз: нормы, электрика или свет. */
function showTab(name) {
  document.querySelectorAll('#planTabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === name));
  document.querySelectorAll('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== name; });
}
showTab('check');
$('planTabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (b) showTab(b.dataset.tab); };
$('planView').onclick = e => {
  const { view } = e.target.dataset;
  if (view) { state.sheet = view === 'sheet'; drawPlan(); }
};
$('dxfSave').onclick = () => {
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([planToDxf(state.plan, sheetOptions())], { type: 'application/dxf' }));
  a.href = url; a.download = `eskiz-${state.room}.dxf`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
const dxfNote = text => document.querySelectorAll('[data-dxf-note]').forEach(el => { el.textContent = text; });
async function openDxf(e) {
  const file = e.target.files[0], onPlan = state.screen === 'plan', message = onPlan ? $('planError') : $('photoError');
  e.target.value = '';
  if (!file) return;
  message.textContent = '';
  try {
    const { w, l, items, openings, points } = dxfToPlan(await file.text());
    stopReading(); state.read = null; // план из чертежа важнее чтения наброска
    Object.assign(state.plan, { w, l, items, openings, points });
    items.forEach(fit); openings.forEach(fitOpening); points.forEach(fitPoint);
    state.sel = state.fit = null;
    $('roomW').value = w; $('roomL').value = l;
    state.variants = []; state.fav = null; state.run++;
    if (onPlan) {
      state.under = straighten(state.photo, state.quad, w, l);
      planChanged(); markSteps();
    } else {
      ({ canvas: state.photo, quad: state.quad } = samplePhoto(state.plan));
      state.isSample = state.imported = true;
      go('brief');
    }
    dxfNote(t('dxf.done', { w: num(w), l: num(l), o: openings.length, f: items.length }));
  } catch (err) {
    if (!err.reason) console.error(err);
    message.textContent = t('dxf.' + (err.reason || 'format'), { w: num(err.w || 0), l: num(err.l || 0) });
  }
}
document.querySelectorAll('[data-dxf]').forEach(el => { el.onchange = openDxf; });
$('palette').onclick = e => {
  const type = e.target.closest('[data-add]')?.dataset.add, { w, l, items, openings } = state.plan;
  if (!type) return;
  if (ITEMS[type]) {
    const it = fit({ type, x: w / 2, y: l / 2, rot: 0, w: ITEMS[type].w, d: ITEMS[type].d });
    items.push(it);
    state.sel = { kind: 'item', i: items.length - 1 }; state.fit = null;
    if (type !== 'rug') tryFit(it);
  } else if (POINTS[type]) {
    state.plan.points.push(fitPoint({ type, wall: 0, t: w / 2, w: POINTS[type].w }));
    state.sel = { kind: 'point', i: state.plan.points.length - 1 };
  } else {
    openings.push(fitOpening({ type, wall: 0, t: w / 2, w: OPENINGS[type].w }));
    state.sel = { kind: 'opening', i: openings.length - 1 };
  }
  planChanged();
};
$('autofill').onclick = () => { template(); state.read = null; planChanged(); };
$('readSketch').onclick = () => {
  if (!state.reading) return readPlan();
  stopReading();
  drawPlan();
};
$('photoOpacity').oninput = drawPlan;

$('planSvg').onpointerdown = e => {
  if (state.reading) return;
  const svg = $('planSvg'), g = e.target.closest('[data-item],[data-opening],[data-point]');
  if (!g) { state.sel = null; return drawPlan(); }
  const kind = ['item', 'opening', 'point'].find(k => g.dataset[k] !== undefined), i = +g.dataset[kind];
  if (state.sel?.kind !== kind || state.sel.i !== i) state.fit = null;
  state.sel = { kind, i };
  const p = svgPoint(svg, e), o = listOf(kind)[i];
  const dx = o.x - p[0], dy = o.y - p[1], { w, l } = state.plan;
  svg.setPointerCapture(e.pointerId);
  drawPlan();
  svg.onpointermove = ev => {
    const [x, y] = svgPoint(svg, ev);
    state.fit = null;
    if (kind === 'item') { o.x = x + dx; o.y = y + dy; fit(o); }
    else {
      const d = [Math.abs(y), Math.abs(w - x), Math.abs(l - y), Math.abs(x)];
      o.wall = d.indexOf(Math.min(...d));
      o.t = o.wall % 2 ? y : x;
      kind === 'point' ? fitPoint(o) : fitOpening(o);
    }
    drawPlan(true);
  };
  svg.onpointerup = svg.onpointercancel = () => { svg.onpointermove = null; drawPlan(); save(); };
};

// ---------- варианты ----------
const draw = v => renderRoom(state.plan, STYLES[v.style], v.look, v.corner);

async function generate() {
  if (!state.plan.items.length) {
    $('planError').textContent = t('plan.empty');
    return;
  }
  const run = ++state.run, corner = bestCorner(state.plan), style = STYLES[state.style];
  state.fav = null;
  state.variants = style.variants.map(look => ({ style: state.style, look: { ...look }, corner, url: null, photo: null, busy: false }));
  $('resultError').textContent = '';
  go('result');
  drawVariants();
  try {
    await loadAssets(state.plan, state.style);
    for (const v of state.variants) {
      await tick();
      if (run !== state.run) return;
      v.url = draw(v);
      drawVariants();
    }
    save();
  } catch (err) {
    console.error(err);
    $('resultError').textContent = t('result.error');
  }
}
$('generate').onclick = generate;
$('styleSwitch').onchange = e => {
  state.style = e.target.value;
  $('briefForm').elements.style.value = state.style;
  generate();
};

const shown = v => v.photo || v.preview || v.url;
const busyText = v => (state.ai ? t('ai.busy') : t('trace.busy', { n: Math.round((v.progress || 0) * 100) }));

function drawVariants() {
  const { variants } = state;
  markSteps();
  $('resultLead').textContent = t('result.lead');
  $('traceHint').hidden = state.ai;
  $('photoAll').disabled = !variants.some(v => v.url && !v.photo && !v.busy);
  $('styleSwitch').value = state.style;
  $('resultTitle').textContent = state.client ? t('result.for', { room: roomName(), client: state.client }) : roomName();
  // Свет и ракурс сразу для всех вариантов; отмечены, только если у всех одинаковы
  const ready = variants.length > 0 && variants.every(v => v.url);
  $('allView').innerHTML = [0, 1, 2, 3].map(i => `<button type="button" data-corner="${i}" aria-label="${t('detail.view')} ${i + 1}">${i + 1}</button>`).join('');
  for (const b of [...$('allLight').children, ...$('allView').children]) {
    const { light, corner } = b.dataset;
    b.disabled = !ready;
    b.setAttribute('aria-pressed', ready && variants.every(v => (light ? !!v.look.evening === (light === '1') : v.corner === +corner)));
  }
  $('variants').innerHTML = variants.map((v, i) => `
    <article class="variant ${state.fav === i ? 'fav' : ''}">
      <button class="open ${v.busy ? 'busy' : ''}" data-open="${i}" data-busy="${busyText(v)}" ${v.url ? '' : 'disabled'} aria-label="${t('result.open', { name: lookName(i) })}">${v.url ? `<img src="${shown(v)}" alt="">` : t('result.wait')}</button>
      <footer>${lookName(i)}<button class="like" data-like="${i}" aria-pressed="${state.fav === i}" ${v.url ? '' : 'disabled'}>${t(state.fav === i ? 'result.liked' : 'result.like')}</button></footer>
    </article>`).join('');
}

// Фотореалистичная версия. Без ключа ИИ: честный расчёт света на этом устройстве, бесплатно.
let queue = Promise.resolve(); // видеокарта считает по одной картинке
function addPhoto(v) {
  const source = v.url, run = state.run, i = state.variants.indexOf(v);
  // Пока считали, вариант изменили или открыли другую встречу
  const signal = { get aborted() { return v.url !== source || run !== state.run; } };
  v.busy = true; v.progress = 0;
  refresh();
  const job = queue.then(async () => {
    try {
      if (signal.aborted) return;
      if (!state.ai) await loadAssets(state.plan, v.style);
      const photo = state.ai
        ? await makePhoto(source, {
          room: t('room.' + state.room, {}, 'en'), style: t('style.' + v.style, {}, 'en'),
          look: t(`look.${v.style}.${i}`, {}, 'en'), evening: !!v.look.evening, wishes: state.wishes,
        })
        : await traceRoom(structuredClone(state.plan), STYLES[v.style], { ...v.look }, v.corner, {
          signal, onProgress: (done, picture) => { v.progress = done; v.preview = picture; showProgress(v); },
        });
      if (photo && !signal.aborted) { v.photo = photo; save(); }
    } finally {
      v.busy = false; v.preview = null;
      if (run === state.run) refresh();
    }
  });
  queue = job.catch(() => {});
  return job;
}
// Обновляем только картинку, чтобы не сбивать нажатия и фокус
function showProgress(v) {
  const i = state.variants.indexOf(v), card = $('variants').querySelector(`[data-open="${i}"]`);
  const frames = [card, state.screen === 'detail' && state.open === i && $('detailFrame')];
  for (const f of frames) if (f) { f.dataset.busy = busyText(v); f.querySelector('img').src = shown(v); }
}
function refresh() {
  drawVariants();
  if (state.screen === 'detail') drawDetail();
  if (state.screen === 'offer') drawOfferDoc();
}
function photoFailed(err) {
  console.error(err);
  const key = { key: 'ai.errorKey', limit: 'ai.errorLimit' }[err.reason] || 'ai.error';
  $('resultError').textContent = $('detailError').textContent = t(key);
}
$('photoAll').onclick = async () => {
  const run = state.run;
  $('resultError').textContent = '';
  try {
    for (const v of state.variants) {
      if (run !== state.run) return;
      if (v.url && !v.photo && !v.busy) await addPhoto(v);
    }
  } catch (err) { if (run === state.run) photoFailed(err); }
};

$('allLight').onclick = $('allView').onclick = async e => {
  const { light, corner } = e.target.dataset, run = state.run, same = light ? '[data-light="' + light + '"]' : '[data-corner="' + corner + '"]';
  if (!light && !corner) return;
  const todo = state.variants.filter(v => (light ? !!v.look.evening !== (light === '1') : v.corner !== +corner));
  $('resultError').textContent = '';
  try {
    for (const v of todo) { if (light) v.look.evening = light === '1'; else v.corner = +corner; }
    for (const v of todo) {
      if (run !== state.run) return;
      await redraw(v);
      drawVariants();
    }
    $('result').querySelector('.looks ' + same)?.focus(); // кнопки перерисованы, возвращаем фокус
  } catch (err) {
    console.error(err);
    $('resultError').textContent = t('result.error');
  }
};
$('variants').onclick = e => {
  const open = e.target.closest('[data-open]'), like = e.target.closest('[data-like]');
  if (like) { const i = +like.dataset.like; state.fav = state.fav === i ? null : i; drawVariants(); save(); }
  if (open) { state.open = +open.dataset.open; go('detail'); drawDetail(); }
};

// ---------- один вариант ----------
const TWEAKS = {
  sofa: ['#e2ded3', '#a9b0b0', '#4a4f55', '#7a4a2c', '#5b6f5a', '#2f5272'],
  accent: ['#efeeea', '#c9c0b1', '#7f8f86', '#2f5748', '#2d425f', '#a85a3f'],
  floorColor: ['#d9c19c', '#b98f60', '#8a5d3a', '#5a4030', '#b5b2ac', '#77787a'],
};
function drawDetail() {
  const v = state.variants[state.open], fav = state.fav === state.open;
  $('detailTitle').textContent = lookName(state.open);
  $('detailImg').src = shown(v);
  $('detailImg').alt = `${roomName()}, ${t('style.' + v.style)}, ${lookName(state.open)}`;
  $('detailFrame').classList.toggle('busy', v.busy);
  $('detailFrame').dataset.busy = busyText(v);
  const own = STYLES[v.style].variants[state.open];
  $('tweaks').innerHTML = Object.entries(TWEAKS).map(([key, colors]) => `<h2>${t('detail.' + key)}</h2><div class="swatches">${
    [own[key], ...colors.filter(c => c !== own[key])].map((c, i) =>
      `<button data-key="${key}" data-color="${c}" style="--c:${c}" aria-pressed="${v.look[key] === c}" aria-label="${t('detail.' + key)}: ${i ? t('detail.color', { n: i + 1 }) : t('detail.original')}"></button>`).join('')}</div>`).join('') +
    `<h2>${t('detail.light')}</h2><div class="segments"><button data-light="0" aria-pressed="${!v.look.evening}">${t('detail.day')}</button><button data-light="1" aria-pressed="${!!v.look.evening}">${t('detail.evening')}</button></div>
     <h2>${t('detail.view')}</h2><div class="segments">${[0, 1, 2, 3].map(i => `<button data-corner="${i}" aria-pressed="${v.corner === i}" aria-label="${t('detail.view')} ${i + 1}">${i + 1}</button>`).join('')}</div>
     <div class="actions"><button data-do="photo" class="primary" ${v.photo || v.busy ? 'disabled' : ''}>${t('ai.one')}</button>
     <button class="like" data-do="like" aria-pressed="${fav}">${t(fav ? 'detail.liked' : 'detail.like')}</button>
     <button data-do="offer">${t('offer.go')}</button>
     <button data-do="save">${t('detail.save')}</button><button data-do="print">${t('detail.print')}</button></div>`;
}
$('tweaks').onclick = async e => {
  const b = e.target.closest('button'), v = state.variants[state.open];
  if (!b) return;
  const d = b.dataset;
  $('detailError').textContent = '';
  if (d.do === 'photo') return addPhoto(v).catch(photoFailed);
  if (d.do === 'like') { state.fav = state.fav === state.open ? null : state.open; save(); return drawDetail(); }
  if (d.do === 'save') {
    const a = document.createElement('a');
    a.href = shown(v); a.download = `${roomName()}, ${lookName(state.open)}.${shown(v).startsWith('data:image/png') ? 'png' : 'jpg'}`;
    return a.click();
  }
  if (d.do === 'offer') { state.fav = state.open; save(); return go('offer'); }
  if (d.do === 'print') return printSheet(v);
  if (!d.key && !d.light && !d.corner) return;
  if (d.key) v.look[d.key] = d.color;
  if (d.light) v.look.evening = d.light === '1';
  if (d.corner) v.corner = +d.corner;
  await redraw(v);
  drawDetail();
};
async function redraw(v) {
  await loadAssets(state.plan, v.style);
  await tick();
  v.url = draw(v);
  v.photo = v.preview = null; v.busy = false;
  save();
}
$('back').onclick = () => { go('result'); drawVariants(); };

async function printSheet(v) {
  const size = [state.plan.w, state.plan.l].map(n => n.toLocaleString(locale())).join(' × ');
  const rows = [
    ['sheet.client', state.client], ['brief.room', `${roomName()}, ${size} ${t('m')}`],
    ['brief.style', `${t('style.' + v.style)}, ${lookName(state.open)}`], ['brief.wishes', state.wishes.replace(/\n+/g, '; ')],
    ['sheet.date', new Date().toLocaleDateString(locale())],
  ].filter(r => r[1]);
  $('sheet').innerHTML = `<h1>${roomName()}</h1><img src="${shown(v)}" alt="">
    <div class="cols"><svg viewBox="${planBox()}">${planMarkup(false)}</svg>
    <dl>${rows.map(([k, text]) => `<dt>${t(k)}</dt><dd>${esc(text)}</dd>`).join('')}</dl></div>
    <p>${t('sheet.note')}</p>`;
  await $('sheet').querySelector('img').decode();
  print();
}

// ---------- предложение клиенту ----------
// Данные студии общие для всех встреч и хранятся в этом браузере. Цены по умолчанию только для примера.
const PACKS = ['concept', 'full', 'control'];
const studio = {
  name: '', contact: '', logo: '', currency: 'AZN', sample: true,
  price: { concept: 20, full: 40, control: 60 }, weeks: { concept: 2, full: 6, control: 16 },
};
try { Object.assign(studio, JSON.parse(localStorage.getItem('studio'))); } catch { /* останутся значения по умолчанию */ }
function saveStudio() {
  try { localStorage.setItem('studio', JSON.stringify(studio)); } catch (err) { console.error(err); }
}
const num = n => n.toLocaleString(locale(), { maximumFractionDigits: 1 });
const money = n => `${Math.round(n).toLocaleString(locale())} ${studio.currency}`;
const roomArea = () => Math.round(state.plan.w * state.plan.l * 10) / 10;
const offerArea = () => state.offer.area ?? roomArea();
const offerIndex = () => state.fav ?? 0;

function drawOffer() {
  $('offerArea').value = state.offer.area ?? '';
  $('offerArea').placeholder = num(roomArea());
  $('offerNext').value = state.offer.next;
  $('offerOption').innerHTML = state.variants.map((_, i) => `<option value="${i}">${lookName(i)}</option>`).join('');
  $('offerOption').value = offerIndex();
  document.querySelectorAll('[data-studio]').forEach(el => { el.value = studio[el.dataset.studio]; });
  $('rates').innerHTML = `<span></span><span>${t('studio.price')}</span><span>${t('studio.weeks')}</span>` + PACKS.map(p => `<b>${t('pack.' + p)}</b>${
    ['price', 'weeks'].map(k => `<input type="number" min="0" step="any" inputmode="decimal" data-rate="${k}" data-pack="${p}" value="${studio[k][p]}" aria-label="${t('pack.' + p)}: ${t('studio.' + k)}">`).join('')}`).join('');
  drawOfferDoc();
}
function drawOfferDoc() {
  $('packs').innerHTML = PACKS.map(p => `<label><input type="radio" name="pack" value="${p}" ${p === state.offer.pack ? 'checked' : ''}>
    <span><b>${t('pack.' + p)}</b><em>${money(offerArea() * studio.price[p])}</em></span></label>`).join('');
  $('studioSample').hidden = !studio.sample;
  $('logoRemove').hidden = !studio.logo;
  $('offerDoc').innerHTML = offerMarkup();
}
function checkSummary() {
  const { issues } = checkPlan(state.plan, state.room);
  return `${t('std.' + state.plan.std)}. ${issues.length ? t('check.count', { n: issues.length }) : t('check.ok')}`;
}
function offerMarkup() {
  const i = offerIndex(), v = state.variants[i], { pack, next } = state.offer, area = offerArea();
  const size = [state.plan.w, state.plan.l].map(num).join(' × '), until = new Date(Date.now() + 14 * 864e5);
  const date = d => d.toLocaleDateString(locale());
  const rows = list => `<dl>${list.filter(r => r[1]).map(([k, text]) => `<div><dt>${t(k)}</dt><dd>${esc(text)}</dd></div>`).join('')}</dl>`;
  return `<header>${studio.logo ? `<img src="${studio.logo}" alt="">` : ''}<b>${esc(studio.name || t('studio.nameEg'))}</b><span>${date(new Date())}</span></header>
    <h2>${state.client ? t('offer.for', { client: esc(state.client) }) : t('offer.title')}</h2>
    <div class="offer-look"><img src="${shown(v)}" alt="">
      <div><svg viewBox="${planBox()}">${planMarkup(false)}</svg></div></div>
    ${rows([['brief.room', `${roomName()}, ${size} ${t('m')}`], ['brief.style', `${t('style.' + v.style)}, ${lookName(i)}`], ['brief.wishes', state.wishes.replace(/\n+/g, '; ')], ['check.row', checkSummary()], ['kept.h', keptAsks().map(k => k.text).join('; ')], ['light.row', lightSummary()], ['power.row', powerSummary()]])}
    <div class="offer-price"><div><h3>${t('pack.' + pack)}</h3><ul>${t(`pack.${pack}.list`).split('; ').map(s => `<li>${s}</li>`).join('')}</ul></div>
      <div><p>${num(area)} ${t('m2')} × ${num(studio.price[pack])} ${studio.currency}</p><strong>${money(area * studio.price[pack])}</strong>
      <p>${t('offer.weeks')}: ${num(studio.weeks[pack])}</p>${studio.sample ? `<p class="error">${t('offer.sample')}</p>` : ''}</div></div>
    ${rows([['offer.next', next || t('offer.nextEg')], ['offer.until', date(until)], ['studio.contact', studio.contact]])}
    <p class="offer-note">${t('sheet.note')}</p>`;
}
$('toOffer').onclick = () => go('offer');
$('packs').onchange = e => {
  state.offer.pack = e.target.value;
  drawOfferDoc();
  $('packs').querySelector(':checked').focus(); // список перерисован, возвращаем фокус
  save();
};
$('offerArea').oninput = e => { state.offer.area = +e.target.value > 0 ? +e.target.value : null; drawOfferDoc(); save(); };
$('offerNext').oninput = e => { state.offer.next = e.target.value.trim(); drawOfferDoc(); save(); };
$('offerOption').onchange = e => { state.fav = +e.target.value; drawOfferDoc(); save(); };
$('studio').oninput = e => {
  const { studio: key, rate, pack } = e.target.dataset;
  if (key) studio[key] = e.target.value;
  else if (rate) { studio[rate][pack] = Math.max(0, +e.target.value || 0); studio.sample = false; }
  else return;
  saveStudio();
  drawOfferDoc();
};
$('logoFile').onchange = async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  $('logoError').textContent = '';
  const image = new Image(), url = URL.createObjectURL(file);
  try {
    image.src = url;
    await image.decode();
    const k = Math.min(1, 600 / image.naturalWidth, 200 / image.naturalHeight), c = document.createElement('canvas');
    c.width = Math.round(image.naturalWidth * k); c.height = Math.round(image.naturalHeight * k);
    c.getContext('2d').drawImage(image, 0, 0, c.width, c.height);
    studio.logo = c.toDataURL('image/png');
    saveStudio();
    drawOfferDoc();
  } catch (err) {
    console.error(err);
    $('logoError').textContent = t('photo.error');
  } finally { URL.revokeObjectURL(url); }
};
$('logoRemove').onclick = () => { studio.logo = ''; saveStudio(); drawOfferDoc(); };
$('offerPrint').onclick = async () => {
  $('sheet').innerHTML = `<div class="offer-doc">${offerMarkup()}</div>`;
  await Promise.all([...$('sheet').querySelectorAll('img')].map(img => img.decode()));
  document.title = [t('offer.title'), state.client].filter(Boolean).join(', '); // имя файла PDF
  addEventListener('afterprint', () => { document.title = t('title'); }, { once: true });
  print();
};

// ---------- карточки клиентов ----------
let saving = 0;
function save() {
  clearTimeout(saving);
  saving = setTimeout(saveNow, 400);
}
async function saveNow() {
  clearTimeout(saving);
  saving = 0;
  if (!state.planReady) return;
  state.id ??= crypto.randomUUID();
  state.created ||= Date.now();
  const { id, created, notes, room, style, client, wishes, asks, base, applied, isSample, read, quad, under, fav, offer } = state;
  try {
    await putMeeting({
      id, created, updated: Date.now(), notes, room, style, client, wishes, isSample, read, quad, under, fav, offer: { ...offer },
      asks: structuredClone(asks), base: structuredClone(base), applied,
      plan: structuredClone(state.plan), photo: state.photo.toDataURL('image/jpeg', .85),
      variants: state.variants.map(v => ({ style: v.style, look: { ...v.look }, corner: v.corner, url: v.url, photo: v.photo })),
    });
    $('saveError').textContent = '';
  } catch (err) {
    console.error(err);
    $('saveError').textContent = t('clients.saveError');
  }
}
document.addEventListener('visibilitychange', () => { if (document.hidden && saving) saveNow(); });
$('notes').oninput = e => { state.notes = e.target.value; save(); };

async function startMeeting() {
  if (saving) await saveNow();
  Object.assign(state, {
    id: null, created: 0, notes: '', client: '', wishes: '', asks: [], base: null, applied: '', verdicts: null, isSample: false,
    photo: null, quad: null, sel: null, fit: null, open: null, offer: { pack: 'full', area: null, next: '' },
  });
  $('client').value = $('wishes').value = $('notes').value = '';
  newPhoto();
}

async function openMeeting(id) {
  if (saving) await saveNow();
  const m = await getMeeting(id);
  if (!m) return drawClients();
  dxfNote('');
  const image = new Image();
  image.src = m.photo;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
  canvas.getContext('2d').drawImage(image, 0, 0);
  const { updated, variants, photo, ...rest } = m;
  stopReading();
  Object.assign(state, { read: null, asks: [], base: null, applied: '', verdicts: null, offer: { pack: 'full', area: null, next: '' } }, rest, {
    photo: canvas, planReady: true, imported: false, fit: null, sel: null, open: null, run: state.run + 1,
    variants: variants.every(v => v.url) ? variants.map(v => ({ ...v, busy: false })) : [],
  });
  state.plan = { h: ROOM_H, std: 'az', own: null, points: [], ...state.plan }; // встречи, сохранённые до проверки по нормам
  const f = $('briefForm').elements;
  f.room.value = state.room; f.style.value = state.style;
  $('roomW').value = state.plan.w; $('roomL').value = state.plan.l; $('roomH').value = state.plan.h;
  $('client').value = state.client; $('wishes').value = state.wishes; $('notes').value = state.notes;
  $('resultError').textContent = '';
  // Ответы не храним: пересчитываем, если план с тех пор не правили
  if (state.base && planPrint(state.plan) === state.applied) checkWishes();
  go(state.variants.length ? 'result' : 'plan');
}

async function drawClients() {
  let list;
  try { list = await listMeetings(); } catch (err) {
    console.error(err);
    $('clientList').innerHTML = `<p class="error">${t('clients.loadError')}</p>`;
    return;
  }
  $('clientList').innerHTML = list.map(m => {
    const v = m.variants[m.fav ?? 0], image = v?.photo || v?.url || m.under;
    const name = m.client ? esc(m.client) : t('clients.noName');
    return `<article class="client">
      <button class="open" data-meeting="${m.id}" aria-label="${t('clients.open', { name })}"><img src="${image}" alt=""></button>
      <h2>${name}</h2>
      <p>${t('room.' + m.room)}, ${t('style.' + m.style)}. ${new Date(m.created).toLocaleDateString(locale())}</p>
      ${m.fav === null ? '' : `<p class="chosen">${t('clients.chosen', { name: t(`look.${v.style}.${m.fav}`) })}</p>`}
      ${m.wishes ? `<p><b>${t('brief.wishes')}:</b> ${esc(m.wishes.replace(/\n+/g, '; '))}</p>` : ''}
      ${m.notes ? `<p><b>${t('notes')}:</b> ${esc(m.notes)}</p>` : ''}
      <button data-delete="${m.id}" data-name="${name}">${t('clients.delete')}</button>
    </article>`;
  }).join('') || `<p class="lead">${t('clients.empty')}</p>`;
}
$('clientList').onclick = async e => {
  const open = e.target.closest('[data-meeting]'), del = e.target.closest('[data-delete]');
  if (open) return openMeeting(open.dataset.meeting);
  if (!del || !confirm(t('clients.confirm', { name: del.dataset.name }))) return;
  if (del.dataset.delete === state.id) { // открытая встреча: не дать автосохранению вернуть её
    clearTimeout(saving); saving = 0;
    stopReading();
    Object.assign(state, { id: null, planReady: false, photo: null, variants: [], run: state.run + 1 });
  }
  await deleteMeeting(del.dataset.delete);
  go('clients');
};
$('clients-link').onclick = async () => { if (saving) await saveNow(); go('clients'); };

// ---------- первая страница ----------
// Стили, для которых есть картинки, посчитанные заранее через traceRoom (hero-<стиль>.jpg и hero-<стиль>-pencil.jpg).
// Остальные рисуются сразу на странице.
const HERO_FILES = [];
const HERO = { scandi: 1, loft: 0, classic: 1, minimal: 2, japandi: 0, midcentury: 1, artdeco: 0, mediterranean: 0, boho: 0, provence: 0, hitech: 0, oriental: 0 };
const heroPlan = { w: 5, l: 4, items: [], openings: [] }, heroCache = {};
let heroStyle = null;

async function heroPictures(key) {
  if (HERO_FILES.includes(key)) return [`hero-${key}-pencil.jpg`, `hero-${key}.jpg`];
  await loadAssets(heroPlan, key);
  const s = STYLES[key], look = s.variants[HERO[key]], corner = bestCorner(heroPlan), size = { width: 1680, height: 900 };
  return [renderRoom(heroPlan, s, look, corner, { ...size, pencil: true }), renderRoom(heroPlan, s, look, corner, size)];
}

async function heroShow(key) {
  heroStyle = key;
  document.querySelectorAll('#heroStyles button').forEach(b => b.setAttribute('aria-pressed', b.dataset.style === key));
  const next = heroCache[key] ||= await heroPictures(key);
  await Promise.all(next.map(src => Object.assign(new Image(), { src }).decode()));
  if (heroStyle !== key) return;
  [$('heroPencil').src, $('heroRender').src] = next;
  $('wipe').classList.add('ready');
}
const setWipe = v => { $('wipe').style.setProperty('--x', v + '%'); };
$('wipeRange').oninput = e => { $('wipe').classList.remove('auto'); setWipe(e.target.value); };
$('heroStyles').onclick = e => { if (e.target.dataset.style) heroShow(e.target.dataset.style).catch(console.error); };
document.querySelectorAll('[data-start]').forEach(b => { b.onclick = startMeeting; });
$('home-link').onclick = () => go('home');

async function startHome() {
  // Типовая гостиная для показа; рабочий план остаётся пустым
  template();
  heroPlan.items = state.plan.items; heroPlan.openings = state.plan.openings;
  state.plan.items = []; state.plan.openings = [];
  renderTexts();
  roomSize();
  aiStatus().then(s => {
    state.ai = s.photo; state.canRead = s.layout;
    $('photoAi').hidden = !state.canRead;
    if (state.screen === 'plan') drawPlan();
    refresh();
  });
  try {
    await heroShow('classic');
    $('storyResult').src = heroCache.classic[1];
  } catch (err) {
    console.error(err);
    $('wipe').hidden = true;
  }
}
go('home');
startHome();
