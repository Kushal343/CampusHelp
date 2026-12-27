import { navigate } from '../support/navigation.mjs';
import { chromium } from 'playwright-core';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { start } from '../support/client.mjs';
import { mkdirSync } from 'node:fs';

const click = (p, name) => p.getByRole('button', { name, exact: true }).first().click();
async function capture(page, name) {
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    name + ' fits the screen',
  );
  if (await page.locator('dialog[open]').count())
    assert.ok(
      await page.locator('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth),
      name + ' fits the dialog',
    );
  if (process.env.SCREENSHOTS) {
    mkdirSync('.cache', { recursive: true });
    await page.screenshot({ path: '.cache/p' + name + '.png' });
  }
}
test('two students share a cab, coordinate an order and manage weekly trips', async (t) => {
  const base = await start(t);
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  t.after(() => browser.close());
  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const desktop = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  for (const page of [mobile, desktop]) {
    page.setDefaultTimeout(12000);
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url() + ' ' + r.status());
    });
    await page.clock.setFixedTime(new Date('2026-01-01T12:00:00+05:30'));
    await page.goto(base);
    await page.waitForSelector('article');
  }
  await click(desktop, 'Account menu');
  await click(desktop, 'Switch demo student');
  await click(desktop, 'Rohan Sharma');
  await desktop.getByRole('dialog').waitFor({ state: 'hidden' });
  for (const p of [mobile, desktop]) await navigate(p, 'Groups');
  for (const width of [320, 768, 1024, 390]) {
    await mobile.setViewportSize({ width, height: 844 });
    await capture(mobile, 'groups' + width);
  }
  await capture(mobile, 'groups');
  await capture(desktop, 'groupsdesk');
  await click(desktop, 'Start a group');
  await desktop.locator('button[data-kind=cab]').click();
  await desktop.fill('input[name=title]', 'Secunderabad station');
  await desktop.fill('input[name=cost]', '900');
  await click(desktop, 'Post cab share');
  await desktop.waitForSelector('.group-roster');
  await click(mobile, 'Cab sharing');
  await click(mobile, 'Main Gate → Secunderabad station');
  await mobile.locator('dialog [data-mode=join]').click();
  await mobile.fill('[name=body]', 'I have one suitcase.');
  await click(mobile, 'Send group message');
  await desktop.getByText('I have one suitcase.', { exact: false }).waitFor();
  await capture(mobile, 'cab');
  await click(desktop, 'Close joining');
  await click(desktop, 'Close joining');
  await desktop.getByText('Joining closed', { exact: true }).waitFor();
  await click(desktop, 'Close');
  await click(mobile, 'Close');
  await click(mobile, 'Group orders');
  await click(mobile, 'Pizza night');
  await click(mobile, 'Add my items');
  await mobile.fill('[name=item]', 'Veg pizza');
  await mobile.fill('[name=price]', '240');
  await click(mobile, 'Add item');
  await mobile.locator('[name=item]').last().fill('Lime soda');
  await mobile.locator('[name=price]').last().fill('35');
  await capture(mobile, 'cart');
  await click(mobile, 'Join order');
  await mobile.getByText('₹320', { exact: true }).waitFor();
  await click(mobile, 'Close');
  await click(mobile, 'Start a group');
  await mobile.locator('button[data-kind=order]').click();
  await mobile.fill('input[name=title]', 'Campus bakery');
  await mobile.selectOption('[name=landmark]', 'Library');
  await mobile.fill('[name=cost]', '35');
  await mobile.fill('[name=item]', 'Muffin');
  await mobile.fill('[name=price]', '50');
  await capture(mobile, 'orderform');
  await click(mobile, 'Post group order');
  await mobile.locator('.group-roster').getByText('Group total').waitFor();
  const groupId = await mobile.locator('dialog').getAttribute('data-group');
  await mobile.goto(base + '/?group=' + groupId);
  await mobile.getByRole('dialog').getByText('Campus bakery').waitFor();
  await click(mobile, 'Edit my items');
  await mobile.fill('[name=quantity]', '2');
  await click(mobile, 'Save items');
  await mobile.getByText('₹135', { exact: true }).first().waitFor();
  await click(mobile, 'Close');
  await click(mobile, 'Recurring routes');
  await click(mobile, 'Add route');
  await mobile.selectOption('select[name=origin]', 'Library');
  await mobile.selectOption('select[name=destination]', 'Mess 1');
  await mobile.check('[name=weekdays][value="1"]');
  await mobile.check('[name=weekdays][value="3"]');
  await capture(mobile, 'schedule');
  await click(mobile, 'Schedule route');
  await mobile.waitForSelector('.schedule-card');
  await capture(mobile, 'routes');
  await click(mobile, 'Pause');
  await click(mobile, 'Resume');
  await mobile.getByRole('button', { name: 'Pause', exact: true }).waitFor();
  await click(mobile, 'Delete route');
  await mobile.getByRole('dialog').getByRole('button', { name: 'Delete route' }).click();
  await mobile.getByText('No recurring routes yet').waitFor();
  assert.deepEqual(errors, []);
});
