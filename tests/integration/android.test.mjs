import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { migrate } from '../../src/server/db/database.mjs';
import { androidPush, firebaseSender } from '../../src/server/notifications/android.mjs';
import { start, student, post } from '../support/client.mjs';

test('keyless FCM sender only runs on production and fails closed without identity', async () => {
  for (const env of [
    {},
    { VERCEL: '1', VERCEL_ENV: 'preview' },
    { VERCEL: '1', VERCEL_ENV: 'development' },
  ]) {
    assert.equal(firebaseSender(env), null);
  }
  let attempted = false;
  const send = firebaseSender(
    { VERCEL: '1', VERCEL_ENV: 'production' },
    async () => {
      attempted = true;
    },
    async () => {
      throw Error('Missing identity');
    },
  );
  await assert.rejects(send({ topic: 'test' }, true), /Missing identity/);
  assert.equal(attempted, false);
});

test('Android routing respects owner, expiry, rotation, TTL, invalid tokens and logout', async (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  migrate(db);
  db.prepare("INSERT INTO sessions VALUES('a',1,?),('b',2,?),('c',1,0)").run(
    Date.now() + 60000,
    Date.now() + 60000,
  );
  const sent = [];
  let status = 'sent';
  const push = androidPush(db, async (m) => {
    sent.push(m);
    return status;
  });
  const user = { id: 1 },
    registration = 't'.repeat(100);
  await assert.rejects(push.configure(user, { user: 2, registration }, 'a'), { status: 409 });
  await assert.rejects(push.configure(user, { user: 1, registration: 'invalid' }, 'a'), {
    status: 400,
  });
  await push.configure(user, { user: 1, registration }, 'a');
  await push.configure(user, { user: 1, registration: registration + 'r' }, 'a');
  await push.configure({ id: 2 }, { user: 2, registration }, 'b');
  db.prepare("INSERT INTO android_devices VALUES('c','expired')").run();
  const msg = { title: 'Nearby', body: 'Tap to open', request: 44 };
  await push.notify(1, msg, 0);
  await push.notify(1, msg, 23);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].token, registration + 'r');
  assert.equal(sent[0].android.ttl, '23s');
  assert.equal(sent[0].data.request, '44');
  assert.equal(sent[0].data.user, '1');
  status = 'failed';
  await push.notify(1, msg, 30);
  assert.ok(push.status('a').enabled);
  status = 'gone';
  await push.notify(1, msg, 30);
  assert.equal(push.status('a').enabled, false);
  db.exec("DELETE FROM sessions WHERE token='b'");
  assert.equal(push.status('b').enabled, false);
});
test('Android endpoint requires authentication and fails closed without FCM credentials', async (t) => {
  const api = student(await start(t));
  await api('android-push', { user: 1 }, 401);
  await api('demo', { id: 1 });
  await api('android-push', { user: 2, disable: true }, 409);
  await api('android-push', { user: 1, disable: true });
  const status = (await api('state')).androidPush;
  assert.equal(status.enabled, false);
  if (!status.configured) await api('android-push', { user: 1, test: true }, 503);
});
test('blocking a student prevents invitations, acceptance and chat until unblocked', async (t) => {
  const base = await start(t),
    a = student(base),
    b = student(base);
  await a('demo', { id: 1 });
  await b('demo', { id: 2 });
  await a('availability', { mode: 'on', place: post.pickup, duration: 15 });
  await a('block', { subject: 2 });
  const { id } = await b('request', post);
  assert.ok(!(await a('state')).alerts.some((r) => r.request === id));
  await a('action', { id, action: 'accept' }, 403);
  await a('block', { subject: 2, undo: true });
  await a('action', { id, action: 'accept' });
  await b('block', { subject: 1 });
  await a('action', { id, action: 'message', text: 'hello' }, 403);
});
