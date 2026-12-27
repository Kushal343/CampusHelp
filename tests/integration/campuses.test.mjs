import test from 'node:test';
import assert from 'node:assert/strict';
import { start, student, post, finish } from '../support/client.mjs';
import { campuses } from '../../public/shared/campuses.js';
import { pickups } from '../../src/server/matching/proximity.mjs';

async function signIn(url, campusId, number = 1) {
  const api = student(url);
  const email = 'f2024000' + number + '@' + campuses[campusId].domain;
  const { preview } = await api('code', { email: email.toUpperCase(), campusId: 'HYD' });
  await api('verify', { email, code: preview, campusId: 'PIL' });
  await api('profile', {
    name: 'Student ' + number,
    place: 'Library',
    hostel: 'A Block',
    campusId: 'HYD',
  });
  const { me } = await api('state');
  assert.equal(me.campusId, campusId);
  return { api, me };
}
const delivery = { ...post, pickup: 'Library', meet: 'Main Gate', campusId: 'PIL' };
const trip = {
  mode: 'trip',
  origin: 'Library',
  destination: 'Main Gate',
  duration: 15,
  preferences: ['Errands'],
};

test('only exact campus mailboxes can verify and membership controls all location sources', async (t) => {
  const url = await start(t);
  const client = student(url);
  for (const domain of [
    'bits-pilani.ac.in',
    'dubai.bits-pilani.ac.in',
    'goa.bits-pilani.ac.in.example.org',
    'fake@pilani.bits-pilani.ac.in',
  ]) {
    await client('code', { email: 'f20240001@' + domain }, 400);
  }
  for (const campus of Object.values(campuses)) {
    const { api, me } = await signIn(url, campus.id);
    for (const [place, [latitude, longitude]] of Object.entries(campus.coordinates)) {
      assert.ok(pickups({ latitude, longitude, accuracy: 15 }, campus.id).includes(place));
    }
    for (const other of Object.values(campuses)) {
      const [latitude, longitude] = other.coordinates.Library;
      await api('gps', { user: me.id, latitude, longitude, accuracy: 10, campusId: other.id });
      const { gps } = await api('state');
      if (other === campus) assert.ok(gps.places.includes('Library'));
      else {
        assert.deepEqual(gps.places, []);
        const place = other.places.find((p) => !campus.places.includes(p));
        await api('profile', { name: 'Test', place, campusId: other.id }, 400);
        await api('request', { ...delivery, pickup: place }, 400);
        await api('availability', { ...trip, origin: place }, 400);
        await api(
          'schedules',
          {
            ...trip,
            action: 'create',
            origin: place,
            capacity: 2,
            weekdays: [4],
            departure: '12:05',
          },
          400,
        );
      }
    }
  }
});

test('same landmark and route names never mix trips, invitation waves, pools, messages, reports or rankings', async (t) => {
  const url = await start(t);
  const { api: owner, me } = await signIn(url, 'GOA');
  const { api: helper, me: peer } = await signIn(url, 'GOA', 2);
  const { api: pilani } = await signIn(url, 'PIL');
  const { api: hyd } = await signIn(url, 'HYD');
  await helper('availability', trip);
  await pilani('availability', trip);
  await hyd('availability', { mode: 'on', place: 'Library', duration: 15 });
  const { id } = await owner('request', delivery);
  const local = await helper('state');
  assert.deepEqual(
    local.trips.map((x) => x.user),
    [peer.id],
  );
  assert.equal(local.alerts[0].request, id);
  for (const outside of [pilani, hyd]) {
    const state = await outside('state');
    assert.ok(!state.requests.some((r) => r.id === id));
    assert.ok(!state.trips.some((r) => r.user === peer.id));
    assert.ok(!state.alerts.some((r) => r.request === id));
    await outside('action', { action: 'accept', id, campusId: 'GOA' }, 404);
    await outside('helper-profile', { request: id }, 404);
    await outside('report', { id, subject: me.id, reason: 'Spam', details: 'Example' }, 404);
  }
  const other = await pilani('request', delivery);
  await helper('pool', { ids: [id, other.id] }, 409);
  await helper('action', { id, action: 'accept' });
  await owner('action', { id, action: 'message', text: 'Private chat' });
  assert.equal((await helper('state')).messages.length, 1);
  await pilani('action', { id, action: 'message', text: 'Hello' }, 404);
  assert.deepEqual((await pilani('state')).messages, []);
  await finish(owner, helper, id);
  await helper('leaderboard-membership', { listed: true });
  assert.equal((await owner('leaderboard', { period: 'all' })).rows[0].user, peer.id);
  assert.deepEqual((await pilani('leaderboard', { period: 'all' })).rows, []);
  await pilani('helper-profile', { user: peer.id }, 404);
});

test('group, item, marketplace, wishlist, board revisions and hostel audiences follow the verified campus', async (t) => {
  const url = await start(t);
  const { api: host } = await signIn(url, 'PIL');
  const { api: peer } = await signIn(url, 'PIL', 2);
  const { api: other } = await signIn(url, 'GOA');
  for (const api of [peer, other]) await api('market', { action: 'wish', keywords: 'camera' });
  const { id: listing } = await host('market', {
    action: 'post',
    title: 'Travel camera',
    category: 'Cameras',
    condition: 'Good',
    place: 'Library',
    description: 'With lens',
    kind: 'sale',
    price: 5400,
  });
  const { id: group } = await host('groups', {
    action: 'create',
    kind: 'cab',
    title: 'Station',
    inbound: false,
    landmark: 'Main Gate',
    deadline: Date.parse('2026-01-01T13:00:00+05:30'),
    capacity: 3,
    cost: 250,
  });
  const { id: item } = await host('items', {
    action: 'post',
    title: 'Bag',
    details: 'Blue',
    category: 'Lost',
    itemDate: '2026-01-01',
    pickup: 'Library',
  });
  const local = await peer('state');
  assert.equal(local.alerts[0].listingId, listing);
  assert.equal(local.plans[0].id, group);
  assert.equal(local.requests[0].id, item);
  await other('items', { action: 'reply', id: item, body: 'Found' }, 404);
  await other('groups', { action: 'details', id: group }, 404);
  await other('groups', { action: 'join', id: group }, 409);
  await other('market', { action: 'details', id: listing }, 404);
  await other('market', { action: 'offer', id: listing, amount: 1000 }, 404);
  assert.match((await other('market-photo/' + listing, undefined, 404)).error, /Listing/);
  const { id: study } = await host('academics', {
    action: 'post',
    kind: 'partner',
    course: 'CS F111',
    title: 'Study',
    body: 'Exam',
    availability: 'Evenings',
    mode: 'On campus',
  });
  const { id: poll } = await host('life', {
    action: 'post',
    kind: 'poll',
    scope: 'hostel',
    title: 'Food?',
    choices: ['Yes', 'No'],
    deadline: '2026-01-01T13:00',
  });
  const { id: game } = await host('life', {
    action: 'post',
    kind: 'match',
    title: 'Rally',
    sport: 'Tennis',
    level: 'Beginner',
    place: 'Tennis Courts',
    starts: '2026-01-01T13:00',
    capacity: 4,
    reserved: 3,
  });
  assert.equal((await peer('life', { action: 'list' })).length, 2);
  await peer('life', { action: 'vote', id: poll, choice: 0 });
  await other('life', { action: 'vote', id: poll, choice: 1 }, 404);
  await other('life', { action: 'join', id: game }, 404);
  await other('academics', { action: 'join', id: study, intro: 'Hello' }, 404);
  for (const [board, id] of [
    ['life', poll],
    ['academics', study],
  ]) {
    const detail = await peer(board, { action: 'details', id });
    assert.equal((detail.post ?? detail).id, id);
    await other(board, { action: 'details', id }, 404);
    assert.deepEqual(await other(board, { action: 'list' }), []);
  }
  await host('academics', { action: 'close', id: study });
  assert.deepEqual(await other('academics', { action: 'list', since: 1 }), []);
  const state = await other('state');
  for (const key of ['plans', 'listings', 'alerts', 'requests', 'replies'])
    assert.deepEqual(state[key], []);
  assert.equal(state.academicVersion, 0);
  assert.equal(state.lifeVersion, 0);
});
