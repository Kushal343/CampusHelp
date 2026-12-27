import assert from 'node:assert/strict';
import test from 'node:test';
import { start, student, post, finish } from '../support/client.mjs';

async function setup(t) {
  const clock = {};
  const base = await start(t, false, clock);
  const users = [student(base), student(base), student(base)];
  for (const [i, u] of users.entries()) await u('demo', { id: i + 1 });
  return [...users, clock];
}
async function row(user, id) {
  return (await user('state')).requests.find((r) => r.id === id);
}

test('pools require compatible open deliveries and preserve separate chats and handoffs', async (t) => {
  const [a, b, c] = await setup(t);
  const x = (await b('request', post)).id;
  const y = (await c('request', { ...post, pickup: 'Pharmacy' })).id;
  const z = (await c('request', { ...post, meet: 'Library' })).id;
  const mine = (await a('request', post)).id;
  await a('pool', { ids: [x, x] }, 400);
  await a('pool', { ids: [x, z] }, 400);
  await a('pool', { ids: [mine, x] }, 403);
  const trip = {
    mode: 'trip',
    origin: 'Supermarket',
    destination: 'Tennis Courts',
    duration: 15,
    capacity: 1,
  };
  await a('availability', trip);
  await a('pool', { ids: [x, y] }, 400);
  await a('availability', { ...trip, capacity: 2, preferences: ['Food'] });
  await a('pool', { ids: [x, y] }, 400);
  await a('availability', { ...trip, capacity: 2, preferences: ['Errands'] });
  const { poolId } = await a('pool', { ids: [x, y] });
  assert.equal((await a('state')).availability.mode, 'busy');
  for (const id of [x, y]) assert.equal((await row(a, id)).poolId, poolId);
  await b('action', { id: x, action: 'message', text: 'Private detail' });
  assert.equal((await c('state')).messages.length, 0);
  await c('action', { id: x, action: 'message', text: 'Oops' }, 403);
  await finish(b, a, x);
  assert.equal((await row(a, x)).state, 'completed');
  assert.equal((await row(a, y)).state, 'accepted');
  await a('action', { id: y, action: 'release' });
  assert.equal((await row(c, y)).poolId, null);
  await a('pool', { ids: [y, x] }, 409);
  assert.equal((await row(c, y)).state, 'open');
  assert.equal((await a('state')).reputation.karma, 10);
  assert.equal((await a('helper-profile', {})).progress.pooled, 1);
});

test('only verified pickup starts a loan, role reversal confirms return, reminders and rewards occur once', async (t) => {
  const [a, b, c, clock] = await setup(t);
  const loan = { ...post, category: 'Borrow', pickup: 'Library', meet: 'Library', loanMinutes: 60 };
  await a('request', { ...loan, loanMinutes: 13 }, 400);
  await a('request', { ...loan, spendLimit: 30 }, 400);
  const { id } = await a('request', loan);
  await b('action', { id, action: 'accept' });
  assert.equal((await row(b, id)).handoffCode, null);
  assert.equal(await row(c, id), undefined);
  await b('action', { id, action: 'pickup' }, 403);
  await a('action', { id, action: 'return' }, 403);
  await clock.advance(16 * 60000);
  await b('action', { id, action: 'verify', code: '1234' }, 409);
  await a('action', { id, action: 'renew' });
  const code = (await row(a, id)).handoffCode;
  await b('action', { id, action: 'verify', code });
  const borrowed = await row(a, id);
  assert.equal(borrowed.dueAt - borrowed.borrowedAt, 3600000);
  assert.equal(borrowed.handoffCode, null);
  assert.equal((await b('state')).reputation.karma, 0);
  await a('rating', { id, stars: 5 }, 403);
  await a('action', { id, action: 'cancel' }, 403);
  await b('action', { id, action: 'release' }, 403);
  await b('action', { id, action: 'verify', code }, 403);
  await clock.advance(3600000);
  for (const u of [a, b, a, b, c])
    assert.equal(
      (await u('state')).alerts.filter((x) => x.request === id && x.text.startsWith('Return due'))
        .length,
      u === c ? 0 : 1,
    );
  await a('action', { id, action: 'return' });
  await a('action', { id, action: 'renew' }, 403);
  assert.equal((await row(a, id)).handoffCode, null);
  const returned = (await row(b, id)).handoffCode;
  await b('action', { id, action: 'verify', code: returned }, 403);
  await a('action', { id, action: 'verify', code: returned });
  await a('action', { id, action: 'verify', code: returned }, 403);
  assert.equal((await row(b, id)).state, 'completed');
  assert.equal((await b('state')).reputation.karma, 10);
  await a('rating', { id, stars: 5 });
  assert.ok((await b('helper-profile', {})).badges.includes('Lending hand'));
  assert.equal((await a('state')).reputation.karma, 0);
});

test('lost and found keeps claims private, supports rematching and clears messages at resolution', async (t) => {
  const [a, b, c, clock] = await setup(t);
  const item = {
    action: 'post',
    category: 'Lost',
    itemDate: '2026-01-01',
    title: 'Bottle',
    details: 'Blue',
    pickup: 'Library',
  };
  await a('items', { ...item, itemDate: '2025-02-30' }, 400);
  await a('items', { ...item, itemDate: '2026-01-02' }, 400);
  const { id } = await a('items', item);
  await b('action', { id, action: 'accept' }, 403);
  await b('items', { action: 'reply', id, body: 'Green cap' });
  await b('items', { action: 'reply', id, body: 'Second reply' }, 409);
  assert.equal((await c('state')).replies.length, 0);
  await c('items', { action: 'reply', id, body: 'Red cap' });
  assert.equal((await b('state')).replies.length, 1);
  const [second, first] = (await a('state')).replies;
  await b('items', { id, action: 'match', reply: second.id }, 403);
  await a('items', { id, action: 'match', reply: first.id });
  await b('action', { id, action: 'message', text: 'Meet now?' });
  assert.equal((await c('state')).messages.length, 0);
  await b('action', { id, action: 'pickup' }, 403);
  await b('items', { id, action: 'reopen' });
  await a('items', { id, action: 'match', reply: first.id }, 409);
  await a('items', { id, action: 'match', reply: second.id });
  assert.equal((await c('state')).messages.length, 0);
  await c('items', { id, action: 'resolve' }, 403);
  await a('items', { id, action: 'resolve' });
  assert.equal((await row(c, id)).state, 'completed');
  assert.equal((await c('state')).reputation.karma, 0);
  assert.equal((await a('state')).replies.length, 0);
  const removed = await a('items', { ...item, category: 'Found' });
  await b('items', { id: removed.id, action: 'reply', body: 'Green cap' });
  const reply = (await a('state')).replies[0];
  await a('items', { id: removed.id, action: 'decline', reply: reply.id });
  assert.equal((await b('state')).replies[0].status, 'declined');
  await a('items', { id: removed.id, action: 'withdraw' });
  assert.equal(await row(b, removed.id), undefined);
  const found = await a('items', { ...item, category: 'Found' });
  await clock.advance(14 * 86400000);
  await a('demo', { id: 1 });
  assert.equal((await row(a, found.id)).state, 'expired');
});
