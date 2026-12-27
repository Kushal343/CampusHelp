import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { OAuth2Client } from 'google-auth-library';
import { email } from '../support/client.mjs';

test('Google redirect validates the form, challenge and student identity before creating a session', async (t) => {
  const origin = 'https://campus.example';
  const clientId = 'test.apps.googleusercontent.com';
  Object.assign(process.env, {
    APP_ORIGIN: origin,
    GOOGLE_CLIENT_ID: clientId,
    TEST_DB: 'memory',
    VERCEL: '',
  });
  const { createApp } = await import('../../src/server/app.mjs');
  const { createHttpServer } = await import('../../src/server/http.mjs');
  const server = createHttpServer(createApp());
  server.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api/';
  const challenge = await fetch(base + 'google-challenge', {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({ redirect: true }),
  });
  const { nonce } = await challenge.json();
  const cookie = challenge.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly; Secure; Path=\/; SameSite=None; Max-Age=600/);
  const cookies = cookie.split(';')[0] + '; g_csrf_token=csrf';
  const student = {
    sub: '12345',
    nonce,
    email,
    email_verified: true,
    hd: 'hyderabad.bits-pilani.ac.in',
  };
  const verify = t.mock.method(
    OAuth2Client.prototype,
    'verifyIdToken',
    async ({ idToken, audience }) => {
      if (audience !== clientId || idToken === 'invalid') throw Error();
      return {
        getPayload: () => ({
          ...student,
          ...(idToken === 'personal' ? { email: 'student@gmail.com' } : {}),
          ...(idToken === 'stale' ? { nonce: 'old' } : {}),
        }),
      };
    },
  );
  async function post(
    credential,
    expected,
    {
      cookie = cookies,
      csrf = 'csrf',
      from = 'https://accounts.google.com',
      path = 'google-redirect',
    } = {},
  ) {
    const result = await fetch(base + path, {
      method: 'POST',
      redirect: 'manual',
      headers: { origin: from, cookie },
      body: new URLSearchParams({ credential, g_csrf_token: csrf, client_id: clientId }),
    });
    assert.equal(result.status, path === 'google-redirect' ? 303 : 403);
    assert.equal(result.headers.get('location'), expected);
    if (expected !== '/') assert.equal(result.headers.get('set-cookie'), null);
    return result;
  }
  await post('test', null, { path: 'google' });
  await post('test', '/?signin=expired', { cookie: 'g_csrf_token=csrf' });
  await post('test', '/?signin=expired', { csrf: 'other' });
  await post('test', '/?signin=expired', { cookie: cookie.split(';')[0] });
  await post('test', '/?signin=failed', { from: 'https://example.org' });
  assert.equal(verify.mock.callCount(), 0);
  await post('personal', '/?signin=account');
  await post('stale', '/?signin=failed');
  await post('invalid', '/?signin=failed');
  const ok = await post('test', '/');
  const [session, clear] = ok.headers.getSetCookie();
  assert.match(session, /^campus=\w+; Path=\/; HttpOnly; SameSite=Lax; Max-Age=604800; Secure/);
  assert.match(clear, /^__Host-campusNonce=; .*Max-Age=0/);
  const state = await fetch(base + 'state', { headers: { cookie: session.split(';')[0] } });
  const { me } = await state.json();
  assert.equal(me.email, email);
  assert.equal(me.campusId, 'HYD');
});
