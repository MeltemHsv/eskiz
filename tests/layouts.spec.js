const { test, expect } = require('@playwright/test');

// Rooms people really have, from the smallest a rule allows to large ones
const SIZES = {
  living: [[3, 4], [3.5, 5], [4, 3.5], [4, 6], [5, 4], [7, 5], [7, 7]], bedroom: [[2.5, 3.5], [3, 3], [3, 4], [4.2, 4], [5, 4], [5, 3]],
  kitchen: [[2.6, 3], [3, 3], [3, 4.5], [4, 3], [5, 3.8], [6, 4]], office: [[2.5, 3], [3, 3], [3.8, 3.4], [5, 4]],
  hall: [[1.2, 2.5], [1.4, 4], [1.5, 5], [2, 2], [2, 3], [3, 1.4], [3, 3], [4, 1.8], [6, 1.6]],
  balcony: [[1.5, 1.2], [2.4, 1.2], [3, 0.9], [3.6, 1.3], [3.6, 1.5], [1.5, 4], [6, 1.8]],
  kids: [[2.5, 3.5], [3, 3], [3, 4], [3.4, 3.6], [4, 3], [4, 5], [5, 4]],
  bathroom: [[1.5, 2], [1.7, 1.7], [1.7, 2.4], [2, 2], [2.4, 2.2], [3, 2.5]],
};
const ROOM_ONLY = ['area', 'width', 'height']; // furniture can't change these

for (const [room, sizes] of Object.entries(SIZES)) {
  test(`the usual layout has no remarks: ${room}`, async () => {
    const { typical } = await import('../layouts.js'), { checkPlan } = await import('../check.js');
    for (const [w, l] of sizes) {
      const plan = { w, l, h: 2.75, std: 'az', points: [], ...typical(room, { w, l }) };
      const issues = checkPlan(plan, room).issues.filter(i => !ROOM_ONLY.includes(i.key)).map(i => `${i.key} ${i.names || ''}`);
      expect(issues, `${room} ${w} x ${l} m`).toEqual([]);
    }
  });
}

test('a shower asked for in a small bathroom takes the place of the bath', async () => {
  const { typical } = await import('../layouts.js'), { judgeAll, parseAsk } = await import('../wishes.js'), { checkPlan } = await import('../check.js');
  const plan = { w: 2.4, l: 2.2, h: 2.75, std: 'az', points: [], ...typical('bathroom', { w: 2.4, l: 2.2 }) };
  const result = judgeAll(plan, 'bathroom', [parseAsk('Shower in the corner', 'bathroom')]).plan;
  expect(result.items.map(it => it.type)).toContain('shower');
  expect(result.items.map(it => it.type)).not.toContain('bath');
  expect(checkPlan(result, 'bathroom').issues.map(i => i.key)).toEqual([]);
});

test('a chair pushed deep into the table is reported', async () => {
  const { checkPlan } = await import('../check.js');
  const item = (type, x, y, w, d) => ({ type, x, y, rot: 0, w, d });
  const plan = y => ({ w: 5, l: 4, h: 2.75, std: 'az', points: [], openings: [], items: [item('dining', 2.5, 2, 1.6, 0.9), item('chair', 2.5, y, 0.48, 0.5)] });
  const keys = y => checkPlan(plan(y), 'kitchen').issues.map(i => i.key);
  expect(keys(2)).toContain('overlap');
  expect(keys(1.5)).not.toContain('overlap');
});

test('a kitchen run keeps a worktop between sink and hob, and sockets stay clear of both', async () => {
  const { typical } = await import('../layouts.js'), { kitchenParts } = await import('../catalog.js'), { placePower } = await import('../power.js');
  for (const [w, l] of SIZES.kitchen) {
    const plan = { w, l, h: 2.75, std: 'az', points: [], ...typical('kitchen', { w, l }) };
    const it = plan.items.find(i => i.type === 'kitchen'), k = kitchenParts(it, plan), wall = it.rot / 90;
    expect(k.fridge, `${w} x ${l} m`).toBeTruthy();
    expect(Math.abs(k.sink - k.hob)).toBeGreaterThan(1);
    const start = wall === 0 ? it.x : it.y, dir = wall === 3 ? -1 : 1;
    for (const p of placePower(plan, 'kitchen').filter(q => q.type === 'socket' && q.wall === wall))
      for (const i of [k.sink, k.hob]) expect(Math.abs(p.t - start - dir * (k.x + k.at(i))), `${w} x ${l} m`).toBeGreaterThan(0.3);
  }
});

test('the sink follows the pipe marked on the plan', async () => {
  const { kitchenParts } = await import('../catalog.js');
  const it = { type: 'kitchen', x: 2, y: 0.33, rot: 0, w: 3, d: 0.62 }, plan = { w: 4, l: 4, openings: [], points: [{ type: 'sink', wall: 0, t: 3.2, w: 0.6 }] };
  const k = kitchenParts(it, plan);
  expect(Math.abs(2 + k.x + k.at(k.sink) - 3.2)).toBeLessThan(0.31);
});

test('chairs stay around a dining table of another size', async () => {
  const { typical } = await import('../layouts.js'), { judgeAll, parseAsk } = await import('../wishes.js'), { checkPlan } = await import('../check.js');
  for (const [w, l] of [[3, 3], [5, 3.8], [2.5, 4], [4, 3], [6, 4]]) {
    const plan = { w, l, h: 2.75, std: 'az', points: [], ...typical('kitchen', { w, l }) }, chairs = p => p.items.filter(i => i.type === 'chair').length;
    const result = judgeAll(plan, 'kitchen', [parseAsk('Dining table 120 cm', 'kitchen')]).plan;
    expect(result.items.find(i => i.type === 'dining').w).toBe(1.2);
    expect(chairs(result)).toBe(chairs(plan));
    expect(checkPlan(result, 'kitchen').issues.map(i => i.key), `${w} x ${l} m`).toEqual([]);
  }
});

test('sockets do not pile up along a wall that stays behind furniture', async () => {
  const { typical } = await import('../layouts.js'), { placePower } = await import('../power.js');
  for (const room of ['living', 'bedroom', 'kids', 'hall', 'balcony', 'kitchen', 'office']) for (const [w, l] of SIZES[room]) {
    const plan = { w, l, h: 2.75, std: 'az', points: [], ...typical(room, { w, l }) };
    const count = placePower(plan, room).filter(p => p.type === 'socket').length;
    expect(count, `${room} ${w} x ${l} m`).toBeLessThanOrEqual(Math.ceil((w + l) * 2 / 3) + (room === 'kitchen' ? 6 : 3));
  }
});

test('tiny rooms get a plan without furniture on top of furniture', async () => {
  const { typical } = await import('../layouts.js'), { checkPlan } = await import('../check.js');
  for (const room of Object.keys(SIZES)) for (const [w, l] of [[1.2, 1.2], [1.5, 1.5], [1.2, 2], [2, 2], [1.5, 6], [6, 1.8]]) {
    const plan = { w, l, h: 2.75, std: 'az', points: [], ...typical(room, { w, l }) };
    expect(plan.items.length, `${room} ${w} x ${l} m`).toBeGreaterThan(0);
    expect(plan.items.filter(it => Math.min(it.w, it.d) < 0.3), `${room} ${w} x ${l} m`).toEqual([]);
    if (room !== 'bathroom') expect(checkPlan(plan, room).issues.filter(i => i.key === 'overlap'), `${room} ${w} x ${l} m`).toEqual([]);
  }
});

test('light and dark wishes are understood, also when the client dislikes something', async () => {
  const { parseAsk } = await import('../wishes.js');
  const lines = {
    bright: ['Не люблю тёмные цвета', 'Много света', 'Светлые тона', 'Çoxlu işıq', 'Açıq rənglər', 'Tünd rəngləri sevmirəm', "I don't like dark colours", 'Light walls'],
    dark: ['Тёмные стены', 'Tünd divarlar', 'Dark walls', 'No bright colors'],
  };
  for (const [what, list] of Object.entries(lines)) for (const line of list) expect(parseAsk(line, 'living').what, line).toBe(what);
  expect(parseAsk('Light switch by the door', 'living').what).toBe('switch');
  expect(parseAsk('Qapı bayıra açılsın', 'living')).toMatchObject({ what: 'door', where: 'out' });
});

test('a sofa asked for in a narrow room does not go through the walls', async () => {
  const { typical } = await import('../layouts.js'), { judgeAll, parseAsk } = await import('../wishes.js');
  const plan = { w: 1.5, l: 6, h: 2.75, std: 'az', points: [], ...typical('office', { w: 1.5, l: 6 }) };
  const sofa = judgeAll(plan, 'office', [parseAsk('Sofa by the window', 'office')]).plan.items.find(it => it.type === 'sofa');
  expect(sofa.rot % 180 ? sofa.d : sofa.w).toBeLessThanOrEqual(1.5);
});

test('furniture a client asks for never goes through a wall', async () => {
  const { typical } = await import('../layouts.js'), { judgeAll, parseAsk } = await import('../wishes.js');
  const lines = ['Sofa by the window', 'Sofa 3 m', 'Sofa by the door', 'Large dining table for 6 people', 'Bed by the window', 'Wardrobe 240 cm', 'Two sofas', 'Desk in the corner', 'Bookcase', 'Rug', 'Bath', 'Kitchen by the door', 'TV opposite the sofa'];
  const out = [];
  for (const [room, w, l] of [['balcony', 3.6, 1.5], ['balcony', 1.5, 1.2], ['balcony', 1, 4], ['hall', 1.2, 2.5], ['living', 2, 2], ['bathroom', 1.4, 1.6]]) {
    const plan = { w, l, h: 2.75, std: 'az', points: [], ...typical(room, { w, l }) };
    for (const choice of ['own', 'advice']) for (const list of [...lines.map(x => [x]), ...(choice === 'own' ? [lines] : [])]) {
      const { plan: done, list: said } = judgeAll(plan, room, list.map(x => ({ ...parseAsk(x, room), choice })));
      for (const it of done.items) {
        const a = it.rot * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), hw = (it.w * c + it.d * s) / 2 - 0.02, hd = (it.w * s + it.d * c) / 2 - 0.02;
        if (it.x < hw || it.y < hd || it.x > w - hw || it.y > l - hd) out.push(`${room} ${w} x ${l} ${choice}: ${list.length > 1 ? 'all' : list[0]}: ${it.type} ${it.w}`);
      }
      if (list.length === 1 && list[0] === 'Sofa 3 m' && Math.max(w, l) >= 1.7 && Math.max(w, l) < 3) expect(done.items.filter(it => it.type === 'sofa').every(it => it.w < 3), `${room} ${w} x ${l}`).toBe(true);
    }
  }
  expect(out).toEqual([]);
  const tiny = { w: 1.1, l: 1.2, h: 2.75, std: 'az', points: [], ...typical('balcony', { w: 1.1, l: 1.2 }) };
  const { list, plan } = judgeAll(tiny, 'balcony', [parseAsk('Sofa', 'balcony')]);
  expect(list[0].own).toMatchObject({ missing: 'sofa', nofit: true });
  expect(plan.items.some(it => it.type === 'sofa')).toBe(false);
});

test('a wish never puts furniture on other furniture or in a doorway', async () => {
  const { typical } = await import('../layouts.js'), { judgeAll, parseAsk } = await import('../wishes.js'), { checkPlan } = await import('../check.js');
  const lines = ['Sofa by the window', 'Large dining table for 6 people', 'Bed by the window', 'Wardrobe 240 cm', 'Two sofas', 'Desk in the corner', 'Door on the left wall', 'Armchair for reading'], out = [];
  for (const [room, w, l] of [['balcony', 3.6, 1.5], ['hall', 4, 1.8], ['bedroom', 3, 3.5], ['office', 3, 3], ['bathroom', 2, 2.2]]) for (const choice of ['own', 'advice']) for (const list of [...lines.map(x => [x]), ...(choice === 'own' ? [lines] : [])]) {
    const plan = { w, l, h: 2.75, std: 'az', points: [], ...typical(room, { w, l }) }, said = judgeAll(plan, room, list.map(x => ({ ...parseAsk(x, room), choice })));
    for (const i of checkPlan(said.plan, room).issues) if (['overlap', 'doorway', 'swing', 'big'].includes(i.key)) out.push(`${room} ${choice} ${list.length > 1 ? 'all' : list[0]}: ${i.key} ${i.names}`);
    for (const v of said.list) if (v.own.clash && !v.advice) out.push(`${room} ${v.ask.text}: no way out`);
  }
  expect(out).toEqual([]);
  const plan = { w: 3.6, l: 1.5, h: 2.75, std: 'az', points: [], ...typical('balcony', { w: 3.6, l: 1.5 }) }, { list, plan: done } = judgeAll(plan, 'balcony', [parseAsk('Sofa by the window', 'balcony')]);
  expect(list[0].advice).toMatchObject({ key: 'rebuilt' });
  expect(list[0].advice.resized.map(o => o.type)).toContain('sofa');
  expect(done.items.some(it => it.type === 'sofa') && done.items.every(it => it.tag === undefined)).toBe(true);
});

test("a children's room is checked as a bedroom for as many people as sleep there", async () => {
  const { typical } = await import('../layouts.js'), { checkPlan } = await import('../check.js'), { ITEMS } = await import('../catalog.js');
  const plan = { w: 3, l: 3, h: 2.75, std: 'az', points: [], ...typical('kids', { w: 3, l: 3 }) }; // 9 m²: enough for one child (8), not for two (10)
  const area = p => checkPlan(p, 'kids').issues.filter(i => i.key === 'area').map(i => i.vars.need);
  expect(area(plan)).toEqual([]);
  expect(area({ ...plan, items: plan.items.map(it => (it.type === 'bed' ? { ...it, ...ITEMS.bunk, type: 'bunk' } : it)) })).toEqual([10]);
});

test('a crib or a bunk bed takes the place of the bed in a small room for a child', async () => {
  const { typical } = await import('../layouts.js'), { judgeAll, parseAsk } = await import('../wishes.js'), { checkPlan } = await import('../check.js');
  const plan = { w: 3.4, l: 3.6, h: 2.75, std: 'az', points: [], ...typical('kids', { w: 3.4, l: 3.6 }) };
  for (const [line, type] of [['Baby crib in the corner', 'crib'], ['Место для колыбели', 'crib'], ['Beşik lazımdır', 'crib'], ['Двухъярусная кровать', 'bunk'], ['İki mərtəbəli çarpayı', 'bunk']]) {
    const result = judgeAll(plan, 'kids', [parseAsk(line, 'kids')]).plan;
    expect(result.items.filter(it => ['bed', 'crib', 'bunk'].includes(it.type)).map(it => it.type), line).toEqual([type]);
    expect(checkPlan(result, 'kids').issues, line).toEqual([]);
  }
  expect(parseAsk('Two beds', 'kids')).toMatchObject({ what: 'bed', n: 2 });
});

test('a hall needs no window, has its own width and height norms and understands a mirror', async () => {
  const { typical } = await import('../layouts.js'), { checkPlan } = await import('../check.js'), { judgeAll, parseAsk } = await import('../wishes.js');
  const hall = (w, l, std, h = 2.75) => { const p = { w, l, h, std, points: [], ...typical('hall', { w, l }) }; return checkPlan(p, 'hall').issues.map(i => i.key); };
  expect(hall(1.2, 4, 'az')).toEqual([]);
  expect(hall(1.2, 4, 'azh')).toContain('width'); // private houses: 1.4 m
  expect(hall(1.8, 4, 'az', 2.2)).toEqual([]); // 2.1 m is enough here, a room needs 2.7
  expect(hall(1.8, 4, 'az', 2)).toEqual(['height']);
  for (const line of ['Mirror by the door', 'Зеркало у двери', 'Güzgü qapının yanında']) expect(parseAsk(line, 'hall'), line).toMatchObject({ what: 'console', where: 'door', text: line });
  expect(parseAsk('Зеркало у двери', 'bathroom').what).not.toBe('console');
  for (const line of ['Coat rack', 'Вешалка', 'Asılqan', 'Обувница', 'Ayaqqabı dolabı']) expect(parseAsk(line, 'hall').what, line).toBe('coat');
  const plan = { w: 4, l: 1.8, h: 2.75, std: 'az', points: [], ...typical('hall', { w: 4, l: 1.8 }) };
  expect(judgeAll(plan, 'hall', [parseAsk('Güzgü', 'hall')]).plan.items.map(it => it.type)).toContain('console');
});
