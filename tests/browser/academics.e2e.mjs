import { navigate } from '../support/navigation.mjs';
import { chromium } from 'playwright-core';
import test from 'node:test';
import assert from 'node:assert/strict';
import { start } from '../support/client.mjs';
import { mkdirSync } from 'node:fs';

const click = (p, name) => p.getByRole('button', { name, exact: true }).first().click();
async function capture(p, name) {
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    name + ' fits',
  );
  if (await p.locator('dialog[open]').count())
    assert.ok(
      await p.locator('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth),
      name + ' dialog fits',
    );
  if (process.env.SCREENSHOTS) {
    mkdirSync('.cache', { recursive: true });
    await p.screenshot({ path: '.cache/p' + name + '.png' });
  }
}
test('students recruit teammates and find study partners with private chat', async (t) => {
  const base = await start(t);
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  t.after(() => browser.close());
  const a = await browser.newPage({ viewport: { width: 1280, height: 850 } });
  const b = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  for (const p of [a, b]) {
    p.setDefaultTimeout(16000);
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url() + ' ' + r.status());
    });
    await p.clock.setFixedTime(new Date('2026-01-01T12:00:00+05:30'));
    await p.goto(base);
    await p.waitForSelector('article');
  }
  await click(b, 'Account menu');
  await click(b, 'Switch demo student');
  await click(b, 'Rohan Sharma');
  await b.locator('dialog').waitFor({ state: 'hidden' });
  for (const p of [a, b]) {
    await navigate(p, 'Academics');
    await p.waitForSelector('.study-card');
  }
  await capture(a, 'academics');
  for (const width of [320, 768, 1024, 390]) {
    await b.setViewportSize({ width, height: 844 });
    await capture(b, 'study' + width);
  }
  assert.deepEqual(await a.locator('.study-tabs .chip').allTextContents(), [
    'All',
    'Study partners',
    'Teammates',
    'My posts',
    'Joined',
  ]);
  await click(b, 'New post');
  assert.deepEqual(await b.locator('.study-choices b').allTextContents(), [
    'Find a study partner',
    'Recruit teammates',
  ]);
  await click(b, 'Close');
  await click(b, 'Teammates');
  await click(b, 'Recruit teammates');
  await b.fill('[name=course]', 'CS F111');
  await b.fill('[name=title]', 'Campus maps');
  await b.fill('[name=body]', 'Build an interactive campus map.');
  await b.selectOption('[name=teamType]', 'Hackathon');
  await b.fill('[name=skills]', 'Design');
  await click(b, 'Publish post');
  await b.locator('.study-details').waitFor();
  await click(a, 'Teammates');
  await click(a, 'Campus maps');
  await a.fill('dialog [name=intro]', 'I can help with the map design.');
  await click(a, 'Apply to join');
  await click(b, 'Accept');
  await a.getByText('Group chat').waitFor();
  await a.fill('dialog [name=body]', 'Let’s start with the library');
  await click(a, 'Send message');
  await b.getByText('Let’s start with the library').waitFor();
  await click(a, 'Close');
  await click(a, 'Study partners');
  await click(a, 'Find a study partner');
  await a.fill('[name=course]', 'CS F111');
  await a.fill('[name=title]', 'Evening pair programming');
  await a.fill('[name=body]', 'Practise loops together.');
  await a.selectOption('[name=availability]', 'Evenings');
  await a.selectOption('[name=mode]', 'On campus');
  await click(a, 'Publish post');
  await a.locator('.study-details').waitFor();
  await click(a, 'Close');
  await click(a, 'Study partners');
  await a.getByText('Same course · Study time · Study mode').waitFor();
  await click(a, 'Evening pair programming');
  await click(b, 'Close');
  await click(b, 'Study partners');
  await click(b, 'Evening pair programming');
  await b.fill('dialog [name=intro]', 'I can join on Tuesdays.');
  await click(b, 'Request to connect');
  await a.getByText('I can join on Tuesdays.').waitFor();
  await click(a, 'Accept');
  await b.getByText('Private chat').waitFor();
  await a.getByText('Private chat').waitFor();
  await click(a, 'Close');
  assert.deepEqual(errors, []);
});
