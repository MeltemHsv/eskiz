// Кто живёт дома: что нужно сейчас, что лучше отложить и что на плане мешает. Без ИИ и без интернета.
// Каждая строка опирается на прочитанную страницу; без ссылки это практика, и на странице так и написано.
import { NEGATED } from './design.js';
import { toLocal, wallPoint } from './check.js';
import { CATS, CORDS, CPSC, FALLS, FIG, MEDLINE, NHS, ODPHP, PALM, PDSA, RSPCA, SNAKE, SPIDER, VCA } from './home-links.js';

const word = src => new RegExp(`(?<![\\p{L}\\d])(?:${src})(?![\\p{L}\\d])`, 'iu');
const WHO = {
  baby: word('child(?:ren)?|kids?|bab(?:y|ies)|toddlers?|infants?|newborn|дет(?:и|ей|ям|ьми)|реб[её]н\\p{L}*|малыш\\p{L}*|младен\\p{L}*|годовал\\p{L}*|uşa[qğ]\\p{L}*|körpə\\p{L}*|çocu[kğ]\\p{L}*|bebe[kğ]\\p{L}*'),
  dog: word('dogs?|pupp(?:y|ies)|собак\\p{L}*|пс(?:а|ы|ов)|п[её]с|щен\\p{L}*|it var|itimiz|itlər\\p{L}*|köpə?e?[kğ]\\p{L}*'),
  cat: word('cats?|kittens?|кот(?:а|ы|ов|ик\\p{L}*|[её]н\\p{L}*)?|кошк\\p{L}*|кошек|pişi[kyk]\\p{L}*|kedi\\p{L}*'),
  old: word('elderly|grand(?:ma|pa|mother|father|parents)\\p{L}*|пожил\\p{L}*|бабушк\\p{L}*|дедушк\\p{L}*|(?<!(?:bir|iki|üç|dörd|beş|\\d)[ -]?)yaşlı\\p{L}*|nənə\\p{L}*'),
};
const AGE = /(\d+)[\s-]*(?:лет|год\p{L}*|yaş\p{L}*|years?)/iu;
/** Кто живёт дома по словам клиента: ['baby', 'dog', 'cat', 'old']. Ребёнок от 6 лет маленьким не считается. */
export function household(text) {
  const out = new Set();
  for (const part of (text || '').replace(/İ/g, 'i').split(/[\n;,.!?]+/)) {
    if (NEGATED.test(part)) continue;
    for (const [who, find] of Object.entries(WHO)) if (find.test(part) && !(who === 'baby' && +(part.match(AGE)?.[1] || 0) >= 6)) out.add(who);
  }
  return Object.keys(WHO).filter(k => out.has(k));
}

const CLIMB = ['sofa', 'armchair', 'bed', 'chest', 'desk', 'toys', 'night', 'coffee', 'tv', 'chair', 'console', 'dining'];
/** Низкая мебель под окном: на неё ребёнок залезет. */
const byWindow = plan => plan.items.filter(it => CLIMB.includes(it.type) && plan.openings.some(o => {
  if (o.type !== 'window') return false;
  for (let k = -0.5; k <= 0.5; k += 0.25) { const [a, b] = toLocal(it, ...wallPoint(plan, o, k * o.w, 0.3)); if (Math.abs(a) < it.w / 2 + 0.1 && Math.abs(b) < it.d / 2 + 0.3) return true; }
  return false;
}));
/** Советы для этой семьи и этого плана: [{who, rows: [{kind, key, types, at}]}].
 *  kind: no (на плане мешает), yes (на плане хорошо), now (нужно сейчас), wait (лучше отложить). */
export function homeAdvice(plan, room, who) {
  const has = (...k) => plan.items.some(it => k.includes(it.type)), types = list => [...new Set(list.map(it => it.type))];
  const poison = has('plant') && [{ kind: 'wait', key: 'plants', at: [SNAKE, FIG, PALM, SPIDER] }];
  const build = {
    baby() {
      const low = byWindow(plan), tall = plan.items.filter(it => ['chest', 'shelf', 'wardrobe', 'tv', 'toys'].includes(it.type));
      return [
        plan.openings.some(o => o.type === 'window') && (low.length ? { kind: 'no', key: 'window', types: types(low), at: [FALLS, NHS] } : { kind: 'yes', key: 'windowOk', at: [FALLS, NHS] }),
        has('bunk') && { kind: 'no', key: 'bunk', at: [FALLS] },
        tall.length && { kind: 'now', key: 'anchor', types: types(tall), at: [CPSC] },
        { kind: 'now', key: 'opening', at: [CPSC, NHS] }, { kind: 'now', key: 'cords', at: [CPSC, CORDS] }, { kind: 'now', key: 'sockets', at: [CPSC] },
        has('coffee', 'dining', 'tv', 'desk', 'chest') && { kind: 'now', key: 'corners', at: [CPSC, NHS] },
        ['kitchen', 'bathroom'].includes(room) && { kind: 'now', key: 'latches', at: [CPSC] },
        !has('bunk') && ['kids', 'bedroom'].includes(room) && { kind: 'wait', key: 'bunkLater', at: [FALLS] },
        { kind: 'wait', key: 'glass', at: [NHS] },
      ];
    },
    dog: () => [{ kind: 'now', key: 'floor', at: [VCA] }, room !== 'bathroom' && { kind: 'now', key: 'place', at: [RSPCA] }, ...(poison || []), has('sofa', 'armchair', 'chair') && { kind: 'wait', key: 'chew', at: [] }],
    cat: () => [room !== 'bathroom' && { kind: 'now', key: 'high', at: [PDSA, CATS] }, room !== 'bathroom' && { kind: 'now', key: 'scratch', at: [PDSA, CATS] }, ['kitchen', 'bathroom', 'hall', 'balcony'].includes(room) && { kind: 'now', key: 'tray', at: [PDSA, CATS] },
      ...(who.includes('dog') ? [] : poison || []), !who.includes('dog') && has('sofa', 'armchair', 'chair') && { kind: 'wait', key: 'chew', at: [] }],
    old: () => [{ kind: 'now', key: 'light', at: [MEDLINE, ODPHP] }, { kind: 'now', key: 'wires', at: [MEDLINE] }, room === 'bathroom' && { kind: 'now', key: 'rails', at: [MEDLINE] }, has('bed') && { kind: 'now', key: 'bed', at: [MEDLINE] },
      { kind: 'wait', key: 'rugs', at: [MEDLINE, ODPHP] }],
  };
  return who.map(k => ({ who: k, rows: build[k]().filter(Boolean) }));
}

/** Модели под семью: круглые столики при маленьком ребёнке, без фикуса, сансевиерии, ротанга и кожи при животных. */
export function homeLooks(list, who) {
  const pets = who.includes('dog') || who.includes('cat');
  return list.map((look, i) => {
    const set = { ...look.set };
    if (who.includes('baby') && set.coffee) set.coffee = ['drum', 'nest', 'marble', 'drum'][i % 4];
    if (pets) {
      if (['ficus', 'snake', 'leafy'].includes(set.plant)) set.plant = i % 2 ? 'leaves' : 'tree';
      if (['cane', 'leather'].includes(set.sofa)) set.sofa = ['low', 'track', 'curved', 'tuxedo', 'roll'].find(k => !list.some(o => o.set.sofa === k)) || 'low';
      if (['cane', 'oak', 'lounge'].includes(set.armchair)) set.armchair = ['soft', 'barrel', 'wing', 'sling'][i % 4];
      if (['cane', 'tufted'].includes(set.chair)) set.chair = 'round';
    }
    return { ...look, set };
  });
}
