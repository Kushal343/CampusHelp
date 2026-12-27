import { chromium } from 'playwright-core';
import test from 'node:test';
import assert from 'node:assert/strict';
import { start } from '../support/client.mjs';

test('student sign-in changes campus labels, locations and page content in the same browser', async (t) => {
  const url = await start(t);
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await context.newPage();
  p.setDefaultTimeout(15000);
  const errors = [];
  p.on('pageerror', (err) => errors.push(err.message));
  await p.goto(url);
  const button = (name) => p.getByRole('button', { name, exact: true }).first();
  const campus = p.locator('.hero .campus');
  await campus.waitFor();
  assert.match(await campus.innerText(), /Hyderabad/i);
  const stale = await context.newPage();
  await stale.goto(url);
  await stale.locator('.hero .campus').waitFor();
  // Simulate a suspended tab whose cookie has changed before it refreshes.
  await stale.route('**/api/state', (route) => route.abort());
  await stale.getByRole('button', { name: 'Ask for help', exact: true }).first().click();
  await stale.locator('[name=title]').fill('Stale submission');
  await stale.locator('[name=details]').fill('Book');
  await stale.locator('[name=pickup]').selectOption({ label: 'Library' });
  await stale.locator('[name=meet]').selectOption({ label: 'Main Gate' });
  for (const [name, place, other, width] of [
    ['Goa', 'B-Dome', 'Clock Tower', 1280],
    ['Pilani', 'Clock Tower', 'B-Dome', 390],
  ]) {
    await p.setViewportSize({ width, height: 860 });
    await button('Account menu').click();
    await button('Sign out').click();
    await button(name).click();
    await button('Get demo code').click();
    const code = await p.locator('.note b').innerText();
    await p.locator('[name=code]').fill(code);
    await button('Verify & continue').click();
    await p.locator('[name=name]').fill('Asha');
    const locations = await p.locator('[name=place]').innerText();
    assert.ok(locations.includes(place) && !locations.includes(other));
    await p.locator('[name=place]').selectOption({ label: place });
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await button('Create profile').click();
    await campus.waitFor();
    assert.match(await campus.innerText(), new RegExp(name, 'i'));
    assert.match(await p.locator('.sidebar-campus').textContent(), new RegExp(name, 'i'));
    assert.equal(await p.locator('article').count(), 0);
    if (name === 'Goa') {
      const submission = stale.waitForResponse(url + '/api/request');
      await stale.getByRole('button', { name: 'Post request' }).click();
      assert.equal((await submission).status(), 409);
      await stale.close();
    }
    await button('Ask for help').first().click();
    await p.locator('[name=title]').fill(name + ' delivery');
    await p.locator('[name=details]').fill('Book');
    await p.locator('[name=pickup]').selectOption({ label: place });
    await p.locator('[name=meet]').selectOption({ label: 'Library' });
    await button('Post request').click();
    await p
      .getByText(name + ' delivery')
      .first()
      .waitFor();
  }
  assert.deepEqual(errors, []);
});
