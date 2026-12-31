const path = require('path');
const { test, expect } = require('@playwright/test');
const threeVersion = require('../package.json').devDependencies.three;

const threeDir = path.join(__dirname, '..', 'node_modules', 'three'), cdn = `https://cdn.jsdelivr.net/npm/three@${threeVersion}/`;

test.beforeEach(async ({ page }) => {
  await page.route(`${cdn}**`, route =>
    route.fulfill({ path: path.join(threeDir, new URL(route.request().url()).pathname.split(`three@${threeVersion}/`)[1]) }));
  await page.route(/polyhaven\.org|fonts\.(googleapis|gstatic)\.com/, route => route.abort());
});

const words = s => ({ en: s, ru: s, az: s });
const idea = (n, more) => ({ name: words(`Idea ${n}`), why: words(`Reason ${n}`), wall: '#f0ede6', accent: '#40584a', floorColor: '#b98f60', sofaColor: '#d8c3a5', wood: '#8f623d', rugColor: '#e9e6de', pop: '#c65a34', sofa: 'low', rug: 'lines', ...more });

test('built-in selections: every style gives four different designs from known parts', async ({ page }) => {
  await page.goto('/');
  const bad = await page.evaluate(async () => {
    const { FORMS, DECOR, BATH_FORMS, ownDesign } = await import('/design.js'), { ITEMS, STYLES, lookOf } = await import('/catalog.js'), bad = [];
    const wet = ['toilet', 'bath', 'shower'], known = { ...FORMS, ...DECOR, ...BATH_FORMS };
    for (const types of [Object.keys(ITEMS).filter(k => !wet.includes(k)), wet]) for (const style of Object.keys(STYLES)) for (let seed = 0; seed < 12; seed++) {
      const plan = { items: types.map(type => ({ type })) }, list = [0, 1, 2, 3].map(i => ownDesign(style, i, plan, lookOf(style, i, types === wet), seed));
      const own = BATH_FORMS && types === wet ? [] : ['feature', 'floor'];
      for (const d of list) for (const [k, v] of [...Object.entries(d.set), ...own.map(k => [k, d[k]])])
        if (!(Array.isArray(known[k]) ? known[k].includes(v) : Object.hasOwn(known[k] || {}, v))) bad.push([style, k, v]);
      for (const k of types === wet ? ['vanity', 'mirror'] : ['sofa', 'armchair', 'bed', 'coffee', 'kitchen', 'rug']) if (new Set(list.map(d => d.set[k] ?? d[k])).size < 3) bad.push([style, seed, k, 'repeats']);
      if (types !== wet && new Set(list.map(d => d.set.sofa)).size < 4) bad.push([style, seed, 'sofas repeat']);
    }
    return bad;
  });
  expect(bad).toEqual([]);
});

test('AI answers are checked before use', async ({ page }) => {
  await page.goto('/');
  const out = await page.evaluate(async idea0 => {
    const { cleanDesigns, wishWords } = await import('/design.js'), { lookOf } = await import('/catalog.js');
    const plan = { items: ['sofa', 'rug', 'coffee'].map(type => ({ type })) }, looks = [0, 1, 2, 3].map(i => lookOf('scandi', i, false));
    const rows = [{ ...idea0, sofaColor: '#112233' }, { ...idea0, coffee: 'spaceship', feature: 'gold' }, { ...idea0, wall: '#000000' }, { ...idea0, name: { en: '<img src=x onerror=alert(1)>', ru: 'a', az: 'b' } }];
    return {
      list: cleanDesigns(rows, 'scandi', plan, looks), short: cleanDesigns(rows.slice(1), 'scandi', plan, looks), junk: cleanDesigns('no', 'scandi', plan, looks),
      wishes: [
        wishWords('Rose wants green, call +994 50 123 45 67 or rose@mail.az, 2 children\nNo dark colours\nShe is ill', 'Rose Pink'),
        wishWords('Светлые стены, не хочу красный\nУ них собака', ''), wishWords('Yaşıl divan, qara olmasın\nEvdə it var', ''), wishWords('Wardrobe by the window. It is small', ''),
      ],
    };
  }, idea(1));
  expect(new Set(out.list.map(d => d.set.sofa)).size).toBe(4);
  expect(out.list[0].sofa).toBe('#112233');
  expect(out.list[0].set).toMatchObject({ sofa: 'low', rug: 'lines' });
  expect(out.list[1].set.coffee).not.toBe('spaceship');
  expect(out.list[1].feature).not.toBe('gold');
  expect(out.list[2].wall).not.toBe('#000000');
  expect(out.list[3].name.en).not.toMatch(/[<>]/);
  expect([out.short, out.junk]).toEqual([null, null]);
  expect(out.wishes).toEqual([['green', 'children', 'no dark'], ['light', 'no red', 'pets'], ['green', 'no black', 'pets'], []]);
});

test('the text of the wishes goes without the name and contacts of the client', async ({ page }) => {
  await page.goto('/');
  const out = await page.evaluate(async () => {
    const { wishText } = await import('/design.js');
    return [
      wishText('Rosewood table for Rose\u2019s flat', 'Rose'), wishText('Rose wants green, call +994 50 123 45 67 or rose@mail.az\nSofa 220 x 95, budget 5000', 'Rose Pink'),
      wishText('Leylanın iti var, İlqar oxumağı sevir\nwww.example.com/leyla', 'Leyla İlqar'),
      wishText('Анне нравится дерево. Ali likes alıcı', 'Анна Ali'), wishText('Text', ''), wishText('a '.repeat(900), '').length,
    ];
  });
  expect(out.shift()).toBe('Rosewood table for the client flat');
  expect(out[0]).toBe('the client wants green, call or\nSofa 220 x 95, budget 5000');
  expect(out[1]).toBe('the client iti var, the client oxumağı sevir');
  expect(out[2]).toBe('the client нравится дерево. the client likes alıcı');
  expect(out[3]).toBe('Text');
  expect(out[4]).toBeLessThanOrEqual(1000);
});

test('designs follow the known wishes, with and without AI', async ({ page }) => {
  await page.goto('/');
  const out = await page.evaluate(async idea0 => {
    const { cleanDesigns, ownDesign, suit } = await import('/design.js'), { STYLES, lookOf } = await import('/catalog.js');
    const light = c => { const n = parseInt(c.slice(1), 16), v = [n >> 16, n >> 8 & 255, n & 255]; return (Math.max(...v) + Math.min(...v)) / 510; };
    const green = c => { const n = parseInt(c.slice(1), 16), [r, g, b] = [n >> 16, n >> 8 & 255, n & 255]; return g > r && g >= b; };
    const red = c => { const n = parseInt(c.slice(1), 16), [r, g, b] = [n >> 16, n >> 8 & 255, n & 255]; return r > 1.8 * g && r > 1.8 * b && g < b * 1.15; }; // терракота не красная
    const bad = [], plan = { items: ['bath', 'toilet', 'basin'].map(type => ({ type })) }, keys = ['wall', 'accent', 'floorColor', 'stone', 'second', 'clad', 'tubOut'];
    for (const style of Object.keys(STYLES)) for (let i = 0; i < 4; i++) {
      const base = ownDesign(style, i, plan, lookOf(style, i, true)), a = suit(base, ['green', 'no dark', 'pets'], style, i, true), b = suit(base, ['no red'], style, i, true), same = suit(base, [], style, i, true);
      if (![a.accent, a.wall].some(green)) bad.push([style, i, 'not green', a.accent]);
      for (const k of keys) if (a[k] && light(a[k]) < 0.4) bad.push([style, i, k, a[k]]);
      for (const k of keys) if (b[k] && red(b[k])) bad.push([style, i, 'red', k, b[k]]);
      if (JSON.stringify(same) !== JSON.stringify(base)) bad.push([style, i, 'changed without a wish']);
    }
    const looks = [0, 1, 2, 3].map(i => ownDesign('artdeco', i, plan, lookOf('artdeco', i, true))), ai = cleanDesigns([1, 2, 3, 4].map(() => ({ ...idea0, wood: '#F39C12' })), 'artdeco', plan, looks);
    return { bad, left: ai.map(d => d.second || d.clad || d.tubOut || ''), wood: ai[0].wood };
  }, idea(1));
  expect(out.bad).toEqual([]);
  expect(out.left).toEqual(['', '', '', '']); // цвета прежней палитры не остались
  expect(out.wood).not.toBe('#f39c12');
});

test('palettes stay calm: muted colours, one colour family, one busy tile', async ({ page }) => {
  await page.goto('/');
  const bad = await page.evaluate(async () => {
    const { calm } = await import('/design.js');
    const span = c => { const v = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); return (Math.max(...v) - Math.min(...v)) / 255; };
    const loud = { wall: '#ffd0d0', accent: '#0a7a3c', sofa: '#d01010', rug: '#ff8800', floorColor: '#c08040', wood: '#b07030', pop: '#ff0000', stone: '#ffffff', set: { rug: 'boho' }, feature: 'plain' };
    const out = [], room = calm(loud, 'scandi', false);
    for (const [k, top] of [['wall', 0.08], ['accent', 0.17], ['sofa', 0.06], ['pop', 0.3]]) if (span(room[k]) > top) out.push(`${k} ${room[k]}`);
    if (calm({ ...loud, led: '#ff5f95' }, 'artdeco', false).led !== '#ffd6a0') out.push('coloured light strip');
    if (loud.sofa !== '#d01010') out.push('input changed');
    const wet = calm({ ...loud, tile2: 'pattern', tileFloor: 'terrazzo', tile: 'large' }, 'boho', true);
    if (wet.tile2 !== 'pattern' || wet.tileFloor !== 'large') out.push(`tiles ${wet.tile2} ${wet.tileFloor}`);
    const quiet = { ...loud, accent: '#d8d0c4', sofa: '#8a9a8c', pop: '#8a6a50' };
    if (calm(quiet, 'scandi', false).sofa !== '#8a9a8c') out.push('calm sofa changed');
    return out;
  });
  expect(bad).toEqual([]);
});

test('AI rooms are not washed out: real floors, not four white sofas', async ({ page }) => {
  await page.goto('/');
  const [floors, sofas] = await page.evaluate(async () => {
    const { cleanDesigns } = await import('/design.js'), { lookOf } = await import('/catalog.js');
    const plan = { w: 4, l: 5, openings: [], items: [{ type: 'sofa', x: 2, y: 1, rot: 0, w: 2, d: 0.9 }] };
    const rows = ['planks', 'concrete', 'herringbone', 'planks'].map((floor, i) => ({ floor, wall: '#f2f4f1', accent: '#c5d1c2', floorColor: ['#e3e7e0', '#e5e2dc', '#dfded9', '#8a5a3a'][i], sofaColor: '#e5e8e3', wood: '#c4a482', rugColor: '#d9ded6', pop: '#6e8267' }));
    const out = cleanDesigns(rows, 'scandi', plan, [0, 1, 2, 3].map(i => lookOf('scandi', i, false)));
    return ['floorColor', 'sofa'].map(key => out.map(d => [1, 3, 5].map(k => parseInt(d[key].slice(k, k + 2), 16))));
  });
  for (const [r, g, b] of floors) expect((r + g + b) / 3).toBeLessThan(200);
  for (const i of [0, 2]) expect(floors[i][0] - floors[i][2]).toBeGreaterThan(30);
  expect(floors[3][0]).toBeLessThan(150);
  expect(sofas.filter(([r]) => r < 180)).toHaveLength(2); // четыре белых дивана: два становятся заметными
});

test('AI designs reach the options, and other ideas keep the chosen one', async ({ page }) => {
  const asked = [];
  await page.route('**/api/status', route => route.fulfill({ json: { ai: false, layout: false, design: true } }));
  await page.route('**/api/design', route => {
    asked.push(route.request().postDataJSON());
    if (asked.length > 2) return route.fulfill({ status: 429, json: { error: 'limit' } });
    const from = asked.length * 10;
    return route.fulfill({ json: { designs: ['low', 'curved', 'roll', 'cane'].map((form, i) => idea(from + i, { sofa: form })) } });
  });
  await page.goto('/');
  await page.locator('.top-start').click();
  await page.locator('[data-pick=room]').click();
  await page.locator('#sample').click();
  await page.locator('#aligned').click();
  await page.locator('#client').fill('Leyla');
  await page.locator('#briefForm button.primary').click();
  await page.locator('#wishes').fill('Leyla loves green');
  await expect(page.locator('#wishesAi')).toBeVisible();
  await page.locator('#talkCheck').click();
  await page.locator('#talkNext').click();
  await page.locator('#generate').click();
  const cards = page.locator('#variants .variant');
  await expect(page.locator('#variants .open img')).toHaveCount(4, { timeout: 100_000 });
  await expect(cards.nth(1)).toContainText('Idea 11');
  await expect(cards.nth(1)).toContainText('Reason 11');
  expect(asked[0].wishes).toEqual(['green']);
  expect(asked[0].text).toBe('the client loves green');
  expect(JSON.stringify(asked[0])).not.toContain('Leyla');
  expect(asked[0].items).toContain('sofa');

  await expect(cards.nth(1)).not.toContainText('another arrangement');
  await expect(cards.nth(2)).toContainText('another arrangement');

  await cards.nth(1).locator('.like').click();
  await page.locator('[data-go="result"]').first().click(); // liking opens the summary
  await expect(page.locator('#moreIdeas')).toBeEnabled();
  await page.locator('#moreIdeas').click();
  await expect(cards.nth(0)).toContainText('Idea 20', { timeout: 100_000 });
  await expect(cards.nth(1)).toContainText('Idea 11');
  await expect(page.locator('#moreIdeas')).toBeEnabled({ timeout: 100_000 });
  expect(asked[1].avoid).toContain('Idea 11');

  await page.locator('#moreIdeas').click(); // the free limit is used up
  await expect(page.locator('#designNote')).not.toBeEmpty();
  await expect(page.locator('#variants .open img')).toHaveCount(4, { timeout: 100_000 });
});

test('a ready AI answer survives a frozen page, a missing one is given up', async ({ page }) => {
  let answer = true;
  await page.route('**/api/design', route => (answer ? route.fulfill({ json: { designs: [idea(1)] } }) : undefined));
  await page.goto('/');
  const ask = freeze => page.evaluate(async freeze => {
    const { askDesigns } = await import('/ai.js');
    const reply = askDesigns({ room: 'living', style: 'scandi', plan: { w: 4, l: 5, items: [] }, wishes: '', client: '', avoid: [] }, 2).then(list => list.length, err => err.name);
    for (const end = performance.now() + freeze; performance.now() < end;); // рендер занял страницу
    return reply;
  }, freeze);
  expect(await ask(3500)).toBe(1);
  answer = false;
  expect(await ask(0)).toBe('TimeoutError');
});

test('short names are translated by the site, unknown words stay as the AI wrote them', async ({ page }) => {
  await page.goto('/');
  const names = await page.evaluate(async () => {
    const { plainName } = await import('/design.js');
    return [{ en: 'Rust and ash', ru: 'Ржавчина и горький', az: 'x' }, { en: 'Moss and birch', ru: 'x', az: 'ox və tozağacı' }, { en: 'Navy and oak', ru: 'x', az: 'x' }, { en: 'Quiet harbour', ru: 'Тихая гавань', az: 'Sakit liman' }].map(plainName);
  });
  expect(names[0]).toEqual({ en: 'Rust and ash', ru: 'Ржавчина и ясень', az: 'Pas və göyrüş' });
  expect(names[1].az).toBe('Mamır və tozağacı');
  expect(names[2].az).toBe('Tünd göy və palıd');
  expect(names[3]).toEqual({ en: 'Quiet harbour', ru: 'Тихая гавань', az: 'Sakit liman' });
});

test('a design name in the wrong language is put right or not used', async ({ page }) => {
  await page.goto('/');
  const [name, ok] = await page.evaluate(async () => {
    const { plainName, rightTongue } = await import('/design.js'), said = (en, ru = 'Тихая гавань', az = 'Sakit liman') => rightTongue({ en, ru, az });
    return [plainName({ en: 'Adaçayı and oak', ru: 'x', az: 'x' }), [said('Quiet harbour'), said('Bright facade with LED', 'Светлая стена и LED'), said('Sakit yaşıl'), said('Тихая гавань'), said('Quiet harbour', 'Sakit yaşıl'), said('Quiet harbour', undefined, 'Тихая гавань')]];
  });
  expect(name).toEqual({ en: 'Sage and oak', ru: 'Шалфей и дуб', az: 'Adaçayı və palıd' });
  expect(ok).toEqual([true, true, false, false, false, false]);
});

test('other arrangements stay inside the room, keep the openings and add no remarks', async ({ page }) => {
  await page.goto('/');
  const rooms = await page.evaluate(async () => {
    const { rearrange } = await import('/arrange.js'), { planScore } = await import('/check.js'), { ITEMS, ROOMS } = await import('/catalog.js');
    return Object.entries(ROOMS).map(([room, { w, l, layout }]) => {
      const base = layout(w, l), items = base.items.map(([type, x, y, rot]) => ({ type, x, y, rot, w: ITEMS[type].w, d: ITEMS[type].d }));
      const plan = { w, l, std: 'az', points: [], items, openings: base.openings.map(([type, wall, t, w, swing]) => ({ type, wall, t, w, swing })) }, limit = planScore(plan, room);
      const lists = rearrange(plan, room), near = (list, a, b, d) => { const m = list.find(o => o.type === a), n = list.find(o => o.type === b); return !m || !n || Math.hypot(m.x - n.x, m.y - n.y) < d; };
      return { room, n: lists.length, ok: lists.every(list => planScore({ ...plan, items: list }, room) <= limit && list.length === items.length && list.every(o => o.x > 0 && o.y > 0 && o.x < w && o.y < l)
        && near(list, 'desk', 'chair', 1.1) && near(list, 'sofa', 'coffee', 1.9) && near(list, 'bed', 'night', 1.9)) };
    });
  });
  for (const r of rooms) { expect(r, r.room).toMatchObject({ ok: true }); expect(r.n, r.room).toBeGreaterThan(0); }
});

test('a plan that already has two items overlapping does not get new overlaps when rearranged', async ({ page }) => {
  await page.goto('/');
  const out = await page.evaluate(async () => {
    const { rearrange } = await import('/arrange.js'), { checkPlan } = await import('/check.js');
    const it = (type, x, y, rot, w, d) => ({ type, x, y, rot, w, d });
    const bath = { items: [it('bath', 0.87, 0.46, 0, 1.74, 0.93), it('washer', 2.06, 0.31, 90, 0.61, 0.62), it('basin', 2.12, 1.32, 90, 0.54, 0.55), it('toilet', 0.37, 1.71, 270, 0.48, 0.74), it('duct', 0.17, 1.07, 270, 0.45, 0.33)] };
    const found = q => checkPlan(q, 'bathroom').issues.filter(i => ['overlap', 'doorway', 'swing', 'path'].includes(i.key)).map(i => `${i.key} ${[...(i.names || [])].sort()}`);
    return [0.5, 0.9, 1.35, 1.6].map(t => {
      const plan = { w: 2.4, l: 2.2, std: 'az', points: [], ...bath, openings: [{ type: 'door', wall: 2, t, w: 0.75, hinge: 1, swing: 'out' }] }, old = found(plan), lists = rearrange(plan, 'bathroom');
      return { n: lists.length, old, fresh: lists.flatMap(items => found({ ...plan, items })).filter(s => !old.includes(s)) };
    });
  });
  for (const r of out) { expect(r.old).toContain('overlap bath,duct'); expect(r.fresh).toEqual([]); }
  expect(Math.max(...out.map(r => r.n))).toBeGreaterThan(0);
});
