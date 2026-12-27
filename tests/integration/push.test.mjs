import test from 'node:test';
import assert from 'node:assert/strict';
import { start, student } from '../support/client.mjs';
import { migrate } from '../../src/server/db/database.mjs';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';
import webpush from 'web-push';
import { createPush, validSubscription } from '../../src/server/notifications/push.mjs';
const subscription = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/example',
  keys: {
    p256dh: webpush.generateVAPIDKeys().publicKey,
    auth: randomBytes(16).toString('base64url'),
  },
};
test('push subscriptions belong to a signed-in session and are removed on logout', async (t) => {
  const url = await start(t);
  const a = student(url);
  await a('push', { user: 1, subscription }, 401);
  await a('demo', { id: 1 });
  await a(
    'push',
    { user: 1, subscription: { ...subscription, endpoint: 'https://localhost/' } },
    400,
  );
  await a('push', { user: 1, subscription });
  const before = await a('state');
  assert.ok(before.pushEnabled && !JSON.stringify(before).includes(subscription.endpoint));
  await a('push', { user: 1, disable: true });
  assert.equal((await a('state')).pushEnabled, false);
  await a('push', { user: 1, subscription });
  await a('logout', {});
  await a('demo', { id: 1 });
  assert.equal((await a('state')).pushEnabled, false);
  assert.equal(before.pushKey, (await a('state')).pushKey);
});

test('push targets only active sessions, encrypts a notification and drops gone endpoints', async (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  migrate(db);
  db.prepare('INSERT INTO sessions(user,token,expires) VALUES(1,?,?),(2,?,?)').run(
    'a',
    Date.now() + 60000,
    'b',
    Date.now() - 1,
  );
  const sent = [];
  const push = createPush(db, 'mailto:preview@example.invalid', async (s, payload, options) => {
    const req = webpush.generateRequestDetails(s, payload, options);
    assert.equal(req.headers.TTL, 30);
    assert.ok(req.body.length > 0);
    sent.push(JSON.parse(payload));
    throw Object.assign(Error('gone'), { statusCode: 410 });
  });
  assert.ok(validSubscription(subscription));
  push.subscribe('a', subscription);
  push.subscribe('b', { ...subscription, endpoint: subscription.endpoint + '2' });
  await push.notify(2, { request: 1 }, 30);
  await push.notify(1, { request: 2 }, 30);
  assert.deepEqual(sent, [{ request: 2 }]);
  assert.equal(push.enabled('a'), false);
});
