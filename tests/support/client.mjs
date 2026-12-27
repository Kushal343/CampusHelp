import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
async function start(t, live = false, clock = {}) {
  const child = spawn(
    process.execPath,
    clock ? ['tests/support/adjust-clock.mjs'] : ['server.mjs'],
    {
      stdio: clock ? ['ignore', 'pipe', 'inherit', 'ipc'] : undefined,
      env: {
        ...process.env,
        PORT: '0',
        GOOGLE_CLIENT_ID: live === 'google' ? 'test.apps.googleusercontent.com' : '',
        VERCEL: '',
        TURSO_DATABASE_URL: '',
        TURSO_AUTH_TOKEN: '',
        TEST_DB: 'memory',
        NODE_ENV: live ? 'production' : 'test',
        APP_ORIGIN: live ? 'https://campus.example' : '',
        RESEND_API_KEY: live ? 'stub' : '',
        MAIL_FROM: live ? 'stub' : '',
      },
    },
  );
  t.after(() => child.kill());
  if (clock)
    clock.advance = async (ms) => {
      child.send(ms);
      await once(child, 'message');
    };
  const [line] = await once(child.stdout, 'data');
  return line.toString().match(/http:\S+/)[0];
}
function student(base, origin = base) {
  let cookie = '';
  return async function request(endpoint, body, status = 200) {
    const res = await fetch(base + '/api/' + endpoint, {
      headers: { origin, cookie, 'content-type': 'application/json' },
      ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
    });
    const data = await res.json();
    assert.equal(res.status, status, JSON.stringify(data.error));
    if (res.headers.has('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0];
    return data;
  };
}
const email = 'f20240001@hyderabad.bits-pilani.ac.in';
const post = {
  category: 'Errands',
  title: 'Tennis ball',
  details: 'One please!',
  pickup: 'Supermarket',
  meet: 'Tennis Courts',
  duration: 30,
};

export { start, student, email, post };

export async function finish(owner, helper, id) {
  await helper('action', { id, action: 'pickup' });
  await helper('action', { id, action: 'travel' });
  const { handoffCode: code } = (await owner('state')).requests.find((r) => r.id === id);
  await helper('action', { id, action: 'verify', code });
}
