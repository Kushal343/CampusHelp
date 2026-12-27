import { chromium } from 'playwright-core';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { start } from '../support/client.mjs';
import { navigate } from '../support/navigation.mjs';
test('section layouts fit small screens, preserve filter focus and show recoverable form errors', async (t) => {
  const url = await start(t);
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  t.after(() => browser.close());
  const p = await browser.newPage({
    viewport: { width: 1366, height: 900 },
    reducedMotion: 'reduce',
  });
  p.setDefaultTimeout(13000);
  const errors = [];
  p.on('pageerror', (err) => errors.push(err.message));
  await p.clock.setFixedTime(new Date('2026-01-01T12:00:00+05:30'));
  const button = (name) => p.getByRole('button', { name, exact: true }).first();
  async function check(name, width, height = 840) {
    await p.setViewportSize({ width, height });
    await p.evaluate(() => document.fonts.ready);
    const fits = await p.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth &&
        [...document.querySelectorAll('dialog[open], .section-banner,.filters')].every(
          (el) => el.scrollWidth <= el.clientWidth + 2,
        ),
    );
    assert.ok(fits, name + ' fits ' + width);
    if (process.env.SCREENSHOTS) {
      mkdirSync('.cache', { recursive: true });
      await p.screenshot({ path: '.cache/pux' + name + width + '.png', animations: 'disabled' });
    }
  }
  await p.goto(url);
  await p.waitForSelector('article');
  await check('feed', 1366, 970);
  await check('feed', 390);
  await p.locator('.chip[data-value=Food]').focus();
  await p.keyboard.press('Enter');
  assert.equal(await p.locator('.chip:focus').getAttribute('aria-pressed'), 'true');
  await button('Ask for help').click();
  await check('ask', 390);
  await button('Close').click();
  for (const [i, section] of [
    'My requests',
    'Helping',
    'Lost & found',
    'Groups',
    'Market',
    'Academics',
    'Sports & polls',
  ].entries()) {
    await navigate(p, section);
    await p.locator('.section-banner').waitFor();
    await p.locator('.filters').waitFor();
    for (const width of [320, 390, 1024, 1280]) await check('board' + i + '-', width);
  }
  await p.fill('[name=itemSearch]', 'zzzzzzz');
  await p.locator('.empty-icon').waitFor();
  await check('empty', 390);
  await button('New post').click();
  await p.locator('.study-choices [data-kind=poll]').click();
  await p.fill('dialog [name=title]', 'What time?');
  await p.fill('dialog [name=choices]', 'Morning\nmorning');
  await button('Publish poll').click();
  await p.getByRole('alert').filter({ hasText: 'different' }).waitFor();
  await check('error', 390);
  assert.equal(await p.inputValue('dialog [name=title]'), 'What time?');
  await p.fill('dialog [name=choices]', 'Morning\nEvening');
  await button('Publish poll').click();
  await p.locator('.poll-options').waitFor();
  assert.deepEqual(errors, []);
});
