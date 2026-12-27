import { navigate } from '../support/navigation.mjs';
import { chromium } from 'playwright-core';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { start } from '../support/client.mjs';
import { mkdirSync } from 'node:fs';

const click = (p, name) => p.getByRole('button', { name, exact: true }).first().click();
async function snap(p, name) {
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    name + ' fits viewport',
  );
  if (process.env.SCREENSHOTS) {
    mkdirSync('.cache', { recursive: true });
    await p.screenshot({ path: '.cache/p' + name + '.png' });
  }
}

test('pool, loan and private item recovery across mobile and desktop', async (t) => {
  const base = await start(t);
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  t.after(() => browser.close());
  const errors = [];
  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const desktop = await browser.newPage({ viewport: { width: 1280, height: 820 } });
  for (const p of [mobile, desktop]) {
    p.setDefaultTimeout(10000);
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url() + ' ' + r.status());
    });
    await p.clock.setFixedTime(new Date('2026-01-01T12:00:00+05:30'));
    await p.goto(base);
    await p.waitForSelector('article');
  }
  await snap(desktop, 'services');
  await snap(mobile, 'mobile');
  await mobile.locator('.pool-route').first().click();
  await mobile.locator('[name=ids]').first().uncheck();
  assert.ok(await mobile.getByRole('button', { name: 'Accept pool' }).isDisabled());
  await mobile.locator('[name=ids]').first().check();
  await snap(mobile, 'pool');
  assert.ok(
    await mobile
      .locator('.pool-list b')
      .first()
      .evaluate((el) => el.offsetHeight <= parseFloat(getComputedStyle(el).lineHeight) + 1),
  );
  await click(mobile, 'Accept pool');
  await mobile.waitForSelector('.pool-group');
  assert.equal(await mobile.locator('.pool-group article').count(), 2);
  await click(desktop, 'Account menu');
  await click(desktop, 'Switch demo student');
  await click(desktop, 'Rohan Sharma');
  await desktop.locator('dialog').waitFor({ state: 'hidden' });
  await click(desktop, 'Ask for help');
  await desktop.selectOption('select[name=category]', 'Borrow');
  await desktop.fill('[name=title]', 'A spare umbrella');
  await desktop.fill('[name=details]', 'For a quick walk across campus.');
  await desktop.selectOption('[name=loanMinutes]', '60');
  await desktop.selectOption('[name=meet]', 'Library');
  await click(desktop, 'Post request');
  await click(desktop, 'A spare umbrella');
  await navigate(mobile, 'Campus feed');
  await click(mobile, 'A spare umbrella');
  await click(mobile, 'Offer to lend');
  const pickup = await desktop.locator('dialog output').innerText();
  await mobile.fill('[name=code]', pickup);
  await click(mobile, 'Verify pickup');
  await desktop.locator('[data-act=return]').waitFor();
  await snap(desktop, 'loan');
  await click(desktop, 'Start return');
  const back = await mobile.locator('dialog output').innerText();
  await desktop.fill('[name=code]', back);
  await click(desktop, 'Verify return');
  await desktop.getByText(/Returned · Lender/).waitFor();
  for (const p of [desktop, mobile]) {
    await click(p, 'Close');
    await navigate(p, 'Lost & found');
  }
  await click(desktop, 'Post an item');
  await desktop.fill('[name=title]', 'Green fountain pen');
  await desktop.fill('[name=details]', 'Left on a desk near the entrance.');
  await desktop.selectOption('[name=pickup]', 'Library');
  await click(desktop, 'Publish item');
  await click(desktop, 'Green fountain pen');
  await mobile.fill('[name=itemSearch]', 'library');
  await mobile.getByText('Green fountain pen').waitFor();
  await snap(mobile, 'board');
  await click(mobile, 'Green fountain pen');
  await mobile.fill('[name=body]', 'Has a silver clip with stars.');
  await click(mobile, 'Send private reply');
  await desktop.getByText('Has a silver clip with stars.').waitFor();
  await click(desktop, 'Match & chat');
  await desktop.fill('[name=text]', 'See you by the door.');
  await click(desktop, 'Send message');
  await mobile.getByText('See you by the door.').waitFor();
  await click(desktop, 'Mark as reunited');
  await click(desktop, 'Confirm');
  await click(desktop, 'My posts');
  await desktop.getByText('Reunited', { exact: true }).first().waitFor();
  assert.deepEqual(errors, []);
});
