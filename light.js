// Подсказки по свету для комнаты. Источники и оговорки: папка standartlar, раздел İşıqlandırma.
// lux: общий свет по СП 52.13330.2016, таблица Л.1. В норме для жилых комнат это освещённость на полу.
// kelvin: Home Lighting Design Guide Pocket Book (Канада).
const SP = 'СП 52.13330.2016, Л.1';
export const LIGHT = {
  living: { lux: 150, at: `${SP}, 187`, kelvin: '2700–3000', layers: ['ambient', 'task', 'accent'] },
  bedroom: { lux: 150, at: `${SP}, 187`, kelvin: '2700–3000', layers: ['ambient', 'task', 'accent'] },
  kids: { lux: 150, at: `${SP}, 187`, kelvin: '2700–3000', layers: ['ambient', 'task', 'accent'] }, // жилая комната; стол освещают отдельно
  hall: { lux: 50, at: `${SP}, 189`, kelvin: '2700–3000', layers: ['ambient', 'task', 'accent'] },
  balcony: { kelvin: '2700–3000', layers: ['ambient', 'task', 'accent'] }, // нормы для балкона в прочитанных таблицах нет, число не показываем
  kitchen: { lux: 150, at: `${SP}, 188`, kelvin: '2700–3000', layers: ['ambient', 'task', 'accent'] },
  bathroom: { lux: 50, at: `${SP}, 189`, kelvin: '2700–3000', layers: ['ambient', 'task', 'accent'] },
  office: { lux: 300, at: `${SP}, 1`, kelvin: '3500', layers: ['ambient', 'task', 'accent'] }, // норма для рабочих кабинетов
};

const REACH = 0.5; // наше допущение: до пола или стола доходит половина света ламп

/** Примерный световой поток всех ламп общего света, лм, с округлением до 100. */
export const lumens = (room, area) => Math.round(LIGHT[room].lux * area / REACH / 100) * 100;

export const LIGHT_SOURCES = [
  ['СП 52.13330.2016', 'https://meganorm.ru/Data2/1/4293747/4293747646.htm'],
  ['Canada.ca', 'https://www.canada.ca/en/environment-climate-change/services/energy-efficiency/energy-star/home-lighting-design-guide-pocket-book.html'],
  ['PLOS Biology, 2022', 'https://doi.org/10.1371/journal.pbio.3001571'],
  ['NIGMS', 'https://www.nigms.nih.gov/education/fact-sheets/Pages/circadian-rhythms'],
  ['AOA', 'https://www.aoa.org/healthy-eyes/eye-and-vision-conditions/computer-vision-syndrome'],
  ['Legrand, NF C 15-100', 'https://www.legrand.fr/questions-frequentes/quelle-est-la-norme-nf-c-15-100-pour-la-salle-de-bain'],
];
