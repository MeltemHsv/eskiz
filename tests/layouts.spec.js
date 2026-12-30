const { test, expect } = require('@playwright/test');

// Rooms people really have, from the smallest a rule allows to large ones
const SIZES = {
  living: [[3, 4], [3.5, 5], [4, 3.5], [4, 6], [5, 4], [7, 5], [7, 7]], bedroom: [[2.5, 3.5], [3, 3], [3, 4], [4.2, 4], [5, 4], [5, 3]],
  kitchen: [[2.6, 3], [3, 3], [3, 4.5], [4, 3], [5, 3.8], [6, 4]], office: [[2.5, 3], [3, 3], [3.8, 3.4], [5, 4]],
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
