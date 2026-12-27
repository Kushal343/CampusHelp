import test from 'node:test';
import assert from 'node:assert/strict';
import { post, start, student } from '../support/client.mjs';

async function setup(t, overrides = {}) {
  const clock = {};
  const url = await start(t, false, clock);
  const [owner, helper, other] = [1, 2, 3].map(() => student(url));
  await owner('demo', { id: 1 });
  await helper('demo', { id: 2 });
  await other('demo', { id: 3 });
  const { id } = await owner('request', { ...post, spendLimit: 100, ...overrides });
  const act = (who, action, extra = {}, status = 200) =>
    who('action', { id, action, ...extra }, status);
  const request = async (who) => (await who('state')).requests.find((r) => r.id === id);
  return { owner, helper, other, id, clock, act, request };
}

test('spending limit, ordered progress, private verification and exactly-once karma', async (t) => {
  const { owner, helper, other, act, request } = await setup(t);
  for (const spendLimit of [-1, 100.5, '10']) {
    await owner('request', { ...post, spendLimit }, 400);
  }
  await act(helper, 'accept');
  await act(owner, 'complete', {}, 403);
  await act(owner, 'pickup', { spent: 95 }, 403);
  await act(helper, 'travel', {}, 403);
  await act(helper, 'verify', { code: '0000' }, 403);
  for (const spent of [undefined, 101, 7.5, -1, '0']) await act(helper, 'pickup', { spent }, 400);
  await act(helper, 'pickup', { spent: 95 });
  assert.equal((await request(owner)).spent, 95);
  await act(helper, 'pickup', { spent: 80 }, 403);
  await act(helper, 'travel');
  const code = (await request(owner)).handoffCode;
  assert.match(code, /^\d{4}$/);
  assert.equal((await request(helper)).handoffCode, null);
  assert.equal(await request(other), undefined);
  await act(other, 'verify', { code }, 403);
  await act(owner, 'verify', { code }, 403);
  await act(helper, 'verify', { code });
  await act(helper, 'verify', { code }, 403);
  const state = await request(owner);
  assert.equal(state.state, 'completed');
  assert.equal(state.handoffCode, null);
  assert.equal(state.helperKarma, 10);
  assert.deepEqual((await helper('state')).reputation, { karma: 10, verified: 1 });
  assert.equal((await owner('state')).reputation.karma, 0);
});

test('five failures lock a code, only the owner can renew and codes expire after 15 minutes', async (t) => {
  const { owner, helper, clock, act, request } = await setup(t, {
    pickup: 'Library',
    meet: 'Library',
    spendLimit: 0,
  });
  await act(helper, 'accept');
  await act(helper, 'pickup', { spent: 1 }, 400);
  await act(helper, 'pickup');
  const original = (await request(owner)).handoffCode;
  assert.match(original, /^\d{4}$/);
  for (let i = 0; i < 5; i++) await act(helper, 'verify', { code: '0000' }, 400);
  assert.equal((await request(owner)).codeLocked, 1);
  await act(helper, 'verify', { code: original }, 409);
  await act(helper, 'renew', {}, 403);
  await act(owner, 'renew');
  const fresh = (await request(owner)).handoffCode;
  assert.notEqual(fresh, original);
  await act(helper, 'verify', { code: original }, 400);
  await clock.advance(15 * 60000);
  assert.equal((await request(owner)).handoffCode, null);
  await act(helper, 'verify', { code: fresh }, 409);
  await act(owner, 'renew');
  await act(helper, 'verify', { code: (await request(owner)).handoffCode });
});

test('release and cancellation clear handoff secrets and do not award points', async (t) => {
  const { owner, helper, other, act, request } = await setup(t);
  await act(helper, 'accept');
  await act(helper, 'pickup', { spent: 90 });
  await act(helper, 'travel');
  const code = (await request(owner)).handoffCode;
  await act(helper, 'release');
  assert.equal((await request(owner)).spent, null);
  await act(other, 'accept');
  assert.equal((await request(owner)).handoffCode, null);
  await act(other, 'verify', { code }, 403);
  await act(other, 'pickup', { spent: 60 });
  await act(other, 'travel');
  await act(owner, 'cancel');
  assert.equal((await request(owner)).handoffCode, null);
  for (const user of [other, helper]) assert.equal((await user('state')).reputation.karma, 0);
});

test('reports are private, tied to the visible person and deduplicated', async (t) => {
  const { id, owner, helper, other, act, request } = await setup(t);
  const report = { id, subject: 1, reason: 'Spam', details: 'Private example report' };
  await owner('report', report, 403);
  await helper('report', { ...report, subject: 3 }, 403);
  await helper('report', { ...report, reason: 'Invalid' }, 400);
  await helper('report', report);
  await helper('report', report, 409);
  assert.equal((await request(helper)).reported, 1);
  assert.equal((await request(other)).reported, 0);
  await act(helper, 'accept');
  await other('report', report, 403);
  await owner('report', { ...report, subject: 2 });
  assert.equal((await request(owner)).reported, 1);
  for (const user of [owner, helper, other])
    assert.ok(!JSON.stringify(await user('state')).includes(report.details));
});
