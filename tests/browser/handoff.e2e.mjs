import { chromium } from 'playwright-core';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { start } from '../support/client.mjs';
import { mkdirSync } from 'node:fs';

test('two students share a route, verify a paid pickup and report a concern', async (t) => {
  const url = await start(t);
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  t.after(() => browser.close());
  const errors = [];
  const helper = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const owner = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const snap = async (page, name) => {
    if (!process.env.SCREENSHOTS) return;
    mkdirSync('.cache', { recursive: true });
    await page.screenshot({ path: '.cache/p' + name + '.png' });
  };
  for (const p of [helper, owner]) {
    p.setDefaultTimeout(11000);
    await p.clock.setFixedTime(new Date('2026-01-01T12:00:00+05:30'));
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('response', (res) => {
      if (res.status() >= 400) errors.push(res.url() + ' ' + res.status());
    });
    await p.goto(url);
    await p.waitForSelector('article');
  }
  const click = (p, name) => p.getByRole('button', { name, exact: true }).first().click();
  const act = (p, name) =>
    p
      .locator('[data-act=' + name + ']')
      .first()
      .click();
  await click(owner, 'Account menu');
  await click(owner, 'Switch demo student');
  await click(owner, 'Rohan Sharma');
  await act(helper, 'availability');
  await helper.check('input[value=timed]');
  await helper.uncheck('input[value=Food]');
  await click(helper, 'Save availability');
  await helper.getByText(/Available · 30 min/).waitFor();
  await act(helper, 'trip');
  await helper.selectOption('select[name=destination]', 'Gandhi Bhavan');
  await click(helper, 'Share trip');
  await click(helper, 'Close');
  await owner.getByText('Campus trips (1)', { exact: true }).waitFor();
  await act(owner, 'trips');
  await act(owner, 'routeAsk');
  assert.equal(await owner.inputValue('select[name=pickup]'), 'Connaught Place');
  assert.equal(await owner.inputValue('select[name=meet]'), 'Gandhi Bhavan');
  await owner.fill('[name=title]', 'Tennis ball for evening practice');
  await owner.fill('[name=details]', 'One tennis ball, please. I’ll meet you at the entrance.');
  await owner.fill('[name=spendLimit]', '150');
  await snap(owner, 'request');
  await click(owner, 'Post request');
  await helper.waitForSelector('.bell i');
  await act(helper, 'trip');
  await helper.locator('.alerts [data-act=details]').first().click();
  await click(helper, 'Confirm I can help');
  await helper.fill('dialog [name=text]', 'I found one for ₹120.');
  await click(helper, 'Send message');
  await helper.locator('.bubble').waitFor();
  await click(owner, 'View progress');
  await owner.getByText('I found one for ₹120.').waitFor();
  await helper.fill('[name=spent]', '120');
  await snap(helper, 'pickup');
  await click(helper, 'Mark picked up');
  await click(helper, 'I’m on the way');
  await helper.locator('[name=code]').waitFor();
  await owner.locator('output').waitFor();
  await snap(owner, 'code');
  await snap(helper, 'enter');
  const code = await owner.locator('output').innerText();
  assert.equal(await helper.locator('output').count(), 0);
  await helper.fill('[name=code]', code);
  await click(helper, 'Verify handoff');
  await helper.locator('dialog .verified').filter({ hasText: 'You earned 10 karma' }).waitFor();
  await owner.getByText(/Helper earned 10 karma/).waitFor();
  await snap(helper, 'done');
  await click(owner, 'Report a concern');
  await owner.selectOption('[name=reason]', 'Other');
  await owner.fill('[name=details]', 'Demo report for the browser test.');
  await click(owner, 'Submit report');
  await owner.getByText('Report submitted for private review.', { exact: true }).waitFor();
  await click(helper, 'Close');
  await click(helper, 'Account menu');
  await helper.getByText('10 karma · 1 verified').waitFor();
  assert.equal(await helper.locator('#controls .status b').innerText(), 'Busy');
  assert.deepEqual(errors, []);
});
