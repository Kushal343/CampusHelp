import test from 'node:test';
import assert from 'node:assert/strict';
import { start, student } from '../support/client.mjs';
async function setup(t) {
  const clock = {};
  const base = await start(t, false, clock);
  const [a, b, c] = await Promise.all(
    [1, 2, 3].map(async (id) => {
      const request = student(base);
      await request('demo', { id });
      const call = (action, fields = {}, status) => request('life', { action, ...fields }, status);
      call.hostel = (hostel) => request('profile', { name: 'Student ' + id, hostel });
      call.state = () => request('state');
      return call;
    }),
  );
  return { a, b, c, clock, base };
}
const game = {
  kind: 'match',
  title: 'Quick rally',
  sport: 'Tennis',
  level: 'Beginner',
  place: 'Tennis Courts',
  starts: '2026-01-01T12:30',
  capacity: 4,
  reserved: 3,
};
const poll = {
  kind: 'poll',
  scope: 'campus',
  title: 'Where to meet?',
  choices: ['Library', 'Mess'],
  deadline: '2026-01-01T13:00',
};

test('sports partner approval, private introductions, chat and targeted alerts', async (t) => {
  const { a, b, c, base } = await setup(t);
  await student(base)('life', { action: 'list' }, 401);
  const { id } = await a('post', { ...game, kind: 'partner', availability: 'Weekends' });
  await b('join', { id, intro: 'Saturday novice' });
  assert.equal((await a('details', { id })).requests[0].intro, 'Saturday novice');
  assert.equal((await c('details', { id })).requests, undefined);
  assert.equal((await a.state()).alerts[0].lifeId, id);
  await b('message', { id, body: 'early' }, 403);
  await c('accept', { id, user: 2 }, 403);
  await c('join', { id, intro: 'Also free' });
  await a('accept', { id, user: 2 });
  assert.equal((await c('details', { id })).status, 'declined');
  await b('message', { id, body: 'Private rally' });
  assert.equal((await a('details', { id })).messages[0].body, 'Private rally');
  assert.equal((await c('details', { id })).messages, undefined);
  assert.equal((await c('details', { id })).players, undefined);
  await b('leave', { id });
  await c('join', { id, intro: 'Too late' }, 409);
});
test('pre-filled match has exactly one spot and never overbooks, leave and cancel update players', async (t) => {
  const { a, b, c, base } = await setup(t);
  const { id } = await a('post', game);
  await a('join', { id }, 409);
  const players = await Promise.all(
    [2, 3].map(async (user) => {
      const login = await fetch(base + '/api/demo', {
        method: 'POST',
        headers: { origin: base, 'content-type': 'application/json' },
        body: JSON.stringify({ id: user }),
      });
      const cookie = login.headers.get('set-cookie').split(';')[0];
      const res = await fetch(base + '/api/life', {
        method: 'POST',
        headers: { origin: base, cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'join', id }),
      });
      return { user, status: res.status };
    }),
  );
  assert.deepEqual(players.map((x) => x.status).sort(), [200, 409]);
  const [winner, other] = players[0].status === 200 ? [b, c] : [c, b];
  const details = await a('details', { id });
  assert.equal(details.joined + details.reserved, 4);
  assert.equal(details.players.length, 1);
  await winner('leave', { id });
  await other('join', { id });
  await other('close', { id }, 403);
  await a('close', { id });
  assert.equal((await other.state()).alerts[0].lifeId, id);
  await winner('join', { id }, 409);
});
test('match validates counts, dates, sports and places and enforces start time in IST', async (t) => {
  const { a, b, clock } = await setup(t);
  for (const values of [
    { capacity: 1 },
    { reserved: 0 },
    { reserved: 4 },
    { place: 'Room' },
    { starts: '2026-01-01T11:55' },
    { sport: 'Unknown' },
  ])
    await a('post', { ...game, ...values }, 400);
  const { id } = await a('post', game);
  await clock.advance(1800000);
  await b('join', { id }, 409);
});
test('hostel audience is set by profile, including direct links, updates and votes', async (t) => {
  const { a, b, c } = await setup(t);
  await a('post', { ...poll, scope: 'hostel', hostel: 'East' }, 400);
  await a.hostel('East Bhavan');
  await b.hostel(' east ');
  await c.hostel('West');
  const since = (await c.state()).lifeVersion;
  const { id } = await a('post', { ...poll, scope: 'hostel', hostel: 'West' });
  assert.equal((await b('details', { id })).hostel, 'EAST');
  assert.equal(
    (await c('list')).some((p) => p.id === id),
    false,
  );
  assert.deepEqual(await c('list', { since }), []);
  assert.equal((await c.state()).lifeVersion, since);
  await c('details', { id }, 404);
  await c('vote', { id, choice: 0 }, 404);
  await b('vote', { id, choice: 1 });
  await b.hostel('West');
  await b('details', { id }, 404);
  await b.hostel('East');
  await b('vote', { id, choice: 0 }, 409);
});
test('campus poll validates choices, shows totals without voter identities and ends on schedule or early', async (t) => {
  const { a, b, c, clock } = await setup(t);
  for (const choices of [['a'], ['same', ' SAME '], ['a', ''], ['1', '2', '3', '4', '5', '6', '7']])
    await a('post', { ...poll, choices }, 400);
  const { id } = await a('post', poll);
  await b('vote', { id, choice: 2 }, 400);
  await b('vote', { id, choice: 0 });
  await b('vote', { id, choice: 1 }, 409);
  const results = await c('details', { id });
  assert.deepEqual(results.choices, [
    { label: 'Library', count: 1 },
    { label: 'Mess', count: 0 },
  ]);
  assert.equal(results.myVote, null);
  assert.equal(results.players, undefined);
  assert.equal((await b('details', { id })).myVote, 0);
  await c('close', { id }, 403);
  await a('close', { id });
  await c('vote', { id, choice: 1 }, 409);
  const other = await a('post', poll);
  await clock.advance(3600000);
  await c('vote', { id: other.id, choice: 0 }, 409);
});
