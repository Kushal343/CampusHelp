import test from 'node:test';
import assert from 'node:assert/strict';
import { start, student, post, finish } from '../support/client.mjs';

async function setup(t) {
  const clock = {};
  const base = await start(t, false, clock);
  const users = [student(base), student(base), student(base)];
  for (const [i, u] of users.entries()) await u('demo', { id: i + 1 });
  return [...users, clock];
}

test('ratings are requester-only, unique, verified and aggregated on the visible profile', async (t) => {
  const [owner, helper, other] = await setup(t);
  const { id } = await owner('request', post);
  const rating = { id, stars: 5, compliment: 'Kept me updated' };
  await owner('rating', rating, 403);
  await helper('action', { id, action: 'accept' });
  await owner('rating', rating, 403);
  await finish(owner, helper, id);
  await helper('rating', rating, 403);
  await other('rating', rating, 403);
  await owner('rating', { id, stars: 0 }, 400);
  await owner('rating', { id, stars: 4.5 }, 400);
  await owner('rating', { id, stars: 5, compliment: 'arbitrary text' }, 400);
  await owner('rating', rating);
  await owner('rating', rating, 409);
  assert.equal((await owner('state')).requests.find((r) => r.id === id).myRating, 5);
  assert.equal((await helper('state')).requests.find((r) => r.id === id).myRating, null);
  const profile = await owner('helper-profile', { request: id });
  assert.equal(profile.person.name, 'Rohan Sharma');
  assert.deepEqual(Object.keys(profile.person).sort(), ['avatar', 'name']);
  assert.deepEqual(profile.praise, [{ compliment: rating.compliment, total: 1 }]);
  assert.equal(profile.average, 5);
  assert.equal(profile.progress, undefined);
  assert.equal(profile.karma, 10);
  assert.deepEqual(profile.badges, ['First handoff']);
  await other('helper-profile', { request: id }, 404);
  await other('helper-profile', { user: 2 }, 404);
  const second = await other('request', post);
  await helper('action', { id: second.id, action: 'accept' });
  await finish(other, helper, second.id);
  await other('rating', { id: second.id, stars: 4 });
  const own = await helper('helper-profile', {});
  assert.equal(own.average, 4.5);
  assert.equal(own.progress.students, 2);
  assert.equal(own.ratings, 2);
  assert.equal(own.listed, false);
  const item = await owner('items', {
    action: 'post',
    category: 'Found',
    title: 'Pen',
    details: 'By the steps',
    pickup: 'Library',
    itemDate: '2026-01-01',
  });
  await owner('items', { action: 'resolve', id: item.id });
  await owner('rating', { id: item.id, stars: 5 }, 403);
});

test('rankings require opt-in, respect tied scores and reset on Monday IST without changing karma', async (t) => {
  const [a, b, c, clock] = await setup(t);
  const week = { period: 'week' };
  for (const helper of [a, b]) {
    const { id } = await c('request', post);
    await helper('action', { id, action: 'accept' });
    await finish(c, helper, id);
  }
  assert.deepEqual((await c('leaderboard', week)).rows, []);
  await a('leaderboard-membership', { listed: 'true' }, 400);
  await a('leaderboard-membership', { listed: true });
  assert.deepEqual(
    (await c('leaderboard', week)).rows.map((r) => r.user),
    [1],
  );
  await b('leaderboard-membership', { listed: true });
  const board = await c('leaderboard', week);
  assert.deepEqual(
    board.rows.map((r) => r.position),
    [1, 1],
  );
  assert.equal((await c('helper-profile', { user: 1 })).karma, 10);
  await clock.advance(84 * 3600000 - 1);
  assert.equal((await c('leaderboard', week)).rows.length, 2);
  await clock.advance(1);
  assert.equal((await c('leaderboard', week)).rows.length, 0);
  assert.equal((await c('leaderboard', { period: 'all' })).rows.length, 2);
  await a('leaderboard-membership', { listed: false });
  await c('helper-profile', { user: 1 }, 404);
  assert.deepEqual(
    (await c('leaderboard', { period: 'all' })).rows.map((r) => r.user),
    [2],
  );
  assert.equal((await a('state')).reputation.karma, 10);
});

test('personal invite limits survive trip and availability changes and never silence handoff updates', async (t) => {
  const [a, b, , clock] = await setup(t);
  const limits = { dailyLimit: 1, cooldown: 60, startHour: 12, endHour: 18 };
  for (const invalid of [
    { dailyLimit: 7 },
    { cooldown: 5 },
    { startHour: 6 },
    { startHour: 18 },
    { endHour: 24 },
    { dailyLimit: -1 },
  ]) {
    await a('invite-limits', { ...limits, ...invalid }, 400);
  }
  await a('invite-limits', limits);
  await a('availability', { mode: 'on', place: 'Supermarket', duration: 30 });
  const first = await b('request', post);
  assert.equal((await a('state')).limits.sent, 1);
  await clock.advance(61 * 60000);
  await a('availability', {
    mode: 'trip',
    origin: 'Supermarket',
    destination: 'Tennis Courts',
    duration: 30,
  });
  const second = await b('request', post);
  const state = await a('state');
  assert.equal(state.limits.reason, 'Daily limit reached');
  assert.equal(
    state.alerts.some((x) => x.request === first.id),
    true,
  );
  assert.equal(
    state.alerts.some((x) => x.request === second.id),
    false,
  );
  await a('invite-limits', { ...limits, dailyLimit: 0 });
  await a('action', { id: second.id, action: 'accept' });
  await b('action', { id: second.id, action: 'message', text: 'On my way.' });
  assert.equal((await a('state')).alerts[0].request, second.id);
  await a('demo', { id: 1 });
  assert.equal((await a('state')).limits.dailyLimit, 0);
  assert.equal((await b('state')).limits.dailyLimit, 6);
});
