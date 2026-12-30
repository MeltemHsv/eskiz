const path = require('path');
const { test, expect } = require('@playwright/test');
const threeVersion = require('../package.json').devDependencies.three;

const threeDir = path.join(__dirname, '..', 'node_modules', 'three');
const cdn = `https://cdn.jsdelivr.net/npm/three@${threeVersion}/`;

test.beforeEach(async ({ page }) => {
  // The test needs no internet: three.js comes from node_modules (the version must match index.html),
  // and without Poly Haven models the app draws the furniture as simple shapes.
  await page.route(`${cdn}**`, route =>
    route.fulfill({ path: path.join(threeDir, new URL(route.request().url()).pathname.split(`three@${threeVersion}/`)[1]) }));
  await page.route(/polyhaven\.org|fonts\.(googleapis|gstatic)\.com/, route => route.abort());
});

test('sample drawing gives four options and a saved meeting', async ({ page }) => {
  await page.goto('/');
  await page.locator('.top-start').click();
  await page.locator('#sample').click();
  await page.locator('#aligned').click();

  await page.locator('#client').fill('Test client');
  await page.locator('#briefForm button.primary').click();
  await page.locator('#wishes').fill('Lots of light');
  await page.locator('#talkCheck').click();
  await expect(page.locator('#verdicts > li')).toHaveCount(1);
  await page.locator('#talkNext').click();
  // Key pieces of the typical living room, not a total: the sample also gets building parts such as a wall projection
  for (const type of ['sofa', 'coffee', 'tv', 'armchair']) await expect(page.locator(`#planSvg .item.${type}`)).toHaveCount(1);

  await page.locator('#generate').click();
  const pictures = page.locator('#variants .open img');
  await expect(pictures).toHaveCount(4, { timeout: 150_000 });
  const sources = await pictures.evaluateAll(list => list.map(img => img.src));
  expect(new Set(sources).size).toBe(4);
  for (const src of sources) expect(src).toMatch(/^data:image\//);

  await page.locator('[data-like="1"]').click();
  await page.locator('#notes').fill('Likes the second option');
  await page.locator('#clients-link').click();
  await expect(page.locator('#clientList .client')).toHaveCount(1);

  // The meeting must survive a page reload
  await page.reload();
  await page.locator('#clients-link').click();
  const card = page.locator('#clientList .client');
  await expect(card.locator('h2')).toHaveText('Test client');
  await expect(card).toContainText('Lots of light');
  await expect(card).toContainText('Likes the second option');
  await card.locator('.open').click();
  await expect(pictures).toHaveCount(4);
  await expect(page.locator('[data-like="1"]')).toHaveAttribute('aria-pressed', 'true');
});
