import { test } from 'node:test';
import assert from 'node:assert/strict';
import { googleStudent } from '../../src/server/campuses/google.mjs';
import Database from 'libsql';
import { connect } from '../../src/server/db/database.mjs';
const email = 'f20240001@goa.bits-pilani.ac.in';
const claims = {
  email,
  hd: 'goa.bits-pilani.ac.in',
  email_verified: true,
  sub: '1234',
  nonce: 'challenge',
};
function signIn(values) {
  return googleStudent('credential', 'challenge', 'app', {
    verifyIdToken: async ({ audience, idToken }) => {
      assert.equal(audience, 'app');
      assert.equal(idToken, 'credential');
      return { getPayload: () => ({ ...claims, ...values }) };
    },
  });
}
test('Google verification binds the challenge and Workspace membership to the campus email', async () => {
  assert.deepEqual(await signIn(), { email, campusId: 'GOA', subject: '1234' });
  assert.equal((await signIn({ hd: 'bits-pilani.ac.in' })).campusId, 'GOA');
  for (const invalid of [
    { hd: 'example.org' },
    { hd: 'pilani.bits-pilani.ac.in' },
    { hd: undefined },
    { nonce: 'another' },
    { sub: null },
    { email_verified: false },
    { email: 'f20240001@gmail.com' },
    { email: 'staff@goa.bits-pilani.ac.in' },
  ])
    await assert.rejects(signIn(invalid));
  await assert.rejects(googleStudent('invalid', undefined, 'app'));
  await assert.rejects(
    googleStudent('invalid', 'challenge', 'app', {
      verifyIdToken: async () => {
        throw Error();
      },
    }),
  );
});
test('libSQL migration ledger and account identities survive a second connection setup', (t) => {
  const db = new Database(':memory:');
  t.after(() => db.close());
  const { run, get } = connect(db, true);
  run('INSERT INTO users(email,campusId,googleSubject) VALUES(?,?,?)', email, 'GOA', '1234');
  assert.throws(() =>
    run('INSERT INTO users(email,campusId,googleSubject) VALUES(?,?,?)', 'other', 'PIL', '1234'),
  );
  connect(db, true);
  assert.equal(get('SELECT count(*) n FROM schema_migrations').n, 11);
  assert.deepEqual(get('SELECT email,campusId FROM users WHERE googleSubject=?', '1234'), {
    email,
    campusId: 'GOA',
  });
});
