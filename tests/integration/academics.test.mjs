import test from 'node:test';
import assert from 'node:assert/strict';
import { start, student } from '../support/client.mjs';
import { compatibility } from '../../public/shared/academics.js';

const sample = {
  course: ' csf999 ',
  title: 'Compile together',
  body: 'Bring a laptop',
  availability: 'Evenings',
  mode: 'On campus',
};
async function campus(t) {
  const clock = {};
  const base = await start(t, false, clock);
  const users = await Promise.all(
    [1, 2, 3].map(async (id) => {
      const request = student(base);
      await request('demo', { id });
      const call = (action, fields = {}, status) =>
        request('academics', { action, ...fields }, status);
      call.state = () => request('state');
      return call;
    }),
  );
  return { users, base, clock };
}
test('incremental academic refresh returns changed cards and clears removed posts', async (t) => {
  const {
    users: [a, b],
  } = await campus(t);
  const since = (await b.state()).academicVersion;
  const { id } = await a('post', { kind: 'partner', ...sample });
  await b('join', { id, intro: 'Can join after class.' });
  const changed = await b('list', { since });
  assert.equal(changed.length, 1);
  assert.equal(changed[0].status, 'pending');
  assert.deepEqual(await b('list', { since: changed[0].revision }), []);
  await a('close', { id });
  assert.deepEqual(await b('list', { since }), [{ id, closed: 1 }]);
});
test('study partner recommendations respect the course, requests and messages are private', async (t) => {
  const {
    users: [a, b, c],
    base,
  } = await campus(t);
  await student(base)('academics', { action: 'list' }, 401);
  const { id } = await a('post', { kind: 'partner', ...sample });
  await a('post', { kind: 'partner', ...sample, course: 'CS F999' }, 409);
  const other = await b('post', { kind: 'partner', ...sample, course: 'cs  f999' });
  const list = await c('list');
  const p = list.find((x) => x.id === id),
    q = list.find((x) => x.id === other.id);
  assert.equal(p.course, 'CS F999');
  assert.equal(compatibility(p, q).length, 3);
  assert.equal(compatibility(p, { ...q, course: 'Other' }).length, 0);
  await b('join', { id, intro: 'My private intro' });
  await c('accept', { id, user: 2 }, 403);
  assert.equal((await c('details', { id })).applications, undefined);
  assert.equal((await a('details', { id })).applications[0].intro, 'My private intro');
  await b('message', { id, body: 'Too early' }, 403);
  await a('accept', { id, user: 2 });
  await b('message', { id, body: 'Quiet zone' });
  assert.equal((await a('details', { id })).messages[0].body, 'Quiet zone');
  assert.equal((await c('details', { id })).messages, undefined);
  assert.equal((await c('details', { id })).members, undefined);
  assert.equal(JSON.stringify(await c('list')).includes('Quiet zone'), false);
  await b('leave', { id });
  await a('details', { id }, 404);
});
test('study partners and project teammates require approval, last seat resolves competing applications', async (t) => {
  const {
    users: [a, b, c],
  } = await campus(t);
  for (const kind of ['project', 'partner']) {
    const { id } = await a('post', {
      kind,
      ...sample,
      skills: 'React',
      teamType: 'Hackathon',
      capacity: 2,
    });
    await b('join', { id, intro: 'Senior' });
    await c('join', { id, intro: 'Classmate' });
    await a('accept', { id, user: 3 });
    await a('accept', { id, user: 2 }, 409);
    assert.equal((await b('details', { id })).post.status, 'declined');
    assert.equal((await c('details', { id })).members.length, 2);
    assert.equal((await c.state()).alerts[0].academicId, id);
    await b('close', { id }, 403);
    await a('close', { id });
    await c('message', { id, body: 'Late' }, 404);
  }
});

test('only partners and project teammates are available in Academics', async (t) => {
  const {
    users: [a],
    base,
  } = await campus(t);
  const posts = await a('list');
  assert.deepEqual(posts.map((p) => p.kind).sort(), ['partner', 'project']);
  for (const kind of ['notes', 'review', 'tutor', 'session', 'doubt'])
    await a('post', { ...sample, kind }, 400);
  for (const action of ['answer', 'solve', 'reopen', 'editReview'])
    await a(action, { id: posts[0].id }, 400);
  assert.equal((await fetch(base + '/api/academic-file/1')).status, 405);
});
