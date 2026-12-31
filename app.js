import { isBuilt, isWet, ITEMS, kitchenParts, lookOf, OPENINGS, ROOMS, SAMPLE_BUILT, STYLES } from './catalog.js';
import { loadPhoto, samplePhoto, straighten, isConvex } from './photo.js';
import { inSight, renderAround, renderRoom, standSpots, traceRoom, bestCorner, viewCorners } from './scene.js';
import { isAround, openAround, setupAround } from './around.js';
import { getLang, locale, setLang, t, translatePage } from './i18n.js';
import { fixedItems, loadAssets } from './assets.js';
import { aiStatus, askDesigns, makePhoto, readSketch } from './ai.js';
import { homeAdvice, homeLooks, household } from './home.js';
import { baseStyles, cleanDesigns, DECOR, FORMS, nearest, ownDesign, personal, setEvening, suit, wishText, wishWords } from './design.js';
import { conform, rearrange } from './arrange.js';
import { byCountry, causedBy, checkPlan, collide, floorArea, leavesOf, passedRules, doorWays, findPlace, frontSpace, ROOM_H, seenFromDoor, toLocal, wallPoint, windowHeight } from './check.js';
import { BATH_DOOR, BUILT, CABINETS, DOOR_LOCK, DOOR_WHY, DRAIN, WATER, linkOf, ownDefaults, RULES, SIZES, STANDARDS } from './standards.js';
import { typical } from './layouts.js';
import { LIGHT, LIGHT_SOURCES, lumens } from './light.js';
import { between, placePower, POINTS, POWER_SOURCES, socketNeeds } from './power.js';
import { judgeAll, looks, parseAsk } from './wishes.js';
import { decodeDxf, dxfToPlans, planToDxf } from './dxf.js';
import { drawing, drawingSvg } from './drawing.js';
import { addRoom, areaOf, boundsOf, build, doorsTo, flatChecks, flatFromDxf, furnish, issuesOf, KINDS, linksOf, PRESET, presetFlat, SIDE, spotOf, syncDoors } from './flat.js';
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
  screen: 'home', ai: false, canRead: false, canDesign: false, ideas: null, seed: 0, designing: 0, noIdeas: false, isSample: false, planReady: false,
  photo: null, quad: null, under: null,   // исходное фото, углы, распрямлённое фото
  read: null, reading: null,              // итог чтения наброска ('ok' | 'failed') и текущий запрос
  sel: null, variants: [], fav: null, open: null, run: 0,
  offer: { pack: 'full', area: null, next: '' }, // area: null значит площадь этой комнаты
  flat: null, flatRoom: null, // вся квартира (flat.js) и комната, которую в ней открыли
};

// ---------- навигация ----------
const reachable = {
  photo: () => !state.flat, brief: () => !state.flat && !!state.photo, talk: () => state.planReady, plan: () => state.planReady, result: () => state.variants.length > 0,
  offer: () => (state.flat ? !state.flatRoom && state.flat.rooms.every(r => r.url) : state.variants.length > 0 && state.variants.every(v => v.url)), summary: () => !state.flat && reachable.offer(),
};
function markSteps() {
  const tab = state.screen === 'detail' ? 'result' : state.screen;
  document.querySelectorAll('#steps button').forEach(b => {
    b.toggleAttribute('aria-current', b.dataset.go === tab);
    b.disabled = state.screen !== 'home' && !reachable[b.dataset.go]();
  });
  $('toOffer').disabled = $('toSummary').disabled = !reachable.offer();
}
function go(name) {
  if (name === 'summary' && state.flatRoom) return chooseForFlat(state.fav ?? state.open);
  state.screen = name;
  document.body.classList.toggle('at-home', name === 'home');
  document.body.classList.toggle('in-flat', !!state.flatRoom);
  document.querySelectorAll('.screen').forEach(s => { s.hidden = s.id !== name; });
  markSteps();
  if (name === 'photo') showPhoto();
  if (name === 'talk') drawTalk();
  if (name === 'plan') drawPlan();
  if (name === 'result') { drawVariants(); autoPhotos(); }
  if (name === 'offer') drawOffer();
  if (name === 'summary') drawSummary();
  if (name === 'flat') { drawFlat(); if (state.flat.drawn && state.flat.rooms.some(r => !r.url) && !flatBusy) drawFlatRooms(); else flatPhotos(); }
  $('flatBar').hidden = !state.flat || ['flat', 'home', 'clients'].includes(name);
  $('flatWhere').textContent = inFlat() ? flatName(inFlat()) : '';
  // Заметки одни на обе страницы
  const notes = document.querySelector('.notes');
  if (name === 'summary') $('sumNotes').append(notes);
  else if (name === 'result') $('variants').after(notes);
  else if (name === 'flat') $('flat').append(notes);
  if (name === 'clients') drawClients();
  $('steps').hidden = name === 'clients' && !state.id || !!state.flat && !state.flatRoom;
  // На узком телефоне шаги прокручиваются: показываем текущий
  const current = $('steps').querySelector('[aria-current]');
  if (current) $('steps').scrollLeft = current.offsetLeft - $('steps').offsetLeft - 16;
  scrollTo(0, 0);
}
$('steps').onclick = $('summary').onclick = e => {
  const to = e.target.dataset.go;
  if (!to) return;
  if (!$('brief').hidden && ['talk', 'plan', 'result', 'summary', 'offer'].includes(to) && !saveBrief()) return;
  if (!reachable[to]()) return go('plan'); // комната изменилась, варианты устарели
  go(to);
};

// ---------- пожелания ----------
const roomName = () => t('room.' + state.room);
const styleName = v => t('style.' + (v.own ? 'own' : v.style));
const lookName = (i, to = getLang()) => state.variants[i].look.name?.[to] || t(`look.${state.variants[i].style}.${i}`, {}, to);

// Всё, что зависит от языка. Вызывается при запуске и при смене языка.
function renderTexts() {
  translatePage();
  drawDxfRooms();
  themeLabel();
  document.querySelectorAll('#langs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === getLang()));
  const f = $('briefForm').elements, room = f.room?.value || state.room, style = f.style?.value || state.style;
  $('rooms').innerHTML = Object.keys(ROOMS).map(k =>
    `<label><input type="radio" name="room" value="${k}" ${k === room ? 'checked' : ''}><span>${roomThumb(k)}${t('room.' + k)}</span></label>`).join('');
  $('styles').innerHTML = `<label class="own"><input type="radio" name="style" value="own" ${style === 'own' ? 'checked' : ''}><span><i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.500 19z M14.500 6l3.500 3.500"/></svg><small>${t('home.ownHint')}</small></i><em>${t('style.own')}</em></span></label>` + Object.entries(STYLES).map(([k, s]) => {
    const v = s.variants[1];
    return `<label><input type="radio" name="style" value="${k}" ${k === style ? 'checked' : ''}><span><i>${
      [v.wall, v.accent, v.sofa, v.wood, v.pop].map(c => `<b style="background:${c}"></b>`).join('')}</i><em>${t('style.' + k)}</em></span></label>`;
  }).join('');
  $('styleSwitch').innerHTML = ['own', ...Object.keys(STYLES)].map(k => `<option value="${k}">${t('style.' + k)}</option>`).join('');
  const kinds = Object.keys(ITEMS), built = kinds.filter(type => isBuilt({ type }));
  $('palette').innerHTML = [['built', built], ['openings', Object.keys(OPENINGS)], ['items', kinds.filter(k => !built.includes(k))], ['points', Object.keys(POINTS)]].map(([key, list]) => `<h3>${t('add.' + key)}</h3><div>${
    list.map(k => `<button type="button" data-add="${k}">${glyph(k)}<span>${t('item.' + k)}</span></button>`).join('')}</div>`).join('');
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
  if (state.screen === 'summary') drawSummary();
  if (state.screen === 'clients') drawClients();
  if (state.screen === 'flat') drawFlat();
  $('flatWhere').textContent = inFlat() ? flatName(inFlat()) : '';
}
/** Маленький план типовой комнаты для выбора. */
function roomThumb(k) {
  const { w, l, layout } = ROOMS[k], base = layout(w, l), plan = {
    w, l, points: [], items: base.items.map(([type, x, y, rot, iw, id]) => ({ type, x, y, rot, w: iw ?? ITEMS[type].w, d: id ?? ITEMS[type].d })),
    openings: base.openings.map(([type, wall, at, ow, swing]) => ({ type, wall, t: at, w: ow, swing })),
  };
  return `<svg viewBox="${planBox(plan)}" aria-hidden="true">${planMarkup(false, plan)}</svg>`;
}
// Высота шапки нужна закреплённым частям страницы
new ResizeObserver(([e]) => document.documentElement.style.setProperty('--top', `${Math.round(e.target.offsetHeight)}px`)).observe(document.querySelector('.top'));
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
// Подсказку браузера показываем на языке приложения, а не браузера
for (const el of [$('roomW'), $('roomL'), $('roomH')]) {
  el.oninvalid = () => el.setCustomValidity(t('brief.range', { min: metres(+el.min), max: metres(+el.max) }));
  el.oninput = () => el.setCustomValidity('');
}

/** Типовая расстановка под размер комнаты. Колонны и короба, которые уже отметили на плане, остаются; в примере ставим свой выступ. */
function template(sample = false) {
  const { w, l } = state.plan, [type, x, y, bw, bd] = SAMPLE_BUILT[state.room](w, l);
  const built = (sample ? [{ type, x, y, rot: 0, w: bw, d: bd }] : state.plan.items.filter(isBuilt)).map(fit);
  const base = typical(state.room, state.plan, built);
  state.plan.items = [...base.items.map(fit), ...built];
  state.plan.openings = base.openings.map(fitOpening);
  state.plan.points = [];
  stepAside();
  if (checkPlan(state.plan, state.room).issues.some(i => i.zone || i.names)) state.plan.items = conform(state.plan, state.room) || state.plan.items;
  state.sel = state.fit = null;
}
const blocked = () => state.plan.items.filter(it => !isBuilt(it) && it.type !== 'rug' && state.plan.items.some(b => isBuilt(b) && collide(b, it)));
/** Отодвигает мебель, которая попала на колонну, выступ или короб. */
function stepAside() {
  for (const it of blocked()) {
    const spot = findPlace(state.plan, state.room, it);
    if (spot) Object.assign(it, { x: spot.x, y: spot.y, rot: spot.rot });
  }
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
    template(state.isSample);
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
    // Колонны, отмеченные вручную, остаются, если на наброске их не нашли
    state.plan.items = [...found.items, ...(found.items.some(isBuilt) ? [] : state.plan.items.filter(isBuilt))].map(fit);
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
  state.asks = askLines().map(text => [old.get(text)].find(a => a && (a.room ?? state.room) === state.room) || { ...parseAsk(text, state.room), room: state.room });
  state.wishes = $('wishes').value.trim();
  if (!state.base || planPrint(state.plan) !== state.applied) state.base = structuredClone(state.plan);
  const { std, own, h } = state.plan;
  const { list, plan } = judgeAll({ ...state.base, std, own, h }, state.room, state.asks);
  state.verdicts = list; state.plan = plan; state.applied = planPrint(plan);
  state.sel = state.fit = null;
  save();
}
/** Что нужно этой семье: советы с причиной и ссылкой, часть проверена на плане. */
function familyMarkup(plan, wishes) {
  const groups = homeAdvice(plan, state.room, household(wishes));
  const row = x => `<li class="${{ no: 'no', yes: 'yes', wait: 'wait' }[x.kind] || 'info'}">${x.kind === 'now' || x.kind === 'wait' ? `<b>${t('home.' + x.kind)}</b> ` : ''}${t('home.' + x.key, { names: itemNames(x.types || []) })}<small>${x.at.length ? x.at.map(sourceLink).join('; ') : t('home.practice')}</small></li>`;
  return groups.length ? `${groups.map(g => `<section><h3>${t('home.' + g.who)}</h3><ul class="tell">${g.rows.map(row).join('')}</ul></section>`).join('')}<p class="fine">${t('home.note')}</p>` : '';
}
/** Причины «почему нет»: нормы и физика отдельно от того, как смотрится. */
const whyList = v => [
  ...v.issues.map(it => `<li class="no"><b>${issueText(it)}.</b> ${fixText(it)}<small>${basis(it)}</small></li>`),
  ...v.looks.map(x => `<li class="no"><b>${t('look2.' + x.key, x.vars)}</b><small>${t('level.look')}</small></li>`),
].join('');
function adviceText({ key, vars }) {
  if (key === 'rebuilt') return t('advice.rebuilt');
  if (key === 'door') return t('advice.door', { way: t('way.' + vars.way).toLowerCase() });
  if (key === 'shift') return t('advice.shift', { by: size(vars.by) });
  const where = vars.wall < 0 ? t('advice.other') : t('advice.wall.' + vars.wall);
  return t('advice.' + key, { where, size: size(vars.size) });
}
/** Что надо сказать о самом предмете: не вошёл, стал короче, вытеснил другой. */
const absent = ({ missing, nofit, stays }) => t(stays ? 'talk.stays' : nofit ? 'talk.nofit' : 'talk.missing', { name: t('item.' + missing) });
const aside = ({ fitted, swapped, fewer }) => (fewer ? ` ${t('talk.fewer', { n: fewer })}` : '') + (fitted ? ` ${t('talk.fitted', { size: size(fitted) })}` : '') + (swapped ? ` ${t('talk.swapped', { name: t('item.' + swapped) })}` : '');
/** Чем платим за совет: что переехало, стало меньше или ушло с плана. */
const price = ({ moved = [], resized = [], dropped = [], swapped, left }) => [
  moved.length && t('talk.moved', { names: itemNames(moved) }), resized.length && t('talk.resized', { list: resized.map(o => `${t('item.' + o.type)} ${Math.round(o.w * 100)} × ${Math.round(o.d * 100)} ${t('cm')}`).join(', ') }),
  dropped.length && t('talk.dropped', { names: itemNames(dropped) }), swapped && t('talk.swapped', { name: t('item.' + swapped) }), left && t('talk.partly'),
].filter(Boolean).map(s => ` ${s}`).join('');
const miniPlan = (res, zones) => `<svg viewBox="${planBox(res.plan)}" aria-hidden="true">${planMarkup(false, res.plan, res.kind && { kind: res.kind, i: res.i })}${zoneMarkup(zones, false)}</svg>`;
/** Пожелание не о мебели: о семье или о вкусе. Его учтут картинки и советы. */
const noteOf = ({ what, text }) => what || (household(text).length ? 'home' : wishWords(text, state.client).length ? 'taste' : '');
/** ask: проверить нельзя, note: только совет, bad: есть замечания, good: можно. */
function verdictState({ own, ask, issues, looks: views }) {
  if (own.missing) return 'ask';
  if (own.same) return ask.what || noteOf(ask) ? 'note' : 'ask';
  return issues.length || views.length ? 'bad' : 'good';
}
function verdictMarkup(v, i) {
  const kind = verdictState(v), { own, ask, advice, choice } = v;
  const text = kind === 'ask' ? (own.missing ? absent(own) : t('talk.unknown'))
    : kind === 'note' ? t('talk.' + noteOf(ask)) : t(kind === 'bad' ? 'talk.bad' : own.removed ? 'talk.removed' : 'talk.good') + aside(own);
  const head = `<header><i>${i + 1}</i><div><strong>${esc(ask.text)}</strong><p class="${kind}">${text}</p></div></header>`;
  if (kind === 'good' && own.kind) {
    const list = own.plan[{ item: 'items', opening: 'openings', point: 'points' }[own.kind]];
    return `<li>${head}<div class="ways"><figure>${miniPlan(own, [])}</figure>${explain(list[own.i], own, own.plan)}</div></li>`;
  }
  if (kind !== 'bad') return `<li>${head}</li>`;
  const way = (key, title, res, zones, label) => `<figure class="${choice === key ? 'on' : ''}"><figcaption>${title}</figcaption>${miniPlan(res, zones)}${
    advice && !own.clash ? `<button type="button" data-choice="${key}" data-ask="${i}" aria-pressed="${choice === key}">${t(label)}</button>` : ''}</figure>`;
  return `<li>${head}<ul class="tell">${whyList(v)}</ul><div class="ways">${way('own', t('talk.own'), own, v.issues, 'talk.keep')}${
    advice ? way('advice', `${adviceText(advice)}.${price(advice)}`, advice, [], 'talk.take') : `<p>${t('talk.noBetter')}</p>`}</div></li>`;
}
function drawTalk() {
  const reading = !!state.reading, list = state.verdicts && talkFresh() ? state.verdicts : [];
  $('talkLead').textContent = t(reading ? 'plan.leadReading' : state.style === 'own' ? 'home.lead' : 'talk.lead');
  const chips = list => list.map(k => `<button type="button" data-eg>${t('home.eg.' + k)}</button>`).join('');
  $('whoEgs').innerHTML = chips(['baby', 'dog', 'cat', 'old']);
  $('tasteEgs').innerHTML = chips(['light', 'dark', 'wood', 'green', 'cosy', 'modern', 'classic', 'storage']);
  $('tasteEgs').parentElement.hidden = state.style !== 'own';
  $('homeAdvice').innerHTML = familyMarkup(state.plan, $('wishes').value);
  if (askLines().length) $('talkError').textContent = '';
  $('talkCheck').disabled = reading || !askLines().length;
  $('talkStd').value = state.plan.std;
  $('egs').innerHTML = ['room.' + state.room, { bathroom: 'shower', bedroom: 'wardrobe', kitchen: 'smallTable', kids: 'crib', hall: 'mirror', balcony: 'plant' }[state.room] || 'shelf', 'door', 'socket', 'dark'].map(k => `<button type="button" data-eg>${t('talk.eg.' + k)}</button>`).join('');
  const count = kind => list.filter(v => verdictState(v) === kind).length, bad = count('bad'), unsure = count('ask');
  $('talkSum').textContent = list.length ? [t(bad ? 'talk.sum' : 'talk.sumOk', { n: bad, all: list.length }), unsure ? t('talk.sumAsk', { n: unsure }) : ''].join(' ').trim() : '';
  $('verdicts').innerHTML = list.map(verdictMarkup).join('');
  $('talkNote').hidden = !list.length;
}
$('wishes').oninput = () => { state.wishes = $('wishes').value.trim(); drawTalk(); save(); };
$('egs').onclick = $('whoEgs').onclick = $('tasteEgs').onclick = e => {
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
  if (state.style === 'own' && !askLines().length) { $('talkError').textContent = t('home.empty'); $('wishes').focus(); return; }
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
  template(true);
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
/** Выступ и короб всегда у стены, колонна прилипает к ней рядом. Ближе 15 см к углу: ставим в угол. */
function seat(it) {
  const { w, l } = state.plan;
  if (it.type !== 'column') {
    const far = [it.y, w - it.x, l - it.y, it.x], wall = far.indexOf(Math.min(...far));
    it.rot = wall * 90;
    if (wall % 2) it.x = wall === 1 ? w : 0; else it.y = wall === 2 ? l : 0;
  }
  if (it.rot % 90) return;
  const [bw, bd] = it.rot % 180 ? [it.d, it.w] : [it.w, it.d], snap = (v, half, len) => (v - half < 0.15 ? half : len - v - half < 0.15 ? len - half : v);
  it.x = snap(it.x, bw / 2, w); it.y = snap(it.y, bd / 2, l);
}
/** Помещается ли предмет в комнату в этом повороте. */
function roomy(it) {
  const a = it.rot * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
  return it.w * c + it.d * s <= state.plan.w + 0.01 && it.w * s + it.d * c <= state.plan.l + 0.01;
}
function fit(it) {
  if (isBuilt(it)) seat(it);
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

/** Название документа и пункт, по нажатию открывается сам документ. */
const sourceLink = at => (linkOf(at) ? `<a href="${linkOf(at)}" target="_blank" rel="noopener">${at}</a>` : at || '');
/** Зачем нужен этот размер, вид требования и откуда он. */
const basis = it => `${HAS_WHY.includes(it.key) ? `${t('why.' + it.key)} ` : ''}${t('level.' + it.level)}${it.at ? `. ${sourceLink(it.at)}` : ''}`;
const HAS_WHY = ['path', 'bedSide', 'bedFoot', 'wardrobe', 'chest', 'kitchen', 'chair', 'nib', 'window', 'wcFront', 'wcSide', 'basinFront', 'bathFront', 'shower', 'bathSocket'];
const listOf = kind => state.plan[{ item: 'items', opening: 'openings', point: 'points' }[kind]];
function fitPoint(p) {
  const len = p.wall % 2 ? state.plan.l : state.plan.w;
  p.t = clamp(p.t, p.w / 2, len - p.w / 2);
  return p;
}

/** Имя ковра пишем у того края, который не закрыт диваном или кроватью. */
function rugLabel(it, half, plan) {
  const a = it.rot * Math.PI / 180, covered = y => [-half, 0, half].filter(x => plan?.items.some(o => {
    if (o === it) return false;
    const [u, v] = toLocal(o, it.x + x * Math.cos(a) - y * Math.sin(a), it.y + x * Math.sin(a) + y * Math.cos(a));
    return Math.abs(u) < o.w / 2 + .05 && Math.abs(v) < o.d / 2 + .1;
  })).length;
  return [it.d / 2 - .15, .15 - it.d / 2, it.d / 4, -it.d / 4].sort((p, q) => covered(p) - covered(q))[0];
}
function itemSvg(it, i, on, plan) {
  const { w, d } = it, x = -w / 2, y = -d / 2;
  const line = (x1, y1, x2, y2) => `<path d="M${x1} ${y1}L${x2} ${y2}"/>`;
  const round = it.type === 'plant' || it.type === 'lamp';
  let s = round ? `<circle r="${w / 2}"/>` : `<rect x="${x}" y="${y}" width="${w}" height="${d}" rx=".04"/>`;
  if (['sofa', 'armchair', 'chair'].includes(it.type)) s += line(x, y + d * .22, -x, y + d * .22);
  if (it.type === 'bed') s += line(x, y + .55, -x, y + .55);
  if (it.type === 'bunk') s += line(x, y + .45, -x, y + .45) + line(x, y + .45, -x, -y); // диагональ: над этим местом есть второе
  if (it.type === 'crib') s += `<rect x="${x + .07}" y="${y + .07}" width="${w - .14}" height="${d - .14}" rx=".08"/>` + line(x + .35, y + .07, x + .35, -y - .07);
  if (it.type === 'coat') { s += line(x, 0, -x, 0); for (let u = x + .15; u < -x - .05; u += .18) s += `<circle cx="${u}" cy="${y + d * .25}" r=".025"/>`; }
  if (it.type === 'console') s += line(x + .12, y + .06, -x - .12, y + .06);
  if (it.type === 'toys') s += line(-w / 6, y, -w / 6, -y) + line(w / 6, y, w / 6, -y);
  if (it.type === 'chest') { const n = w > .95 ? 3 : 2; for (let k = 1; k < n; k++) s += line(x + w * k / n, -y - .06, x + w * k / n, -y); }
  if (['wardrobe', 'shelf', 'kitchen', 'tv', 'desk', 'chest'].includes(it.type)) s += line(x, -y - .06, -x, -y - .06);
  if (it.type === 'kitchen') { // холодильник, мойка, плита: там же, где в 3D
    const k = kitchenParts(it, plan), sx = k.x + k.at(k.sink), hx = k.x + k.at(k.hob);
    if (k.fridge) { const [l, r] = [k.fridge.x - k.fridge.w / 2, k.fridge.x + k.fridge.w / 2]; s += line(l, y, l, -y) + line(r, y, r, -y) + line(l, y, r, -y) + line(l, -y, r, y); }
    s += `<rect x="${sx - .2}" y="-.17" width=".4" height=".34" rx=".06"/>` + [[-.11, -.11], [.11, -.11], [-.11, .11], [.11, .11]].map(([u, v]) => `<circle cx="${hx + u}" cy="${v}" r=".075"/>`).join('');
  }
  if (it.type === 'toilet') s += line(x, y + .17, -x, y + .17) + `<ellipse cy="${d / 2 - .25}" rx="${w * .34}" ry=".2"/>`;
  if (it.type === 'basin') s += `<ellipse cy=".02" rx="${w * .34}" ry="${d * .32}"/><circle cy=".02" r=".02"/>`;
  if (it.type === 'bath') s += `<rect x="${x + .07}" y="${y + .07}" width="${w - .14}" height="${d - .14}" rx=".18"/><circle cx="${w / 2 - .2}" r=".03"/>`;
  if (it.type === 'shower') s += line(x, y, -x, -y) + line(x, -y, -x, y) + '<circle r=".05"/>';
  if (it.type === 'duct') s += `<path d="M${x} ${-y}L${x * .45} ${y * .55}L${-x} ${y}"/>`; // пустота внутри, как на строительных планах
  if (it.type === 'washer') s += `<circle r="${Math.min(w, d) * .3}"/>`;
  const flip = it.rot > 90 && it.rot < 270 ? 180 : 0;
  const name = t('item.' + it.type), size = Math.min(.17, it.w * 1.6 / name.length);
  const label = isBuilt(it) ? `<title>${name}</title>` : it.w >= 0.8 ? `<text style="font-size:${size}px" transform="rotate(${flip})" y="${it.type === 'rug' ? (flip ? -1 : 1) * rugLabel(it, name.length * size * .3, plan) : it.type === 'kitchen' ? (flip ? -1 : 1) * (d / 2 + .17) : 0}">${name}</text>` : '';
  return `<g class="item ${it.type} ${on ? 'on' : ''}" data-item="${i}" transform="translate(${it.x} ${it.y}) rotate(${it.rot})">${s}${label}</g>`;
}
/** Значок для кнопки «Добавить»: тот же знак, что и на плане. */
function glyph(type) {
  let svg, box;
  if (ITEMS[type]) {
    const { w, d } = ITEMS[type], m = Math.max(w, d) * 1.12;
    svg = itemSvg({ type, x: 0, y: 0, rot: 0, w, d }, 0, false).replace(/<(text|title).*?<\/\1>/, ''); box = [-m / 2, -m / 2, m, m];
  } else if (OPENINGS[type]) { svg = openingSvg({ type, wall: 0, t: 0, w: 0.9 }, 0, false, { w: 0, l: 0 }); box = [-.6, -.25, 1.2, 1.2]; }
  else { svg = pointSvg({ type, wall: 0, t: 0, w: POINTS[type].w }, 0, false, { w: 0, l: 0 }).replace(/<title>.*?<\/title>/, ''); box = type === 'sink' ? [-.35, -.08, .7, .7] : [-.17, -.07, .34, .34]; }
  return `<svg viewBox="${box.join(' ')}" aria-hidden="true">${svg.replace(/data-(item|opening|point)="0"/, '')}</svg>`;
}
function openingSvg(o, i, on, { w, l }) {
  const h = o.w / 2;
  const at = [[o.t, 0, 0], [w, o.t, 90], [o.t, l, 180], [0, o.t, 270]][o.wall];
  const leaf = (x, w, hinge) => `<path class="leaf" d="M${-w / 2} 0V${w}A${w} ${w} 0 0 0 ${w / 2} 0" transform="translate(${x} 0) scale(${hinge ? -1 : 1} ${o.swing === 'out' ? -1 : 1})"/>`;
  const mark = o.swing === 'slide' && o.glass
    ? `<path class="leaf" d="M${-h} -.11H${h * .06}M${-h * .06} -.06H${h}M${-h} -.14V-.03M${h} -.14V-.03"/>`
    : o.swing === 'slide'
    ? `<path class="leaf" d="M${-h * .4} .06H${h * 1.4}M${-h * .4} .03V.09M${h * 1.4} .03V.09"/>`
    : o.type === 'window'
    ? `<path class="leaf" d="M${-h} -.09H${h}"/>`
    : o.leaves === 2 ? leaf(-h / 2, h, 0) + leaf(h / 2, h, 1) : leaf(0, o.w, o.hinge);
  return `<g class="opening ${on ? 'on' : ''}" data-opening="${i}" transform="translate(${at[0]} ${at[1]}) rotate(${at[2]})">
    <rect class="gap" x="${-h}" y="-.18" width="${o.w}" height=".18"/>${mark}<rect class="hit" x="${-h}" y="-.3" width="${o.w}" height=".5"/></g>`;
}
// Розетка: полукруг у стены, выключатель: кружок с чертой, газ: ромб, мойка: чаша
function pointSvg(p, i, on, { w, l }) {
  const at = [[p.t, 0, 0], [w, p.t, 90], [p.t, l, 180], [0, p.t, 270]][p.wall], h = p.w / 2;
  const mark = {
    socket: '<path d="M-.1 0A.1 .1 0 0 0 .1 0ZM0 .1V.17"/>', switch: '<circle cy=".07" r=".055"/><path d="M.04 .11L.12 .2"/>',
    riser: '<circle cy=".075" r=".075"/><circle cy=".075" r=".045"/>',
    gas: '<path class="gas" d="M0 -.02L.09 .09L0 .2L-.09 .09Z"/>', sink: `<rect x="${-h}" y=".06" width="${p.w}" height=".42" rx=".1"/><circle cy=".27" r=".035"/>`,
  }[p.type];
  return `<g class="point ${on ? 'on' : ''}" data-point="${i}" transform="translate(${at[0]} ${at[1]}) rotate(${at[2]})"><title>${t('item.' + p.type)}</title>${mark}<rect class="hit" x="${-Math.max(h, .16)}" y="-.18" width="${Math.max(p.w, .32)}" height=".45"/></g>`;
}
function planMarkup(withPhoto, plan = state.plan, sel = withPhoto && state.sel) {
  const { w, l, items, openings } = plan, is = (kind, i) => sel && sel.kind === kind && sel.i === i;
  const layer = it => (it.type === 'rug' ? 0 : isBuilt(it) ? 2 : 1), order = items.map((it, i) => [it, i]).sort((a, b) => layer(a[0]) - layer(b[0]));
  return `<rect x="-.18" y="-.18" width="${w + .36}" height="${l + .36}" fill="#1a2024"/>
    <rect width="${w}" height="${l}" fill="#fff"/>
    ${withPhoto && state.under ? `<image href="${state.under}" width="${w}" height="${l}" preserveAspectRatio="none" opacity="${$('photoOpacity').value}"/>` : ''}
    ${openings.map((o, i) => openingSvg(o, i, is('opening', i), plan)).join('')}
    ${order.map(([it, i]) => itemSvg(it, i, is('item', i), plan)).join('')}
    ${(plan.points || []).map((p, i) => pointSvg(p, i, is('point', i), plan)).join('')}`;
}
const planBox = (plan = state.plan) => {
  const m = Math.max(.35, ...plan.openings.filter(o => o.swing === 'out').map(o => leavesOf(o)[0].w + .1)); // место для двери наружу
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
  if (moving !== true) { drawPower(); drawWater(); drawCountries(); drawKept(); }
  const reading = !!state.reading;
  $('planH').textContent = t(state.flatRoom ? 'flat.roomH' : 'plan.h1');
  $('planLead').textContent = t(state.flatRoom ? 'flat.roomLead' : reading ? 'plan.leadReading' : state.read === 'ok' ? 'plan.leadRead'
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
  const act = (name, on, label = 'plan.' + name) => `<button data-act="${name}" ${on === undefined ? '' : `aria-pressed="${on}"`}>${t(label)}</button>`;
  const dim = (key, label, v) => `<label>${t(label)}<input type="number" data-dim="${key}" min="0" step="1" inputmode="numeric" value="${Math.round(v * 100)}"></label>`;
  const sizes = SIZES[o.type]?.map(v => `<button data-size="${v}" aria-pressed="${Math.abs(o.w - v) < 0.005}">${Math.round(v * 100)}</button>`).join('');
  const { fit: result } = state;
  const verdict = result ? `<p class="fit" role="status">${t('fit.' + result.key, { name: t('item.' + o.type), size: Math.round(result.size * 100), other: Math.round(result.other * 100) })}</p>${
    result.key === 'smaller' ? `<div><button data-act="apply">${t('fit.apply', { size: Math.round(result.other * 100) })}</button></div>` : ''}` : '';
  if (isBuilt(o)) return `<strong>${t('item.' + o.type)}</strong><div>${sizes}</div><div>${dim('w', 'plan.sizeW', o.w)}${dim('d', 'plan.sizeD', o.d)}</div>
    <div>${o.type === 'column' ? act('rotate') : ''}${act('remove')}</div>${blocked().length ? `<div>${act('aside')}</div>` : ''}`;
  if (s.kind === 'item') return `<strong>${t('item.' + o.type)}</strong>
    ${sizes ? `<div>${sizes}</div>` : ''}<div>${dim('w', 'plan.sizeW', o.w)}${dim('d', 'plan.sizeD', o.d)}</div>
    <div>${act('rotate')}${act('remove')}</div>${o.type === 'rug' ? '' : `<div>${act('place')}</div>`}${verdict}`;
  const swing = o.swing || 'in';
  return `<strong>${t('item.' + o.type)}</strong>${sizes ? `<div>${sizes}</div>` : ''}
    <div><label>${t('plan.wall')}<select data-dim="wall">${[0, 1, 2, 3].map(i => `<option value="${i}" ${i === o.wall ? 'selected' : ''}>${t('wall.' + i)}</option>`).join('')}</select></label></div>
    <div>${dim('from', o.wall % 2 ? 'plan.fromTop' : 'plan.fromLeft', o.t - (s.kind === 'point' ? 0 : o.w / 2))}${s.kind === 'point' ? '' : dim('w', 'plan.sizeW', o.w)}</div>
    ${o.type === 'door' ? `<div ${state.room === 'bathroom' ? 'hidden' : ''}><label>${t('door.leads')}<select data-dim="leads">${['', 'bath'].map(k => `<option value="${k}" ${k === (o.leads || '') ? 'selected' : ''}>${t('door.to' + k)}</option>`).join('')}</select></label></div><div>${['in', 'out', 'slide'].map(k => act(k, k === swing, state.room !== 'bathroom' && o.leads === 'bath' && k !== 'slide' ? 'door.b' + k : undefined)).join('')}${swing === 'slide' || o.leaves === 2 ? '' : act('hinge')}</div><div>${swing === 'slide' ? '' : act('double', o.leaves === 2)}${act('glass', !!o.glass)}</div>` : ''}<div>${act('remove')}</div>`;
}

// ---------- объяснение выбранного ----------
/** Что даёт и чему мешает выбранный предмет, дверь или точка. Строки {ok: true | false | null, text}. */
function explain(o, s, plan = state.plan) {
  const { room } = state, lines = [], say = (ok, key, vars) => lines.push({ ok, text: t('tell.' + key, vars) });
  const caused = causedBy(plan, room, s.kind, s.i), has = (...keys) => caused.some(i => keys.includes(i.key));
  for (const it of caused) lines.push({ ok: false, text: `${issueText(it)}. ${fixText(it)}<small>${basis(it)}</small>` });
  if (isBuilt(o)) lines.push(...explainBuilt(plan, o, caused));
  else if (s.kind === 'item') {
    const flat = o.type === 'rug', area = it => it.w * it.d / (plan.w * plan.l) * 100;
    if (!flat && !has('swing', 'doorway', 'overlap', 'big', 'path')) say(true, 'free');
    if (ITEMS[o.type].tall && plan.openings.some(x => x.type === 'window') && !has('window')) say(true, 'window');
    if (['sofa', 'armchair', 'bed', 'crib', 'bunk', 'wardrobe', 'coat', 'console', 'desk', 'kitchen', 'tv', 'shelf', 'chest', 'toilet', 'basin', 'bath', 'shower', 'washer'].includes(o.type)) say(null, 'front', { have: size(frontSpace(plan, o)) });
    const seen = flat ? null : seenFromDoor(plan, o);
    if (seen !== null) say(null, seen ? 'seen' : 'aside');
    for (const x of looks(plan, o)) if (x.key !== 'dark') lines.push({ ok: false, text: t('look2.' + x.key, x.vars) }); // про окно уже сказано выше
    if (['toilet', 'basin', 'bath', 'shower', 'washer'].includes(o.type)) lines.push(drainLine(plan, o));
    for (const [key, at] of CABINETS[o.type] || []) lines.push({ ok: null, text: `<b>${t('cab.' + key)}</b> ${t(['size', 'need', 'extra', 'bad'].includes(key) ? `cab.${o.type}.${key}` : `cab.${key}.text`)}<small>${at ? at.map(a => sourceLink(a) || a).join('; ') : t(key === 'law' ? 'cab.law.note' : 'built.practice')}</small>` });
    if (!flat) say(null, 'floor', { n: num(area(o)), all: num(plan.items.filter(it => it.type !== 'rug' && !isBuilt(it)).reduce((a, it) => a + area(it), 0)) });
  } else if (o.type === 'door') {
    if (!has('swing', 'doors', 'doorway')) say(true, 'doorFree');
    const bath = room !== 'bathroom' && o.leads === 'bath';
    if ((o.swing === 'slide' && !o.glass) || (o.swing === 'out' && !bath)) lines.push({ ok: null, text: t(`way.${o.swing}Now`) });
    lines.push(...doorAdvice(o));
    for (const way of doorWays(plan, s.i).filter(w => !w.now && !(bath && w.swing === 'out'))) {
      const name = t('way.' + way.swing + (way.swing === 'in' ? (o.leaves === 2 ? 'Both' : way.hinge) : '')), bad = way.names.length || way.doors;
      lines.push({ ok: !bad, text: `${name}: ${way.names.length ? t('way.hits', { names: itemNames(way.names) }) : way.doors ? t('way.doors') : t(way.swing === 'in' ? 'way.free' : 'way.' + way.swing + 'Note')}` });
    }
  } else if (o.type === 'window') {
    if (!has('window')) say(true, 'windowFree');
    const glass = plan.openings.filter(x => x.type === 'window').reduce((a, x) => a + x.w * windowHeight(plan.h || ROOM_H), 0);
    say(null, 'glass', { n: num(glass / floorArea(plan) * 100) });
    lines.push({ ok: null, text: `${t('tell.windowForm')}<small>${sourceLink(BUILT.law.pier[0])}</small>` });
  } else {
    if (!caused.length) say(true, 'pointFree');
    say(null, o.type);
    if (o.type === 'sink') lines.push(drainLine(plan, o));
    const gas = plan.points.filter(p => p.type === 'gas');
    if (['socket', 'switch'].includes(o.type) && gas.length) say(null, 'gasFar', { have: size(Math.min(...gas.map(g => between(plan, o, g)))) });
  }
  return `<ul class="tell">${lines.map(x => `<li class="${x.ok === null ? 'info' : x.ok ? 'yes' : 'no'}">${x.text}</li>`).join('')}</ul>`;
}
/** Колонна, выступ или короб: где бывает, зачем, когда не нужна, где мешает, размер, можно ли убрать, что с ней делать. */
function explainBuilt(plan, o, caused) {
  const { type } = o, info = (key, text, at = []) => ({ ok: null, text: `<b>${t('built.' + key)}</b> ${text}${at.length ? `<small>${at.map(a => sourceLink(a) || a).join('; ')}</small>` : ''}` });
  const own = key => t(`built.${type}.${key}`), out = caused.length ? [] : [{ ok: true, text: t('built.free') }], thin = Math.min(o.w, o.d);
  if (type === 'column' && thin < BUILT.thin - 0.005) out.push({ ok: false, text: `${t('built.column.thin', { have: size(thin) })}<small>${sourceLink(BUILT.size)}</small>` });
  out.push(info('size', own('size'), type === 'column' ? [BUILT.size] : [t('built.practice')]));
  for (const key of ['where', 'need', 'extra', 'bad']) out.push(info(key, own(key), key === 'bad' ? [t('built.practice')] : []));
  out.push(info('law', own('law'), [...BUILT.law[type], t('built.edition')]));
  if (type === 'column') out.push(info('niche', own('niche')));
  else {
    // Сколько стены остаётся до угла, двери, окна или другой конструкции с каждой стороны
    const wall = o.rot / 90, side = wall % 2, len = side ? plan.l : plan.w, at = side ? o.y : o.x, stops = [[0, 0], [len, len]];
    for (const x of plan.openings) if (x.wall === wall) stops.push([x.t - x.w / 2, x.t + x.w / 2]);
    for (const x of plan.items) if (x !== o && isBuilt(x) && x.rot === o.rot) { const c = side ? x.y : x.x; stops.push([c - x.w / 2, c + x.w / 2]); }
    const from = Math.max(...stops.filter(p => p[1] <= at).map(p => p[1])), to = Math.min(...stops.filter(p => p[0] >= at).map(p => p[0]));
    const free = [at - o.w / 2 - from, to - at - o.w / 2].filter(v => v >= 0.2).map(size);
    if (free.length) out.push(info('niche', t('built.nicheText', { list: free.join(', '), d: size(o.d) })));
  }
  const m2 = o.w * o.d;
  out.push(info('area', `${t('built.takes', { n: m2.toLocaleString(locale(), { maximumFractionDigits: 2 }), p: num(m2 / (plan.w * plan.l) * 100) })} ${t(type === 'duct' ? 'built.ductArea' : 'built.otherArea')}`, [BUILT.area]));
  return out;
}
/** Сколько до стояка и на сколько опустится труба. Считаем вдоль стен: по двум сторонам угла. */
function drainLine(plan, o) {
  const riser = plan.points.find(p => p.type === 'riser');
  if (!riser) return { ok: null, text: t('tell.noRiser') };
  const [x, y] = wallPoint(plan, riser, 0, 0), [a, b] = o.wall === undefined ? [o.x, o.y] : wallPoint(plan, o, 0, 0), have = Math.abs(a - x) + Math.abs(b - y), { d, k } = DRAIN.of(o.type);
  return { ok: null, text: `${t('tell.drain', { have: size(have), d, k: num(k * 100), drop: Math.max(1, Math.round(have * k * 100)) })}<small>${sourceLink(DRAIN.at)}</small>` };
}
/** В какую сторону двери лучше открываться и по какому документу. Санузел за дверью: «внутрь комнаты» значит из санузла наружу. */
function doorAdvice(o) {
  const here = state.room === 'bathroom'; // смотрим изнутри ванной, а не из комнаты рядом
  if (!here && o.leads !== 'bath') return [{ ok: null, text: t('door.plain') }];
  const swing = o.swing || 'in', good = swing !== (here ? 'in' : 'out');
  return [
    { ok: good, text: `<b>${t(good ? (swing === 'slide' ? 'door.slideGood' : here ? 'door.goodHere' : 'door.good') : 'door.bad')}</b> ${t('door.why')}<small>${sourceLink(DOOR_WHY)}</small>` },
    { ok: null, text: t(here ? 'door.whenHere' : 'door.when') },
    ...BATH_DOOR.map(d => ({ ok: null, text: `${t('door.' + d.key)}<small>${t('level.' + d.level)}. ${sourceLink(d.at)}</small>` })),
    { ok: null, text: `${t('door.lock')}<small>${sourceLink(DOOR_LOCK)}</small>` },
  ];
}
function planChanged() { $('planError').textContent = ''; drawPlan(); save(); }

const LIMITS = { item: [0.3, 5], opening: [0.5, 5], built: [0.1, 2] };
function setSize(o, kind, key, v) {
  o[key] = clamp(v, ...LIMITS[isBuilt(o) ? 'built' : kind]);
  kind === 'item' ? fit(o) : fitOpening(o);
}
function changeDoor(o, act) {
  if (act === 'hinge') o.hinge = o.hinge ? 0 : 1;
  else if (act === 'double') o.leaves = o.leaves === 2 ? 1 : 2;
  else if (act === 'glass') o.glass = !o.glass;
  else o.swing = act;
}
$('selected').onclick = e => {
  const { act, size: preset } = e.target.dataset, s = state.sel;
  if (!s || (!act && !preset)) return;
  const list = listOf(s.kind), o = list[s.i], answer = state.fit;
  state.fit = null;
  if (preset) setSize(o, s.kind, 'w', +preset);
  if (preset && o.type === 'column') setSize(o, s.kind, 'd', +preset); // обычно квадратная
  if (act === 'aside') stepAside();
  if (act === 'rotate') { for (let k = 0; k < 8; k++) { o.rot = (o.rot + 45) % 360; if (roomy(o)) break; } fit(o); } // длинный предмет не разворачиваем сквозь стену
  if (act === 'remove') { list.splice(s.i, 1); state.sel = null; }
  if (['hinge', 'in', 'out', 'slide', 'double', 'glass'].includes(act)) changeDoor(o, act);
  if (act === 'apply') { Object.assign(o, answer.spot, { w: answer.other }); state.fit = { key: 'yes', size: o.w }; }
  if (act === 'place') tryFit(o);
  planChanged();
};
$('selected').onchange = e => {
  const key = e.target.dataset.dim, s = state.sel, v = +e.target.value;
  if (!key || !s) return;
  const o = listOf(s.kind)[s.i], point = s.kind === 'point';
  state.fit = null;
  if (key === 'leads') { if (e.target.value) o.leads = e.target.value; else delete o.leads; }
  else if (key === 'wall') { o.wall = v; point ? fitPoint(o) : fitOpening(o); }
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

/** Новый предмет наехал на мебель или дверь: расставляем заново, с меньшими размерами. Не вышло, значит, не ставим. */
function makeWay(it) {
  const rough = plan => checkPlan(plan, state.room).issues.filter(i => ['overlap', 'doorway', 'swing', 'big'].includes(i.key)).length, before = { ...state.plan, items: state.plan.items.filter(o => o !== it) };
  if (rough(state.plan) <= rough(before)) return;
  const n = before.items.filter(o => o.type === it.type).length + 1, { list: [{ own, advice }], plan } = judgeAll(before, state.room, [{ text: '', what: it.type, where: 'auto', size: 0, n }]);
  if (own.nofit || own.fewer || advice?.dropped?.length || rough(plan) > rough(before)) { state.plan = before; state.sel = state.fit = null; return it.type; }
  state.plan = plan;
  state.sel = { kind: 'item', i: plan.items.map(o => o.type).lastIndexOf(it.type) };
  state.fit = { key: 'rebuilt', size: plan.items[state.sel.i].w };
}

// ---------- проверка по нормам ----------
const amount = (v, unit) => (unit === 'm2' ? `${num(v)} ${t('m2')}` : size(v));
const BY_BUILT = ['overlap', 'doorway', 'swing', 'window', 'pointHidden']; // причина не мебель, а сама конструкция: слова другие
const wording = it => it.key + (it.built && BY_BUILT.includes(it.key) ? 'B' : ''), fixText = it => t('fix.' + wording(it));
const issueText = it => t('issue.' + wording(it), { names: itemNames(it.names || []), have: amount(it.vars.have, it.vars.unit), need: amount(it.vars.need, it.vars.unit) });
/** Переставляет мебель на плане так, чтобы замечаний не осталось. Отпечаток плана: чтобы не обещать это второй раз. */
$('conform').onclick = () => {
  const items = conform(state.plan, state.room, keptTypes());
  if (items) { state.plan.items = items; state.sel = null; }
  // Стало лучше, но что-то осталось: второй раз кнопка не поможет, говорим, что делать дальше
  if (!items || checkPlan(state.plan, state.room).issues.some(i => i.zone || i.names)) state.noFix = planPrint(state.plan);
  drawPlan(); save();
};
function drawCheck({ rules, issues }) {
  const { std } = state.plan, movable = issues.some(i => i.zone || i.names), tried = state.noFix === planPrint(state.plan);
  $('conform').hidden = !movable || tried || state.plan.items.every(isBuilt);
  $('conformNote').textContent = movable && tried ? t('conform.no') : '';
  $('checkBadge').textContent = issues.length || '✓';
  $('checkBadge').className = issues.length ? 'warn' : 'fine-ok';
  $('checkTitle').textContent = issues.length ? t('check.count', { n: issues.length }) : t('check.ok');
  $('stdSwitch').value = std;
  $('stdNote').innerHTML = t('stdNote.' + std) + (STANDARDS[std].url ? ` <a href="${STANDARDS[std].url}" target="_blank" rel="noopener">${t('check.source')}</a>` : '');
  $('issues').innerHTML = issues.map((it, i) => {
    return `<li class="${it.level}"><i>${i + 1}</i><div><strong>${issueText(it)}</strong><p>${fixText(it)}</p>${
      it.fix ? `<div class="fixes">${it.fix.filter(f => f !== (it.door.swing || 'in')).map(f => `<button data-fix="${f}" data-door="${state.plan.openings.indexOf(it.door)}">${t('plan.' + f)}</button>`).join('')}</div>` : ''}
      <small>${basis(it)}</small></div></li>`;
  }).join('');
  if ($('ruleTable').contains(document.activeElement)) return; // не сбиваем ввод своих размеров
  const show = (k, v) => (k === 'glazing' ? `${num(v * 100)} %` : amount(v, k.startsWith('area') ? 'm2' : ''));
  $('ruleTable').innerHTML = RULES.filter(k => std === 'custom' || rules[k]).map(k => {
    const area = k.startsWith('area'), unit = k === 'glazing' ? '%' : t(area ? 'm2' : 'cm');
    if (std !== 'custom') return `<div>${t('rule.' + k)}<small>${t('level.' + rules[k].level)}. ${sourceLink(rules[k].at)}</small></div><b>${show(k, rules[k].v)}</b>`;
    const v = state.plan.own[k], id = 'own-' + k;
    return `<label for="${id}">${t('rule.' + k)}, ${unit}</label><input id="${id}" type="number" min="0" step="any" inputmode="decimal" data-own="${k}" value="${v ? Math.round(v * (area ? 1 : 100) * 10) / 10 : ''}">`;
  }).join('');
}
const lightSummary = () => t(LIGHT[state.room].lux ? 'light.sum' : 'light.tone', { lux: LIGHT[state.room].lux, lm: LIGHT[state.room].lux && num(lumens(state.room, roomArea())), k: LIGHT[state.room].kelvin });
function drawLight() {
  const { layers, at } = LIGHT[state.room];
  $('lightTitle').textContent = t('light.h', { room: roomName() });
  $('lightSum').textContent = lightSummary() + (at ? ` (${at})` : '');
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
function drawWater() {
  const riser = state.plan.points?.some(p => p.type === 'riser');
  $('waterSum').textContent = t(riser ? 'water.has' : 'water.none');
  $('waterList').innerHTML = WATER.map(([key, docs]) => `<li class="info"><b>${t('water.' + key)}</b> ${t(`water.${key}Text`)}<small>${docs.map(sourceLink).join('; ')}</small></li>`).join('');
}
$('placePower').onclick = () => { state.plan.points = placePower(state.plan, state.room); state.sel = null; planChanged(); };

// ---------- один план, разные страны ----------
function drawCountries() {
  const name = k => t('short.' + k);
  $('countries').innerHTML = byCountry(state.plan, state.room).map(({ std, must, soft }) => `<li class="${must.length ? 'no' : soft.length ? 'yes' : 'yes clean'}"><button type="button" data-std="${std}" aria-pressed="${std === state.plan.std}">${t('std.' + std)}</button>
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
  const stage = $('sheetScroll');
  if (!stage.scrollLeft) stage.scrollLeft = (stage.scrollWidth - stage.clientWidth) / 2; // на телефоне сразу видна середина комнаты
  swipeEdges(stage);
}
function swipeEdges({ scrollLeft: at, scrollWidth, clientWidth, style }) { // бледный край там, где чертёж продолжается
  const px = v => `${Math.min(36, Math.max(0, v))}px`;
  style.setProperty('--l', px(at));
  style.setProperty('--r', px(scrollWidth - clientWidth - at));
}
document.addEventListener('scroll', e => { if (e.target.classList?.contains('swipe')) swipeEdges(e.target); }, true);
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
let dxfRooms = []; // комнаты открытого чертежа, пока одну не выбрали
function dxfNote(text) {
  document.querySelectorAll('[data-dxf-note]').forEach(el => { el.textContent = text; });
  dxfRooms = [];
  drawDxfRooms();
}
function drawDxfRooms() {
  document.querySelectorAll('[data-dxf-rooms]').forEach(el => {
    el.innerHTML = dxfRooms.length ? `<h2>${t('dxf.pick', { n: dxfRooms.length })}</h2><p>${t('dxf.pickLead')}</p>${el.closest('#photo') ? `<p><button type="button" class="primary" data-dxf-flat>${t('pick.flat')}</button></p>` : ''}<div>${dxfRooms.map((r, i) =>
      `<button type="button" data-dxf-room="${i}"><svg viewBox="${planBox(r)}" aria-hidden="true">${planMarkup(false, r)}</svg><b>${esc(r.label || (r.room ? t('room.' + r.room) : t('dxf.nth', { n: i + 1 })))}</b><span>${sizeM(r)}</span></button>`).join('')}</div>` : '';
  });
}
const metres = v => v.toLocaleString(locale(), { maximumFractionDigits: 2 }), sizeM = ({ w, l }) => `${metres(w)} × ${metres(l)} ${t('m')}`;
async function openDxf(e) {
  const file = e.target.files[0], message = state.screen === 'plan' ? $('planError') : $('photoError');
  e.target.value = '';
  if (!file) return;
  message.textContent = '';
  dxfNote('');
  try {
    const rooms = dxfToPlans(decodeDxf(await file.arrayBuffer()));
    if (rooms.length === 1) return useDxfRoom(rooms[0]);
    dxfRooms = rooms;
    drawDxfRooms();
    document.querySelector(`#${state.screen} [data-dxf-rooms]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (err) {
    if (!err.reason) console.error(err);
    message.textContent = t('dxf.' + (err.reason || 'format'), { w: metres(err.w || 0), l: metres(err.l || 0) });
  }
}
function useDxfRoom({ w, l, items, openings, points, room, rough, unknown }) {
  const onPlan = state.screen === 'plan';
  stopReading(); state.read = null; // план из чертежа важнее чтения наброска
  Object.assign(state.plan, { w, l, items, openings, points });
  items.forEach(fit); openings.forEach(fitOpening); points.forEach(fitPoint);
  state.sel = state.fit = null;
  $('roomW').value = w; $('roomL').value = l;
  if (room) { state.room = room; $('briefForm').elements.room.value = room; }
  state.variants = []; state.fav = null; state.run++;
  if (onPlan) {
    state.under = straighten(state.photo, state.quad, w, l);
    planChanged(); markSteps();
    $('planView').scrollIntoView({ behavior: 'smooth', block: 'center' });
  } else {
    ({ canvas: state.photo, quad: state.quad } = samplePhoto(state.plan));
    state.isSample = state.imported = true;
    go('brief');
  }
  dxfNote([t('dxf.done', { w: metres(w), l: metres(l), o: openings.length, f: items.filter(it => !isBuilt(it)).length }), items.some(isBuilt) && t('dxf.built', { n: items.filter(isBuilt).length }), rough && t('dxf.rough'), unknown && t('dxf.unknown', { n: unknown })].filter(Boolean).join(' '));
}
document.querySelectorAll('[data-dxf-rooms]').forEach(el => {
  el.onclick = e => { if (e.target.closest('[data-dxf-flat]')) return startFlat(flatFromDxf(dxfRooms)); const b = e.target.closest('[data-dxf-room]'); if (b) useDxfRoom(dxfRooms[b.dataset.dxfRoom]); };
});
document.querySelectorAll('[data-dxf]').forEach(el => { el.onchange = openDxf; });
$('palette').onclick = e => {
  const type = e.target.closest('[data-add]')?.dataset.add, { w, l, items, openings } = state.plan;
  let refused = '';
  if (!type) return;
  if (ITEMS[type]) {
    const long = Math.max(w, l) - 0.04, it = { type, x: w / 2, y: l / 2, rot: 0, w: Math.min(ITEMS[type].w, long), d: Math.min(ITEMS[type].d, Math.min(w, l) - 0.04) };
    if (!roomy(it)) it.rot = 90;
    fit(it);
    items.push(it);
    state.sel = { kind: 'item', i: items.length - 1 }; state.fit = null;
    if (isBuilt(it)) { const spot = findPlace(state.plan, state.room, it); if (spot) fit(Object.assign(it, { x: spot.x, y: spot.y, rot: spot.rot })); }
    else if (type !== 'rug') { tryFit(it); if (state.fit.key === 'no') refused = makeWay(it); }
  } else if (POINTS[type]) {
    state.plan.points.push(fitPoint({ type, wall: 0, t: w / 2, w: POINTS[type].w }));
    state.sel = { kind: 'point', i: state.plan.points.length - 1 };
  } else {
    openings.push(fitOpening({ type, wall: 0, t: w / 2, w: OPENINGS[type].w }));
    state.sel = { kind: 'opening', i: openings.length - 1 };
  }
  planChanged();
  if (refused) $('planError').textContent = t('talk.nofit', { name: t('item.' + refused) });
};
$('autofill').onclick = () => { // в квартире двери и окна общие с соседями: меняем только мебель
  if (state.flatRoom) { state.plan.items = furnish(state.room, state.plan); state.sel = state.fit = null; } else template(); state.read = null; planChanged(); };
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
// У части вариантов та же мебель стоит иначе (arrange.js). Если план с тех пор правили, такой вариант возвращается к плану
const planOf = v => (v?.moved && v.movedFrom === planPrint(state.plan) ? { ...state.plan, items: v.moved } : state.plan);
const draw = v => renderRoom(planOf(v), STYLES[v.style], v.look, v.corner);

/** Оформление четырёх вариантов: от ИИ, а если его нет или он не ответил, из подборок. null, пока ждали, всё изменилось. */
async function designs(run, more) {
  const { room, style, plan, wishes, client } = state, wet = isWet(plan), words = wishWords(wishes, client), who = household(wishes), personally = style === 'own';
  if (state.room === 'kids' && !words.some(k => ['dark', 'black', 'no dark'].includes(k))) words.push('no dark'); // чёрную детскую предлагаем, только если о ней просили
  const key = JSON.stringify([room, style, wishes, [...new Set(plan.items.map(it => it.type))].sort()]);
  state.noIdeas = false;
  if (!more && state.ideas?.key === key) return structuredClone(state.ideas); // мебель только передвинули: оформление то же
  if (more) state.seed++;
  const bases = personally ? baseStyles(words, state.seed - state.firstSeed) : [style, style, style, style];
  const from = bases.map((k, i) => (personally ? nearest(STYLES[k].variants, words, i) : i)), looks = bases.map((k, i) => lookOf(k, from[i], wet));
  const fit = list => {
    if (!list) return null;
    const out = list.map((look, i) => suit(look, words, bases[i], i, wet));
    return homeLooks(personally ? personal(out, words, wet).map((look, i) => explained(look, words, who, bases[i], from[i])) : out, who);
  };
  const base = () => { // «Свой стиль»: основы разные, поэтому повторы стены, окна и столов убирает та же проверка, что и для ИИ
    const list = looks.map((look, i) => ownDesign(bases[i], i, plan, look, state.seed));
    return personally ? cleanDesigns(list.map(() => ({})), bases, plan, looks) || list : list;
  }, own = () => fit(base());
  let list = null;
  if (state.canDesign) {
    const avoid = more ? state.shown.slice(-12) : [];
    state.designing = run;
    drawVariants();
    try { list = fit(cleanDesigns(await askDesigns({ room, style, plan, wishes, client, avoid }), bases, plan, looks)); } catch (err) { console.error(err); }
    if (run !== state.run) return null;
    state.designing = 0;
    state.noIdeas = !list;
  }
  const ready = { key, bases, list: list || own() };
  if (list || !state.canDesign) state.ideas = structuredClone(ready); // без ответа ИИ в следующий раз спросим снова
  return ready;
}
/** Подпись варианта «Свой стиль»: какие слова клиента взяли и на что похожи формы. */
function explained(look, words, who, base, k) {
  const each = make => Object.fromEntries(['en', 'ru', 'az'].map(to => [to, make(to)]));
  const said = to => [...words.filter(w => !w.startsWith('no ') && !['pets', 'children'].includes(w)).map(w => t('word.' + w, {}, to)), ...words.filter(w => w.startsWith('no ')).map(w => t('word.no', { w: t('word.' + w.slice(3), {}, to) }, to)), ...who.map(w => t('home.' + w, {}, to).toLocaleLowerCase(to))].join(', ');
  const name = look.name || each(to => t(`look.${base}.${k}`, {}, to));
  return { ...look, name, why: look.why || each(to => (said(to) ? `${t('home.from', { list: said(to) }, to)} ` : '') + t('home.near', { style: t('style.' + base, {}, to) }, to)) };
}

/** Что клиент решил оставить по-своему, хотя есть замечания. */
const keptTypes = () => (state.verdicts || []).filter(v => v.choice === 'own' && v.ask.what && !v.own.missing).map(v => v.ask.what);
/** Расстановка и ракурс каждого из четырёх вариантов. */
function arrangements(more) {
  // Каждый вариант рисуем по нормам. Точный план из AutoCAD и то, что клиент просил оставить по-своему, не двигаем
  const fixed = state.imported ? null : conform(state.plan, state.room, keptTypes()), plan = fixed ? { ...state.plan, items: fixed } : state.plan;
  // Третий и четвёртый варианты предлагают другую расстановку. Точный план из AutoCAD и план, исправленный по пожеланиям, не трогаем
  const placed = state.verdicts?.some(v => !v.own.missing && !v.own.same) || (state.base && planPrint(state.base) !== planPrint(state.plan)); // пожелание о расстановке
  const moves = state.imported || placed ? [] : rearrange(plan, state.room), from = planPrint(state.plan);
  if (more && state.seed % 2) moves.reverse();
  // В ванной смена цвета с той же точки выглядит как одна и та же картинка, поэтому виды там чередуются
  const views = isWet(plan) ? viewCorners(plan) : [bestCorner(plan)], used = [];
  return [0, 1, 2, 3].map(i => {
    const items = moves[i - 2], wide = items ? viewCorners({ ...state.plan, items }) : views;
    const at = !items ? wide[i % wide.length] : (isWet(state.plan) ? wide.find(c => !used.includes(c)) : null) ?? wide[0];
    if (items) used.push(at);
    return items || fixed ? { moved: items || fixed, movedFrom: from, fixed: !!fixed, corner: at } : { corner: at };
  });
}
async function generate(more) {
  more = more === true;
  if (state.plan.items.every(isBuilt)) {
    $('planError').textContent = t('plan.empty');
    return;
  }
  const run = ++state.run, personally = state.style === 'own';
  state.firstSeed ??= state.seed;
  // «Другие идеи»: понравившийся вариант остаётся на месте
  const keep = more && state.fav !== null ? { i: state.fav, v: state.variants[state.fav] } : null;
  state.shown = more ? [...state.shown || [], ...state.variants.map((_, i) => lookName(i, 'en').slice(0, 60))] : [];
  if (!keep) state.fav = null;
  let places = [];
  const fill = ({ list, bases }) => { state.variants = list.map((look, i) => (keep?.i === i ? keep.v : { style: bases[i], own: personally, look, base: structuredClone(look), ...places[i], url: null, photo: null, busy: false })); };
  const own = () => {
    const bases = personally ? baseStyles(wishWords(state.wishes, state.client)) : Array(4).fill(state.style);
    return { bases, list: bases.map((k, i) => ({ ...lookOf(k, i, isWet(state.plan)), ...(personally && { name: Object.fromEntries(['en', 'ru', 'az'].map(to => [to, t('home.idea', { n: i + 1 }, to)])) }) })) };
  };
  fill(own());
  $('resultError').textContent = '';
  // Сначала показываем экран вариантов, потом считаем расстановки: на слабом компьютере это секунды
  go('result');
  drawVariants();
  try {
    await tick();
    if (run !== state.run) return;
    places = arrangements(more);
    fill(own());
    drawVariants();
    const list = await designs(run, more);
    if (!list) return;
    fill(list);
    drawVariants();
    await Promise.all(state.variants.map(v => loadAssets(state.plan, v.style, [v.look])));
    for (const v of state.variants) {
      await tick();
      if (run !== state.run) return;
      if (v.url) continue;
      v.url = await draw(v);
      drawVariants();
    }
    save();
    autoPhotos();
  } catch (err) {
    console.error(err);
    $('resultError').textContent = t(err.reason === 'graphics' ? 'error.graphics' : 'result.error');
  }
}
$('generate').onclick = () => generate();
$('moreIdeas').onclick = () => generate(true);
$('styleSwitch').onchange = e => {
  state.style = e.target.value;
  $('briefForm').elements.style.value = state.style;
  if (state.style === 'own' && !askLines().length) return go('talk'); // без слов клиента собирать не из чего
  generate();
};

const shown = v => v.photo || v.preview || v.url;
const busyText = v => (state.ai ? t('ai.busy') : t('trace.busy', { n: Math.round((v.progress || 0) * 100) }));

const ICON360 = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.500 16.300C4.700 15.700 2 14 2 12c0-2.800 4.500-5 10-5s10 2.200 10 5-4.500 5-10 5M14.500 14l-3 3 3 3"/></svg>360°';
/** Осмотреться внутри варианта. День и вечер в просмотре сам вариант не меняют. */
function look360(i, error) {
  const v = state.variants[i], plan = structuredClone(planOf(v)), spots = standSpots(plan);
  openAround({
    title: lookName(i), evening: !!v.look.evening, start: 0,
    links: from => spots.map((p, to) => ({ to, x: p.x - spots[from].x, z: p.z - spots[from].z })).filter(k => k.to !== from && inSight(plan, spots[from], spots[k.to])),
    render: async (ids, evening, options) => {
      const look = structuredClone(v.look);
      if (!!look.evening !== evening) setEvening(look, evening);
      await loadAssets(state.plan, v.style, [look]);
      return renderAround(plan, STYLES[v.style], look, v.corner, { ...options, places: ids.map(k => spots[k]) });
    },
    onError: err => { console.error(err); $(error).textContent = t(err.reason === 'graphics' ? 'error.graphics' : 'result.error'); },
    onClose: () => { autoPhotos(); document.querySelector(state.screen === 'detail' ? '#detail360' : `[data-around="${i}"]`)?.focus({ preventScroll: true }); },
  });
}
setupAround();
$('detail360').onclick = () => look360(state.open, 'detailError');
const movedNote = v => (planOf(v) !== state.plan ? `<p class="why">${t(v.fixed ? 'design.fixed' : 'design.moved')}</p>` : '');
function drawVariants() {
  const { variants } = state;
  markSteps();
  const thinking = !!state.designing && state.designing === state.run;
  $('resultLead').textContent = t(thinking ? 'design.busy' : state.ai ? 'result.leadAi' : 'result.lead');
  $('designNote').textContent = state.noIdeas ? t('design.none') : '';
  $('moreIdeas').disabled = thinking || !variants.length || variants.some(v => !v.url);
  $('traceHint').hidden = state.ai || variants.every(v => v.photo);
  $('photoAll').hidden = !manual();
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
    <article class="variant ${state.fav === i ? 'fav' : ''}"><div class="shot">
      <button class="open ${v.busy ? 'busy' : ''}" data-open="${i}" data-busy="${busyText(v)}" ${v.url ? '' : 'disabled'} aria-label="${t('result.open', { name: lookName(i) })}">${v.url ? `<img src="${shown(v)}" alt="">` : t('result.wait')}</button>
      <footer>${lookName(i)}<button class="like" data-like="${i}" aria-pressed="${state.fav === i}" ${v.url ? '' : 'disabled'}>${t(state.fav === i ? 'result.liked' : 'result.like')}</button></footer>
      <button class="look360" type="button" data-around="${i}" ${v.url ? '' : 'disabled'} aria-label="${t('around.open', { name: lookName(i) })}">${ICON360}</button></div>
      ${v.look.why ? `<p class="why">${v.look.why[getLang()]}</p>` : ''}${movedNote(v)}
    </article>`).join('');
}

// Фотореалистичная версия. Без ключа ИИ: честный расчёт света на этом устройстве, бесплатно.
let queue = Promise.resolve(); // видеокарта считает по одной картинке
function addPhoto(v) {
  const source = v.url, run = state.run, i = state.variants.indexOf(v);
  // Пока считали, вариант изменили или открыли другую встречу
  const signal = { get aborted() { return v.url !== source || run !== state.run || yields(v); } };
  v.busy = true; v.progress = 0;
  refresh();
  const job = queue.then(async () => {
    try {
      if (signal.aborted) return;
      if (!state.ai) await loadAssets(state.plan, v.style, [v.look]);
      const photo = state.ai
        ? await makePhoto(source, {
          room: t('room.' + state.room, {}, 'en'), style: t('style.' + v.style, {}, 'en'),
          look: lookName(i, 'en'), evening: !!v.look.evening, wishes: wishText(state.wishes, state.client),
        })
        : await traceRoom(structuredClone(planOf(v)), STYLES[v.style], { ...v.look }, v.corner, {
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
  if (state.screen === 'summary' && offerIndex() === i) {
    $('sumDoc').querySelector('.sum-busy').textContent = busyText(v);
    $('sumDoc').querySelector('img').src = shown(v);
  }
  for (const f of frames) if (f) { f.dataset.busy = busyText(v); f.querySelector('img').src = shown(v); }
}
function refresh() {
  drawVariants();
  if (state.screen === 'detail') drawDetail();
  if (state.screen === 'offer') drawOfferDoc();
  if (state.screen === 'summary') drawSummary();
}
function photoFailed(err) {
  console.error(err);
  const key = { key: 'ai.errorKey', limit: 'ai.errorLimit', graphics: 'error.graphics' }[err.reason] || 'ai.error';
  $('resultError').textContent = $('detailError').textContent = t(key);
}
// Без ключа ИИ фотореалистичные картинки считаются сами, по одной. С ключом каждая стоит денег, поэтому только по кнопке.
let autoOn = false, autoFailed = false;
const manual = () => state.ai || autoFailed;
const openOne = () => (state.screen === 'detail' ? state.variants[state.open] : null);
/** Уступить очередь варианту, который клиент сейчас смотрит, если этот посчитан меньше чем наполовину. */
const yields = v => { if (isAround()) return autoOn && v.progress < 0.5; const now = openOne(); return autoOn && !!now && now !== v && !!now.url && !now.photo && v.progress < 0.5; };
async function autoPhotos() {
  if (autoOn || manual() || isAround()) return;
  autoOn = true;
  const waits = v => v && v.url && !v.photo && !v.busy;
  try {
    for (let v; !manual() && !isAround() && (v = [openOne(), ...state.variants].find(waits));) await addPhoto(v);
  } catch (err) { autoFailed = true; photoFailed(err); refresh(); } finally { autoOn = false; }
}
$('photoAll').onclick = async () => {
  autoFailed = false;
  if (!state.ai) { $('resultError').textContent = ''; drawVariants(); return autoPhotos(); }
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
    for (const v of todo) { if (light) setEvening(v.look, light === '1'); else v.corner = +corner; }
    for (const v of todo) {
      if (run !== state.run) return;
      await redraw(v);
      drawVariants();
    }
    autoPhotos();
    $('result').querySelector('.looks ' + same)?.focus(); // кнопки перерисованы, возвращаем фокус
  } catch (err) {
    console.error(err);
    $('resultError').textContent = t(err.reason === 'graphics' ? 'error.graphics' : 'result.error');
  }
};
$('variants').onclick = e => {
  const around = e.target.closest('[data-around]');
  if (around) return look360(+around.dataset.around, 'resultError');
  const open = e.target.closest('[data-open]'), like = e.target.closest('[data-like]');
  if (like) { const i = +like.dataset.like; state.fav = state.fav === i ? null : i; save(); if (state.fav === null) drawVariants(); else go('summary'); }
  if (open) { state.open = +open.dataset.open; go('detail'); drawDetail(); }
};

// ---------- один вариант ----------
// Раздел: [что меняем, варианты, предметы, для которых это видно]. dry и wet: только сухие комнаты или только ванная
const WALL_TILES = ['marble', 'large', 'medium', 'subway', 'small', 'stacked', 'zellige', 'pattern', 'terrazzo', 'cement', 'woodtile'];
const matName = (key, c) => t(`mat.${key.startsWith('tile') ? 'tile' : key}.${c}`);
const TWEAKS = {
  walls: [
    ['wall', ['#f4f3ef', '#e8e0d2', '#d8dcd6', '#c9d3da', '#cbb9a3', '#8d9089']],
    ['accent', ['#efeeea', '#c9c0b1', '#7f8f86', '#2f5748', '#2d425f', '#a85a3f']],
    ['feature', DECOR.feature, 'dry'],
    ['windows', DECOR.windows, ['window']],
    ['tile', WALL_TILES, 'wet'],
    ['tile2', WALL_TILES, 'wet'],
  ],
  floors: [
    ['floor', ['planks', 'herringbone', 'concrete', 'tile'], 'dry'],
    ['tileFloor', ['large', 'marble', 'checker', 'hex', 'terrazzo', 'pattern', 'cement', 'woodtile'], 'wet'],
    ['floorColor', ['#d9c19c', '#b98f60', '#8a5d3a', '#5a4030', '#b5b2ac', '#77787a']],
  ],
  furniture: [
    ['form.sofa', Object.keys(FORMS.sofa), ['sofa']],
    ['form.dining', Object.keys(FORMS.dining), ['dining']],
    ['form.chest', Object.keys(FORMS.chest), ['chest']],
    ['sofa', ['#e2ded3', '#a9b0b0', '#4a4f55', '#7a4a2c', '#5b6f5a', '#2f5272'], ['sofa', 'bed']],
    ['wood', ['#e0c9a3', '#c49a68', '#8f623d', '#5b3d2b', '#f0eee9', '#3c4a45'], ['bed', 'crib', 'bunk', 'toys', 'coat', 'console', 'wardrobe', 'kitchen', 'basin', 'tv', 'dining', 'coffee', 'night', 'shelf', 'chest', 'desk']],
  ],
  hard: [
    ['stone', ['#d9d6d0', '#f3f2ef', '#b9a88f', '#8c9390', '#3b3c3e', '#5d6f62'], ['kitchen', 'basin']],
    ['metal', ['#c8ccd0', '#1d1e20', '#b8935a', '#8a5a3c', '#e8e6e1', '#6d7073']],
  ],
  lighting: [
    ['ledMode', ['on', 'off']],
    ['led', ['#ffb36b', '#ffffff', '#2f7dff', '#19d3e6', '#8a5cff', '#ff4fa0', '#ff4a3a', '#8be02f']],
    ['ledFurn', ['white', 'warm', 'same', 'off'], ['bed', 'basin', 'bath', 'kitchen', 'tv', 'wardrobe', 'shelf', 'chest']],
    ['mirror', ['round', 'oval', 'rect', 'arch', 'pointed', 'deco', 'grid', 'rattan'], ['basin']],
  ],
  textiles: [
    ['rug', ['#e9e6de', '#cfc4b0', '#9aa39b', '#7d8894', '#a56a50', '#3f4347'], ['rug', 'window']],
    ['pop', ['#d9a441', '#26465a', '#55684b', '#8f2f3a', '#c8b8a4', '#2b2c2e'], ['sofa', 'bed', 'crib', 'bunk', 'toys']],
  ],
};
const isColor = c => c.startsWith('#');
/** Исходные материалы варианта: цвета из каталога, отделка из стиля. */
const looksOwn = v => ({ stone: '#d9d6d0', tile: 'medium', ...STYLES[v.style], ...(v.base || lookOf(v.style, state.variants.indexOf(v), isWet(state.plan))) });
const valueOf = (look, key) => (key.startsWith('form.') ? look.set?.[key.slice(5)] : look[key]);
/** Какие категории видны в этой комнате. */
function tweaksFor(v) {
  const { items, openings } = state.plan, has = [...items, ...openings].map(o => o.type), wet = ['toilet', 'bath', 'shower'].some(k => has.includes(k));
  const fixed = fixedItems(v.style, v.look); // у готовых моделей обивка своего цвета
  const fits = (on, key) => !on || (Array.isArray(on) ? on.some(k => has.includes(k) && !(key === 'sofa' && fixed.includes(k))) : on === (wet ? 'wet' : 'dry'));
  return Object.entries(TWEAKS).map(([group, rows]) => [group, rows.filter(r => fits(r[2], r[0]))]).filter(g => g[1].length);
}
const openTweaks = new Set(['walls', 'floors', 'furniture', 'lighting']);
$('tweaks').addEventListener('toggle', e => { const g = e.target.dataset.group; if (g) openTweaks[e.target.open ? 'add' : 'delete'](g); }, true);
function drawDetail() {
  const v = state.variants[state.open], fav = state.fav === state.open;
  $('detailTitle').textContent = lookName(state.open);
  $('detailImg').src = shown(v);
  $('detailImg').alt = `${roomName()}, ${styleName(v)}, ${lookName(state.open)}`;
  $('detail360').innerHTML = ICON360; $('detail360').disabled = !v.url;
  $('detail360').setAttribute('aria-label', t('around.open', { name: lookName(state.open) }));
  $('detailFrame').classList.toggle('busy', v.busy);
  $('detailFrame').dataset.busy = busyText(v);
  $('detailInfo').innerHTML = infoMarkup(v);
  const own = looksOwn(v), chosen = key => valueOf(v.look, key) || valueOf(own, key);
  const swatch = (key, c, i) => `<button data-key="${key}" data-color="${c}" style="--c:${c}" aria-pressed="${chosen(key) === c}" aria-label="${t('detail.' + key)}: ${i ? t('detail.color', { n: i + 1 }) : t('detail.original')}"></button>`;
  const kind = (key, c) => `<button data-key="${key}" data-color="${c}" aria-pressed="${chosen(key) === c}">${matName(key, c)}</button>`;
  $('tweaks').innerHTML = tweaksFor(v).map(([group, rows]) => `<details data-group="${group}" ${openTweaks.has(group) ? 'open' : ''}><summary>${t('mat.' + group)}</summary>${rows.map(([key, list]) => {
    const first = valueOf(own, key), all = [...(first ? [first] : []), ...list.filter(c => c !== first)], colors = isColor(list[0]);
    return `<h2>${t('detail.' + key)}</h2><div class="${colors ? 'swatches' : 'segments'}">${all.map((c, i) => (colors ? swatch(key, c, i) : kind(key, c))).join('')}</div>`;
  }).join('')}</details>`).join('') +
    `<h2>${t('detail.light')}</h2><div class="segments"><button data-light="0" aria-pressed="${!v.look.evening}">${t('detail.day')}</button><button data-light="1" aria-pressed="${!!v.look.evening}">${t('detail.evening')}</button></div>
     <h2>${t('detail.view')}</h2><div class="segments">${[0, 1, 2, 3].map(i => `<button data-corner="${i}" aria-pressed="${v.corner === i}" aria-label="${t('detail.view')} ${i + 1}">${i + 1}</button>`).join('')}</div>
     <div class="actions">${manual() ? `<button data-do="photo" class="primary" ${v.photo || v.busy ? 'disabled' : ''}>${t('ai.one')}</button>` : ''}
     <button class="like" data-do="like" aria-pressed="${fav}">${t(fav ? 'detail.liked' : 'detail.like')}</button>
     <button data-do="summary">${t('sum.go')}</button>
     <button data-do="save">${t('detail.save')}</button><button data-do="print">${t('detail.print')}</button></div>`;
}
$('tweaks').onclick = async e => {
  const b = e.target.closest('button'), v = state.variants[state.open];
  if (!b) return;
  const d = b.dataset;
  $('detailError').textContent = '';
  if (d.do === 'photo') return addPhoto(v).catch(photoFailed);
  if (d.do === 'like') { state.fav = state.fav === state.open ? null : state.open; save(); return state.fav === null ? drawDetail() : go('summary'); }
  if (d.do === 'save') {
    const a = document.createElement('a');
    a.href = shown(v); a.download = `${roomName()}, ${lookName(state.open)}.${shown(v).startsWith('data:image/png') ? 'png' : 'jpg'}`;
    return a.click();
  }
  if (d.do === 'summary') { state.fav = state.open; save(); return go('summary'); }
  if (d.do === 'print') return printSheet(v);
  if (!d.key && !d.light && !d.corner) return;
  if (d.key) {
    const same = d.color === valueOf(looksOwn(v), d.key); // вернули исходное
    if (d.key.startsWith('form.')) v.look.set = { ...v.look.set, [d.key.slice(5)]: d.color };
    else v.look[d.key] = d.color;
    v.look.own = { ...v.look.own, [d.key]: !same };
    if (v.look.dayLed) delete v.look.dayLed[d.key]; // клиент решил сам: днём не возвращаем прежнее
    if (d.key === 'led') v.look.ledMode = 'on'; // выбрали цвет подсветки: значит, она нужна
  }
  if (d.light) setEvening(v.look, d.light === '1');
  if (d.corner) v.corner = +d.corner;
  try { await redraw(v); } catch (err) { return photoFailed(err); }
  drawDetail();
  $('tweaks').querySelector(d.key ? `[data-key="${d.key}"][data-color="${d.color}"]` : d.light ? `[data-light="${d.light}"]` : `[data-corner="${d.corner}"]`)?.focus({ preventScroll: true });
  autoPhotos();
};
async function redraw(v) {
  await loadAssets(state.plan, v.style, [v.look]);
  await tick();
  v.url = await draw(v);
  v.photo = v.preview = null; v.busy = false;
  save();
}
$('back').onclick = () => { go('result'); drawVariants(); };

async function printSheet(v) {
  const size = [state.plan.w, state.plan.l].map(n => n.toLocaleString(locale())).join(' × ');
  const rows = [
    ['sheet.client', state.client], ['brief.room', `${roomName()}, ${size} ${t('m')}`],
    ['brief.style', `${styleName(v)}, ${lookName(state.open)}`], ['brief.wishes', state.wishes.replace(/\n+/g, '; ')],
    ['sheet.date', new Date().toLocaleDateString(locale())],
  ].filter(r => r[1]);
  $('sheet').innerHTML = `<h1>${roomName()}</h1><img src="${shown(v)}" alt="">
    <div class="cols"><svg viewBox="${planBox()}">${planMarkup(false, planOf(v))}</svg>
    <dl>${rows.map(([k, text]) => `<dt>${t(k)}</dt><dd>${esc(text)}</dd>`).join('')}</dl></div>
    <p>${t('sheet.note')}</p>`;
  await $('sheet').querySelector('img').decode();
  print();
}

// ---------- итог по выбранному варианту ----------
$('toSummary').onclick = () => go('summary');
$('sumChange').onclick = () => { state.open = offerIndex(); go('detail'); drawDetail(); autoPhotos(); };
const li = (kind, head, text, small) => `<li class="${kind}"><b>${head}</b>${text ? ` ${text}` : ''}${small ? `<small>${small}</small>` : ''}</li>`;
/** Что стало с каждым пожеланием. */
function wishMarkup(v) {
  const kind = verdictState(v), head = esc(v.ask.text);
  if (kind === 'note' && !v.ask.what) return li('yes', head, `<em>${t('home.taken')}</em>`, t('talk.' + noteOf(v.ask)));
  if (kind === 'ask' || kind === 'note') return li('info', head, `<em>${t('sum.ask')}</em>`, kind === 'note' ? t('talk.' + noteOf(v.ask)) : v.own.missing ? absent(v.own) : '');
  if (kind === 'good') return li('yes', head, `<em>${t('sum.done')}</em>`, t(v.own.removed ? 'talk.removed' : 'talk.good') + aside(v.own));
  const taken = v.choice === 'advice', cant = !taken && v.issues.some(it => it.level === 'fact');
  const why = `<ul class="tell">${whyList(v)}</ul>`;
  if (taken) return `<li class="turned"><b>${head}</b> <em>${t('sum.changed')}</em> ${adviceText(v.advice)}.${aside({ fewer: v.own.fewer })}${price(v.advice)}<p>${t('sum.why')}</p>${why}</li>`;
  return `<li class="no"><b>${head}</b> <em>${t(cant ? 'sum.cant' : 'sum.kept')}</em>${aside(v.own)}${why}</li>`;
}
const MADE = ['wall', 'accent', 'sofa', 'wood', 'stone', 'rug', 'pop']; // для них назван и сам материал
function matsMarkup(v) {
  const own = looksOwn(v), rows = tweaksFor(v).flatMap(([, r]) => r), tiled = rows.some(r => r[0] === 'tile');
  const dark = (v.look.ledMode || own.ledMode) === 'off'; // подсветка выключена: её цвет не пишем
  return `<dl class="mats">${rows.filter(([key]) => (valueOf(v.look, key) || valueOf(own, key)) && !(dark && key === 'led')).map(([key, list]) => {
    const c = valueOf(v.look, key) || valueOf(own, key), made = MADE.includes(key) ? `${t('made.' + (tiled && ['wall', 'accent'].includes(key) ? 'tile' : key))}, ` : '';
    return `<div><dt>${t('detail.' + key)}</dt><dd>${isColor(list[0]) ? `<i style="--c:${c}"></i>${made}${c.toUpperCase()}` : matName(key, c)}</dd></div>`;
  }).join('')}</dl>`;
}
const sizeList = list => `<dl>${list.map(([k, x]) => `<div><dt>${k}</dt><dd>${x}</dd></div>`).join('')}</dl>`;
function roomSizes() {
  const { w, l, h = ROOM_H, openings } = state.plan;
  return sizeList([[t('brief.w'), size(w)], [t('brief.l'), size(l)], [t('brief.h'), size(h)], [t('draw.area'), `${num(roomArea())} ${t('m2')}`],
    ...openings.map(o => [t('item.' + o.type), `${size(o.w)}, ${t('advice.wall.' + o.wall)}`]),
    ...state.plan.items.filter(isBuilt).map(o => [t('item.' + o.type), `${Math.round(o.w * 100)} × ${size(o.d)}`])]);
}
/** Предметы с размерами; одинаковые одной строкой. */
function itemSizes(plan) {
  const same = new Map();
  for (const it of plan.items.filter(x => !isBuilt(x))) {
    const key = [it.type, it.w, it.d].join();
    same.set(key, { it, n: (same.get(key)?.n || 0) + 1 });
  }
  const cm = v => Math.round(v * 100);
  return sizeList([...same.values()].map(({ it, n }) => [t('item.' + it.type) + (n > 1 ? ` × ${n}` : ''), `${cm(it.w)} × ${cm(it.d)} ${t('cm')}`]));
}
function normLists(v) {
  const { openings } = state.plan, { issues } = checkPlan(planOf(v), state.room);
  const amountOf = (key, n) => (key === 'glazing' ? `${num(n * 100)} %` : amount(n, key.startsWith('area') ? 'm2' : ''));
  const passed = passedRules(planOf(v), state.room).map(({ key, rule, have }) => li('yes', `${t('rule.' + key)}.`,
    have === undefined ? t('sum.need', { need: amountOf(key, rule.v) }) : t('sum.haveNeed', { have: amountOf(key, have), need: amountOf(key, rule.v) }), `${t('level.' + rule.level)}. ${sourceLink(rule.at)}`));
  const bad = keys => issues.some(it => keys.includes(it.key));
  if (openings.some(o => o.type === 'door') && !bad(['doorway', 'swing', 'doors'])) passed.push(li('yes', t('sum.doors')));
  if (openings.some(o => o.type === 'window') && !bad(['window'])) passed.push(li('yes', t('sum.windows')));
  if (!bad(['overlap', 'big'])) passed.push(li('yes', t('sum.fits')));
  const wrong = issues.map(it => li('no', `${issueText(it)}.`, fixText(it), basis(it)));
  return `<h3>${t('sum.wrong')}</h3>${wrong.length ? `<ul class="tell">${wrong.join('')}</ul>` : `<p>${t('check.ok')}.</p>`}
    <h3>${t('sum.right')}</h3><p class="fine">${t('std.' + state.plan.std)}</p><ul class="tell">${passed.join('')}</ul>`;
}
/** Под картинкой варианта: из чего он сделан, какие размеры и по каким правилам. */
function infoMarkup(v) {
  const fixed = [...new Set(state.plan.items.map(it => it.type).filter(k => fixedItems(v.style, v.look).includes(k)))];
  return `${v.look.why ? `<p class="why">${v.look.why[getLang()]}</p>` : ''}${movedNote(v)}<h3>${t('sum.materials')}</h3>${matsMarkup(v)}${fixed.length ? `<p class="fine">${t('mat.fixed', { names: itemNames(fixed) })}</p>` : ''}${state.plan.openings.some(o => o.type === 'window') ? `<p class="fine">${t('tell.windowForm')} ${sourceLink(BUILT.law.pier[0])}</p>` : ''}
    <h3>${t('sum.sizes')}</h3>${roomSizes()}
    <h3>${t('sum.items')}</h3>${itemSizes(planOf(v))}
    ${normLists(v)}<p class="fine">${t('sum.note')}</p>`;
}
function summaryMarkup() {
  const i = offerIndex(), v = state.variants[i], lines = askLines(), fresh = state.verdicts && talkFresh();
  const { box, markup } = drawingSvg(drawing(planOf(v), sheetOptions()));
  return `<div class="sum-top"><img src="${shown(v)}" alt="${lookName(i)}"><div><h2>${lookName(i)}</h2><p>${styleName(v)}</p><p class="sum-busy fine">${v.busy ? busyText(v) : ''}</p><h3>${t('sum.materials')}</h3>${matsMarkup(v)}</div></div>
    <h3>${t('sum.sizes')}</h3>${roomSizes()}
    <div class="sum-draw swipe"><svg class="sheet" viewBox="${box}" role="img" aria-label="${t('draw.alt')}">${markup}</svg></div>
    <h3>${t('sum.wishes')}</h3>${!lines.length ? `<p>${t('sum.noWishes')}</p>` : fresh ? `<ul class="tell wishes">${state.verdicts.map(wishMarkup).join('')}</ul>`
      : `<p>${t('sum.stale')}</p><ul class="tell">${lines.map(x => li('info', esc(x))).join('')}</ul>`}
    ${familyMarkup(planOf(v), state.wishes) ? `<h3>${t('home.h')}</h3><div class="family">${familyMarkup(planOf(v), state.wishes)}</div>` : ''}
    ${normLists(v)}
    <p class="offer-note">${t('sum.note')} ${t('sheet.note')}</p>`;
}
function drawSummary() {
  $('sumTitle').textContent = state.client ? t('result.for', { room: roomName(), client: state.client }) : roomName();
  $('sumDoc').innerHTML = summaryMarkup();
  swipeEdges($('sumDoc').querySelector('.swipe'));
}
$('sumPrint').onclick = async () => {
  $('sheet').innerHTML = `<div class="offer-doc sum-doc"><header><b>${esc(studio.name || t('studio.nameEg'))}</b><span>${new Date().toLocaleDateString(locale())}</span></header>${summaryMarkup()}</div>`;
  await $('sheet').querySelector('img').decode();
  print();
};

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
const roomArea = () => Math.round((state.flat ? areaOf(state.flat) : floorArea(state.plan)) * 10) / 10;
const offerArea = () => state.offer.area ?? roomArea();
const offerIndex = () => state.fav ?? 0;

function drawOffer() {
  $('offerArea').value = state.offer.area ?? '';
  $('offerArea').placeholder = num(roomArea());
  $('offerNext').value = state.offer.next;
  $('offerOption').parentElement.hidden = !!state.flat;
  $('offerArea').parentElement.querySelector('small').hidden = !!state.flat;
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
  const { issues } = checkPlan(planOf(state.variants[offerIndex()]), state.room);
  return `${t('std.' + state.plan.std)}. ${issues.length ? t('check.count', { n: issues.length }) : t('check.ok')}`;
}
function offerMarkup() {
  const { flat } = state, i = offerIndex(), v = state.variants[i], { pack, next } = state.offer, area = offerArea();
  const size = [state.plan.w, state.plan.l].map(num).join(' × '), until = new Date(Date.now() + 14 * 864e5);
  const date = d => d.toLocaleDateString(locale());
  const rows = list => `<dl>${list.filter(r => r[1]).map(([k, text]) => `<div><dt>${t(k)}</dt><dd>${esc(text)}</dd></div>`).join('')}</dl>`;
  return `<header>${studio.logo ? `<img src="${studio.logo}" alt="">` : ''}<b>${esc(studio.name || t('studio.nameEg'))}</b><span>${date(new Date())}</span></header>
    <h2>${state.client ? t('offer.for', { client: esc(state.client) }) : t('offer.title')}</h2>
    ${flat ? `<div class="offer-flat"><svg class="flat-plan" viewBox="${flatBox()}">${flatMarkup()}</svg><div>${flat.rooms.map(r => `<figure><img src="${r.photo || r.url}" alt=""><figcaption>${flatName(r)}, ${num(floorArea(r.plan))} ${t('m2')}</figcaption></figure>`).join('')}</div></div>
    ${rows([['brief.room', `${t('room.flat')}: ${flat.rooms.map(r => flatName(r).toLocaleLowerCase(getLang())).join(', ')}`], ['brief.style', `${t('style.' + flat.style)}, ${t(`look.${flat.style}.${flat.palette}`)}`], ['brief.wishes', state.wishes.replace(/\n+/g, '; ')], ['check.row', `${t('std.' + flat.std)}. ${flatRemarks() ? t('check.count', { n: flatRemarks() }) : t('check.ok')}`]])}`
    : `<div class="offer-look"><img src="${shown(v)}" alt="">
      <div><svg viewBox="${planBox()}">${planMarkup(false)}</svg></div></div>
    ${rows([['brief.room', `${roomName()}, ${size} ${t('m')}`], ['brief.style', `${styleName(v)}, ${lookName(i)}`], ['brief.wishes', state.wishes.replace(/\n+/g, '; ')], ['check.row', checkSummary()], ['kept.h', keptAsks().map(k => k.text).join('; ')], ['light.row', lightSummary()], ['power.row', (pointCount('socket') && pointCount('switch') ? powerSummary() : '')]])}`}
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

// ---------- вся квартира ----------
const inFlat = () => (state.flatRoom ? state.flat?.rooms.find(r => r.id === state.flatRoom) : null);
/** Имя комнаты; одинаковые получают номера. */
function flatName(r) {
  const same = state.flat.rooms.filter(o => o.room === r.room);
  return r.label ? esc(r.label) : t('room.' + r.room) + (same.length > 1 ? ` ${same.indexOf(r) + 1}` : '');
}
const flatRemarks = () => state.flat.rooms.reduce((n, r) => n + issuesOf(state.flat, r).length, 0) + flatChecks(state.flat).filter(c => c.kind === 'no').length;
const WALL = 0.18, flatBox = () => { const b = boundsOf(state.flat); return `-0.9 ${b.y - 0.9} ${b.w + 1.3} ${b.l - b.y + 1.3}`; };
/** Общий план: стены всех комнат, потом сами комнаты, сверху подписи и общие размеры. */
function flatMarkup(rooms = state.flat.rooms) {
  const { w, l, y } = boundsOf(state.flat), dim = v => num(Math.round(v * 100) / 100);
  return rooms.map(r => `<rect x="${r.x - WALL}" y="${r.y - WALL}" width="${r.plan.w + 2 * WALL}" height="${r.plan.l + 2 * WALL}" fill="#1a2024"/>`).join('')
    + rooms.map(r => `<g transform="translate(${r.x} ${r.y})" data-room="${r.id}">${planMarkup(false, r.plan).replace(/^\s*<rect[^>]*>/, '')}</g>`).join('')
    + rooms.map(r => { const name = flatName(r), k = Math.min(0.27, r.plan.w / (name.length + 1) * 1.5); return `<g class="tag" transform="translate(${r.x + r.plan.w / 2} ${r.y + r.plan.l / 2})"><rect x="${-name.length * k * 0.32 - 0.12}" y="-.36" width="${name.length * k * 0.64 + 0.24}" height=".74" rx=".12"/><text y="-.1" style="font-size:${k}px">${name}</text><text y=".2" style="font-size:.2px">${num(floorArea(r.plan))} ${t('m2')}</text></g>`; }).join('')
    + `<g class="dims"><path d="M0 ${y - 0.5}H${w}M0 ${y - 0.62}V${y - 0.38}M${w} ${y - 0.62}V${y - 0.38}M-0.5 ${y}V${l}M-0.62 ${y}H-0.38M-0.62 ${l}H-0.38"/><text x="${w / 2}" y="${y - 0.68}">${dim(w)} ${t('m')}</text><text transform="translate(-0.68 ${(y + l) / 2}) rotate(-90)">${dim(l - y)} ${t('m')}</text></g>`;
}
const flatTell = c => t('flat.' + c.key, {
  rooms: (c.rooms || []).map(flatName).join(', '), room: c.room ? t('room.' + c.room) : '', n: c.vars?.n, have: c.vars?.have ? size(c.vars.have) : '', need: c.vars?.need ? size(c.vars.need) : '',
});
let flatBusy = 0; // пока квартира собирается, правки ждут
function drawFlat() {
  const { flat } = state;
  if (!flat) return;
  $('flatTitle').textContent = state.client ? t('flat.title', { client: state.client }) : t('room.flat');
  if (document.activeElement !== $('flatClient')) $('flatClient').value = state.client;
  if (document.activeElement !== $('flatWishes')) $('flatWishes').value = state.wishes;
  $('flatPresets').innerHTML = PRESET.map(n => `<button type="button" data-preset="${n}" aria-pressed="${flat.preset === n}">${n}</button>`).join('');
  $('flatStyle').innerHTML = Object.keys(STYLES).map(k => `<option value="${k}">${t('style.' + k)}</option>`).join('');
  $('flatStyle').value = flat.style;
  $('flatPalette').innerHTML = STYLES[flat.style].variants.map((v, i) => `<button type="button" data-palette="${i}" aria-pressed="${flat.palette === i}"><i>${[v.wall, v.accent, v.sofa, v.wood, v.pop].map(c => `<b style="background:${c}"></b>`).join('')}</i>${t(`look.${flat.style}.${i}`)}</button>`).join('');
  $('flatStd').innerHTML = Object.keys(STANDARDS).filter(k => k !== 'custom').map(k => `<option value="${k}">${t('std.' + k)}</option>`).join('');
  $('flatStd').value = flat.std;
  $('flatSvg').setAttribute('viewBox', flatBox());
  $('flatSvg').innerHTML = flatMarkup();
  $('flatSum').textContent = t('flat.sum', { area: `${num(areaOf(flat))} ${t('m2')}`, n: flat.rooms.length });
  $('flatAdd').innerHTML = flat.exact ? '' : `<span>${t('flat.add')}</span>${KINDS.map(k => `<button type="button" data-kind="${k}">${t('room.' + k)}</button>`).join('')}`;
  $('flatWalk').innerHTML = `${ICON360.replace('360°', '')}${t('flat.walk')}`;
  $('flatOffer').disabled = !reachable.offer();
  $('flatDraw').hidden = !!flat.drawn;
  $('flatChecks').innerHTML = flatChecks(flat).map(c => `<li class="${c.kind}">${flatTell(c)}${c.at ? `<small>${sourceLink(c.at)}</small>` : ''}</li>`).join('');
  $('flatRooms').innerHTML = flat.rooms.map(r => {
    const issues = issuesOf(flat, r), name = flatName(r), picture = r.photo || r.preview || r.url, hall = r.side === 'hall';
    const side = (key, label) => `<label>${t(label)}<input type="number" data-side="${key}" min="${key === 'l' && hall ? 0.9 : SIDE[0]}" max="${SIDE[1]}" step="0.01" inputmode="decimal" value="${r.plan[key]}" ${flat.exact || hall && key === 'w' ? 'disabled' : ''}></label>`;
    return `<article class="flat-card" data-id="${r.id}"><div class="shot"><button type="button" class="open ${r.busy ? 'busy' : ''}" data-busy="${t('trace.busy', { n: Math.round((r.progress || 0) * 100) })}" data-enter aria-label="${t('flat.edit')}: ${name}">${
      picture ? `<img src="${picture}" alt="">` : `<svg class="flat-plan" viewBox="${planBox(r.plan)}">${planMarkup(false, r.plan)}</svg>`}</button>
      <button class="look360" type="button" data-walk aria-label="${t('flat.walkRoom', { name })}">${ICON360}</button></div>
      <div class="titlebar"><h3>${name}</h3><span>${num(floorArea(r.plan))} ${t('m2')}</span></div>
      <div class="sides">${hall ? '' : `<label>${t('flat.type')}<select data-type>${[...KINDS, 'hall', 'balcony'].filter(k => flat.exact || KINDS.includes(k)).map(k => `<option value="${k}" ${k === r.room ? 'selected' : ''}>${t('room.' + k)}</option>`).join('')}</select></label>`}${side('w', 'brief.w')}${side('l', 'brief.l')}</div>
      ${issues.length ? `<details><summary>${t('check.count', { n: issues.length })}</summary><ul class="tell">${issues.map(it => `<li class="no"><b>${issueText(it)}.</b> ${fixText(it)}<small>${basis(it)}</small></li>`).join('')}</ul></details>` : `<p class="good">✓ ${t('flat.ok')}</p>`}
      <div class="row"><button type="button" data-enter>${t('flat.edit')}</button>${flat.exact || hall ? '' : `<button type="button" data-remove>${t('flat.remove')}</button>`}</div></article>`;
  }).join('');
}
const flatStale = () => { state.flat.run = (state.flat.run || 0) + 1; }; // всё, что рисовалось раньше, больше не нужно
/** Меняет квартиру: правка, потом сборка, потом картинки, если их уже показывали. */
let flatChain = Promise.resolve(); // правки идут по очереди: быстрое второе нажатие не теряется
function changeFlat(change) {
  const { flat } = state;
  flatBusy++; flatStale();
  return flatChain = flatChain.then(() => rebuildFlat(flat, change));
}
async function rebuildFlat(flat, change) {
  if (state.flat !== flat || state.flatRoom) { flatBusy--; $('flat').classList.toggle('busy-flat', flatBusy > 0); return; }
  $('flat').classList.add('busy-flat');
  $('flatError').textContent = '';
  try {
    await tick();
    const changed = change?.();
    await build(flat, changed);
  } catch (err) { console.error(err); $('flatError').textContent = t('result.error'); } finally { flatBusy--; $('flat').classList.toggle('busy-flat', flatBusy > 0); }
  if (state.flat !== flat || state.flatRoom || flatBusy) return;
  if (state.screen === 'flat') drawFlat();
  save();
  if (flat.drawn) drawFlatRooms();
}
function startFlat(ready) {
  resetMeeting();
  dxfNote('');
  Object.assign(state, { planReady: false, imported: false, variants: [], fav: null, run: state.run + 1 });
  stopReading();
  state.flat = Object.assign(ready || presetFlat(2), { style: 'scandi', palette: 0, std: 'az', seed: state.seed, preset: ready ? null : 2 });
  go('flat');
  changeFlat();
}
/** Оформление комнаты: стиль, цвета и пожелания общие на всю квартиру. */
function flatLook(r) {
  const { style, palette, seed } = state.flat, wet = isWet(r.plan), words = wishWords(state.wishes, state.client);
  if (r.room === 'kids' && !words.some(k => ['dark', 'black', 'no dark'].includes(k))) words.push('no dark');
  const look = suit(ownDesign(style, palette, r.plan, lookOf(style, palette, wet), seed), words, style, palette, wet);
  return homeLooks([look], household(state.wishes))[0];
}
const lookFor = r => { r.look ||= flatLook(r); r.corner ??= bestCorner(r.plan); return r.look; };
async function drawFlatRooms() {
  const { flat } = state;
  flatStale();
  const mine = flat.run, stale = () => state.flat !== flat || flat.run !== mine || !!state.flatRoom;
  flat.drawn = true;
  if (state.screen === 'flat') drawFlat();
  try {
    for (const r of flat.rooms) {
      if (r.url) continue;
      $('flatNote').textContent = t('flat.drawing', { n: flat.rooms.indexOf(r) + 1, all: flat.rooms.length });
      const look = lookFor(r);
      await loadAssets(r.plan, flat.style, [look]);
      if (stale()) return;
      const url = await renderRoom(r.plan, STYLES[r.style || flat.style], look, r.corner);
      if (stale()) return;
      r.url = url;
      if (state.screen === 'flat') showFlatPicture(r);
    }
    if (state.screen === 'flat') $('flatOffer').disabled = !reachable.offer();
    save();
    flatPhotos();
  } catch (err) {
    if (stale()) return;
    console.error(err);
    $('flatError').textContent = t(err.reason === 'graphics' ? 'error.graphics' : 'result.error');
  } finally { if (!stale()) $('flatNote').textContent = ''; }
}
// Меняем только картинку: поля размеров под ней могут быть в работе
function showFlatPicture(r) {
  const open = $('flatRooms').querySelector(`[data-id="${r.id}"] .open`);
  if (!open) return;
  open.classList.toggle('busy', !!r.busy);
  open.dataset.busy = t('trace.busy', { n: Math.round((r.progress || 0) * 100) });
  const img = open.querySelector('img') || Object.assign(document.createElement('img'), { alt: '' });
  img.src = r.photo || r.preview || r.url;
  if (!img.isConnected) open.replaceChildren(img);
}
/** Фотореалистичные картинки комнат считаются сами, по одной, пока открыт экран квартиры. */
let flatTracing = false;
async function flatPhotos() {
  const { flat } = state;
  if (flatTracing || !flat?.drawn || manual() || isAround() || state.screen !== 'flat') return;
  flatTracing = true;
  const off = run => state.flat !== flat || flat.run !== run || state.screen !== 'flat' || isAround();
  try {
    for (let r; !off(flat.run) && (r = flat.rooms.find(q => q.url && !q.photo));) {
      const run = flat.run, signal = { get aborted() { return off(run); } };
      r.busy = true; r.progress = 0; showFlatPicture(r);
      const job = queue.then(async () => {
        if (signal.aborted) return null;
        await loadAssets(r.plan, r.style || flat.style, [r.look]);
        return traceRoom(structuredClone(r.plan), STYLES[r.style || flat.style], { ...r.look }, r.corner, { signal, onProgress: (done, picture) => { r.progress = done; r.preview = picture; showFlatPicture(r); } });
      });
      queue = job.catch(() => {});
      try { const photo = await job; if (photo && !signal.aborted) { r.photo = photo; save(); } } finally { r.busy = false; r.preview = null; if (state.screen === 'flat') showFlatPicture(r); }
    }
  } catch (err) { autoFailed = true; console.error(err); $('flatError').textContent = t(err.reason === 'graphics' ? 'error.graphics' : 'ai.error'); } finally { flatTracing = false; }
  if (state.flat && !off(state.flat.run) && state.flat.rooms.some(q => q.url && !q.photo) && !manual()) flatPhotos(); // пока считали, квартиру изменили
}
/** Прогулка по квартире: места в каждой комнате, между комнатами проходят через двери. */
function walkFlat(id) {
  const { flat } = state, places = new Map(), byId = k => flat.rooms.find(r => r.id === k), split = p => { const k = p.lastIndexOf(':'); return [p.slice(0, k), +p.slice(k + 1)]; };
  // Точка у двери, на шаг внутрь комнаты
  const gate = (r, o) => { const [x, z] = wallPoint(r.plan, o, 0, 0.45); return { x, z }; };
  const doors = new Map(flat.rooms.map(r => [r.id, doorsTo(flat, r.id).map(d => ({ ...d, at: gate(r, d.door), other: gate(byId(d.to), d.back) }))]));
  const spots = k => { if (!places.has(k)) places.set(k, standSpots(byId(k).plan, 3, doors.get(k).map(d => d.at))); return places.get(k); };
  const nearest = (list, p) => list.map((s, i) => [i, Math.hypot(s.x - p.x, s.z - p.z)]).sort((a, b) => a[1] - b[1])[0][0];
  const names = Object.fromEntries(flat.rooms.map(r => [r.id, flatName(r)]));
  openAround({
    title: names[id], evening: !!byId(id).look?.evening, start: `${id}:0`,
    map: { rooms: flat.rooms.map(r => ({ id: r.id, x: r.x, y: r.y, w: r.plan.w, l: r.plan.l, name: names[r.id] })), first: k => `${k}:0`, at: p => { const [k, i] = split(p), r = byId(k), s = spots(k)[i]; return { x: r.x + s.x, y: r.y + s.z }; } },
    links: from => {
      const [k, i] = split(from), { plan } = byId(k), list = spots(k), here = list[i];
      const inside = list.map((p, n) => ({ to: `${k}:${n}`, x: p.x - here.x, z: p.z - here.z, n })).filter(o => o.n !== i && inSight(plan, here, list[o.n]));
      const out = doors.get(k).filter(d => nearest(list, d.at) === i || Math.hypot(d.at.x - here.x, d.at.z - here.z) < 4.5 && inSight(plan, here, d.at))
        .map(d => { const [x, z] = wallPoint(plan, d.door, 0, 0.2); return { to: `${d.to}:${nearest(spots(d.to), d.other)}`, x: x - here.x, z: z - here.z, label: names[d.to], title: names[d.to] }; });
      return [...out, ...inside];
    },
    render: async (ids, evening, options) => {
      const r = byId(split(ids[0])[0]), look = structuredClone(lookFor(r)), style = r.style || flat.style;
      if (!!look.evening !== evening) setEvening(look, evening);
      await loadAssets(r.plan, style, [look]);
      return renderAround(structuredClone(r.plan), STYLES[style], look, r.corner, { ...options, places: ids.map(p => spots(split(p)[0])[split(p)[1]]) });
    },
    onError: err => { console.error(err); $('flatError').textContent = t(err.reason === 'graphics' ? 'error.graphics' : 'result.error'); },
    onClose: () => { flatPhotos(); $('flatWalk').focus({ preventScroll: true }); },
  });
}
/** Открывает комнату в обычных шагах: план, пожелания, варианты. Двери остаются общими с соседями. */
function enterRoom(id) {
  const r = state.flat.rooms.find(o => o.id === id);
  if (!r || flatBusy) return;
  flatStale();
  stopReading();
  Object.assign(state, {
    flatRoom: id, room: r.room, style: r.style || state.flat.style, plan: structuredClone(r.plan), run: state.run + 1, variants: [], fav: null, sel: null, fit: null, open: null,
    asks: [], base: null, applied: '', verdicts: null, ideas: null, read: null, isSample: true, imported: false, planReady: true, sheet: false,
  });
  ({ canvas: state.photo, quad: state.quad } = samplePhoto(state.plan));
  state.under = straighten(state.photo, state.quad, state.plan.w, state.plan.l);
  const f = $('briefForm').elements;
  f.room.value = state.room; f.style.value = state.style;
  $('wishes').value = state.wishes;
  $('planError').textContent = '';
  go('plan');
}
/** Правки комнаты возвращаются в квартиру, двери у соседей встают на то же место. */
function commitRoom() {
  const r = inFlat();
  if (!r || planPrint(r.plan) === planPrint(state.plan) && r.plan.std === state.plan.std) return;
  const { flat } = state, old = doorsTo(flat, r.id), doors = JSON.stringify(r.plan.openings) !== JSON.stringify(state.plan.openings);
  r.plan = structuredClone(state.plan); r.mine = true; r.url = r.photo = null; r.corner = undefined;
  if (doors) for (const b of syncDoors(flat, r.id, old)) b.url = b.photo = null;
}
function leaveRoom() {
  commitRoom();
  state.wishes = $('wishes').value.trim();
  stopReading();
  Object.assign(state, { flatRoom: null, planReady: false, variants: [], fav: null, open: null, run: state.run + 1 });
  $('flatError').textContent = '';
  go('flat');
  save();
  if (state.flat.drawn) drawFlatRooms();
}
/** Понравившийся вариант комнаты становится её видом в квартире. */
function chooseForFlat(i) {
  const v = state.variants[i], r = inFlat();
  state.plan = structuredClone(planOf(v));
  commitRoom();
  Object.assign(r, { look: { ...v.look }, style: v.style, corner: v.corner, url: v.url, photo: v.photo });
  leaveRoom();
}
$('flatBack').onclick = () => (state.flatRoom ? leaveRoom() : go('flat'));
$('flatPresets').onclick = e => {
  const n = +e.target.dataset.preset, { flat } = state;
  if (!n || flat.rooms.some(r => r.mine) && !confirm(t('flat.anew'))) return;
  changeFlat(() => { const { rooms } = presetFlat(n, flat.std); Object.assign(flat, { rooms, exact: false, preset: n }); });
};
$('flatDxf').onchange = async e => {
  const file = e.target.files[0], { flat } = state;
  e.target.value = '';
  if (!file) return;
  $('flatError').textContent = '';
  try {
    const plans = dxfToPlans(decodeDxf(await file.arrayBuffer()));
    if (flat.rooms.some(r => r.mine) && !confirm(t('flat.anew'))) return;
    changeFlat(() => { Object.assign(flat, flatFromDxf(plans, flat.std), { preset: null }); return flat.rooms.filter(r => !r.mine); });
  } catch (err) {
    if (!err.reason) console.error(err);
    $('flatError').textContent = t('dxf.' + (err.reason || 'format'), { w: metres(err.w || 0), l: metres(err.l || 0) });
  }
};
/** Оформление сменилось: мебель та же, картинки новые. */
function restyleFlat(change) {
  flatStale();
  change();
  for (const r of state.flat.rooms) { r.look = r.style = null; r.url = r.photo = null; }
  drawFlat(); save();
  if (state.flat.drawn) drawFlatRooms();
}
$('flatStyle').onchange = e => restyleFlat(() => { state.flat.style = e.target.value; });
$('flatPalette').onclick = e => { const b = e.target.closest('[data-palette]'); if (b) restyleFlat(() => { state.flat.palette = +b.dataset.palette; }); };
$('flatWishes').onchange = e => restyleFlat(() => { state.wishes = e.target.value.trim(); });
$('flatClient').oninput = e => { state.client = e.target.value.trim(); $('flatTitle').textContent = state.client ? t('flat.title', { client: state.client }) : t('room.flat'); save(); };
$('flatStd').onchange = e => { state.flat.std = e.target.value; for (const r of state.flat.rooms) r.plan.std = e.target.value; drawFlat(); save(); };
$('flatDraw').onclick = () => { if (!flatBusy) drawFlatRooms(); };
$('flatWalk').onclick = () => { if (!flatBusy) walkFlat((state.flat.rooms.find(r => r.room === 'hall') || state.flat.rooms[0]).id); };
$('flatOffer').onclick = () => go('offer');
$('flatAdd').onclick = e => { const room = e.target.dataset.kind; if (room) changeFlat(() => [addRoom(state.flat, room, state.flat.std)]); };
$('flatSvg').onclick = e => { const id = e.target.closest('[data-room]')?.dataset.room; if (id) $('flatRooms').querySelector(`[data-id="${id}"]`).scrollIntoView({ behavior: 'smooth', block: 'center' }); };
$('flatRooms').onclick = e => {
  const id = e.target.closest('[data-id]')?.dataset.id, r = state.flat.rooms.find(o => o.id === id);
  if (!r || flatBusy) return;
  if (e.target.closest('[data-enter]')) return enterRoom(id);
  if (e.target.closest('[data-walk]')) return walkFlat(id);
  if (e.target.closest('[data-remove]') && confirm(t('flat.sure', { name: flatName(r) }))) changeFlat(() => { state.flat.rooms = state.flat.rooms.filter(o => o !== r); return []; });
};
$('flatRooms').onchange = e => {
  const id = e.target.closest('[data-id]')?.dataset.id, r = state.flat.rooms.find(o => o.id === id), { side } = e.target.dataset, v = Math.round(+e.target.value * 100) / 100;
  if (!r) return;
  if (side && !(v >= +e.target.min && v <= +e.target.max)) { $('flatError').textContent = t('brief.range', { min: metres(+e.target.min), max: metres(+e.target.max) }); return drawFlat(); }
  changeFlat(() => {
    if (side) r.plan[side] = v;
    else { r.room = e.target.value; r.label = ''; r.mine = false; r.look = null; r.corner = undefined; r.plan.items = r.plan.items.filter(isBuilt); }
    r.corner = undefined;
    return [r];
  });
};

// Что делаем: одна комната или вся квартира
$('pickStart').onclick = e => {
  const pick = e.target.closest('[data-pick]')?.dataset.pick;
  if (e.target === $('pickStart') || pick) $('pickStart').close();
  if (pick === 'room') startMeeting();
  if (pick === 'flat') startFlat();
};
$('pickClose').onclick = () => $('pickStart').close();
async function pickStart() {
  if (saving) await saveNow();
  $('pickRoom').setAttribute('viewBox', planBox(heroPlan));
  $('pickRoom').innerHTML = planMarkup(false, heroPlan).replace(/<text.*?<\/text>/g, '');
  const flat = await (pickStart.flat ||= build(presetFlat(2))), { w, l } = boundsOf(flat);
  $('pickFlat').setAttribute('viewBox', `-.3 -.3 ${w + 0.6} ${l + 0.6}`);
  $('pickFlat').innerHTML = flat.rooms.map(r => `<rect x="${r.x - WALL}" y="${r.y - WALL}" width="${r.plan.w + 2 * WALL}" height="${r.plan.l + 2 * WALL}" fill="#1a2024"/>`).join('')
    + flat.rooms.map(r => `<g transform="translate(${r.x} ${r.y})">${planMarkup(false, r.plan).replace(/^\s*<rect[^>]*>/, '').replace(/<text.*?<\/text>/g, '')}</g>`).join('');
  $('pickStart').showModal();
}

// ---------- карточки клиентов ----------
let saving = 0;
function save() {
  clearTimeout(saving);
  saving = setTimeout(saveNow, 400);
}
async function saveNow() {
  clearTimeout(saving);
  saving = 0;
  if (!state.planReady && !state.flat) return;
  state.id ??= crypto.randomUUID();
  state.created ||= Date.now();
  const { id, created, notes, room, style, client, wishes, asks, base, applied, isSample, read, quad, under, fav, offer, flat } = state;
  if (flat) commitRoom();
  try {
    if (flat) await putMeeting({
      id, created, updated: Date.now(), notes, client, wishes, room: 'flat', style: flat.style, fav: null, offer: { ...offer },
      variants: flat.rooms.filter(r => r.url).slice(0, 1).map(({ url, photo }) => ({ url, photo })), under: flatThumb(flat),
      flat: structuredClone({ ...flat, run: 0, rooms: flat.rooms.map(({ busy, preview, progress, ...r }) => r) }),
    });
    else await putMeeting({
      id, created, updated: Date.now(), notes, room, style, client, wishes, isSample, read, quad, under, fav, offer: { ...offer },
      asks: structuredClone(asks), base: structuredClone(base), applied,
      plan: structuredClone(state.plan), photo: state.photo.toDataURL('image/jpeg', .85),
      variants: state.variants.map(v => ({ style: v.style, own: v.own, look: { ...v.look }, base: v.base, moved: v.moved, movedFrom: v.movedFrom, fixed: v.fixed, corner: v.corner, url: v.url, photo: v.photo })),
    });
    $('saveError').textContent = '';
  } catch (err) {
    console.error(err);
    $('saveError').textContent = t('clients.saveError');
  }
}
document.addEventListener('visibilitychange', () => { if (document.hidden && saving) saveNow(); });
$('notes').oninput = e => { state.notes = e.target.value; save(); };

/** Картинка для списка встреч, пока комнаты не нарисованы. */
function flatThumb(flat) {
  const { w, l, y } = boundsOf(flat);
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-.5 ${y - 0.5} ${w + 1} ${l - y + 1}"><rect x="-.5" y="${y - 0.5}" width="${w + 1}" height="${l - y + 1}" fill="#f3f3f0"/>${flat.rooms.map(r => `<rect x="${r.x}" y="${r.y}" width="${r.plan.w}" height="${r.plan.l}" fill="#fff" stroke="#1a2024" stroke-width=".14"/>`).join('')}</svg>`)}`;
}
async function startMeeting() {
  if (saving) await saveNow();
  resetMeeting();
  $('briefForm').elements.room.value = 'living'; // размеры чужой комнаты не переходят к новому клиенту
  roomSize(); $('roomH').value = ROOM_H;
  newPhoto();
}
function resetMeeting() {
  Object.assign(state, {
    flat: null, flatRoom: null,
    id: null, created: 0, notes: '', client: '', wishes: '', ideas: null, seed: Math.floor(Math.random() * 12), firstSeed: null, asks: [], base: null, applied: '', verdicts: null, isSample: false,
    photo: null, quad: null, sel: null, fit: null, open: null, offer: { pack: 'full', area: null, next: '' },
  });
  $('client').value = $('wishes').value = $('notes').value = '';
}

async function openMeeting(id) {
  if (saving) await saveNow();
  const m = await getMeeting(id);
  if (!m) return drawClients();
  dxfNote('');
  if (m.flat) {
    resetMeeting(); stopReading();
    const { id, created, notes, client, wishes, offer, flat } = m;
    Object.assign(state, { id, created, notes, client, wishes, offer, flat, planReady: false, variants: [], fav: null, run: state.run + 1 });
    $('notes').value = notes;
    $('flatError').textContent = '';
    return go('flat');
  }
  state.flat = state.flatRoom = null;
  const image = new Image();
  image.src = m.photo;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
  canvas.getContext('2d').drawImage(image, 0, 0);
  const { updated, variants, photo, ...rest } = m;
  stopReading();
  Object.assign(state, { read: null, ideas: null, asks: [], base: null, applied: '', verdicts: null, offer: { pack: 'full', area: null, next: '' } }, rest, {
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
      ${m.fav === null ? '' : `<p class="chosen">${t('clients.chosen', { name: v.look?.name?.[getLang()] || t(`look.${v.style}.${m.fav}`) })}</p>`}
      ${m.wishes ? `<p><b>${t('brief.wishes')}:</b> ${esc(m.wishes.replace(/\n+/g, '; '))}</p>` : ''}
      ${m.notes ? `<p><b>${t('notes')}:</b> ${esc(m.notes)}</p>` : ''}
      <button data-delete="${m.id}" data-name="${name}">${t('clients.delete')}</button>
    </article>`;
  }).join('') || `<p class="empty">${t('clients.empty')}</p>`;
}
$('clientList').onclick = async e => {
  const open = e.target.closest('[data-meeting]'), del = e.target.closest('[data-delete]');
  if (open) return openMeeting(open.dataset.meeting);
  if (!del || !confirm(t('clients.confirm', { name: del.dataset.name }))) return;
  if (del.dataset.delete === state.id) { // открытая встреча: не дать автосохранению вернуть её
    clearTimeout(saving); saving = 0;
    stopReading();
    Object.assign(state, { id: null, planReady: false, photo: null, variants: [], flat: null, flatRoom: null, run: state.run + 1 });
  }
  await deleteMeeting(del.dataset.delete);
  go('clients');
};
$('clients-link').onclick = async () => { if (saving) await saveNow(); go('clients'); };

// ---------- первая страница ----------
// Стили, для которых есть картинки, посчитанные заранее через traceRoom (hero-<стиль>.jpg и hero-<стиль>-pencil.jpg).
// Остальные, и те, чей файл не загрузился, рисуются сразу на странице.
const HERO_FILES = ['scandi', 'loft', 'classic', 'minimal', 'japandi', 'midcentury',
  'artdeco', 'mediterranean', 'boho', 'provence', 'hitech', 'oriental'];
const HERO = { scandi: 1, loft: 0, classic: 1, minimal: 2, japandi: 0, midcentury: 1, artdeco: 0, mediterranean: 0, boho: 0, provence: 0, hitech: 0, oriental: 0 };
const heroPlan = { w: 5, l: 4, items: [], openings: [] }, heroCache = {};
let heroStyle = null;

const decodeAll = list => Promise.all(list.map(src => Object.assign(new Image(), { src }).decode()));

async function heroPictures(key) {
  if (HERO_FILES.includes(key)) {
    const files = [`hero-${key}-pencil.jpg`, `hero-${key}.jpg`];
    try { await decodeAll(files); return files; } catch (err) { console.warn('hero', key, err); }
  }
  await loadAssets(heroPlan, key);
  const s = STYLES[key], look = s.variants[HERO[key]], corner = bestCorner(heroPlan), size = { width: 1680, height: 900 };
  return [await renderRoom(heroPlan, s, look, corner, { ...size, pencil: true }), await renderRoom(heroPlan, s, look, corner, size)];
}

async function heroShow(key) {
  heroStyle = key;
  document.querySelectorAll('#heroStyles button').forEach(b => b.setAttribute('aria-pressed', b.dataset.style === key));
  const next = heroCache[key] ||= await heroPictures(key);
  await decodeAll(next);
  if (heroStyle !== key) return;
  [$('heroPencil').src, $('heroRender').src] = next;
  $('wipe').classList.add('ready');
}
const setWipe = v => { $('wipe').style.setProperty('--x', v + '%'); };
$('wipeRange').oninput = e => { $('wipe').classList.remove('auto'); setWipe(e.target.value); };
$('heroStyles').onclick = e => { if (e.target.dataset.style) heroShow(e.target.dataset.style).catch(console.error); };
document.querySelectorAll('[data-start]').forEach(b => { b.onclick = pickStart; });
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
    state.canDesign = s.design;
    $('photoAi').hidden = !state.canRead; $('wishesAi').hidden = !state.canDesign;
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
