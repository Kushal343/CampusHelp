import { navigate } from '../support/navigation.mjs';
import { chromium } from 'playwright-core';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { start } from '../support/client.mjs';
import { mkdirSync } from 'node:fs';

const click = (p, name) => p.getByRole('button', { name, exact: true }).first().click();
async function capture(page, name) {
  assert.ok(
    await page.locator('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth),
    name + ' fits the dialog',
  );
  if (process.env.SCREENSHOTS) {
    mkdirSync('.cache', { recursive: true });
    await page.screenshot({ path: '.cache/p' + name + '.png' });
  }
}

test('mobile and desktop students adjust limits, rate a handoff, inspect badges and control leaderboard participation', async (t) => {
  const url = await start(t);
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  t.after(() => browser.close());
  const helper = await browser.newPage({ viewport: { width: 360, height: 800 } });
  const owner = await browser.newPage({ viewport: { width: 1280, height: 820 } });
  const errors = [];
  for (const page of [helper, owner]) {
    page.setDefaultTimeout(12000);
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('response', (res) => {
      if (res.status() >= 400) errors.push(res.url() + ' ' + res.status());
    });
    await page.clock.setFixedTime(new Date('2026-01-01T12:00:00+05:30'));
    await page.goto(url);
    await page.waitForSelector('article');
  }
  await click(owner, 'Account menu');
  await click(owner, 'Switch demo student');
  await click(owner, 'Rohan Sharma');
  await owner.getByRole('dialog').waitFor({ state: 'hidden' });
  await click(helper, 'Notifications');
  await helper.locator('dialog [data-act=limits]').click();
  await helper.selectOption('[name=dailyLimit]', '2');
  await helper.selectOption('[name=startHour]', '9');
  await helper.selectOption('[name=cooldown]', '60');
  await capture(helper, 'limits');
  await click(helper, 'Save limits');
  await click(helper, 'Notifications');
  await helper.getByText(/Up to 2 in 24 hours/).waitFor();
  await click(helper, 'Close');
  await click(helper, 'Tennis ball from CP');
  await click(helper, 'Confirm I can help');
  await helper.fill('[name=spent]', '100');
  await click(helper, 'Mark picked up');
  await click(helper, 'I’m on the way');
  await navigate(owner, 'My requests');
  await click(owner, 'Tennis ball from CP');
  const code = await owner.locator('dialog output').innerText();
  await helper.fill('[name=code]', code);
  await click(helper, 'Verify handoff');
  await click(owner, 'Rate your helper');
  await owner.getByRole('radio', { name: '5 stars' }).check();
  await owner.selectOption('[name=compliment]', 'Handled with care');
  await capture(owner, 'rating');
  await click(owner, 'Submit rating');
  await owner.locator('.reviewed').waitFor();
  await click(owner, 'View profile');
  await owner.getByText('Handled with care · 1').waitFor();
  await click(owner, 'Back to request');
  await click(owner, 'Close');
  await click(owner, 'To rate');
  await owner.getByText('No handoffs waiting for a rating').waitFor();
  await click(helper, 'Close');
  await click(helper, 'Account menu');
  await click(helper, 'My helper profile');
  await helper.getByText('First handoff').waitFor();
  await capture(helper, 'recognition');
  await click(helper, 'Campus leaderboard');
  await click(helper, 'Join leaderboard');
  await helper.locator('.own-row').waitFor();
  await click(helper, 'All time');
  await helper.waitForSelector('[data-period=all][aria-pressed=true]');
  await capture(helper, 'ranking');
  await helper.locator('.own-row').click();
  await click(helper, 'Back to leaderboard');
  await click(helper, 'Leave leaderboard');
  await helper.getByText('No rankings yet').waitFor();
  assert.deepEqual(errors, []);
});
