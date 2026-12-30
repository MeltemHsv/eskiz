// Нормы и размеры для проверки плана. Метры, квадратные метры, доли. Подробности и цитаты: папка standartlar.
// at: документ и пункт. soft: документ это рекомендует или требует не везде. opening: размер проёма, а не чистого прохода.
const r = (v, at, more = {}) => ({ v, at, ...more });
const soft = { soft: true };

const AZ = 'AzDTN 2.7-2', AZH = 'AzDTN 2.7-3', AZA = 'AzDTN 2.6-5', ADM = 'Approved Document M', NDSS = 'Space standard (2015)';
const TR = 'Planlı Alanlar İmar Yönetmeliği', ES = 'CTE DB-SUA, Anejo A', NO = 'TEK17', IT = 'D.M. 5.7.1975', US = 'IRC 2021', KB = 'NKBA (1994)';
const GUIDE = 'makeyourflat.com, interiorindex.org';

// Порядок полей в таблице и в своих размерах
export const RULES = ['areaLiving', 'areaBedroom', 'areaBedroom1', 'areaKitchen', 'areaOffice', 'widthLiving', 'widthBedroom', 'widthBedroom1',
  'widthKitchen', 'widthOffice', 'height', 'glazing', 'door', 'nib', 'path', 'turn', 'bedSide', 'bedFoot', 'wardrobe', 'kitchen', 'coffee', 'chair'];

// Удобство: не закон. Действует там, где выбранный документ размера не называет.
export const COMFORT = {
  path: r(0.9, GUIDE), bedSide: r(0.6, GUIDE, { sides: 2 }), bedFoot: r(0.6, GUIDE), wardrobe: r(0.6, GUIDE),
  kitchen: r(0.91, `${KB}, 1`), coffee: r(0.35, GUIDE), chair: r(0.8, GUIDE),
};

export const STANDARDS = {
  az: {
    url: 'https://arxkom.gov.az/qanunvericilik/normativler/binalarin-muhendis-sistemleri/zhilye-zdaniya',
    rules: {
      areaLiving: r(16, `${AZ}, 5.7`), areaBedroom: r(10, `${AZ}, 5.7`), areaBedroom1: r(8, `${AZ}, 5.7`), areaKitchen: r(8, `${AZ}, 5.7`),
      height: r(2.7, `${AZ}, 5.8`), glazing: r(1 / 8, `${AZ}, 9.13`), door: r(0.8, `${AZA}, 7.1.6`, { soft: true, opening: true }),
    },
  },
  azh: {
    url: 'https://www.arxkom.gov.az/index.php/ru/qanunvericilik/normativler/binalarin-muhendis-sistemleri/azdtn-27-3-ferdi-yasayis-evleri-layihelendirme-normalari',
    rules: {
      areaLiving: r(16, `${AZH}, 5.1`, soft), areaBedroom: r(12, `${AZH}, 5.1`, soft), areaBedroom1: r(9, `${AZH}, 5.1`, soft), areaKitchen: r(9, `${AZH}, 5.1`, soft),
      widthLiving: r(3, `${AZH}, 5.1`), widthBedroom: r(3, `${AZH}, 5.1`), widthBedroom1: r(3, `${AZH}, 5.1`), widthOffice: r(3, `${AZH}, 5.1`), widthKitchen: r(2.6, `${AZH}, 5.1`),
      height: r(2.7, `${AZH}, 5.2`), glazing: r(1 / 8, `${AZH}, 8.14`), door: r(0.8, `${AZA}, 7.1.6`, { soft: true, opening: true }),
    },
  },
  uk: {
    url: 'https://assets.publishing.service.gov.uk/government/uploads/system/uploads/attachment_data/file/540330/BR_PDF_AD_M1_2015_with_2016_amendments_V3.pdf',
    rules: {
      areaBedroom: r(11.5, `${NDSS}, d`, soft), areaBedroom1: r(7.5, `${NDSS}, c`, soft), widthBedroom: r(2.75, `${NDSS}, e`, soft), widthBedroom1: r(2.15, `${NDSS}, c`, soft),
      height: r(2.3, `${NDSS}, i`, soft), door: r(0.75, `${ADM}, Table 1.1`), nib: r(0.3, `${ADM}, 2.22`, soft), path: r(0.75, `${ADM}, 2.25`, { window: true, soft: true }),
      bedSide: r(0.75, `${ADM}, 2.25`, { sides: 2, soft: true }), bedFoot: r(0.75, `${ADM}, 2.25`, soft), kitchen: r(1.2, `${ADM}, 2.24`, soft),
    },
  },
  es: {
    url: 'https://www.codigotecnico.org/pdf/Documentos/SUA/DBSUA.pdf',
    rules: {
      door: r(0.8, ES), nib: r(0.3, ES), turn: r(1.5, ES), bedSide: r(0.9, ES, { sides: 1 }), bedFoot: r(0.9, ES),
    },
  },
  it: {
    url: 'https://www.bosettiegatti.eu/info/norme/statali/1975_dm_05_07.htm',
    rules: {
      areaLiving: r(14, `${IT}, 2`), areaBedroom: r(14, `${IT}, 2`), areaBedroom1: r(9, `${IT}, 2`),
      height: r(2.7, `${IT}, 1`), glazing: r(1 / 8, `${IT}, 5`), door: r(0.75, 'D.M. 236/1989, 8.1.1'),
    },
  },
  no: {
    url: 'https://www.dibk.no/globalassets/byggeregler/regulation-on-technical-requirements-for-construction-works--technical-regulations.pdf',
    rules: { height: r(2.4, `${NO}, 12-7`), door: r(0.76, `${NO}, 12-13`), path: r(0.9, `${NO}, 12-7`, { window: true, soft: true }) },
  },
  tr: {
    url: 'https://www.resmigazete.gov.tr/eskiler/2017/07/20170703-8.htm',
    rules: {
      areaLiving: r(12, `${TR}, 29`), areaBedroom: r(9, `${TR}, 29`), areaBedroom1: r(9, `${TR}, 29`), areaKitchen: r(3.3, `${TR}, 29`),
      widthLiving: r(3, `${TR}, 29`), widthBedroom: r(2.5, `${TR}, 29`), widthBedroom1: r(2.5, `${TR}, 29`), widthKitchen: r(1.5, `${TR}, 29`),
      height: r(2.6, `${TR}, 28`), door: r(0.9, `${TR}, 39`),
    },
  },
  us: {
    url: 'https://up.codes/viewer/texas/irc-2021/chapter/3/building-planning',
    rules: {
      ...Object.fromEntries(['areaLiving', 'areaBedroom', 'areaBedroom1', 'areaOffice'].map(k => [k, r(6.5, `${US}, R304.1`)])),
      ...Object.fromEntries(['widthLiving', 'widthBedroom', 'widthBedroom1', 'widthOffice'].map(k => [k, r(2.13, `${US}, R304.2`)])),
      height: r(2.13, `${US}, R305.1`), glazing: r(0.08, `${US}, R303.1`),
    },
  },
  comfort: { url: 'https://makeyourflat.com/guides/furniture-clearances/', rules: {} },
  custom: { rules: {} },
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
  sofa: [1.6, 1.85, 2.2, 2.5], bed: [0.9, 1.4, 1.6, 1.8, 2], wardrobe: [1.2, 1.8, 2.4], dining: [1.2, 1.4, 1.6, 1.8],
  desk: [1.2, 1.4, 1.6], coffee: [0.8, 1.1, 1.3], tv: [1.2, 1.5, 1.8], kitchen: [2.4, 3, 3.6], door: [0.7, 0.8, 0.9], window: [0.9, 1.2, 1.5, 1.8],
};
