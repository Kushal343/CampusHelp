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
test('students arrange sports, fill a match and vote in a hostel poll', async (t) => {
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
    await navigate(p, 'Sports & polls');
    await p.waitForSelector('.life-card');
  }
  await capture(a, 'life');
  for (const width of [320, 390, 768, 1024, 1171, 1401, 390]) {
    await b.setViewportSize({ width, height: 844 });
    await capture(b, 'life' + width);
  }
  await a.selectOption('[name=lifeSport]', 'Tennis');
  await click(a, 'Sports partners');
  await click(a, 'Find a partner');
  assert.equal(await a.inputValue('[name=sport]'), 'Tennis');
  await a.fill('dialog [name=title]', 'Lunch break rallies');
  await a.selectOption('dialog [name=place]', 'Tennis Courts');
  await click(a, 'Post partner request');
  await a.locator('.life-details').waitFor();
  await click(b, 'Lunch break rallies');
  await b.fill('dialog [name=intro]', 'Free at noon');
  await click(b, 'Send request');
  await click(a, 'Accept');
  await b.getByText('Partner chat', { exact: true }).waitFor();
  await click(b, 'Close');
  await click(a, 'Close');
  await click(b, 'Matches');
  await click(b, 'Organize a match');
  await b.selectOption('dialog [name=sport]', 'Badminton');
  await b.fill('dialog [name=title]', 'Practice doubles');
  await b.selectOption('dialog [name=place]', 'Student Activity Centre');
  await b.fill('dialog [name=starts]', '2026-01-02T18:00');
  await b.fill('dialog [name=reserved]', '3');
  await b.getByText('1 spot open', { exact: true }).waitFor();
  await capture(b, 'matchpost');
  await click(b, 'Create match');
  await b.getByText('Match chat', { exact: true }).waitFor();
  await click(a, 'Matches');
  await click(a, 'Practice doubles');
  await click(a, 'Join match');
  await b.getByText('4/4 players · Full', { exact: true }).waitFor();
  await a.fill('dialog [name=body]', 'I have a spare racket');
  await click(a, 'Send message');
  await b.getByText('I have a spare racket', { exact: true }).waitFor();
  for (const p of [a, b]) {
    await click(p, 'Close');
    await click(p, 'Account menu');
    await click(p, 'Edit profile');
    await p.fill('[name=hostel]', 'East');
    await click(p, 'Save changes');
    await p.locator('dialog').waitFor({ state: 'hidden' });
    await click(p, 'Polls');
  }
  await click(a, 'Create a poll');
  await a.fill('dialog [name=title]', 'Choose our hostel event');
  await a.selectOption('[name=scope]', 'hostel');
  await a.fill('[name=choices]', 'Quiz\nDebate');
  await click(a, 'Publish poll');
  await click(b, 'Choose our hostel event');
  await click(b, 'Quiz');
  await b.locator('.picked').waitFor();
  await capture(b, 'voted');
  await click(a, 'Debate');
  const poll = a.locator('dialog[open]');
  await poll.getByText('2 votes · Voted', { exact: true }).waitFor();
  assert.equal(await poll.locator('.life-result').count(), 2);
  await click(a, 'End poll');
  await click(a, 'Confirm');
  await b.getByText(/Final results/).waitFor();
  assert.deepEqual(errors, []);
});
