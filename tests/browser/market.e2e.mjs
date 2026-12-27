import { navigate } from '../support/navigation.mjs';
import { chromium } from 'playwright-core';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { start } from '../support/client.mjs';
import { mkdirSync } from 'node:fs';

const click = (page, name) => page.getByRole('button', { name, exact: true }).first().click();
async function capture(page, name) {
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    name + ' fits screen',
  );
  if (await page.locator('dialog[open]').count())
    assert.ok(
      await page.locator('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth),
      name + ' fits dialog',
    );
  if (process.env.SCREENSHOTS) {
    mkdirSync('.cache', { recursive: true });
    await page.screenshot({ path: '.cache/p' + name + '.png' });
  }
}
test('two students receive a wishlist match, negotiate a graduation sale and verify pickup', async (t) => {
  const base = await start(t);
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  t.after(() => browser.close());
  const a = await browser.newPage({ viewport: { width: 1280, height: 840 } });
  const b = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  for (const p of [a, b]) {
    p.setDefaultTimeout(14000);
    await p.clock.setFixedTime(new Date('2026-01-01T12:00:00+05:30'));
    p.on('pageerror', (err) => errors.push(err.message));
    p.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url() + ' ' + r.status());
    });
    await p.goto(base);
    await p.waitForSelector('article');
  }
  await click(b, 'Account menu');
  await click(b, 'Switch demo student');
  await click(b, 'Rohan Sharma');
  await b.locator('dialog').waitFor({ state: 'hidden' });
  for (const p of [a, b]) await navigate(p, 'Market');
  await capture(a, 'marketdesk');
  for (const width of [320, 768, 1024, 390]) {
    await b.setViewportSize({ width, height: 844 });
    await capture(b, 'market' + width);
  }
  await click(b, 'Wishlist');
  await click(b, 'Add wish');
  await b.fill('[name=keywords]', 'desk lamp');
  await b.fill('[name=maxPrice]', '500');
  await click(b, 'Save wish');
  await b.getByText('desk lamp', { exact: true }).waitFor();
  await click(a, 'Graduation sale');
  await click(a, 'List an item');
  assert.ok(!(await a.isChecked('[name=graduation]')));
  await a.check('[name=graduation]');
  await a.fill('[name=title]', 'Desk lamp with clip');
  await a.selectOption('[name=category]', 'Electronics');
  await a.fill('[name=price]', '420');
  await a.selectOption('[name=place]', 'Library');
  await a.fill('[name=description]', 'White reading lamp. Working well.');
  await a.setInputFiles('[name=photo]', 'public/assets/icon192.png');
  await click(a, 'Publish listing');
  await a.locator('dialog .full-photo').waitFor();
  await a.waitForFunction(() => document.querySelector('.full-photo')?.naturalWidth > 0);
  await b.getByRole('button', { name: 'Desk lamp with clip', exact: true }).waitFor();
  await click(b, 'Notifications');
  await b.locator('[data-act=viewListing]').filter({ hasText: 'Wishlist match' }).click();
  await click(b, 'Make an offer');
  await b.fill('[name=amount]', '350');
  await click(b, 'Send offer');
  await click(a, 'Counter');
  await a.fill('[name=amount]', '390');
  await click(a, 'Send counteroffer');
  await b.getByText('Your turn', { exact: true }).waitFor();
  await capture(b, 'bid');
  await click(b, 'Accept');
  await click(b, 'Accept offer');
  const code = await b.locator('dialog output').innerText();
  assert.match(await b.locator('dialog .asking').innerText(), /Agreed · ₹390/);
  await a.locator('dialog [name=code]').waitFor();
  await b.fill('dialog [name=body]', 'Meet outside at two?');
  await click(b, 'Send private message');
  await a.getByText('Meet outside at two?').waitFor();
  await a.fill('dialog [name=code]', code);
  await click(a, 'Verify pickup');
  await a.locator('dialog').getByText('Sold', { exact: true }).waitFor();
  await b.locator('dialog').getByText('Sold', { exact: true }).waitFor();
  await click(b, 'Close');
  await click(b, 'Rentals');
  await click(b, 'Mirrorless camera kit');
  await click(b, 'Request rental');
  await b.fill('[name=days]', '3');
  await b.getByText('Rental total · ₹1,050').waitFor();
  await click(b, 'Close');
  await click(b, 'Free');
  await click(b, 'List an item');
  assert.ok(await b.locator('[name=price]').isHidden());
  assert.ok(await b.locator('[name=graduation]').isHidden());
  await capture(b, 'freelisting');
  await click(b, 'Close');
  await click(b, 'Rentals');
  await click(b, 'Bluetooth speaker');
  const rentalId = await b.locator('dialog').getAttribute('data-listing');
  await a.goto(base + '/?listing=' + rentalId);
  await click(a, 'Request rental');
  await a.fill('[name=days]', '2');
  await click(a, 'Send offer');
  await click(b, 'Accept');
  await click(b, 'Accept offer');
  const pickup = await a.locator('dialog output').innerText();
  await b.fill('dialog [name=code]', pickup);
  await click(b, 'Verify pickup');
  await click(a, 'Start return');
  const back = await b.locator('dialog output').innerText();
  await a.fill('dialog [name=code]', back);
  await click(a, 'Verify return');
  await b.getByRole('button', { name: 'List again' }).waitFor();
  assert.equal(await b.locator('dialog .chat').count(), 0);
  assert.deepEqual(errors, []);
});
