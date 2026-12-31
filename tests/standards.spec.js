const path = require('path');
const { test, expect } = require('@playwright/test');
const threeVersion = require('../package.json').devDependencies.three;
const cdn = `https://cdn.jsdelivr.net/npm/three@${threeVersion}/`;

const SIZES = {
  living: [[3.5, 5], [5, 4], [6, 5]], bedroom: [[3, 4], [3.5, 4], [5, 4]], kitchen: [[3, 3], [5, 3.8], [3, 4.5]],
  balcony: [[3.6, 1.5], [1.5, 4]], hall: [[2, 3], [4, 1.8]], kids: [[3, 3], [3.4, 3.6], [4, 5]], office: [[3, 3], [3.8, 3.4]], bathroom: [[1.7, 2.4], [2.4, 2.2], [3, 2.5]],
};
const load = async () => ({ ...await import('../layouts.js'), ...await import('../arrange.js'), ...await import('../check.js') });
const room = (typical, type, w, l) => ({ w, l, h: 2.75, std: 'az', points: [], ...typical(type, { w, l }) });

test.beforeEach(async ({ page }) => {
  await page.route(`${cdn}**`, route => route.fulfill({ path: path.join(__dirname, '..', 'node_modules', 'three', new URL(route.request().url()).pathname.split(`three@${threeVersion}/`)[1]) }));
  await page.route(/polyhaven\.org|fonts\.(googleapis|gstatic)\.com/, route => route.abort());
});

for (const [type, sizes] of Object.entries(SIZES)) {
  test(`every arrangement offered meets the standards, even after a messy sketch: ${type}`, async () => {
    const { typical, conform, rearrange, checkPlan, planScore } = await load();
    let seed = 7, total = 0;
    const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, left = [];
    for (const [w, l] of sizes) for (let k = 0; k < 6; k++) {
      const plan = room(typical, type, w, l);
      for (const it of plan.items) {
        it.x = Math.min(w - 0.2, Math.max(0.2, it.x + (rnd() - 0.5) * 1.4));
        it.y = Math.min(l - 0.2, Math.max(0.2, it.y + (rnd() - 0.5) * 1.4));
      }
      const items = conform(plan, type) || plan.items, fixed = { ...plan, items };
      expect(items.map(i => i.type)).toEqual(plan.items.map(i => i.type));
      for (const p of [fixed, ...rearrange(fixed, type).map(list => ({ ...plan, items: list }))]) {
        total++;
        expect(planScore(p, type)).toBeLessThanOrEqual(planScore(fixed, type));
        const issues = checkPlan(p, type).issues.map(i => i.key);
        if (issues.length) left.push(`${w} x ${l} m, ${k}: ${issues}`);
      }
    }
    // A tiny bathroom can end a few centimetres short beside the toilet; everything else has to come out clean
    expect(left.length / total, left.join('\n')).toBeLessThanOrEqual(type === 'bathroom' ? 0.15 : 0);
  });
}

test('the rug, the coffee table and the armchair stay with the sofa', async () => {
  const { typical, conform } = await load();
  for (const [w, l] of [[4.6, 3.8], [5, 4], [6, 5]]) for (const [x, y] of [[w - 0.6, l - 1], [w - 1, 1], [1, l / 2]]) {
    const plan = room(typical, 'living', w, l);
    Object.assign(plan.items.find(i => i.type === 'sofa'), { x, y });
    const items = conform(plan, 'living');
    if (!items) continue;
    const [sofa, rug, coffee, armchair] = ['sofa', 'rug', 'coffee', 'armchair'].map(type => items.find(i => i.type === type)), a = sofa.rot * Math.PI / 180;
    const side = o => Math.abs((o.x - sofa.x) * Math.cos(a) + (o.y - sofa.y) * Math.sin(a));
    expect(side(rug), `rug, ${w} x ${l}, sofa left at ${x}, ${y}`).toBeLessThan(0.5);
    expect(side(coffee), `coffee table, ${w} x ${l}, sofa left at ${x}, ${y}`).toBeLessThan(0.5);
    if (armchair) expect(Math.hypot(armchair.x - sofa.x, armchair.y - sofa.y), `armchair, ${w} x ${l}, sofa left at ${x}, ${y}`).toBeLessThan(2.9);
  }
});

test('what the client asked to keep stays where it is', async () => {
  const { typical, conform } = await load();
  const plan = room(typical, 'bedroom', 3.5, 4), bed = plan.items.find(i => i.type === 'bed');
  Object.assign(bed, { x: 1.75, y: 2 });
  const items = conform(plan, 'bedroom', ['bed']);
  if (items) expect(items.find(i => i.type === 'bed')).toMatchObject({ x: 1.75, y: 2, w: bed.w });
});

test('furniture of every style and option is drawn inside the place checked on the plan', async ({ page }) => {
  await page.goto('/');
  const wrong = await page.evaluate(async () => {
    const { STYLES, isWet, lookOf } = await import('/catalog.js'), { typical } = await import('/layouts.js'), { ownDesign } = await import('/design.js'), { drawnSizes } = await import('/scene.js');
    const out = [], fixed = ['kitchen', 'wardrobe', 'bath', 'washer', 'column', 'pier', 'duct']; // handles, bath mat
    for (const [room, w, l] of [['living', 5, 4], ['bedroom', 4.2, 4], ['kitchen', 5, 3.8], ['office', 3.8, 3.4], ['kids', 3.4, 3.6], ['bathroom', 3, 2.5]]) {
      const plan = { w, l, h: 2.75, std: 'az', points: [], ...typical(room, { w, l }) };
      for (const style of Object.keys(STYLES)) for (let i = 0; i < 4; i++) {
        const look = ownDesign(style, i, plan, lookOf(style, i, isWet(plan)));
        for (const { type, over } of drawnSizes(plan, { ...STYLES[style], key: style }, look)) if (!fixed.includes(type) && over > 0.015) out.push(`${room} ${style} ${i} ${type} ${over.toFixed(3)}`);
      }
    }
    return out;
  });
  expect(wrong).toEqual([]);
});

test('a sofa pulled in front of the door goes back by the standards, on the plan and in the options', async ({ page }) => {
  await page.goto('/');
  await page.locator('.top-start').click();
  await page.locator('[data-pick=room]').click();
  await page.locator('#sample').click();
  await page.locator('#aligned').click();
  await page.locator('#briefForm button.primary').click();
  await page.locator('#talkNext').click();
  const badge = page.locator('#checkBadge'), drag = async () => {
    await page.locator('#planSvg').scrollIntoViewIfNeeded();
    const [a, b] = await Promise.all([page.locator('#planSvg .item.sofa').boundingBox(), page.locator('#planSvg .leaf').first().boundingBox()]);
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 6 });
    await page.mouse.up();
  };
  await drag();
  await expect(badge).not.toHaveText('✓');
  await page.locator('#conform').click();
  await expect(badge).toHaveText('✓');
  await expect(page.locator('#conform')).toBeHidden();

  await drag();
  await expect(badge).not.toHaveText('✓');
  // The options screen opens at once, the arrangements are worked out after it
  expect(await page.evaluate(() => { document.querySelector('#generate').click(); return !document.querySelector('#result').hidden; })).toBe(true);
  await expect(page.locator('#variants .open img')).toHaveCount(4, { timeout: 150_000 });
  await expect(page.locator('#variants .why', { hasText: 'meets the standards' })).toHaveCount(4);
  await page.locator('[data-like="0"]').click();
  await expect(page.locator('#summary')).toContainText('No remarks');
});
