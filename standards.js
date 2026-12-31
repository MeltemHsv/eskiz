// Нормы и размеры для проверки плана. Метры, квадратные метры, доли. Подробности и цитаты: папка standartlar.
// at: документ и пункт. soft: документ это рекомендует или требует не везде. opening: размер проёма, а не чистого прохода.
import { HOME_LINKS } from './home-links.js';
const r = (v, at, more = {}) => ({ v, at, ...more });
const soft = { soft: true };

const AZ = 'AzDTN 2.7-2', AZH = 'AzDTN 2.7-3', AZA = 'AzDTN 2.6-5', ADM = 'Approved Document M', NDSS = 'Space standard (2015)';
const TR = 'Planlı Alanlar İmar Yönetmeliği', ES = 'CTE DB-SUA, Anejo A', NO = 'TEK17', IT = 'D.M. 5.7.1975', US = 'IRC 2021', KB = 'NKBA (1994)';
const DQR = 'Welsh DQR 2005', LHDG = 'London Housing Design Guide 2010';

// Порядок полей в таблице и в своих размерах
export const RULES = ['areaLiving', 'areaBedroom', 'areaBedroom1', 'areaKitchen', 'areaOffice', 'widthLiving', 'widthBedroom', 'widthBedroom1',
  'widthKitchen', 'widthOffice', 'height', 'glazing', 'door', 'nib', 'path', 'turn', 'bedSide', 'bedFoot', 'wardrobe', 'chest', 'kitchen', 'coffee', 'chair',
  'areaBathroom', 'areaBathroom1', 'widthBathroom', 'heightBathroom', 'doorBathroom', 'wcFront', 'wcSide', 'basinFront', 'bathFront', 'shower', 'widthHall', 'heightHall'];

// Удобство: в Азербайджане не закон. Действует там, где выбранный документ размера не называет.
// Все размеры из официальных документов. Для расстояния от дивана до столика такого документа не нашли, поэтому его не проверяем.
export const COMFORT = {
  widthHall: r(0.9, `${LHDG}, 4.3.1`),
  // low: до невысокой мебели можно меньше. atWall: в ногах односпальной кровати, которая стоит у стены. single: за одним стулом.
  path: r(0.9, `${LHDG}, 4.3.1`), bedSide: r(0.7, `${DQR}, Appendix C, b`, { sides: 2, low: 0.55 }), bedFoot: r(0.7, `${DQR}, Appendix C, b`, { low: 0.55, atWall: 0.25 }),
  wardrobe: r(0.7, `${DQR}, Appendix C, b`), chest: r(0.7, `${DQR}, Appendix C, b`, { low: 0.55 }), kitchen: r(1.2, `${DQR}, 1.2.2`), chair: r(0.9, `${DQR}, Appendix C, a`, { single: 0.7 }),
  wcFront: r(0.533, `${US}, P2705.1`), wcSide: r(0.381, `${US}, P2705.1`), basinFront: r(0.533, `${US}, P2705.1`), bathFront: r(0.7, `${ADM}, Diagram 2.5`), shower: r(0.762, `${US}, P2708.1`),
};

export const STANDARDS = {
  az: {
    url: 'https://arxkom.gov.az/qanunvericilik/normativler/binalarin-muhendis-sistemleri/zhilye-zdaniya',
    rules: {
      areaLiving: r(16, `${AZ}, 5.7`), areaBedroom: r(10, `${AZ}, 5.7`), areaBedroom1: r(8, `${AZ}, 5.7`), areaKitchen: r(8, `${AZ}, 5.7`),
      height: r(2.7, `${AZ}, 5.8`), heightHall: r(2.1, `${AZ}, 5.8`), glazing: r(1 / 8, `${AZ}, 9.13`), door: r(0.8, `${AZA}, 7.1.6`, { soft: true, opening: true }),
    },
  },
  azh: {
    url: 'https://www.arxkom.gov.az/index.php/ru/qanunvericilik/normativler/binalarin-muhendis-sistemleri/azdtn-27-3-ferdi-yasayis-evleri-layihelendirme-normalari',
    rules: {
      areaLiving: r(16, `${AZH}, 5.1`, soft), areaBedroom: r(12, `${AZH}, 5.1`, soft), areaBedroom1: r(9, `${AZH}, 5.1`, soft), areaKitchen: r(9, `${AZH}, 5.1`, soft),
      widthLiving: r(3, `${AZH}, 5.1`), widthBedroom: r(3, `${AZH}, 5.1`), widthBedroom1: r(3, `${AZH}, 5.1`), widthOffice: r(3, `${AZH}, 5.1`), widthKitchen: r(2.6, `${AZH}, 5.1`),
      areaBathroom: r(3.8, `${AZH}, 5.1`, soft), areaBathroom1: r(3.2, `${AZH}, 5.1`, soft), widthBathroom: r(1.5, `${AZH}, 5.1`),
      widthHall: r(1.4, `${AZH}, 5.1`), heightHall: r(2.1, `${AZH}, 5.2`), height: r(2.7, `${AZH}, 5.2`), glazing: r(1 / 8, `${AZH}, 8.14`), door: r(0.8, `${AZA}, 7.1.6`, { soft: true, opening: true }),
    },
  },
  uk: {
    url: 'https://assets.publishing.service.gov.uk/government/uploads/system/uploads/attachment_data/file/540330/BR_PDF_AD_M1_2015_with_2016_amendments_V3.pdf',
    rules: {
      areaBedroom: r(11.5, `${NDSS}, d`, soft), areaBedroom1: r(7.5, `${NDSS}, c`, soft), widthBedroom: r(2.75, `${NDSS}, e`, soft), widthBedroom1: r(2.15, `${NDSS}, c`, soft),
      height: r(2.3, `${NDSS}, i`, soft), door: r(0.75, `${ADM}, Table 1.1`), nib: r(0.3, `${ADM}, 2.22`, soft), path: r(0.75, `${ADM}, 2.25`, { window: true, soft: true }),
      bedSide: r(0.75, `${ADM}, 2.25`, { sides: 2, soft: true }), bedFoot: r(0.75, `${ADM}, 2.25`, soft), kitchen: r(1.2, `${ADM}, 2.24`, soft),
      wcFront: r(1.1, `${ADM}, Diagram 2.5`, soft), wcSide: r(0.4, `${ADM}, Diagram 2.5`, soft), bathFront: r(0.7, `${ADM}, Diagram 2.5`, soft), shower: r(1, `${ADM}, Diagram 2.5`, soft),
    },
  },
  es: {
    url: 'https://www.codigotecnico.org/pdf/Documentos/SUA/DBSUA.pdf',
    rules: {
      widthHall: r(1.1, ES), heightHall: r(2.1, 'CTE DB-SUA 2, 1.1'), door: r(0.8, ES), nib: r(0.3, ES), turn: r(1.5, ES), bedSide: r(0.9, ES, { sides: 1 }), bedFoot: r(0.9, ES),
    },
  },
  it: {
    url: 'https://www.bosettiegatti.eu/info/norme/statali/1975_dm_05_07.htm',
    rules: {
      areaLiving: r(14, `${IT}, 2`), areaBedroom: r(14, `${IT}, 2`), areaBedroom1: r(9, `${IT}, 2`),
      widthHall: r(1, 'D.M. 236/1989, 8.1.9'), heightHall: r(2.4, `${IT}, 1`), height: r(2.7, `${IT}, 1`), heightBathroom: r(2.4, `${IT}, 1`), glazing: r(1 / 8, `${IT}, 5`), door: r(0.75, 'D.M. 236/1989, 8.1.1'),
    },
  },
  no: {
    url: 'https://www.dibk.no/globalassets/byggeregler/regulation-on-technical-requirements-for-construction-works--technical-regulations.pdf',
    rules: { heightHall: r(2.2, `${NO}, 12-7`), height: r(2.4, `${NO}, 12-7`), door: r(0.76, `${NO}, 12-13`), path: r(0.9, `${NO}, 12-7`, { window: true, soft: true }) },
  },
  tr: {
    url: 'https://www.resmigazete.gov.tr/eskiler/2017/07/20170703-8.htm',
    rules: {
      areaLiving: r(12, `${TR}, 29`), areaBedroom: r(9, `${TR}, 29`), areaBedroom1: r(9, `${TR}, 29`), areaKitchen: r(3.3, `${TR}, 29`),
      widthLiving: r(3, `${TR}, 29`), widthBedroom: r(2.5, `${TR}, 29`), widthBedroom1: r(2.5, `${TR}, 29`), widthKitchen: r(1.5, `${TR}, 29`),
      widthHall: r(1.2, `${TR}, 29`), heightHall: r(2.2, `${TR}, 28`), height: r(2.6, `${TR}, 28`), door: r(0.9, `${TR}, 39`),
      areaBathroom: r(3, `${TR}, 29`), areaBathroom1: r(3, `${TR}, 29`), widthBathroom: r(1.5, `${TR}, 29`), heightBathroom: r(2.2, `${TR}, 28`), doorBathroom: r(0.8, `${TR}, 39`, soft),
    },
  },
  us: {
    url: 'https://up.codes/viewer/texas/irc-2021/chapter/3/building-planning',
    rules: {
      ...Object.fromEntries(['areaLiving', 'areaBedroom', 'areaBedroom1', 'areaOffice'].map(k => [k, r(6.5, `${US}, R304.1`)])),
      ...Object.fromEntries(['widthLiving', 'widthBedroom', 'widthBedroom1', 'widthOffice'].map(k => [k, r(2.13, `${US}, R304.2`)])),
      height: r(2.13, `${US}, R305.1`), glazing: r(0.08, `${US}, R303.1`),
      wcFront: r(0.533, `${US}, P2705.1`), wcSide: r(0.381, `${US}, P2705.1`), basinFront: r(0.533, `${US}, P2705.1`), shower: r(0.762, `${US}, P2708.1`),
    },
  },
  comfort: { url: 'https://www.valeofglamorgan.gov.uk/Documents/Living/Planning/Policy/LDP/Examination-Documents-2015/Welsh-Government-DQR-Design-Standards-Guidance-July-2005.pdf', rules: {} },
  custom: { rules: {} },
};

// Где открыть документ. Первое совпадение с началом ссылки «at»; для PDF сразу нужная страница.
const DQR_URL = STANDARDS.comfort.url, LINKS = [
  ['Mənzil Məcəlləsi', 'https://www.family.gov.az/store/media/M%C9%99nzil%20M.doc'], ['TBDY 2018', 'https://www.resmigazete.gov.tr/eskiler/2018/03/20180318M1-2-1.pdf#page=135'],
  ['Tikinti obyektinin sahəsinin', 'https://arxkom.gov.az/qanunvericilik/normativler/binalarin-muhendis-sistemleri/tikinti-obyektlerinin-sahesinin-ve-hecminin-hesablanmasi-qaydalari#page=2'],
  [`${DQR}, Appendix C, a`, `${DQR_URL}#page=50`], [`${DQR}, Appendix C, b`, `${DQR_URL}#page=51`], [`${DQR}, 1.2.2`, `${DQR_URL}#page=9`],
  [`${DQR}, 1.3.3`, `${DQR_URL}#page=13`], [`${DQR}, 2.3.2`, `${DQR_URL}#page=21`], [`${LHDG}, Appendix 2`, 'https://www.london.gov.uk/media/8395/download#page=95'],
  ['16 CFR 1261', 'https://www.govinfo.gov/content/pkg/FR-2023-05-04/html/2023-08997.htm'], ['CPSC', 'https://www.cpsc.gov/Business--Manufacturing/Business-Education/Business-Guidance/Clothing-Storage-Units'], ['Anchor It!', 'https://www.anchorit.gov/'],
  ['EN 14749', 'https://www.satra.com/spotlight/article.php?id=544'], ['ГОСТ 16371-2014', 'https://meganorm.ru/mega_doc/norm/gost_gosudarstvennyj-standart/18/gost_16371-2014_mezhgosudarstvennyy_standart_mebel_obshchie.html'],
  [`${DQR}, 1.2.3`, `${DQR_URL}#page=10`], [`${DQR}, 1.2.6`, `${DQR_URL}#page=11`],
  [`${US}, P27`, 'https://up.codes/viewer/texas/irc-2021/chapter/27/plumbing-fixtures'], [`${ADM}, Diagram 2.5`, `${STANDARDS.uk.url}#page=28`],
  ['СНиП 2.04.01', 'https://meganorm.ru/Data2/1/4294854/4294854704.htm'],
  [LHDG, 'https://www.london.gov.uk/media/8395/download#page=14'],
  [AZH, STANDARDS.azh.url], [AZ, STANDARDS.az.url], [AZA, 'https://www.arxkom.gov.az/en/qanunvericilik/normativler/sehersalma-ve-abadlasdirmaya-elilliyi-olan-sexslere-aid-senedler/azdtn-26-5-bina-ve-qurgularin-layihelendirilmesinde-elilliyi-olan-sexsler-ucun-zeruri-olan-heyat-ve-fealiyyet-seraitinin-yaradilmasi-qaydalari-609'],
  [`${ADM}, 1.17`, `${STANDARDS.uk.url}#page=16`], [`${ADM}, 2.22`, `${STANDARDS.uk.url}#page=25`], [`${ADM}, 2.2`, `${STANDARDS.uk.url}#page=26`], [ADM, STANDARDS.uk.url],
  [NDSS, 'https://www.gov.uk/government/publications/technical-housing-standards-nationally-described-space-standard/technical-housing-standards-nationally-described-space-standard'],
  [ES, STANDARDS.es.url], ['CTE DB-SUA 2', STANDARDS.es.url], [IT, STANDARDS.it.url], ['D.M. 236/1989', 'https://www.bosettiegatti.eu/info/norme/statali/1989_0236.htm'],
  [NO, STANDARDS.no.url], [TR, STANDARDS.tr.url], [US, STANDARDS.us.url],
  ['Elektrik qurğularının', 'https://arxkom.gov.az/ru/qanunvericilik/normativler/muhendis-sistemleri/elektrik-qurgularinin-qurasdirilmasi-qaydasi'],
  ['СП 256', 'https://meganorm.ru/Data2/1/4293751/4293751598.htm'],
  ['Universal Design Ireland', 'https://universaldesign.ie/built-environment/universal-design-guidelines-for-changing-places-toilets/universal-design-guidelines-for-changing-places-toilets-browsable/design-and-installation-2/doors-to-changing-places-toilets'],
];
export const linkOf = at => LINKS.concat(HOME_LINKS).find(([start]) => at?.startsWith(start))?.[1] || '';

/** Дверь в ванную или туалет: что говорят прочитанные документы. key: текст door.* */
export const BATH_DOOR = [
  { key: 'az', level: 'soft', at: `${AZA}, 6.3.3` },
  { key: 'uk', level: 'soft', at: `${ADM}, 1.17` },
  { key: 'es', level: 'soft', at: `${ES}` },
];
export const DOOR_WHY = 'Universal Design Ireland, Changing Places Toilets';
export const DOOR_LOCK = `${AZA}, 6.3.9`;

const SNIP = 'СНиП 2.04.01-85*', PIPE = 'Elektrik qurğularının quraşdırılması Qaydaları (2024)';
/** Что документы говорят про воду, канализацию и воздух: [ключ water.*, документы]. */
export const WATER = [
  ['place', [`${AZ}, 9.20`]], ['pipes', [`${SNIP}, 17.10`]], ['slope', [`${SNIP}, 18.2`]], ['hot', [`${SNIP}, 2.2`, `${DQR}, 1.2.6`]],
  ['air', [`${AZ}, cədvəl 6`]], ['zones', [`${PIPE}, 237.2.1–237.2.5`]], ['window', [`${DQR}, 1.2.3`]],
];
/** Уклон труб, которые не рассчитывают отдельно: унитаз 85 и 100 мм, остальное 40-50 мм. */
export const DRAIN = { at: `${SNIP}, 18.2`, of: type => (type === 'toilet' ? { d: '100', k: 0.02 } : { d: '50', k: 0.03 }) };

/** Колонны, выступы и короба: какие документы открыты и что из них взято. */
const HOME = 'Mənzil Məcəlləsi (2009)';
export const BUILT = {
  thin: 0.3, size: 'TBDY 2018, 7.3.1.1', area: 'Tikinti obyektinin sahəsinin və həcminin hesablanması Qaydaları (2012), 3.2',
  law: { column: [`${HOME}, 23.1, 24.1`], pier: [`${HOME}, 23.1, 24.1`], duct: [`${HOME}, 35.1, 39.2`, `${AZ}, 4.4`] },
};

/** Комоды и тумбы: где нужны, где лишние, как не дать упасть. Строки: [ключ cab.*, документы]; без документа это практика. */
const TIP = ['tipUs', ['16 CFR 1261', 'CPSC, Clothing Storage Units']], TIP2 = ['anchor', ['Anchor It!, CPSC']], TIP3 = ['tipEu', ['EN 14749 (SATRA)']], TIP4 = ['tipCis', ['ГОСТ 16371-2014, 5.2.31']];
export const CABINETS = {
  chest: [['size', [`${DQR}, Appendix C, b`, `${LHDG}, Appendix 2`]], ['need', [`${DQR}, 1.3.3`, `${LHDG}, Appendix 2`]], ['extra', [`${LHDG}, Appendix 2`, `${DQR}, 2.3.2`]], ['bad'], TIP2, TIP, TIP3, TIP4, ['law']],
  tv: [['size', [`${DQR}, Appendix C, a`, `${LHDG}, Appendix 2`]], ['need', [`${DQR}, 1.3.3`]], ['extra'], ['bad'], TIP2, TIP3],
  night: [['size', [`${LHDG}, Appendix 2`]], ['need', [`${DQR}, 1.3.3`]], ['extra'], ['bad']],
};

/** Своя таблица начинается с азербайджанских норм и удобства. */
export const ownDefaults = () => Object.fromEntries(RULES.map(k => [k, (STANDARDS.az.rules[k] || COMFORT[k])?.v ?? null]));

/** Правила для плана: {ключ: {v, at, level}}. level: must, soft, comfort, own. */
export function rulesFor(plan) {
  if (plan.std === 'custom') return Object.fromEntries(RULES.filter(k => plan.own?.[k] > 0).map(k => [k, { v: plan.own[k], sides: 2, opening: true, level: 'own' }]));
  const { rules } = STANDARDS[plan.std] || STANDARDS.az, out = {};
  for (const k of RULES) {
    if (rules[k]) out[k] = { ...rules[k], level: rules[k].soft ? 'soft' : 'must' };
    else if (COMFORT[k]) out[k] = { ...COMFORT[k], level: 'comfort' };
  }
  return out;
}

// Распространённые размеры мебели, ширина в метрах
export const SIZES = {
  bath: [1.5, 1.6, 1.7, 1.8], shower: [0.8, 0.9, 1, 1.2], basin: [0.5, 0.6, 0.8, 1, 1.2],
  toys: [0.6, 0.8, 1.2], sofa: [1.6, 1.85, 2.2, 2.5], bed: [0.9, 1.4, 1.6, 1.8, 2], wardrobe: [1.2, 1.8, 2.4], coat: [0.8, 1, 1.2], console: [0.7, 0.9, 1.1], dining: [1.2, 1.4, 1.6, 1.8],
  desk: [1.2, 1.4, 1.6], coffee: [0.8, 1.1, 1.3], tv: [1.2, 1.5, 1.8], chest: [0.75, 1.05, 1.5, 2], kitchen: [2.4, 3, 3.6], column: [0.3, 0.4, 0.5, 0.6], pier: [0.4, 0.6, 0.8], duct: [0.3, 0.4, 0.6, 0.8, 1], door: [0.7, 0.8, 0.9], window: [0.9, 1.2, 1.5, 1.8],
};
