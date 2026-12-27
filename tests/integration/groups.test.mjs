import test from 'node:test';
import assert from 'node:assert/strict';
import { start, student, post } from '../support/client.mjs';
import { day, minute } from '../../public/shared/groups.js';
const now = Date.parse('2026-01-01T12:00:00+05:30');
const cab = {
  action: 'create',
  kind: 'cab',
  title: 'Airport',
  inbound: false,
  landmark: 'Main Gate',
  deadline: now + 60 * minute,
  capacity: 2,
  cost: 1051,
};
const order = {
  ...cab,
  kind: 'order',
  capacity: 3,
  cost: 40,
  title: 'Bakery',
  cart: [{ name: 'Muffin', price: 65, quantity: 2 }],
};
const schedule = {
  action: 'create',
  origin: 'Supermarket',
  destination: 'Tennis Courts',
  weekdays: [4, 5],
  departure: '12:05',
  duration: 20,
  capacity: 2,
  preferences: ['Errands'],
};
async function setup(t) {
  const clock = {};
  const base = await start(t, false, clock);
  const users = [student(base), student(base), student(base)];
  for (const [i, u] of users.entries()) await u('demo', { id: i + 1 });
  return [...users, clock];
}
const details = (student, id) => student('groups', { action: 'details', id });

test('only one student gets the last seat, and only members see the roster and chat', async (t) => {
  const [a, b, c] = await setup(t);
  for (const invalid of [{ capacity: 1 }, { deadline: now }, { cost: -1 }, { landmark: 'outside' }])
    await a('groups', { ...cab, ...invalid }, 400);
  const { id } = await a('groups', cab);
  await a('groups', { id, action: 'join' }, 409);
  const claim = async (user) => {
    try {
      await user('groups', { id, action: 'join' });
      return true;
    } catch (e) {
      assert.equal(e.actual, 409);
      return false;
    }
  };
  const result = await Promise.all([claim(b), claim(c)]);
  assert.equal(result.filter(Boolean).length, 1);
  const [rider, other] = result[0] ? [b, c] : [c, b];
  assert.equal((await details(a, id)).members.length, 2);
  assert.equal((await details(rider, id)).members[0].fee, 52550);
  await rider('groups', { action: 'message', id, body: 'Private meeting place' });
  assert.equal((await details(a, id)).messages[0].body, 'Private meeting place');
  assert.deepEqual(Object.keys(await details(other, id)), ['plan']);
  await other('groups', { action: 'message', id, body: 'Hello' }, 403);
  await rider('groups', { action: 'lock', id }, 403);
  await rider('groups', { action: 'leave', id });
  assert.equal((await details(a, id)).messages.length, 0);
  await other('groups', { action: 'join', id });
  await a('groups', { action: 'lock', id });
  await other('groups', { action: 'leave', id }, 403);
  await rider('groups', { action: 'details', id }, 404);
  await a('groups', { action: 'complete', id });
  assert.equal((await details(other, id)).plan.state, 'completed');
  assert.equal((await other('state')).alerts[0].planId, id);
  assert.equal((await rider('state')).alerts.filter((x) => x.planId === id).length, 0);
});
test('group orders split paise exactly, restrict carts, and lock edits at cutoff', async (t) => {
  const [a, b, c, clock] = await setup(t);
  const { id } = await a('groups', order);
  await b('groups', { id, action: 'join', cart: [] }, 400);
  await b('groups', { id, action: 'join', cart: [{ name: 'Tea', price: -99, quantity: 1 }] }, 400);
  await b('groups', { id, action: 'join', cart: [{ name: 'Tea', price: 20, quantity: 2 }] });
  await c('groups', { id, action: 'join', cart: order.cart });
  const notices = (await a('state')).alerts.filter((x) => x.planId === id);
  assert.equal(notices.length, 1);
  assert.match(notices[0].text, /3\/3 joined/);
  const edited = [
    { name: 'Coffee', price: 55, quantity: 1 },
    { name: 'Cookie', price: 10, quantity: 2 },
  ];
  await b('groups', { id, action: 'edit', cart: edited });
  const full = await details(a, id);
  assert.equal(full.total, 37500);
  assert.equal(
    full.members.reduce((s, x) => s + x.total, 0),
    full.total,
  );
  assert.deepEqual(full.members[1].cart, edited);
  assert.equal((await details(c, id)).members[1].cart, undefined);
  assert.equal((await details(b, id)).members[1].total, 8833);
  assert.equal((await b('state')).plans.find((p) => p.id === id).cart, undefined);
  await clock.advance(60 * minute);
  assert.equal((await details(b, id)).plan.state, 'locked');
  await b('groups', { action: 'edit', id, cart: order.cart }, 403);
  await b('groups', { action: 'cancel', id }, 403);
  await a('groups', { action: 'cancel', id });
  assert.equal((await details(c, id)).plan.state, 'cancelled');
});
test('recurring campus trips start in IST, match requests, and never restart a finished run', async (t) => {
  const [a, b, , clock] = await setup(t);
  for (const invalid of [
    { weekdays: [] },
    { weekdays: [8] },
    { departure: '25:00' },
    { capacity: 0 },
    { preferences: [] },
    { origin: schedule.destination },
  ])
    await a('schedules', { ...schedule, ...invalid }, 400);
  const { id } = await a('schedules', schedule);
  await b('schedules', { action: 'delete', id }, 404);
  assert.equal((await b('state')).schedules.length, 0);
  assert.equal((await a('state')).schedules[0].nextAt, now + 5 * minute);
  await clock.advance(5 * minute);
  await new Promise((resolve) => setTimeout(resolve, 1250));
  const trip = (await b('state')).trips.find((x) => x.user === 1);
  assert.equal(trip.until, now + 25 * minute);
  assert.equal(trip.capacity, 2);
  const req = await b('request', post);
  assert.equal((await a('state')).alerts[0].request, req.id);
  await a('action', { action: 'accept', id: req.id });
  assert.equal((await a('state')).availability.mode, 'busy');
  await clock.advance(day);
  assert.equal((await a('state')).availability.mode, 'busy');
  assert.match((await a('state')).schedules[0].lastStatus, /Skipped/);
  await a('schedules', { action: 'skip', id });
  assert.equal((await a('state')).schedules[0].nextAt, now + 8 * day + 5 * minute);
  await a('schedules', { action: 'pause', id });
  assert.equal((await a('state')).schedules[0].nextAt, null);
  await a('schedules', { action: 'resume', id });
  assert.equal((await a('state')).schedules[0].nextAt, now + 7 * day + 5 * minute);
  await a('schedules', { action: 'delete', id });
  assert.equal((await a('state')).schedules.length, 0);
});
test('expired runs are skipped and pausing an active route ends only that trip', async (t) => {
  const [a, b, , clock] = await setup(t);
  const { id } = await a('schedules', schedule);
  await clock.advance(30 * minute);
  assert.equal((await a('state')).schedules[0].lastStatus, 'Missed');
  assert.equal((await b('state')).trips.length, 0);
  await clock.advance(day - 25 * minute);
  assert.equal((await b('state')).trips.length, 1);
  await a('schedules', { action: 'pause', id });
  assert.equal((await b('state')).trips.length, 0);
});

test('joining closes at departure, chat expires a day later, and the trip window ends on time', async (t) => {
  const [a, b, , clock] = await setup(t);
  const { id } = await a('groups', { ...cab, inbound: true });
  await a('groups', { id, action: 'message', body: 'Hello' });
  await a('schedules', schedule);
  await clock.advance(5 * minute);
  assert.equal((await b('state')).trips.length, 1);
  await clock.advance(20 * minute);
  assert.equal((await b('state')).trips.length, 0);
  assert.equal((await a('state')).availability.mode, 'busy');
  await clock.advance(35 * minute);
  await b('groups', { id, action: 'join' }, 409);
  assert.equal((await details(a, id)).plan.state, 'locked');
  await clock.advance(day);
  const closed = await details(a, id);
  assert.equal(closed.plan.state, 'expired');
  assert.deepEqual(closed.messages, []);
});
