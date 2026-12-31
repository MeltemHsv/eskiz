// Из чего собирается вариант: какие модели мебели, отделка, ковёр, лампы и картины. Без three.js: файл читает и сервер.
// Место и размер предметов здесь не меняются: они проверены на плане, вариант меняет только сами предметы и отделку.
import { BATHS, isWet, STYLES } from './catalog.js';

const f = (hint, model, more) => ({ hint, model, ...more });
/** Формы предметов. hint: описание для ИИ; model: модель Poly Haven (CC0), без неё форму рисует forms.js.
 *  stain: дерево красится под вариант; turn: модель в библиотеке повёрнута на 90°; tall: высота, м;
 *  h: масштаб по этой высоте; bare: сверху ничего не ставим. */
export const FORMS = {
  sofa: {
    track: f('soft three-seater with square arms on legs'), low: f('low deep modular sofa of blocks, no legs'), bench: f('open wooden frame with loose cushions'),
    tuxedo: f('buttoned back, arms as high as the back, slim metal legs'), curved: f('rounded shell sofa with a wrapped back'), chaise: f('one arm, open end like a daybed'),
    roll: f('English sofa with rolled arms and a skirt to the floor'), cane: f('rattan frame with thick cushions'), divan: f('low divan with bolsters and many cushions'),
    leather: f('black buttoned leather chesterfield, fixed colour', 'sofa_02'), carved: f('cream sofa in a carved dark wood frame, fixed colour', 'Sofa_01'),
    baroque: f('heavy brown leather and brocade sofa, fixed colour', 'sofa_03'), painted: f('blue painted wooden country settle, fixed colour', 'painted_wooden_sofa'),
    chinese: f('low dark Chinese wooden daybed, fixed colour', 'chinese_sofa'),
  },
  armchair: {
    soft: f('soft upholstered armchair'), barrel: f('round barrel armchair'), sling: f('slim metal frame with a hanging seat'), cane: f('rattan frame with cushions'), wing: f('high wing chair'),
    oak: f('oak frame with black leather cushions', 'modern_arm_chair_01'), lounge: f('brown leather swivel lounge chair', 'mid_century_lounge_chair'), bergere: f('white French bergere', 'ArmChair_01'),
    green: f('green velvet armchair with carved legs', 'GreenChair_01'), rocking: f('wooden rocking chair', 'Rockingchair_01'), chinese: f('Chinese wooden armchair', 'chinese_armchair'),
  },
  coffee: {
    plain: f('plain rectangular table'), drum: f('round fluted drum'), nest: f('two round nesting tables'), slab: f('stone top on two solid blocks'),
    inlay: f('concrete and oak table', 'modern_coffee_table_01', { turn: true }), marble: f('round white marble on black metal', 'coffee_table_round_01'), industrial: f('wood on a steel frame', 'industrial_coffee_table'),
    baroque: f('black carved table', 'CoffeeTable_01'), chinese: f('Chinese tea table', 'chinese_tea_table'), farm: f('rustic wooden bench table', 'WoodenTable_01', { stain: true }),
  },
  tv: {
    legs: f('low unit on legs'), floating: f('wall-hung unit with a light line'), fluted: f('unit with a fluted front'), rack: f('open metal rack with wooden shelves'), panelled: f('cabinet with framed doors'),
    slatted: f('long cabinet with slatted doors', 'modern_wooden_cabinet', { stain: true }), chinese: f('Chinese commode with brass discs', 'chinese_commode', { tall: 0.66 }), altar: f('open Chinese console', 'chinese_console_table', { tall: 0.56 }),
  },
  bed: {
    plain: f('simple upholstered headboard'), channel: f('headboard with vertical channels'), arch: f('rounded headboard'), slats: f('wooden slatted headboard'), wide: f('low platform with a wide wooden wall panel'),
    cane: f('rattan headboard'), panelled: f('framed wooden headboard'), metal: f('black metal bars'),
  },
  night: {
    drawers: f('box with two drawers'), drum: f('round fluted drum'), floating: f('wall-hung drawer'),
    open: f('open wooden cube', 'side_table_01', { stain: true }), classic: f('carved dark nightstand', 'ClassicNightstand_01', { stain: true }), painted: f('blue painted country nightstand', 'painted_wooden_nightstand'),
  },
  wardrobe: { flat: f('flat doors with long handles'), fluted: f('ribbed doors'), panelled: f('framed doors with knobs'), mirror: f('sliding doors with mirrors'), cane: f('doors with rattan inserts') },
  shelf: {
    open: f('open rack with books'), arch: f('arched built-in niche'),
    steel: f('black steel frame, wooden shelves', 'steel_frame_shelves_01', { stain: true }), cube: f('wooden cube bookcase', 'wooden_display_shelves_01', { stain: true, turn: true }), worn: f('worn wooden bookcase', 'wooden_bookshelf_worn', { stain: true }),
    white: f('narrow white painted bookcase', 'Shelf_01'), drawers: f('shelves above drawers in a black frame', 'drawer_cabinet', { bare: true }), chinese: f('Chinese display cabinet', 'chinese_cabinet', { tall: 2.15 }),
  },
  dining: {
    plain: f('plain table on four legs'), oval: f('oval top on one fluted foot'), trestle: f('thick top on crossed metal legs'), slab: f('top on two solid panels'),
    boat: f('top with gently curved long sides on two fluted feet'), facet: f('top with cut corners on crossed legs'),
    wood: f('sturdy wooden table', 'wooden_table_02', { stain: true }), painted: f('blue painted farm table', 'painted_wooden_table'),
  },
  chest: {
    drawers: f('chest with six drawers on legs'), doors: f('cabinet with ribbed doors on a plinth'), panelled: f('cabinet with framed doors and small feet'), floating: f('wall-hung cabinet with a light line'),
    cane: f('cabinet with rattan doors on legs'), round: f('cabinet with rounded ends and a stone top'), commode: f('Chinese commode with brass discs', 'chinese_commode', { tall: 0.85 }),
  },
  chair: {
    plain: f('simple upholstered chair'), round: f('chair with a curved wooden back'), shell: f('moulded shell on thin legs'), cane: f('wooden chair with a rattan back'),
    tufted: f('brown buttoned leather chair', 'dining_chair_02'), white: f('white wooden chair', 'painted_wooden_chair_01'), blue: f('light blue country chair', 'painted_wooden_chair_02'), school: f('blue plastic and steel chair', 'SchoolChair_01'),
  },
  desk: { plain: f('desk with a drawer'), trestle: f('top on crossed metal legs'), slab: f('top on two solid panels'), wood: f('sturdy wooden desk', 'wooden_table_02', { stain: true }), metal: f('grey steel office desk', 'metal_office_desk') },
  kitchen: { flat: f('flat fronts, closed wall units'), shaker: f('framed fronts with knobs'), open: f('open wooden shelves instead of wall units'), fluted: f('ribbed lower fronts, plain wall units') },
  plant: {
    ficus: f('bushy plant in a clay pot', 'potted_plant_01'), leafy: f('low plant with big leaves', 'potted_plant_02', { h: 0.8 }), tree: f('small olive tree'), snake: f('tall sword-shaped leaves'), leaves: f('drawn slim plant'),
  },
};
/** Отделка и декор. Значения lamp, ceiling, art и rug: чей приём взять, ключи стилей и свои рисунки. */
export const DECOR = {
  feature: ['plain', 'panels', 'slats', 'brick', 'arches', 'wainscot', 'diagonal', 'painted'],
  windows: ['casement', 'grid', 'arch', 'panorama', 'transom'],
  floor: ['planks', 'herringbone', 'concrete', 'tile'],
  rug: { plain: 'plain wool', border: 'plain with a border', lines: 'abstract curved lines', blocks: 'large colour blocks', scandi: 'thin diamond grid', boho: 'kilim zigzags', midcentury: 'half circles', artdeco: 'scallops', mediterranean: 'stripes', oriental: 'medallion', hitech: 'broken stripes', provence: 'small flowers' },
  rugShape: ['rect', 'oval'],
  lamp: { scandi: 'wooden tripod', hitech: 'light line', loft: 'black metal', classic: 'classic with a shade' },
  ceiling: { scandi: 'paper lantern', loft: 'bare bulbs', classic: 'crystal chandelier', provence: 'small chandelier', midcentury: 'sputnik', artdeco: 'glass tiers', boho: 'woven shade', hitech: 'light rings', minimal: 'thin light line', oriental: 'coloured glass lantern' },
  art: { scandi: 'three small prints', loft: 'large abstract', classic: 'landscape with sconces', minimal: 'brush stroke', japandi: 'ink circle', midcentury: 'sunburst clock', artdeco: 'sunburst mirror', mediterranean: 'plates', boho: 'macrame', provence: 'botanical prints', hitech: 'graphic triptych', oriental: 'wall carpet' },
};
const names = list => (Array.isArray(list) ? list : Object.keys(list));
// Цвета варианта и как они называются в ответе ИИ: sofa и rug там уже заняты моделью и рисунком
export const COLORS = { wall: 'wall', accent: 'accent', floorColor: 'floorColor', sofa: 'sofaColor', wood: 'wood', rug: 'rugColor', pop: 'pop' };
export const BATH_FORMS = {
  vanity: ['legs', 'metal', 'cabinet', 'block', 'fluted', 'console', 'masonry'], mirror: ['round', 'oval', 'rect', 'arch', 'pointed', 'deco', 'grid', 'rattan'],
  tub: ['oval', 'clad', 'feet'], shower: ['frame', 'grid', 'clear', 'curtain'],
};
export const TILES = ['marble', 'large', 'subway', 'small', 'stacked', 'zellige', 'pattern', 'terrazzo', 'cement', 'woodtile'];
export const FLOOR_TILES = ['large', 'marble', 'checker', 'hex', 'terrazzo', 'pattern', 'cement', 'woodtile'];

// Подборки для случая, когда ИИ недоступен: i-й вариант берёт i-ю запись каждой строки
const MIX = {
  scandi: {
    sofa: 'track bench roll curved', armchair: 'oak barrel rocking sling', coffee: 'inlay nest drum slab', tv: 'slatted floating legs fluted', bed: 'plain slats arch cane', night: 'open drum drawers floating',
    wardrobe: 'flat cane panelled fluted', shelf: 'cube steel white drawers', dining: 'wood oval boat slab', chest: 'drawers cane round floating', chair: 'round shell white cane', desk: 'plain slab wood trestle', kitchen: 'flat open shaker fluted', plant: 'ficus tree leafy snake',
    rug: 'scandi border lines plain', rugShape: 'rect oval rect oval', lamp: 'scandi loft classic hitech', ceiling: 'scandi midcentury boho minimal', art: 'scandi minimal provence japandi', feature: 'plain slats wainscot painted', windows: 'casement grid panorama arch', floor: 'planks planks herringbone planks',
  },
  loft: {
    sofa: 'leather low track tuxedo', armchair: 'oak sling lounge barrel', coffee: 'industrial slab nest farm', tv: 'rack slatted floating fluted', bed: 'metal wide channel plain', night: 'open drum floating drawers',
    wardrobe: 'flat mirror fluted panelled', shelf: 'steel drawers worn open', dining: 'trestle wood facet slab', chest: 'drawers floating doors round', chair: 'tufted school shell plain', desk: 'metal trestle wood slab', kitchen: 'open flat fluted shaker', plant: 'tree ficus leafy snake',
    rug: 'plain oriental blocks lines', lamp: 'loft hitech scandi loft', ceiling: 'loft midcentury hitech boho', art: 'loft hitech minimal midcentury', feature: 'brick diagonal slats plain', windows: 'grid panorama transom arch', floor: 'concrete herringbone planks concrete',
  },
  classic: {
    sofa: 'carved tuxedo roll baroque', armchair: 'bergere wing green barrel', coffee: 'marble baroque drum slab', tv: 'panelled fluted legs slatted', bed: 'panelled channel arch plain', night: 'classic drum drawers open',
    wardrobe: 'panelled mirror fluted flat', shelf: 'worn arch white cube', dining: 'oval wood boat slab', chest: 'panelled drawers doors round', chair: 'tufted round plain cane', desk: 'plain wood slab trestle', kitchen: 'shaker fluted flat open', plant: 'ficus leafy tree snake',
    rug: 'oriental border artdeco lines', rugShape: 'rect rect rect oval', lamp: 'classic scandi hitech classic', ceiling: 'classic artdeco provence midcentury', art: 'classic artdeco provence minimal', feature: 'panels wainscot arches slats', windows: 'transom arch casement grid', floor: 'herringbone planks herringbone planks',
  },
  minimal: {
    sofa: 'low curved chaise track', armchair: 'barrel sling soft oak', coffee: 'slab drum nest marble', tv: 'floating fluted legs slatted', bed: 'wide channel plain slats', night: 'floating drum drawers open',
    wardrobe: 'flat fluted mirror cane', shelf: 'open arch cube steel', dining: 'slab oval facet trestle', chest: 'floating doors round drawers', chair: 'shell plain round cane', desk: 'slab trestle plain wood', kitchen: 'flat fluted open flat', plant: 'tree snake ficus leafy',
    rug: 'plain lines blocks border', rugShape: 'rect oval rect rect', lamp: 'hitech loft scandi hitech', ceiling: 'minimal hitech scandi midcentury', art: 'minimal japandi loft hitech', feature: 'plain slats diagonal panels', windows: 'panorama casement arch transom', floor: 'concrete planks herringbone concrete',
  },
  japandi: {
    sofa: 'bench low curved chaise', armchair: 'oak barrel cane sling', coffee: 'nest slab drum inlay', tv: 'slatted floating fluted legs', bed: 'slats wide cane arch', night: 'floating open drum drawers',
    wardrobe: 'fluted cane flat panelled', shelf: 'cube open arch steel', dining: 'wood slab oval boat', chest: 'drawers floating cane doors', chair: 'round cane plain shell', desk: 'wood slab plain trestle', kitchen: 'flat open fluted shaker', plant: 'tree snake leafy ficus',
    rug: 'plain border lines blocks', rugShape: 'rect oval rect oval', lamp: 'scandi hitech loft scandi', ceiling: 'scandi minimal boho hitech', art: 'japandi minimal scandi boho', feature: 'slats plain painted wainscot', windows: 'grid panorama transom casement', floor: 'planks concrete planks herringbone',
  },
  midcentury: {
    sofa: 'bench tuxedo track curved', armchair: 'lounge barrel oak sling', coffee: 'inlay nest marble drum', tv: 'slatted legs fluted floating', bed: 'plain slats channel cane', night: 'drawers open drum floating',
    wardrobe: 'flat cane fluted mirror', shelf: 'steel drawers cube open', dining: 'boat oval wood trestle', chest: 'drawers cane doors round', chair: 'plain shell round tufted', desk: 'plain wood trestle slab', kitchen: 'flat open fluted shaker', plant: 'ficus tree leafy snake',
    rug: 'midcentury blocks lines border', rugShape: 'rect rect oval rect', lamp: 'scandi loft classic hitech', ceiling: 'midcentury scandi hitech boho', art: 'midcentury scandi loft minimal', feature: 'diagonal slats painted plain', windows: 'panorama transom casement arch', floor: 'herringbone planks herringbone planks',
  },
  artdeco: {
    sofa: 'curved tuxedo leather carved', armchair: 'barrel wing green bergere', coffee: 'marble drum baroque nest', tv: 'fluted panelled floating legs', bed: 'channel arch panelled plain', night: 'drum drawers classic floating',
    wardrobe: 'mirror fluted panelled flat', shelf: 'arch open worn steel', dining: 'oval facet slab plain', chest: 'round doors panelled floating', chair: 'tufted plain round shell', desk: 'plain slab trestle wood', kitchen: 'fluted flat shaker open', plant: 'tree leafy ficus snake',
    rug: 'artdeco border lines oriental', rugShape: 'rect oval rect rect', lamp: 'classic hitech classic loft', ceiling: 'artdeco classic midcentury hitech', art: 'artdeco classic loft hitech', feature: 'panels diagonal arches slats', windows: 'transom grid arch panorama', floor: 'herringbone tile herringbone planks',
  },
  mediterranean: {
    sofa: 'cane roll low bench', armchair: 'cane rocking soft oak', coffee: 'farm drum nest slab', tv: 'legs panelled slatted floating', bed: 'arch cane slats plain', night: 'open drawers painted drum',
    wardrobe: 'cane panelled flat fluted', shelf: 'arch worn cube white', dining: 'wood painted slab oval', chest: 'cane panelled drawers round', chair: 'cane white round blue', desk: 'wood slab plain trestle', kitchen: 'open shaker flat fluted', plant: 'ficus tree leafy snake',
    rug: 'mediterranean plain boho border', rugShape: 'rect oval rect oval', lamp: 'scandi classic loft scandi', ceiling: 'boho provence loft scandi', art: 'mediterranean boho provence scandi', feature: 'arches plain brick wainscot', windows: 'arch casement grid transom', floor: 'concrete tile planks tile',
  },
  boho: {
    sofa: 'cane divan low roll', armchair: 'cane rocking barrel oak', coffee: 'drum farm nest inlay', tv: 'slatted legs rack fluted', bed: 'cane wide arch slats', night: 'drum open drawers floating',
    wardrobe: 'cane flat fluted panelled', shelf: 'cube worn steel arch', dining: 'wood oval slab boat', chest: 'cane drawers doors commode', chair: 'cane round white plain', desk: 'wood trestle plain slab', kitchen: 'open flat shaker fluted', plant: 'tree ficus leafy snake',
    rug: 'boho oriental lines blocks', rugShape: 'rect rect oval rect', lamp: 'scandi loft classic scandi', ceiling: 'boho oriental scandi midcentury', art: 'boho oriental mediterranean japandi', feature: 'painted arches brick slats', windows: 'arch grid casement panorama', floor: 'planks concrete planks herringbone',
  },
  provence: {
    sofa: 'roll painted carved cane', armchair: 'bergere wing rocking soft', coffee: 'farm drum marble inlay', tv: 'panelled legs slatted fluted', bed: 'panelled arch plain cane', night: 'painted classic drawers open',
    wardrobe: 'panelled cane mirror fluted', shelf: 'white worn arch cube', dining: 'painted oval wood boat', chest: 'panelled cane drawers round', chair: 'white blue cane round', desk: 'wood plain slab trestle', kitchen: 'shaker open flat fluted', plant: 'ficus leafy tree snake',
    rug: 'provence border plain mediterranean', rugShape: 'rect oval rect rect', lamp: 'classic scandi classic loft', ceiling: 'provence classic boho scandi', art: 'provence mediterranean classic scandi', feature: 'panels wainscot plain brick', windows: 'grid casement arch transom', floor: 'planks herringbone tile planks',
  },
  hitech: {
    sofa: 'low chaise curved tuxedo', armchair: 'sling barrel lounge soft', coffee: 'slab marble nest industrial', tv: 'floating fluted rack legs', bed: 'wide channel plain metal', night: 'floating drum drawers open',
    wardrobe: 'mirror flat fluted panelled', shelf: 'steel open arch drawers', dining: 'slab trestle oval facet', chest: 'floating doors round drawers', chair: 'shell school plain tufted', desk: 'trestle metal slab plain', kitchen: 'flat fluted open flat', plant: 'snake tree leafy ficus',
    rug: 'hitech lines plain blocks', rugShape: 'rect oval rect rect', lamp: 'hitech loft hitech loft', ceiling: 'hitech minimal loft midcentury', art: 'hitech minimal loft midcentury', feature: 'plain slats diagonal panels', windows: 'panorama transom grid arch', floor: 'concrete tile planks concrete',
  },
  oriental: {
    sofa: 'divan chinese roll baroque', armchair: 'green chinese barrel cane', coffee: 'chinese drum baroque slab', tv: 'chinese fluted panelled altar', bed: 'arch panelled channel slats', night: 'classic drum open drawers',
    wardrobe: 'panelled cane fluted mirror', shelf: 'chinese arch worn cube', dining: 'wood oval facet slab', chest: 'commode panelled doors round', chair: 'tufted cane round plain', desk: 'wood plain slab trestle', kitchen: 'shaker fluted open flat', plant: 'ficus tree leafy snake',
    rug: 'oriental boho border artdeco', rugShape: 'rect rect oval rect', lamp: 'classic scandi classic loft', ceiling: 'oriental artdeco boho classic', art: 'oriental boho mediterranean artdeco', feature: 'arches slats panels wainscot', windows: 'arch transom casement grid', floor: 'herringbone tile planks herringbone',
  },
};
const SET_DECOR = ['rug', 'rugShape', 'lamp', 'ceiling', 'art'];

/** Вечер: включаем подсветку, если клиент её не выключал сам. Днём возвращается то, что было. */
export function setEvening(look, on) {
  look.evening = on;
  if (on) {
    const off = Object.fromEntries(['ledMode', 'ledFurn'].filter(k => look[k] === 'off' && !look.own?.[k]).map(k => [k, 'off']));
    Object.assign(look, off.ledMode && { ledMode: 'on' }, off.ledFurn && { ledFurn: 'warm' });
    if (Object.keys(off).length) look.dayLed = off;
  } else if (look.dayLed) { Object.assign(look, look.dayLed); delete look.dayLed; }
  return look;
}

/** Вариант по правилам. look: цвета варианта из каталога; seed: сдвиг подборок, у каждой встречи свой. */
export function ownDesign(style, i, plan, look, seed = 0) {
  const has = new Set(plan.items.map(it => it.type)), set = {}, out = { ...look, set };
  const pick = (key, k) => { const list = MIX[style][key].split(' '); return list[(i + seed * (1 + k % 3)) % list.length]; };
  Object.keys(MIX[style]).forEach((key, k) => {
    if (FORMS[key]) { if (has.has(key)) set[key] = pick(key, k); } else if (SET_DECOR.includes(key)) set[key] = MIX[style][key] && pick(key, k);
  });
  set.rugShape ??= 'rect';
  if (isWet(plan)) { // первый вариант остаётся таким, как задуман стиль
    const own = BATHS[style];
    Object.entries(BATH_FORMS).forEach(([key, list]) => {
      const rest = [own[key], ...list.filter(x => x !== own[key])];
      (key === 'mirror' ? out : set)[key] = rest[(i + seed) % rest.length]; // зеркало клиент меняет сам, оно лежит рядом с отделкой
    });
  } else { out.feature = pick('feature', 0); out.floor = pick('floor', 1); }
  out.windows = pick('windows', 2);
  return calm(sound(out), style, isWet(plan));
}
// Бетон бывает серым или бежевым: насыщенный коричневый на нём похож на грязный ковёр, это цвет доски или терракоты
function sound(look) {
  const n = parseInt(look.floorColor?.slice(1), 16), rgb = [n >> 16, n >> 8 & 255, n & 255], top = Math.max(...rgb);
  if (look.floor === 'concrete' && top && (top - Math.min(...rgb)) / top > 0.24) look.floor = 'tile';
  return look;
}

// Этим четыре варианта должны отличаться всегда: иначе клиент видит одну и ту же комнату в разных цветах
const UNLIKE = ['sofa', 'bed', 'dining', 'coffee', 'tv', 'chest', 'feature', 'windows'];
const HEX = /^#[0-9a-f]{6}$/i;
const text = (v, max) => (typeof v === 'string' ? v.replace(/[<>&"]/g, '').replace(/\s+/g, ' ').trim().slice(0, max) : '');
const light = hex => { const n = parseInt(hex.slice(1), 16); return (0.3 * (n >> 16) + 0.59 * (n >> 8 & 255) + 0.11 * (n & 255)) / 255; };
/** Приводит ответ ИИ к четырём вариантам. Всё незнакомое заменяется вариантом по правилам; null, если ответ непригоден. */
export function cleanDesigns(list, styles, plan, looks) {
  const rows = (Array.isArray(list) ? list : []).filter(o => o && typeof o === 'object').slice(0, 4), wet = isWet(plan);
  if (rows.length < 4) return null;
  const taken = {}; // чтобы четыре дивана не оказались одинаковыми
  const pale = rows.filter(o => HEX.test(o.sofaColor) && light(o.sofaColor) > 0.82).length > 2; // все диваны белые
  return rows.map((o, i) => {
    const style = Array.isArray(styles) ? styles[i] : styles; // «Свой стиль»: у каждого варианта своя основа
    const own = ownDesign(style, i, plan, looks[i]), out = { ...own, set: { ...own.set } };
    const said = Object.keys(COLORS).filter(k => HEX.test(o[COLORS[k]]));
    if (said.length >= 5) { // отдельные цвета из другой палитры не смешиваем
      ownPalette(out, style);
      for (const k of said) out[k] = o[COLORS[k]].toLowerCase();
      if (!said.includes('wood')) out.wood = own.wood;
      const [h, s, l] = hsl(out.wood), top = 0.38 / (1 - Math.abs(2 * l - 1) || 1);
      if (s > top || s > 0.3 && h > 38 && h < 75) out.wood = hex(h > 38 && h < 75 ? 34 : h, Math.min(s, top), l); // дерево не бывает ярко-жёлтым или оранжевым
    }
    if (light(out.wall) < 0.22) out.wall = own.wall; // в почти чёрной комнате ничего не видно
    const choose = (target, key, allowed, free) => { if (allowed.includes(o[key]) && (free || !taken[key]?.has(o[key]))) target[key] = o[key]; (taken[key] ||= new Set()).add(target[key]); };
    const unlike = (target, key, all) => { // правило тоже попало в занятое
      if (!i || [...taken[key]].length > i) return;
      const spare = MIX[style][key].split(' ').concat(all).find(x => !taken[key].has(x));
      if (spare) { target[key] = spare; taken[key].add(spare); }
    };
    for (const key of Object.keys(out.set)) {
      if (FORMS[key]) {
        const all = Object.keys(FORMS[key]);
        choose(out.set, key, all, !UNLIKE.includes(key));
        if (UNLIKE.includes(key)) unlike(out.set, key, all);
      } else if (DECOR[key]) choose(out.set, key, names(DECOR[key]), true);
      else if (BATH_FORMS[key]) choose(out.set, key, BATH_FORMS[key], true);
    }
    if (wet) { choose(out, 'mirror', BATH_FORMS.mirror, true); choose(out, 'tile', TILES, true); choose(out, 'tile2', TILES, true); choose(out, 'tileFloor', FLOOR_TILES, true); if (HEX.test(o.stone)) out.stone = o.stone.toLowerCase(); }
    else { choose(out, 'feature', DECOR.feature); unlike(out, 'feature', DECOR.feature); choose(out, 'floor', DECOR.floor, true); }
    choose(out, 'windows', DECOR.windows); unlike(out, 'windows', DECOR.windows);
    if (said.length >= 5) out.floorColor = realFloor(out, style);
    if (said.length >= 5 && pale && i % 2 && light(out.sofa) > 0.82) out.sofa = hex(hsl(out.pop)[0], Math.min(0.13, hsl(out.pop)[1]), 0.58); // в тон мелочам этого же варианта
    for (const [key, max] of [['name', 40], ['why', 200]]) {
      const said = Object.fromEntries(['en', 'ru', 'az'].map(l => [l, text(o[key]?.[l], max)]));
      const own = key === 'name' ? plainName(said) : said;
      if (Object.values(said).every(Boolean) && rightTongue(own)) out[key] = own;
    }
    if (!wet && DECOR.feature.includes(o.feature) && out.feature !== o.feature) delete out.why; // пояснение могло быть про стену, которую мы заменили
    return calm(sound(out), style, wet);
  });
}

// Настоящий интерьер спокойнее рисунка: приглушённые краски, один цвет кроме нейтральных и дерева, один узор.
// Наибольшая чистота цвета (разница каналов, 0..1) для каждой поверхности: чем больше площадь, тем меньше
const PURE = { wall: 0.07, accent: 0.15, sofa: 0.16, rug: 0.12, floorColor: 0.26, wood: 0.3, stone: 0.07, pop: 0.28, second: 0.16, clad: 0.16, tubOut: 0.16, vessel: 0.16 };
const chroma = c => { const [, s, l] = hsl(c); return s * (1 - Math.abs(2 * l - 1)); };
const mute = (c, top) => { const [h, s, l] = hsl(c), room = 1 - Math.abs(2 * l - 1); return s * room > top ? hex(h, top / room, l) : c; };
const earthy = c => { const h = hsl(c)[0]; return chroma(c) < 0.1 || h > 24 && h < 52; }; // нейтральные, песок, дерево и кожа подходят ко всему
const BUSY = ['pattern', 'terrazzo', 'checker'], LOUD = ['boho', 'midcentury', 'artdeco', 'mediterranean', 'oriental', 'hitech'];
export function calm(look, style, wet) {
  const out = { ...look, set: { ...look.set } };
  for (const [k, top] of Object.entries(PURE)) if (out[k]) out[k] = mute(out[k], k === 'accent' && ['boho', 'oriental', 'midcentury'].includes(style) ? top + 0.05 : top);
  if (style !== 'hitech' && out.led) out.led = '#ffd6a0'; // дома свет 2700–3000 K; цветную подсветку клиент включает сам
  const [h] = hsl(out.accent);
  if (!earthy(out.accent)) for (const k of ['sofa', 'rug', 'stone', 'second']) { // второй цвет спорил бы с акцентной стеной
    if (out[k] && !earthy(out[k]) && Math.abs((hsl(out[k])[0] - h + 540) % 360 - 180) > 40) out[k] = mute(out[k], 0.04);
  }
  if (wet) { // узор только на одной поверхности
    let busy = false;
    for (const k of ['tile2', 'tileFloor', 'tile']) if (BUSY.includes(out[k])) { if (busy) out[k] = 'large'; busy = true; }
  } else if (['brick', 'arches'].includes(out.feature) && LOUD.includes(out.set.rug) && out.set.rug !== style) out.set.rug = 'border';
  return out;
}

// ИИ иногда портит перевод короткого названия, поэтому «Sage and oak» переводим сами; незнакомые слова оставляем ему
const GLOSSARY = Object.fromEntries(`sage шалфей adaçayı|oak дуб palıd|walnut орех qoz|birch берёза tozağacı|ash ясень göyrüş|pine сосна şam|beech бук fıstıq|cherry вишня albalı|teak тик tik|bamboo бамбук bambuk
clay глина gil|terracotta терракота terrakota|moss мох mamır|stone камень daş|slate сланец şifer|sand песок qum|linen лён kətan|wool шерсть yun|cotton хлопок pambıq|concrete бетон beton|marble мрамор mərmər|brick кирпич kərpic
rust ржавчина pas|olive олива zeytun|mint мята nanə|emerald изумруд zümrüd|jade нефрит nefrit|navy тёмно-синий tünd göy|cream сливки krem|charcoal уголь kömür|leather кожа dəri|honey мёд bal|plum слива gavalı|indigo индиго indiqo|chalk мел təbaşir|graphite графит qrafit`
  .split(/[|\n]/).map(row => { const [en, ru, ...az] = row.trim().split(' '); return [en, [ru, az.join(' ')]]; }));
// То же слово на любом из трёх языков: в английском названии ИИ писал «Adaçayı and oak»
const ANY = Object.fromEntries(Object.entries(GLOSSARY).flatMap(([en, [ru, az]]) => [[ru, en], [az, en]]).concat(Object.keys(GLOSSARY).map(en => [en, en])));
/** Без чужих букв; иначе подпись не берём, и вариант получает обычное имя. */
export const rightTongue = ({ en, ru, az }) => !/[əğış\u0400-\u04ff]/i.test(en) && !/[əğış]/i.test(ru) && !/[\u0400-\u04ff]/.test(az);
export function plainName(name) {
  const pair = name.en.toLowerCase().match(/^(\p{L}+) (?:and|&) (\p{L}+)$/u)?.slice(1).map(w => ANY[w]);
  if (!pair?.every(Boolean)) return name;
  const up = (s, lang) => s[0].toLocaleUpperCase(lang) + s.slice(1);
  const [a, b] = pair.map(w => GLOSSARY[w]);
  return { en: up(`${pair[0]} and ${pair[1]}`, 'en'), ru: up(`${a[0]} и ${b[0]}`, 'ru'), az: up(`${a[1]} və ${b[1]}`, 'az') };
}

/** ИИ любит почти белые полы: комната сливается в одно пятно. Дерево делаем древесным, камень и бетон чуть темнее стен. */
function realFloor(look, style) {
  const [h, s, l] = hsl(look.floorColor), timber = ['planks', 'herringbone'].includes(look.floor), top = Math.min(l, timber ? 0.68 : 0.64), room = 1 - Math.abs(2 * top - 1);
  if (!timber || ['loft', 'minimal', 'hitech'].includes(style)) return top < l ? hex(h, Math.min(1, s * (1 - Math.abs(2 * l - 1)) / room), top) : look.floorColor;
  const warm = h >= 18 && h <= 42; // серо-зелёных и голубых досок не бывает
  return hex(warm ? h : 33, Math.max(warm ? s * (1 - Math.abs(2 * l - 1)) : 0, 0.16) / room, top);
}

/** Убирает из варианта каталога мелкие цвета его прежней палитры: второй цвет плитки, экран ванны, подсветку. Их подберёт сцена. */
function ownPalette(out, style) {
  for (const k of ['second', 'clad', 'cladTile', 'cladWood', 'tubOut', 'vessel', 'ceramic']) delete out[k];
  if (style !== 'hitech') out.led = '#ffd6a0';
}
function hsl(c) {
  const n = parseInt(c.slice(1), 16), [r, g, b] = [n >> 16, n >> 8 & 255, n & 255].map(v => v / 255), max = Math.max(r, g, b), d = max - Math.min(r, g, b), l = max - d / 2;
  const h = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l];
}
function hex(h, s, l) {
  const f = n => { const k = (n + h / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); };
  return `#${f(0)}${f(8)}${f(4)}`;
}
// Цвет: [от, до, основной тон, имена]. Оттенки от 340 до 380 проходят через ноль
const HUES = {
  green: [72, 175, 140, ['green', 'зелёный', 'yaşıl']], blue: [180, 255, 210, ['blue', 'синий', 'mavi']], purple: [256, 310, 275, ['purple', 'фиолетовый', 'bənövşəyi']],
  pink: [311, 349, 340, ['pink', 'розовый', 'çəhrayı']], red: [340, 372, 360, ['red', 'красный', 'qırmızı']], orange: [373, 398, 384, ['orange', 'оранжевый', 'narıncı']], yellow: [399, 431, 407, ['yellow', 'жёлтый', 'sarı']],
};
// Светлый красный это розовый, тёмный розовый это бордовый
const isHue = (c, name) => { const [h, s, l] = hsl(c), at = h < 72 ? h + 360 : h, pale = l > 0.68; if (at >= 340 && at <= 372) return s > 0.12 && name === (pale ? 'pink' : 'red'); const [a, b] = HUES[name]; return s > 0.12 && (at >= a && at <= b || h >= a && h <= b); };
const TONES = [[0, 0.72, ['Soft', 'Мягкий', 'Yumşaq']], [-10, 0.56, ['Fresh', 'Свежий', 'Təravətli']], [8, 0.42, ['Deep', 'Глубокий', 'Dolğun']], [-4, 0.62, ['Muted', 'Приглушённый', 'Sakit']]];
const LIGHT = [['Light and calm', 'Светлый и спокойный', 'İşıqlı və sakit'], ['Light and warm', 'Светлый и тёплый', 'İşıqlı və isti'], ['Soft contrast', 'Мягкий контраст', 'Yumşaq kontrast'], ['Fresh and clear', 'Свежий и ясный', 'Təravətli və aydın']];
const PLAIN = [['Warm neutral', 'Тёплый нейтральный', 'İsti neytral'], ['Sand and stone', 'Песок и камень', 'Qum və daş'], ['Quiet beige', 'Спокойный беж', 'Sakit bej'], ['Natural tones', 'Природные тона', 'Təbii tonlar']];
const named = ([en, ru, az]) => ({ en, ru, az });
/** Подгоняет вариант под известные пожелания: words из wishWords. Нужно и подборкам, и ответу ИИ, если он пожелание пропустил. */
export function suit(look, words, style, i, wet) {
  const out = { ...look, set: { ...look.set } }, has = k => words.includes(k), big = ['wall', 'accent', 'sofa', 'rug', 'floorColor'];
  let changed = '';
  const want = Object.keys(HUES).filter(has);
  if (want.length && !(wet ? ['accent', 'wall'] : ['accent', 'sofa', 'rug', 'wall']).some(k => want.some(c => isHue(out[k], c)))) {
    const c = want[i % want.length], [shift, l, tone] = TONES[i % 4];
    ownPalette(out, style);
    out.accent = hex((HUES[c][2] + shift + 360) % 360, i === 3 ? 0.12 : 0.2, l);
    if (out.feature === 'brick') out.feature = 'panels'; // цветной кирпич выглядит ненастоящим
    changed = named(tone.map((w, k) => `${w} ${HUES[c][3][k]}`));
  }
  if (has('green') && !has('red') && ['red', 'orange'].some(c => isHue(out.pop, c))) out.pop = '#d9b678'; // красное с зелёным выглядит по-новогоднему
  for (const c of Object.keys(HUES)) if (has(`no ${c}`)) for (const k of [...big, 'pop', 'second', 'clad', 'tubOut', 'vessel', 'stone', 'led']) if (out[k] && isHue(out[k], c)) {
    out[k] = hex(36, 0.14, Math.max(hsl(out[k])[2], k === 'accent' || k === 'clad' ? 0.5 : 0));
    if (k === 'accent' || k === 'wall') { changed = named(PLAIN[i % 4]); delete out.name; }
  }
  if (has('no dark') || has('light') && !has('dark')) {
    const least = { wall: [0.82, 0.12], accent: [0.55, 0.3], sofa: [0.5, 0.2], rug: [0.6, 0.2], floorColor: [0.66, 0.12], wood: [0.42, 0.35], stone: [0.8, 0.08] }, low = Object.keys(least).filter(k => out[k] && hsl(out[k])[2] < least[k][0]); // [светлота, насыщенность]
    if (low.some(k => k !== 'wood') || ['second', 'clad', 'tubOut'].some(k => out[k] && hsl(out[k])[2] < 0.4)) { ownPalette(out, style); changed ||= named(LIGHT[i % 4]); }
    for (const k of low) { const [h, s] = hsl(out[k]); out[k] = hex(k === 'wood' ? 30 : h, k === 'wood' ? least.wood[1] : Math.min(s, want.length && k !== 'accent' && !want.some(c => isHue(out[k], c)) ? 0.06 : least[k][1]), least[k][0] + (k === 'accent' ? i * 0.04 : 0)); }
    if (!out.second) { const [h, s, l] = hsl(out.accent); out.second = hex(h, Math.min(s, 0.3), Math.max(0.45, l - 0.2)); } // иначе второй цвет шашек и узора почти чёрный
  } else if (has('no black')) for (const k of [...big, 'wood', 'stone', 'clad', 'second']) if (out[k] && hsl(out[k])[2] < 0.15) { const [h, s] = hsl(out[k]); out[k] = hex(h, s, 0.3); }
  if (has('no brick') && out.feature === 'brick') out.feature = 'plain';
  if (has('no marble')) for (const k of ['tile', 'tile2', 'tileFloor', 'cladTile']) if (out[k] === 'marble') out[k] = 'large';
  if ((has('no leather') || has('no dark')) && out.set.sofa === 'leather') out.set.sofa = 'track';
  if (changed && !out.name) out.name = changed; // прежнее имя называет другой цвет
  return out;
}

/** Темы пожеланий. Текст клиента в ИИ не уходит: только эти готовые слова, их же проверяет сервер. fact: о семье, отрицание не передаём. */
const topic = (src, fact) => ({ find: new RegExp(`(?<![\\p{L}\\d])(?:${src})(?![\\p{L}\\d])`, 'iu'), fact });
const TOPICS = {
  white: topic('white|бел(?:ый|ая|ое|ые|ого|ом|ых|ую)|ağ|beyaz'), black: topic('black|ч[её]рн\\p{L}*|qara|siyah'), grey: topic('gr[ae]y|сер(?:ый|ая|ое|ые|ого|ом|ых|ую)|boz|gri'),
  beige: topic('beige|бежев\\p{L}*|bej'), brown: topic('brown|коричнев\\p{L}*|qəhvəyi|kahverengi'), blue: topic('blue|син(?:ий|яя|ее|ие|его|ем|их|юю)|голуб\\p{L}*|mavi|göy'),
  green: topic('green|зел[её]н\\p{L}*|yaşıl|yeşil'), red: topic('red|красн\\p{L}*|qırmızı|kırmızı'), pink: topic('pink|розов\\p{L}*|çəhrayı|pembe'), yellow: topic('yellow|ж[её]лт\\p{L}*|sarı'),
  orange: topic('orange|оранжев\\p{L}*|narıncı|turuncu'), purple: topic('purple|violet|фиолетов\\p{L}*|bənövşəyi|mor'), gold: topic('gold(?:en)?|золот\\p{L}*|qızılı|altın'),
  light: topic('light|bright|светл\\p{L}*|света|işıqlı|açıq rəng\\p{L}*|aydınlık'), dark: topic('dark|т[её]мн\\p{L}*|tünd|koyu'), calm: topic('calm|quiet|neutral|спокойн\\p{L}*|нейтральн\\p{L}*|sakit|sakin'),
  colourful: topic('colou?rful|vivid|ярк\\p{L}*|разноцветн\\p{L}*|rəngarəng|parlaq|renkli'), cosy: topic('co[sz]y|warm|уютн\\p{L}*|т[её]пл\\p{L}*|rahat|isti|sıcak'),
  wood: topic('wood(?:en)?|дерев(?:о|а|у|ом)|деревян\\p{L}*|taxta|ağac\\p{L}*|ahşap'), marble: topic('marble|мрамор\\p{L}*|mərmər|mermer'), leather: topic('leather|кож(?:а|и|у|ей|ан\\p{L}*)|dəri|deri'),
  metal: topic('metal|металл\\p{L}*'), brick: topic('bricks?|кирпич\\p{L}*|kərpic|tuğla'),
  modern: topic('modern|contemporary|современн\\p{L}*|müasir|çağdaş'), classic: topic('classic\\p{L}*|elegant|классич\\p{L}*|классик\\p{L}*|элегантн\\p{L}*|klassik\\p{L}*|klasik'),
  simple: topic('simple|minimal\\p{L}*|uncluttered|прост(?:о|ой|ая|ое|ые|ого|ую)|минимал\\p{L}*|лаконичн\\p{L}*|sadə|minimal\\p{L}*|sade'), luxury: topic('luxur\\p{L}*|expensive|роскош\\p{L}*|дорог(?:о|ой|ая|ое|ие)|dəbdəbə\\p{L}*|bahalı|lüks'),
  natural: topic('natural|nature|природ\\p{L}*|натуральн\\p{L}*|təbi[iə]\\p{L}*|doğal'), rustic: topic('rustic|country|деревенск\\p{L}*|дачн\\p{L}*|kənd\\p{L}*'), eastern: topic('eastern|oriental|carpets?|восточн\\p{L}*|ковр\\p{L}*|şərq\\p{L}*|xalça\\p{L}*'),
  pets: topic('pets?|dogs?|cats?|собак\\p{L}*|кот(?:а|ы|ов)?|кошк\\p{L}*|кошек|it var|itlər\\p{L}*|pişi[kyk]\\p{L}*|köpe[kğ]\\p{L}*|kedi\\p{L}*', true),
  children: topic('child(?:ren)?|kids?|bab(?:y|ies)|дет(?:и|ей|ям|ск\\p{L}*)|реб[её]н\\p{L}*|uşa[qğ]\\p{L}*|körpə\\p{L}*|çocu[kğ]\\p{L}*', true),
  storage: topic('storage|хранени\\p{L}*|saxlama\\p{L}*|depolama'), washable: topic('washable|easy to clean|easy care|моющ\\p{L}*|легко (?:мыть|чистить)|практичн\\p{L}*|yuyulan|asan təmizlən\\p{L}*'),
};
export const NEGATED = /(?<![\p{L}\d])(?:no|not|never|without|avoid|hates?|dislikes?|\p{L}+n['’]t|не|нет|ни|никак\p{L}*|без|нельзя|olmasın|istəmir\p{L}*|sevmir\p{L}*|xoşlamır\p{L}*|deyil|olmadan|istemi\p{L}*|sevmi\p{L}*|olmasın)(?![\p{L}\d])/iu;
export const WISH_WORDS = Object.entries(TOPICS).flatMap(([key, { fact }]) => (fact ? [key] : [key, `no ${key}`]));
/** Какие из известных тем есть в пожеланиях. Имя клиента пропускаем: Роза не значит розовый. */
export function wishWords(wishes, client = '') {
  const names = client.toLowerCase().split(/\s+/).filter(Boolean), out = new Set();
  for (const part of wishes.replace(/İ/g, 'i').split(/[\n;,.!?]+|\s(?:but|но|а|amma|ama)\s/iu)) {
    const text = part.split(/\s+/).filter(w => !names.includes(w.toLowerCase())).join(' '), no = NEGATED.test(text);
    for (const [key, { find, fact }] of Object.entries(TOPICS)) if (find.test(text) && !(no && fact)) out.add(no ? `no ${key}` : key);
  }
  return [...out].filter(k => !(k.startsWith('no ') && out.has(k.slice(3)))); // просят и то и другое: не угадываем
}
/** Текст пожеланий для ИИ: без имени клиента, телефонов, почты и ссылок. Чужие имена и адреса в свободном тексте узнать нельзя, об этом сказано под полем. */
export function wishText(wishes, client = '') {
  let out = wishes.replace(/\S+@\S+/g, '').replace(/(?:https?:\/\/|www\.)\S+/gi, '').replace(/\+?\(?\d(?:[\s().-]{0,2}\d){6,}/g, '');
  const names = (client.match(/\p{L}{2,}/gu) || []).sort((a, b) => b.length - a.length);
  for (const name of names) { // и с окончанием: «Leylanın», «Анне». i и İ, ı и I считаем одной буквой
    const russian = /[а-яё]/i.test(name), stem = russian && name.length > 3 ? name.replace(/[аяйь]$/i, '') : name;
    const any = [...stem].map(c => (/[iİıI]/.test(c) ? '[iİıI]' : c)).join('');
    const end = russian ? (name.length > 2 ? '[а-яё]{0,3}' : '') : "(?:['’]\\p{L}+|s|[ny]?[ıiuüəea]n?|[dt][əea]n?)?";
    out = out.replace(new RegExp(`(?<!\\p{L})${any}${end}(?!\\p{L})`, 'giu'), '*');
  }
  return out.replace(/\*(?:\s*\*)+/g, '*').replace(/\*/g, 'the client').replace(/[ \t]+/g, ' ').replace(/ *\n\s*/g, '\n').trim().slice(0, 1000);
}
export const styleNames = Object.keys(STYLES);

// ---------- «Свой стиль»: основу каждого варианта подбираем по словам клиента ----------
const LEAN = {
  scandi: 'white light calm cosy wood simple natural blue children storage washable', japandi: 'wood calm simple natural beige light cosy storage', minimal: 'simple modern white grey calm light black storage washable',
  midcentury: 'wood brown colourful modern leather orange yellow green dark', classic: 'classic luxury beige gold calm marble leather white', boho: 'cosy colourful natural orange wood green', mediterranean: 'light natural white blue rustic cosy',
  loft: 'brick metal dark black grey leather modern', artdeco: 'luxury gold marble dark green black red classic', provence: 'light rustic classic cosy pink purple white', hitech: 'modern metal black grey dark simple', oriental: 'eastern red colourful cosy gold dark',
};
/** Четыре разные основы. Слова из пожеланий: чем больше совпало, тем раньше; «Другие идеи» идут дальше по списку. */
export function baseStyles(words, seed = 0) {
  const score = k => { const own = LEAN[k].split(' '); return words.reduce((s, w) => s + (w.startsWith('no ') ? (own.includes(w.slice(3)) ? -3 : 0) : own.includes(w) ? 2 - own.indexOf(w) * 0.12 : 0), 0); };
  const all = Object.keys(LEAN).map((k, i) => [k, score(k) - i * 0.001]).sort((a, b) => b[1] - a[1]), good = all.filter(x => x[1] >= 0.5), pool = (good.length >= 4 ? good : all.filter(x => x[1] > -1)).slice(0, 8).map(x => x[0]);
  return [0, 1, 2, 3].map(i => pool[(i + seed * 4) % pool.length]);
}
/** Какой из четырёх готовых наборов цветов этой основы ближе к словам клиента. */
export function nearest(variants, words, i) {
  const want = Object.keys(HUES).filter(c => words.includes(c)), l = v => light(v.wall) + light(v.accent) + light(v.sofa) * 0.5;
  const cost = v => (want.length && !want.some(c => isHue(v.accent, c) || isHue(v.sofa, c)) ? 3 : 0) + (words.includes('dark') ? l(v) : words.includes('light') ? -l(v) : 0);
  const order = variants.map((v, k) => [k, cost(v)]);
  return order.every(x => x[1] === order[0][1]) ? i % variants.length : order.sort((a, b) => a[1] - b[1])[0][0];
}
/** Материалы, о которых просил клиент, есть хотя бы в части вариантов. */
export function personal(list, words, wet) {
  const out = list.map(look => ({ ...look, set: { ...look.set } })), has = k => words.includes(k);
  if (wet) return out;
  const wall = (i, kind) => { const j = out.findIndex(o => o.feature === kind); if (j === i) return; if (j >= 0) out[j].feature = out[i].feature; out[i].feature = kind; };
  if (has('brick')) wall(0, 'brick');
  if (has('wood')) { wall(1, 'slats'); for (const o of out) if (!['planks', 'herringbone'].includes(o.floor)) { o.floor = 'planks'; o.floorColor = '#c4a27c'; } }
  if (has('leather') && out[0].set.sofa) { const j = out.findIndex(o => o.set.sofa === 'leather'); if (j > 0) out[j].set.sofa = out[0].set.sofa; out[0].set.sofa = 'leather'; }
  if (has('marble')) { if (out[0].set.coffee) out[0].set.coffee = 'marble'; for (const o of out.slice(0, 2)) o.stone = '#e8e5df'; }
  return out;
}
