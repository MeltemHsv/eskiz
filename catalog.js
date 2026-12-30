// Справочники: предметы, комнаты, стили. Размеры в метрах.
// Поворот 0: спинка предмета у верхней стены плана, лицом вниз.

export const ITEMS = {
  sofa:     { w: 2.2, d: 0.95 },
  armchair: { w: 0.85, d: 0.85 },
  coffee:   { w: 1.1, d: 0.6 },
  tv:       { w: 1.8, d: 0.42 },
  bed:      { w: 1.8, d: 2.1 },
  night:    { w: 0.45, d: 0.4 },
  wardrobe: { w: 1.8, d: 0.6, tall: true },
  shelf:    { w: 1.0, d: 0.35, tall: true },
  dining:   { w: 1.6, d: 0.9 },
  chair:    { w: 0.48, d: 0.5 },
  desk:     { w: 1.4, d: 0.7 },
  kitchen:  { w: 2.8, d: 0.62, tall: true },
  rug:      { w: 2.6, d: 1.8 },
  lamp:     { w: 0.4, d: 0.4 },
  plant:    { w: 0.5, d: 0.5 },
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
  kitchen: {
    w: 5, l: 3.8,
    layout: (w, l) => ({
      items: [
        ['kitchen', w / 2 + 0.6, 0.33, 0], ['dining', w / 2, l - 1.25, 0],
        ['chair', w / 2 - 0.42, l - 1.95, 0], ['chair', w / 2 + 0.42, l - 1.95, 0],
        ['chair', w / 2 - 0.42, l - 0.55, 180], ['chair', w / 2 + 0.42, l - 0.55, 180],
        ['plant', 0.45, l - 0.45, 0],
      ],
      openings: [['window', 3, l / 2, 1.6], ['door', 1, l - 0.8, 0.9]],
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
};

// wall/accent: цвет стен; feature: отделка акцентной стены (plain|brick|slats|panels)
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
};
for (const [key, style] of Object.entries(STYLES)) style.key = key;
