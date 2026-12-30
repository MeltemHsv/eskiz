const path = require('path');
const { test, expect } = require('@playwright/test');
const threeVersion = require('../package.json').devDependencies.three;

const threeDir = path.join(__dirname, '..', 'node_modules', 'three');
const cdn = `https://cdn.jsdelivr.net/npm/three@${threeVersion}/`;

test('home page headline, picture and styles fit in the first screen', async ({ page }) => {
  await page.route(`${cdn}**`, route =>
    route.fulfill({ path: path.join(threeDir, new URL(route.request().url()).pathname.split(`three@${threeVersion}/`)[1]) }));
  await page.route(/polyhaven\.org|fonts\.(googleapis|gstatic)\.com/, route => route.abort());
  await page.goto('/');
  await expect(page.locator('#wipe.ready')).toBeVisible();

  for (const [width, height] of [[1905, 910], [1366, 650], [1024, 768], [390, 664]]) {
    await page.setViewportSize({ width, height });
    const picture = await page.locator('#wipe').boundingBox();
    const styles = await page.locator('#heroStyles').boundingBox();
    expect(styles.y + styles.height, `${width}x${height}`).toBeLessThanOrEqual(height + 1);
    expect(picture.height, `${width}x${height}`).toBeGreaterThan(height * .4);
  }

  // The before/after line still follows the pointer
  const box = await page.locator('#wipe').boundingBox();
  await page.mouse.move(box.x + box.width * .42, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * .8, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  const line = await page.locator('#wipe > i').boundingBox();
  expect((line.x - box.x) / box.width).toBeGreaterThan(.7);
});
