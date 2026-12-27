import { chromium } from 'playwright-core';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { start } from '../support/client.mjs';
import { navigate } from '../support/navigation.mjs';
test('sidebar remembers its width and mobile drawer handles navigation, focus, Escape and outside clicks', async (t) => {
  const base = await start(t);
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1366, height: 850 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(10000);
  const button = (name) => page.getByRole('button', { name, exact: true });
  const sidebar = page.locator('#sidebar');
  const capture = async (name) => {
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      name + ' fits screen',
    );
    if (process.env.SCREENSHOTS) {
      mkdirSync('.cache', { recursive: true });
      await page.screenshot({ path: '.cache/p' + name + '.png', animations: 'disabled' });
    }
  };
  await page.clock.setFixedTime(new Date('2026-01-01T12:00:00+05:30'));
  await page.goto(base);
  await page.waitForSelector('article');
  assert.equal(await sidebar.locator('[data-act=tab]').count(), 8);
  assert.equal(await page.locator('header nav').count(), 0);
  await capture('sidedesk');
  for (const width of [1280, 1180, 1024, 1001, 980, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 810 });
    await capture('side' + width);
  }
  await button('Open navigation').click();
  await capture('drawer320');
  assert.ok(await page.locator('main').evaluate((e) => e.inert));
  await page.keyboard.press('Escape');
  assert.ok(await button('Open navigation').evaluate((e) => document.activeElement === e));
  await page.setViewportSize({ width: 390, height: 844 });
  await button('Open navigation').click();
  await capture('drawer390');
  await button('Close navigation').click();
  await sidebar.waitFor({ state: 'hidden' });
  await button('Open navigation').click();
  await page.mouse.click(364, 300);
  await sidebar.waitFor({ state: 'hidden' });
  await navigate(page, 'Sports & polls');
  await page.waitForSelector('.life-card');
  assert.equal(await sidebar.isVisible(), false);
  assert.equal(await page.locator('main').evaluate((e) => e.inert), false);
  await button('Open navigation').click();
  await page.setViewportSize({ width: 1280, height: 820 });
  await button('Collapse sidebar').click();
  await capture('sidecollapsed');
  await page.reload();
  await button('Expand sidebar').waitFor();
  await navigate(page, 'Market');
  await page.waitForSelector('.market-card');
  assert.equal(await button('Market').getAttribute('aria-current'), 'page');
  await button('Expand sidebar').click();
  await navigate(page, 'Campus feed');
  await page.setViewportSize({ width: 1001, height: 820 });
  await capture('sideexpanded');
  await page.setViewportSize({ width: 390, height: 844 });
  await button('Account menu').click();
  await button('Sign out').click();
  await page.waitForSelector('.auth');
  assert.equal(await sidebar.isVisible(), false);
  assert.equal(await button('Open navigation').count(), 0);
  assert.deepEqual(errors, []);
});
