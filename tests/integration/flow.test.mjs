import test from 'node:test';
import assert from 'node:assert/strict';
import { start, student, email, post, finish } from '../support/client.mjs';
import { pickups, distance } from '../../src/server/matching/proximity.mjs';
import { campuses } from '../../public/shared/campuses.js';
const { coordinates, places } = campuses.HYD;
test('default Busy, voluntary trip, route invitation, acceptance, private updates and ending a trip', async (t) => {
  const url = await start(t);
  const a = student(url),
    b = student(url);
  await a('demo', { id: 1 });
  await b('demo', { id: 2 });
  assert.equal((await a('state')).availability.mode, 'busy');
  await b('request', post);
  assert.equal((await a('state')).alerts.length, 0);
  const trip = {
    mode: 'trip',
    origin: 'Connaught Place',
    destination: 'Gandhi Bhavan',
    duration: 20,
    preferences: ['Errands'],
  };
  await a('availability', { ...trip, destination: trip.origin }, 400);
  await a('availability', { ...trip, preferences: [] }, 400);
  await a('availability', { ...trip, duration: 60 }, 400);
  await a('availability', trip);
  const routes = (await b('state')).trips;
  assert.equal(routes[0].origin, 'Connaught Place');
  assert.ok(!Object.hasOwn(routes[0], 'email'));
  const { id } = await b('request', { ...post, meet: 'Gandhi Bhavan' });
  assert.equal((await a('state')).alerts[0].request, id);
  await a('action', { id, action: 'accept' });
  assert.equal((await b('state')).trips.length, 0);
  assert.equal((await a('state')).availability.mode, 'busy');
  await b('action', { id, action: 'message', text: 'Great!' });
  assert.equal((await a('state')).alerts.length, 2);
  await finish(b, a, id);
  await a('availability', trip);
  await a('availability', { mode: 'busy' });
  assert.equal((await b('state')).trips.length, 0);
});

test('landmark, availability and trip timers expire independently', async (t) => {
  const clock = {};
  const a = student(await start(t, false, clock));
  await a('demo', { id: 1 });
  await a('availability', { mode: 'timed', place: 'Library', duration: 20 });
  assert.equal((await a('state')).areaActive, true);
  await clock.advance(20 * 60000);
  const state = await a('state');
  assert.equal(state.areaActive, false);
  assert.equal(state.availability.mode, 'timed');
  await clock.advance(10 * 60000);
  assert.equal((await a('state')).availability.mode, 'busy');
  await a('availability', {
    mode: 'trip',
    origin: 'Library',
    destination: 'Main Gate',
    duration: 10,
  });
  await clock.advance(10 * 60000);
  assert.equal((await a('state')).trips.length, 0);
  assert.equal((await a('state')).availability.mode, 'busy');
});

test('Hyderabad email check, one-use code, profile persistence and logout', async (t) => {
  const base = await start(t);
  const s = student(base);
  assert.equal((await s('state')).me, null);
  await s('request', post, 401);
  await s('code', { email: 'f20240001@dubai.bits-pilani.ac.in' }, 400);
  await s('code', { email: 'fake@hyderabad.bits-pilani.ac.in' }, 400);
  const { preview } = await s('code', { email });
  await s('verify', { email, code: '000000' }, 400);
  await s('verify', { email, code: preview });
  await s('verify', { email, code: preview }, 400);
  await s('request', post, 403);
  await s('profile', { name: 'Mira', place: 'Library' });
  await s('logout', {});
  assert.equal((await s('state')).me, null);
  await s('verify', { email, code: (await s('code', { email })).preview });
  assert.equal((await s('state')).me.name, 'Mira');
  await student(base, 'https://example.com')('demo', { id: 1 }, 403);
});

test('proximity, exclusive acceptance, private chat, release, completion and cancellation', async (t) => {
  const base = await start(t);
  const [a, b, c] = [1, 2, 3].map(() => student(base));
  await a('demo', { id: 1 });
  await b('demo', { id: 2 });
  await c('demo', { id: 3 });
  await a('availability', { mode: 'on' });
  await b('request', { ...post, meet: 'Test' }, 400);
  const { id } = await b('request', post);
  assert.equal((await a('state')).alerts[0].request, id);
  assert.equal((await c('state')).alerts.length, 0);
  assert.equal((await b('state')).alerts.length, 0);
  const accept = { id, action: 'accept' };
  await b('action', accept, 403);
  await a('action', accept);
  await c('action', accept, 409);
  assert.equal((await b('state')).alerts[0].request, id);
  await a('action', { id, action: 'message', text: 'Arriving in 5' });
  assert.equal((await b('state')).messages[0].text, 'Arriving in 5');
  assert.equal((await c('state')).messages.length, 0);
  await c('action', { id, action: 'message', text: 'Hi' }, 403);
  await a('action', { id, action: 'complete' }, 403);
  await a('action', { id, action: 'release' });
  await c('action', accept);
  assert.equal((await c('state')).messages.length, 0);
  await finish(b, c, id);
  assert.equal((await c('state')).requests.find((r) => r.id === id).state, 'completed');
  const other = await b('request', post);
  await b('action', { id: other.id, action: 'cancel' });
  await a('action', { id: other.id, action: 'accept' }, 409);
});

test('live configuration rejects preview accounts', async (t) => {
  const base = await start(t, true);
  const s = student(base, 'https://campus.example');
  assert.equal((await s('state')).demo, false);
  await s('demo', { id: 1 }, 401);
});

const gps = (user, place) => ({
  user,
  latitude: coordinates[place][0],
  longitude: coordinates[place][1],
  accuracy: 10,
});
test('GPS matches the pickup, ignores old landmark, catches arrivals once and stops', async (t) => {
  const clock = {};
  const url = await start(t, false, clock);
  const a = student(url),
    b = student(url),
    c = student(url);
  await a('demo', { id: 1 });
  await b('demo', { id: 2 });
  await c('demo', { id: 3 });
  await a('gps', gps(2, 'Library'), 409);
  await a('gps', { ...gps(1, 'Library'), accuracy: 105 }, 400);
  await a('gps', { ...gps(1, 'Library'), latitude: 99 }, 400);
  await a('gps', gps(1, 'Library'));
  await c('gps', gps(3, 'Connaught Place'));
  await a('availability', { mode: 'on' });
  await c('availability', { mode: 'on' });
  const { id } = await b('request', post);
  const near = await c('state');
  assert.equal(near.alerts[0].request, id);
  assert.ok(near.gps.places.includes('Supermarket'));
  assert.equal(near.me.checked, null);
  assert.ok(!JSON.stringify(near).includes('latitude'));
  assert.ok(!(await a('state')).alerts.some((x) => x.request === id));
  assert.equal((await b('state')).gps, null);
  for (let i = 0; i < 2; i++) await a('gps', { ...gps(1, 'Connaught Place'), automatic: true });
  assert.ok(!(await a('state')).alerts.some((x) => x.request === id));
  await clock.advance(45000);
  await new Promise((resolve) => setTimeout(resolve, 1100));
  assert.equal((await a('state')).alerts.filter((x) => x.request === id).length, 1);
  await a('gps', { user: 1, stop: true });
  await a('gps', { ...gps(1, 'Library'), automatic: true }, 409);
  assert.equal((await a('state')).areaActive, false);
  await c('logout', {});
  await c('demo', { id: 3 });
  assert.equal((await c('state')).gps, null);
});

test('landmark coverage and GPS radius', () => {
  for (const place of places) assert.ok(pickups(gps(1, place), 'HYD').includes(place));
  const cp = gps(1, 'Supermarket');
  assert.ok(pickups({ ...cp, latitude: cp.latitude + 0.00179 }, 'HYD').includes('Supermarket'));
  assert.ok(!pickups({ ...cp, latitude: cp.latitude + 0.00181 }, 'HYD').includes('Supermarket'));
  assert.ok(distance(coordinates.Library, coordinates.Supermarket) > 500);
});

test('expired fixes no longer alert or fall back to a previous manual check-in', async (t) => {
  const clock = {};
  const url = await start(t, false, clock);
  const a = student(url),
    b = student(url);
  await a('demo', { id: 1 });
  await b('demo', { id: 2 });
  await a('gps', gps(1, 'Connaught Place'));
  await a('availability', { mode: 'on' });
  await clock.advance(14 * 60000);
  assert.ok((await a('state')).gps);
  await clock.advance(2 * 60000);
  const { id } = await b('request', post);
  const after = await a('state');
  assert.equal(after.gps, null);
  assert.equal(after.areaActive, false);
  assert.ok(!after.alerts.some((alert) => alert.request === id));
});
