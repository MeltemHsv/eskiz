const path = require('path');
const { test, expect } = require('@playwright/test');
const threeVersion = require('../package.json').devDependencies.three;

const threeDir = path.join(__dirname, '..', 'node_modules', 'three');
const cdn = `https://cdn.jsdelivr.net/npm/three@${threeVersion}/`;
// A measured flat in millimetres with Russian layer and block names: four rooms, doors as blocks, furniture, dimensions
const flat = path.join(__dirname, 'fixtures', 'flat.dxf');

test.beforeEach(async ({ page }) => {
  await page.route(`${cdn}**`, route =>
    route.fulfill({ path: path.join(threeDir, new URL(route.request().url()).pathname.split(`three@${threeVersion}/`)[1]) }));
  await page.route(/polyhaven\.org|fonts\.(googleapis|gstatic)\.com/, route => route.abort());
  await page.goto('/');
  await page.locator('.top-start').click();
  await page.locator('[data-pick=room]').click();
});

test('a room of a measured AutoCAD flat opens with its real sizes', async ({ page }) => {
  await page.locator('#photo [data-dxf]').setInputFiles(flat);
  const rooms = page.locator('#photo [data-dxf-room]');
  await expect(rooms).toHaveCount(4);
  await expect(rooms.nth(0)).toContainText('4.8 × 4 m');
  await rooms.filter({ hasText: 'Спальня' }).click();

  await expect(page.locator('#roomW')).toHaveValue('3.3');
  await expect(page.locator('#roomL')).toHaveValue('4');
  await expect(page.locator('#rooms input[value=bedroom]')).toBeChecked();
  await expect(page.locator('#brief [data-dxf-note]')).toContainText('openings: 3, furniture: 2');
  await page.locator('#briefForm button.primary').click();
  await page.locator('#talkNext').click();
  await expect(page.locator('#planSvg .item')).toHaveCount(2);
});

test('a bathroom drawn in centimetres keeps its shaft and fixtures', async ({ page }) => {
  await page.locator('#photo [data-dxf]').setInputFiles(path.join(__dirname, 'fixtures', 'bath.dxf'));
  await expect(page.locator('#roomW')).toHaveValue('2.4');
  await expect(page.locator('#roomL')).toHaveValue('2.2');
  await expect(page.locator('#brief [data-dxf-note]')).toContainText('openings: 2, furniture: 4');
  await page.locator('#briefForm button.primary').click();
  await page.locator('#talkNext').click();
  await expect(page.locator('#planSvg .item')).toHaveCount(5); // four fixtures and the shaft
});

test('a turned L-shaped room keeps its double and sliding doors', async ({ page }) => {
  await page.locator('#photo [data-dxf]').setInputFiles(path.join(__dirname, 'fixtures', 'l-shape.dxf'));
  await expect(page.locator('#roomW')).toHaveValue('6.2');
  await expect(page.locator('#roomL')).toHaveValue('3.4');
  const note = page.locator('#brief [data-dxf-note]');
  await expect(note).toContainText('openings: 3, furniture: 3'); // window, double door, sliding door
  await expect(note).toContainText('largest rectangle');
  await expect(note).toContainText('Items left out, add them by hand: 2'); // the table in the other arm, a loose rectangle
  await page.locator('#briefForm button.primary').click();
  await page.locator('#talkNext').click();
  await page.locator('#planSvg [data-opening="0"] .hit').dispatchEvent('pointerdown', { pointerId: 1 });
  await expect(page.locator('#planSvg [data-opening="0"] .leaf')).toHaveCount(2);
  await expect(page.locator('#selected [data-act=double]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#selected [data-act=double]').click();
  await expect(page.locator('#planSvg [data-opening="0"] .leaf')).toHaveCount(1);
});

test('a wall projection and a column come from the wall lines', async ({ page }) => {
  await page.locator('#photo [data-dxf]').setInputFiles(path.join(__dirname, 'fixtures', 'pier.dxf'));
  await page.locator('#briefForm button.primary').click();
  await page.locator('#talkNext').click();
  await expect(page.locator('#planSvg .item')).toHaveCount(2);
});

test('a DWG file explains how to save it as DXF', async ({ page }) => {
  await page.locator('#photo [data-dxf]').setInputFiles({ name: 'plan.dwg', mimeType: 'application/acad', buffer: Buffer.from('AC1032\0\0\0\0') });
  await expect(page.locator('#photoError')).toContainText('DWG');
});
