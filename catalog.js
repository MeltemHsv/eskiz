// Справочники: предметы, комнаты, стили. Размеры в метрах.
// Поворот 0: спинка предмета у верхней стены плана, лицом вниз.

export const ITEMS = {
  sofa:     { w: 2.2, d: 0.95 },
  armchair: { w: 0.85, d: 0.85 },
  coffee:   { w: 1.1, d: 0.6 },
  tv:       { w: 1.8, d: 0.42 },
  bed:      { w: 1.8, d: 2.1 },
  crib:     { w: 1.25, d: 0.68 },            // спинка вдоль стены, перед ней стоит взрослый
  bunk:     { w: 0.98, d: 2.05, tall: true }, // двухъярусная кровать
  night:    { w: 0.45, d: 0.4 },
  wardrobe: { w: 1.8, d: 0.6, tall: true },
  shelf:    { w: 1.0, d: 0.35, tall: true },
  chest:    { w: 1.05, d: 0.45 },            // комод, тумба, буфет: высота 80–85 см
  coat:     { w: 1.0, d: 0.38, tall: true }, // вешалка с крючками, скамьёй и полкой для обуви
  console:  { w: 0.9, d: 0.32 },             // узкий столик, над ним зеркало
  dining:   { w: 1.6, d: 0.9 },
  chair:    { w: 0.48, d: 0.5 },
  desk:     { w: 1.4, d: 0.7 },
  toys:     { w: 0.8, d: 0.4 },
  kitchen:  { w: 2.8, d: 0.62, tall: true },
  rug:      { w: 2.6, d: 1.8 },
  lamp:     { w: 0.4, d: 0.4 },
  plant:    { w: 0.5, d: 0.5 },
  toilet:   { w: 0.38, d: 0.68 },
  basin:    { w: 0.6, d: 0.48 },
  bath:     { w: 1.7, d: 0.75 },
  shower:   { w: 0.9, d: 0.9 },
  washer:   { w: 0.6, d: 0.6 },
  // Части здания: от пола до потолка, их не переставляют
  column:   { w: 0.4, d: 0.4, tall: true, built: true },
  pier:     { w: 0.6, d: 0.3, tall: true, built: true },
  duct:     { w: 0.6, d: 0.4, tall: true, built: true },
};
export const isBuilt = it => !!ITEMS[it.type]?.built;
/** В примере комнаты стены не идеально прямые, как и в жизни: [тип, x, y, ширина, глубина]. */
export const SAMPLE_BUILT = {
  living: (w, l) => ['pier', w, 1.2, 0.5, 0.3], bedroom: (w, l) => ['pier', w, 1.3, 0.5, 0.3], kitchen: (w, l) => ['duct', w - 0.25, 0.2, 0.5, 0.4],
  office: (w, l) => ['pier', 2.4, l, 0.5, 0.3], bathroom: (w, l) => ['duct', 0, 1.1, 0.4, 0.25], kids: (w, l) => ['pier', 0, l - 1.2, 0.4, 0.25],
  hall: (w, l) => ['duct', w, 0, 0.4, 0.25], balcony: (w, l) => ['pier', 0, l, 0.3, 0.2],
};

export const OPENINGS = {
  window: { w: 1.8 },
  door:   { w: 0.9 },
};

// Стены: 0 верх, 1 право, 2 низ, 3 лево. t: центр проёма вдоль стены.
export const ROOMS = {
  living: {
    w: 5, l: 4,
    layout: (w, l) => ({
      items: [
        ['rug', w / 2, l / 2 + 0.05, 0], ['sofa', w / 2, l - 0.6, 180],
        ['coffee', w / 2, l / 2 + 0.1, 0], ['tv', w / 2, 0.3, 0],
        ['armchair', w / 2 - 1.65, l / 2 + 0.1, 270], ['lamp', w / 2 + 1.5, l - 0.45, 0],
        ['plant', 0.4, l - 0.4, 0], ['shelf', 0.22, 0.65, 270],
      ],
      openings: [['window', 3, l / 2 + 0.25, 1.8], ['door', 1, l - 0.8, 0.9]],
    }),
  },
  bedroom: {
    w: 4.2, l: 4,
    layout: (w, l) => ({
      items: [
        ['rug', w / 2, 1.7, 0], ['bed', w / 2, 1.12, 0],
        ['night', w / 2 - 1.2, 0.25, 0], ['night', w / 2 + 1.2, 0.25, 0],
        ['wardrobe', 0.33, l - 0.95, 270],
      ],
      openings: [['window', 3, 1.1, 1.5], ['door', 1, l - 1.25, 0.9]],
    }),
  },
  kids: {
    w: 3.4, l: 3.6,
    layout: (w, l) => ({
      items: [
        ['rug', w / 2, l / 2 + 0.1, 0, 1.4, 1.2], ['bed', w - 0.48, 1.05, 0, 0.9, 2], ['night', w - 1.2, 0.25, 0],
        ['desk', 0.33, 1.35, 270, 1.2, 0.6], ['chair', 0.85, 1.35, 90],
        ['wardrobe', 0.8, l - 0.33, 180, 1.5], ['toys', 0.55, 0.24, 0],
      ],
      openings: [['window', 3, 1.35, 1.5], ['door', 1, l - 0.65, 0.9]],
    }),
  },
  kitchen: {
    w: 5, l: 3.8,
    layout: (w, l) => ({
      items: [
        ['kitchen', w / 2 + 0.6, 0.33, 0], ['dining', w / 2, l - 1.35, 0],
        ['chair', w / 2 - 0.42, l - 2.05, 0], ['chair', w / 2 + 0.42, l - 2.05, 0],
        ['chair', w / 2 - 0.42, l - 0.65, 180], ['chair', w / 2 + 0.42, l - 0.65, 180],
        ['plant', 0.45, l - 0.45, 0],
      ],
      openings: [['window', 3, l / 2, 1.6], ['door', 1, l - 0.8, 0.9]],
    }),
  },
  balcony: { // застеклённый: во всю наружную стену окно, дверь открывается в комнату
    w: 3.6, l: 1.5,
    layout: (w, l) => ({
      items: [['armchair', 0.5, l / 2, 270, 0.75, 0.8], ['coffee', 1.25, 0.32, 0, 0.5, 0.5], ['armchair', w - 0.5, l / 2, 90, 0.75, 0.8], ['plant', w - 1.2, 0.27, 0, 0.4, 0.4]],
      openings: [['window', 0, w / 2, w - 0.3], ['door', 2, w / 2, 0.9, 'out']],
    }),
  },
  hall: {
    w: 4, l: 1.8,
    layout: (w, l) => ({
      items: [
        ['rug', w / 2 - 0.2, l - 0.62, 0, 2, 0.8], ['wardrobe', 0.95, 0.33, 0], ['coat', 2.4, 0.21, 0], ['console', 2.5, l - 0.18, 180],
      ],
      openings: [['door', 1, l - 0.6, 0.9], ['door', 3, l - 0.6, 0.9, 'out'], ['door', 2, 1.2, 0.9, 'out']],
    }),
  },
  office: {
    w: 3.8, l: 3.4,
    layout: (w, l) => ({
      items: [
        ['rug', w / 2, l / 2, 0], ['desk', w / 2, 0.42, 0], ['chair', w / 2, 1.0, 180],
        ['shelf', w - 0.25, 0.8, 90], ['armchair', 0.7, l - 0.7, 225],
        ['plant', 0.4, 0.4, 0], ['lamp', 1.45, l - 0.3, 0],
      ],
      openings: [['window', 3, l / 2, 1.6], ['door', 1, l - 0.7, 0.9]],
    }),
  },
  bathroom: {
    w: 2.4, l: 2.2,
    layout: (w, l) => ({
      items: [
        ['bath', 0.87, 0.395, 0], ['washer', w - 0.32, 0.32, 0],
        ['toilet', 0.36, l - 0.45, 270], ['basin', w - 0.26, l - 0.85, 90],
      ],
      openings: [['door', 2, w - 1.05, 0.9, 'out']],
    }),
  },
};

// wall/accent: цвет стен; feature: отделка акцентной стены (plain|brick|slats|panels|arches); arch: форма арки (round|pointed)
// floor: planks|herringbone|concrete; legs: wood|metal|plinth
const v = (wall, accent, floorColor, sofa, wood, rug, pop) =>
  ({ wall, accent, floorColor, sofa, wood, rug, pop });

export const STYLES = {
  scandi: {
    feature: 'plain', floor: 'planks', legs: 'wood', metal: '#e8e6e1',
    variants: [
      v('#f1f0ec', '#dfe5e3', '#d3b58c', '#a9b0b0', '#cfa876', '#e9e6de', '#d9a441'),
      v('#eef1f2', '#6f8b99', '#c9ae8a', '#d9dbd9', '#c49a68', '#c5d0d4', '#26465a'),
      v('#f0f1ec', '#8b9a80', '#cdb28b', '#e2ded3', '#b98c5a', '#dcdccf', '#55684b'),
      v('#f3f0ee', '#d9c3bd', '#d6bd98', '#8f9596', '#c9a273', '#ece5e0', '#8f2f3a'),
    ],
  },
  loft: {
    feature: 'brick', floor: 'concrete', legs: 'metal', metal: '#1d1e20',
    variants: [
      v('#c9c5bf', '#9c5540', '#8d8b88', '#7a4a2c', '#7b5535', '#5b5c5e', '#c9862f'),
      v('#dcdad5', '#d8d3ca', '#9a9894', '#3d4347', '#8a6340', '#a9a49b', '#b5482e'),
      v('#a6a7a8', '#54565a', '#77787a', '#a39a8c', '#6d4a30', '#3f4145', '#d29a3a'),
      v('#d2c7b8', '#b0755a', '#a39c92', '#4c5a4c', '#94683e', '#77695a', '#2f4a4f'),
    ],
  },
  classic: {
    feature: 'panels', floor: 'herringbone', legs: 'wood', metal: '#b8935a',
    variants: [
      v('#e9e7e2', '#e2dfd8', '#b08a5e', '#d6d0c6', '#6b4a33', '#d9d4ca', '#b8935a'),
      v('#e6e6df', '#2f5748', '#9a7048', '#e0dacd', '#5a3b28', '#cfcabb', '#b8935a'),
      v('#e8e9ea', '#2d425f', '#a67f55', '#c9ccd0', '#553a2a', '#bcc3cb', '#c49a5a'),
      v('#f0e8e4', '#d3b5aa', '#b69169', '#efe9e2', '#77543c', '#e3d6cf', '#7e4a4f'),
    ],
  },
  minimal: {
    feature: 'plain', floor: 'concrete', legs: 'plinth', metal: '#3a3c3e',
    variants: [
      v('#f4f4f3', '#f4f4f3', '#c9c8c5', '#e4e3e0', '#d9d7d2', '#dcdbd7', '#1f2123'),
      v('#dedbd6', '#b9b3aa', '#aaa59d', '#8b867e', '#a48a6d', '#c9c4bc', '#e6e1d8'),
      v('#efefee', '#2b2d30', '#8f8f8e', '#f0efec', '#33353a', '#c3c3c2', '#b93a2b'),
      v('#ece5d9', '#d8cbb6', '#c8b99f', '#cdbda3', '#b99f7c', '#e2d8c6', '#6b5843'),
    ],
  },
  japandi: {
    feature: 'slats', floor: 'planks', legs: 'wood', metal: '#2a2826',
    variants: [
      v('#ebe7df', '#c8a679', '#c2a27a', '#d3cabb', '#b8936a', '#ddd4c4', '#3c3a36'),
      v('#ddd7cc', '#5e4330', '#8a674a', '#cfc6b6', '#5b4231', '#c4b9a6', '#8d9a7c'),
      v('#e4e4d9', '#a88a63', '#b2946d', '#7f8a70', '#9c7b56', '#d3d0be', '#46523d'),
      v('#e8dcd0', '#b98d6a', '#ab8661', '#b0714f', '#94704e', '#d9c7b5', '#2f2c29'),
    ],
  },
  midcentury: {
    feature: 'plain', floor: 'herringbone', legs: 'wood', metal: '#b08a45',
    variants: [
      v('#efeae0', '#3f6b6b', '#9b6b42', '#d19a2e', '#84502c', '#e5d9c0', '#b4472d'),
      v('#f0ece3', '#d8a24a', '#a57549', '#2f7475', '#8b5731', '#dfd6c3', '#c65a34'),
      v('#f1e9de', '#c06a45', '#946640', '#4d6a5b', '#7a4727', '#e8dcc6', '#dba63d'),
      v('#ece8db', '#7c7d4a', '#a0744a', '#b85b35', '#80502f', '#dcd3b8', '#2e5a63'),
    ],
  },
  artdeco: {
    feature: 'panels', floor: 'herringbone', legs: 'metal', metal: '#c9a14e',
    variants: [
      v('#ece6da', '#1f3d3a', '#6b4630', '#1f5a52', '#3a241a', '#cfc3a8', '#c9a14e'),
      v('#e9e4e0', '#23263a', '#7a5238', '#2b3560', '#3b2720', '#bdb8c4', '#d0a95a'),
      v('#efe3dd', '#6e2f3a', '#7d5539', '#7c2f3f', '#42281d', '#dcc6bb', '#c9a14e'),
      v('#eeeae2', '#1f2022', '#8a6142', '#d9cfbd', '#2a1d17', '#a89f90', '#b8893a'),
    ],
  },
  mediterranean: {
    feature: 'arches', arch: 'round', floor: 'concrete', legs: 'wood', metal: '#4a3a2c',
    variants: [
      v('#f7f3ea', '#efe6d4', '#c07a52', '#ece4d4', '#8a5f3c', '#e4d8c0', '#2f6d94'),
      v('#f6f5f0', '#2f6d94', '#d0b694', '#f0ece2', '#a3774c', '#c9d9e0', '#e0a63a'),
      v('#f5ecdc', '#d79a68', '#b8704a', '#dccdb2', '#7a5233', '#ead9bd', '#6f7d4a'),
      v('#f4f1e6', '#8f9a68', '#c78a60', '#e6dfcc', '#8b6440', '#d8d6bc', '#b9543a'),
    ],
  },
  boho: {
    feature: 'plain', floor: 'planks', legs: 'wood', metal: '#a8814d',
    variants: [
      v('#f3ece0', '#c98a5c', '#b98d5f', '#e3d3ba', '#a0703f', '#c4683f', '#2f7a78'),
      v('#f1eadf', '#6f8068', '#a87c50', '#d9c4a3', '#8c5e35', '#d3a24c', '#b5523b'),
      v('#efe6db', '#a65c4a', '#c09a6d', '#c9a98a', '#9b6b40', '#7a3f4a', '#e0a83f'),
      v('#f4efe6', '#d9bf97', '#c8a274', '#f0e6d4', '#b58351', '#a9b49a', '#8c4a66'),
    ],
  },
  provence: {
    feature: 'panels', floor: 'planks', legs: 'wood', metal: '#8d8578',
    variants: [
      v('#f4f1ea', '#c3bfd6', '#cdb594', '#e9e2d6', '#d8cbb5', '#ddd5e2', '#8f84b5'),
      v('#f5f2e8', '#b9c7b0', '#c7ad88', '#ede6d6', '#cfc0a5', '#dfe0cd', '#c98f8f'),
      v('#f3f1ec', '#aebfca', '#d2bb9b', '#dfe3e2', '#dcd2c0', '#d3dce0', '#d9b45f'),
      v('#f6efe8', '#e3c6bb', '#c9af8e', '#f0e4da', '#d3c0a8', '#ead8cd', '#8b9a78'),
    ],
  },
  hitech: {
    feature: 'plain', floor: 'concrete', legs: 'metal', metal: '#c8ccd0',
    variants: [
      v('#f2f4f5', '#dfe4e8', '#b9bdc1', '#8d949b', '#e4e6e8', '#a9b0b6', '#1c6dd0'),
      v('#d5d9dd', '#2a2f36', '#7e8489', '#33383f', '#4a4f55', '#565c63', '#19b5c4'),
      v('#eef0f1', '#9aa3ab', '#a5a9ac', '#f1f2f2', '#25282c', '#c7ccd0', '#e2452f'),
      v('#e3e6e8', '#46525e', '#8c9195', '#a8b1b9', '#d5d8da', '#737b83', '#9bd12f'),
    ],
  },
  oriental: {
    feature: 'arches', arch: 'pointed', floor: 'herringbone', legs: 'wood', metal: '#b98a3c',
    variants: [
      v('#f1e7d6', '#8c2f2b', '#8f5d38', '#a63d34', '#5c361f', '#8e2a2a', '#d3a03f'),
      v('#eee8da', '#1f6a72', '#a06d42', '#e0d2b6', '#6a4024', '#2b5b74', '#d98a35'),
      v('#f3ead9', '#c08a3e', '#94623b', '#7a4a2e', '#4f2e1c', '#a8482f', '#2e6b5a'),
      v('#ece4d6', '#4a3a5e', '#865634', '#cbb48f', '#54331f', '#6a3350', '#c99a45'),
    ],
  },
};
for (const [key, style] of Object.entries(STYLES)) style.key = key;

// ---------- ванная по стилям ----------
// Стены, пол и тумба здесь свои: плитка, камень и сантехника, а не краска и паркет.
// tile, tile2, tileFloor: вид плитки (основные стены, акцентная стена, пол); second: второй цвет рисунка; vein: цвет прожилок мрамора
const b = (wall, tile, accent, tile2, floorColor, tileFloor, wood, stone, more) => ({ wall, tile, accent, tile2, floorColor, tileFloor, wood, stone, ...more });
export const BATHS = {
  scandi: { vanity: 'legs', mirror: 'round', tub: 'oval', shower: 'frame', variants: [
    b('#e9ebe6', 'subway', '#8fa8a0', 'stacked', '#cdc7bb', 'terrazzo', '#cfa876', '#f1efea', { metal: '#1d1e20' }),
    b('#dfe6e8', 'stacked', '#2f4f60', 'stacked', '#aebabe', 'hex', '#c49a68', '#e9ecec', { metal: '#1d1e20' }),
    b('#ebece2', 'subway', '#5f7355', 'zellige', '#d3cdbd', 'terrazzo', '#b98c5a', '#efece2', { second: '#5f7355' }),
    b('#f1e8e5', 'subway', '#8f3b42', 'stacked', '#ddd3ca', 'checker', '#c9a273', '#f1ece8', { second: '#8f3b42' }),
  ] },
  loft: { vanity: 'metal', mirror: 'grid', tub: 'clad', shower: 'grid', variants: [
    b('#8b8680', 'cement', '#9c5540', 'subway', '#4b4c4e', 'cement', '#7b5535', '#2b2c2e', { clad: '#3a3b3d', vessel: '#35363a' }),
    b('#d3cfc7', 'subway', '#3d4347', 'subway', '#6d6c69', 'large', '#8a6340', '#3a3b3d', { clad: '#3d4347' }),
    b('#5b5d61', 'cement', '#1f2124', 'marble', '#303236', 'large', '#6d4a30', '#1c1d1f', { ceramic: '#2b2d30', clad: '#1f2124', vessel: '#b9b3a8', pop: '#d29a3a' }),
    b('#a99a86', 'cement', '#2f4a4f', 'zellige', '#5f5850', 'hex', '#94683e', '#33302c', { clad: '#5b4a3a', vessel: '#d2c7b8' }),
  ] },
  classic: { vanity: 'cabinet', mirror: 'arch', tub: 'feet', shower: 'frame', variants: [
    b('#e6e0d6', 'marble', '#bfb3a0', 'marble', '#efece6', 'checker', '#6b4a33', '#e9e4da', { second: '#7d7266' }),
    b('#ece9e0', 'marble', '#1b4537', 'marble', '#efece4', 'checker', '#1f4a3b', '#f0ede4', { second: '#1f4035', tubOut: '#1f4a3b' }),
    b('#e6e9ec', 'marble', '#22385a', 'marble', '#e9ebee', 'checker', '#2a4163', '#eef0f2', { second: '#263850', tubOut: '#22385a' }),
    b('#f0e3dc', 'marble', '#b98a7e', 'marble', '#efe4dd', 'checker', '#77543c', '#f2e8e2', { second: '#a06f63', tubOut: '#c79c90' }),
  ] },
  minimal: { vanity: 'block', mirror: 'rect', tub: 'oval', shower: 'clear', variants: [
    b('#e3e3e0', 'large', '#a9a8a4', 'cement', '#b5b4b0', 'cement', '#33353a', '#2a2b2d', {}),
    b('#b5aea4', 'cement', '#857c72', 'marble', '#8b847a', 'cement', '#8a6f54', '#6d655b', { tubOut: '#857c72' }),
    b('#e6e6e5', 'large', '#17181a', 'marble', '#2b2d30', 'large', '#1d1e20', '#17181a', { tubOut: '#17181a' }),
    b('#dccdb4', 'marble', '#bfa684', 'marble', '#b9a383', 'large', '#8f7350', '#cdb896', { tubOut: '#d8c7ab' }),
  ] },
  japandi: { vanity: 'fluted', mirror: 'round', tub: 'clad', shower: 'clear', variants: [
    b('#d6cebf', 'cement', '#b8936a', 'woodtile', '#8f8a80', 'large', '#b8936a', '#3c3a36', { clad: '#b8936a', cladWood: true, vessel: '#4a4742' }),
    b('#c2b8a7', 'cement', '#6b4a35', 'woodtile', '#4a443d', 'large', '#4f382a', '#2a2826', { clad: '#4f382a', cladWood: true, vessel: '#d9cfbd' }),
    b('#d6d7c6', 'stacked', '#566447', 'stacked', '#9d968a', 'large', '#9c7b56', '#46523d', { clad: '#9c7b56', cladWood: true, vessel: '#e4e0d0' }),
    b('#d6c0ac', 'cement', '#a5654a', 'zellige', '#7d6656', 'large', '#94704e', '#2f2c29', { clad: '#94704e', cladWood: true, vessel: '#8d4a32' }),
  ] },
  midcentury: { vanity: 'legs', mirror: 'round', tub: 'clad', shower: 'frame', variants: [
    b('#ede4cf', 'small', '#2f6262', 'stacked', '#e2d8c0', 'terrazzo', '#84502c', '#f0e8d6', { second: '#d19a2e', clad: '#84502c', cladWood: true }),
    b('#ebe5d3', 'small', '#d19a3a', 'stacked', '#2f7475', 'hex', '#8b5731', '#efe9da', { clad: '#2f7475' }),
    b('#efe2d0', 'small', '#b85b35', 'stacked', '#dccbb2', 'terrazzo', '#7a4727', '#f1e6d6', { second: '#b85b35', clad: '#7a4727', cladWood: true }),
    b('#e8e2ca', 'small', '#6d6f3e', 'zellige', '#d8cfae', 'checker', '#80502f', '#ece6d2', { second: '#6d6f3e', clad: '#6d6f3e' }),
  ] },
  artdeco: { vanity: 'console', mirror: 'deco', tub: 'clad', shower: 'frame', variants: [
    b('#e9e1d2', 'marble', '#123a34', 'marble', '#101716', 'checker', '#3a241a', '#123a34', { second: '#e3dac8', vein: '#d3ad5c', clad: '#123a34', cladTile: 'marble' }),
    b('#2b3150', 'stacked', '#141830', 'marble', '#dcd6d2', 'checker', '#23263a', '#141830', { second: '#1c2036', vein: '#d9b56a', clad: '#141830', cladTile: 'marble' }),
    b('#ecdcd4', 'marble', '#5a1f2c', 'marble', '#ecdcd4', 'checker', '#42281d', '#5a1f2c', { second: '#5a1f2c', vein: '#d9b56a', clad: '#5a1f2c', cladTile: 'marble' }),
    b('#17181a', 'marble', '#e6decd', 'marble', '#e6dfd0', 'checker', '#17181a', '#17181a', { second: '#17181a', vein: '#c9a14e', clad: '#17181a', cladTile: 'marble' }),
  ] },
  mediterranean: { vanity: 'masonry', mirror: 'arch', tub: 'clad', shower: 'frame', variants: [
    b('#efe6d6', 'zellige', '#c07a52', 'zellige', '#b86f48', 'hex', '#8a5f3c', '#e4d8c0', { clad: '#efe6d6', vessel: '#b86f48' }),
    b('#edece4', 'zellige', '#2f6d94', 'pattern', '#d0b694', 'large', '#a3774c', '#ece4d4', { second: '#f0ece2', clad: '#2f6d94', vessel: '#2f6d94' }),
    b('#e6d2b5', 'cement', '#b8704a', 'zellige', '#a85f3c', 'hex', '#7a5233', '#dccdb2', { clad: '#b8704a', vessel: '#6f7d4a' }),
    b('#ece7d4', 'zellige', '#74804f', 'zellige', '#cfa07a', 'pattern', '#8b6440', '#e6dfcc', { second: '#74804f', clad: '#74804f', vessel: '#b9543a' }),
  ] },
  boho: { vanity: 'fluted', mirror: 'rattan', tub: 'oval', shower: 'curtain', variants: [
    b('#eedfca', 'zellige', '#c4683f', 'zellige', '#e5cdb0', 'pattern', '#a0703f', '#e3d3ba', { second: '#2f7a78', tubOut: '#c4683f', vessel: '#2f7a78' }),
    b('#e6dfcc', 'zellige', '#5f7359', 'zellige', '#b5523b', 'hex', '#8c5e35', '#d9c4a3', { tubOut: '#5f7359', vessel: '#d9c4a3' }),
    b('#e6d2c2', 'zellige', '#7a3f4a', 'zellige', '#e2cdb5', 'pattern', '#9b6b40', '#c9a98a', { second: '#7a3f4a', tubOut: '#7a3f4a', vessel: '#e0a83f' }),
    b('#efe6d2', 'subway', '#98a588', 'pattern', '#c8a274', 'woodtile', '#b58351', '#f0e6d4', { second: '#f1ead9', tubOut: '#98a588', vessel: '#8c4a66' }),
  ] },
  provence: { vanity: 'cabinet', mirror: 'oval', tub: 'feet', shower: 'curtain', dado: 1.25, variants: [
    b('#e9e4ee', 'subway', '#aaa3c8', 'subway', '#ece6ea', 'pattern', '#b7afcf', '#efeae2', { second: '#8f84b5', tubOut: '#aaa3c8' }),
    b('#eeebdb', 'subway', '#9db292', 'subway', '#e9e2cf', 'checker', '#a9bb9e', '#efeadb', { second: '#9db292', tubOut: '#9db292' }),
    b('#e8edf0', 'subway', '#90a8b8', 'subway', '#ebe7dc', 'checker', '#9db2c0', '#eeebe2', { second: '#90a8b8', tubOut: '#90a8b8' }),
    b('#f3e4db', 'subway', '#d6a797', 'subway', '#efe0d3', 'pattern', '#d3b3a2', '#f1e7dd', { second: '#c58585', tubOut: '#d6a797' }),
  ] },
  hitech: { vanity: 'block', mirror: 'rect', tub: 'oval', shower: 'clear', variants: [
    b('#d9dfe4', 'large', '#7f93a6', 'large', '#8d949b', 'large', '#c3c9cf', '#3a4149', { tubOut: '#c3c9cf' }),
    b('#4a4f55', 'large', '#1d2126', 'marble', '#2a2f36', 'large', '#2f343a', '#1d2126', { ceramic: '#25292e', tubOut: '#1d2126' }),
    b('#cbd0d4', 'large', '#25282c', 'large', '#6d7277', 'large', '#25282c', '#25282c', { tubOut: '#25282c' }),
    b('#b7bdc2', 'cement', '#2e3740', 'marble', '#454d55', 'large', '#46525e', '#2e3740', { tubOut: '#2e3740' }),
  ] },
  oriental: { vanity: 'cabinet', mirror: 'pointed', tub: 'oval', shower: 'frame', variants: [
    b('#ead9bd', 'zellige', '#8c2f2b', 'pattern', '#7a2a27', 'hex', '#5c361f', '#d9c49f', { second: '#e7cf9f', tubOut: '#b98a3c' }),
    b('#e3dcc6', 'zellige', '#1f6a72', 'pattern', '#1f5560', 'pattern', '#6a4024', '#1f5560', { second: '#e3cf9a', tubOut: '#1f6a72' }),
    b('#ecdcb9', 'marble', '#c08a3e', 'pattern', '#6b4226', 'pattern', '#4f2e1c', '#d8bd8a', { second: '#5c3a20', tubOut: '#b98a3c' }),
    b('#e0d3bf', 'marble', '#4a3a5e', 'pattern', '#3c3049', 'marble', '#54331f', '#4a3a5e', { second: '#c99a45', tubOut: '#4a3a5e' }),
  ] },
};
export const isWet = plan => plan.items.some(it => ['toilet', 'bath', 'shower'].includes(it.type));
/** Цвета и отделка варианта: в ванной свои. */
export const lookOf = (style, i, wet) => ({
  ledMode: LED[style] ? 'on' : 'off', ledFurn: LED_FURN[style] || 'off', led: (LED[style] || LED_PLAIN)[i], mirror: MIRRORS[style]?.[i] || BATHS[style].mirror,
  ...STYLES[style].variants[i], ...(wet && BATHS[style].variants[i]),
});
// Цвет LED-подсветки; в остальных стилях она выключена, но её можно включить
const LED = { hitech: ['#2f7dff', '#19d3e6', '#ff4a3a', '#8be02f'], minimal: ['#7cc4ff', '#ffb36b', '#ff5a4a', '#ffc98a'], loft: ['#ff8a2b', '#ff4f38', '#ffb02e', '#2fd0c0'], artdeco: ['#ffbf5a', '#8a6bff', '#ff5f95', '#ffbf5a'] };
const LED_FURN = { hitech: 'white', minimal: 'white', loft: 'warm', artdeco: 'warm', japandi: 'warm', scandi: 'white', midcentury: 'warm', classic: 'warm', oriental: 'warm' }; // под мебелью
const LED_PLAIN = ['#ffc98a', '#7cc4ff', '#8be0a0', '#ff8fb0'];
// Форма зеркала по вариантам, где она разная
const MIRRORS = { hitech: ['round', 'round', 'rect', 'oval'], minimal: ['rect', 'round', 'round', 'oval'], loft: ['grid', 'round', 'round', 'grid'], artdeco: ['deco', 'round', 'round', 'deco'], classic: ['arch', 'oval', 'round', 'arch'], oriental: ['pointed', 'pointed', 'round', 'pointed'], mediterranean: ['arch', 'round', 'arch', 'round'] };

/** Из чего состоит кухонный ряд. Одинаково на плане, на чертеже и в 3D.
 *  Холодильник с края, дальнего от окна; мойка и плита через рабочее место. Точка мойки на плане сдвигает мойку к себе.
 *  x, w: середина и длина столешницы; c: ширина шкафа; sink, hob: номера шкафов; at(i): середина шкафа от середины столешницы. */
export function kitchenParts(it, plan) {
  const cold = it.w >= 1.95 ? 0.6 : 0, w = it.w - cold, n = Math.max(w > 1.3 ? 3 : 2, Math.round(w / 0.6)), c = w / n;
  const a = it.rot * Math.PI / 180, along = (x, y) => (x - it.x) * Math.cos(a) + (y - it.y) * Math.sin(a), across = (x, y) => (y - it.y) * Math.cos(a) - (x - it.x) * Math.sin(a);
  const where = o => [[o.t, 0], [plan.w, o.t], [o.t, plan.l], [0, o.t]][o.wall];
  const side = Math.sign(-(plan?.openings || []).filter(o => o.type === 'window').reduce((sum, o) => sum + along(...where(o)), 0)) || -1; // с какого края холодильник
  const x = -side * cold / 2, at = i => side * (w / 2 - (i + 0.5) * c), last = n - 1;
  let sink = n > 4 ? 1 : 0;
  const pipe = (plan?.points || []).find(p => p.type === 'sink' && Math.abs(along(...where(p)) - x) < w / 2 && Math.abs(across(...where(p))) < it.d / 2 + 0.3);
  if (pipe) { const u = along(...where(pipe)) - x; for (let i = 0; i < n; i++) if (Math.abs(at(i) - u) < Math.abs(at(sink) - u)) sink = i; }
  // Плита через шкаф от мойки и, если можно, не с краю
  let hob = last, best = Infinity;
  for (let i = 0; i < n; i++) {
    const gap = Math.abs(i - sink), cost = (gap === 0 ? 100 : gap === 1 ? 10 : gap - 2) + (i === 0 || i === last ? 1.5 : 0);
    if (cost < best) { best = cost; hob = i; }
  }
  return { fridge: cold ? { x: side * (it.w - cold) / 2, w: cold } : null, x, w, c, n, sink, hob, at };
}
