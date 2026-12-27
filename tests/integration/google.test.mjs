import assert from 'node:assert/strict';
import test from 'node:test';
import { start, student, email } from '../support/client.mjs';

test('Google mode requires a first-party challenge and closes OTP and demo access', async (t) => {
  const url = await start(t, 'google');
  const origin = 'https://campus.example';
  const api = student(url, origin);
  assert.deepEqual(await api('state'), {
    demo: false,
    me: null,
    googleClientId: 'test.apps.googleusercontent.com',
  });
  await api('demo', { id: 1 }, 401);
  await api('code', { email }, 401);
  await api('verify', { email, code: '000000' }, 401);
  await api('google', { credential: 'test' }, 401);
  await student(url)('google-challenge', {}, 403);
  const response = await fetch(url + '/api/google-challenge', {
    method: 'POST',
    body: '{}',
    headers: { 'Content-Type': 'application/json', origin },
  });
  const { nonce } = await response.json();
  assert.match(nonce, /^[a-f0-9]{64}$/);
  const cookie = response.headers.get('set-cookie');
  assert.ok(cookie.startsWith('__Host-campusNonce=' + nonce + ';'));
  for (const setting of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/', 'Max-Age=600'])
    assert.ok(cookie.includes(setting));
  assert.notEqual((await api('google-challenge', {})).nonce, nonce);
});
