import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { migrate } from '../../src/server/db/database.mjs';

test('upgrade preserves existing accounts, active requests, chat and queued invitations', (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(
    readFileSync(
      new URL('../../src/server/db/migrations/001-initial.sql', import.meta.url),
      'utf8',
    ),
  );
  db.exec(`
    PRAGMA user_version=1;
    INSERT INTO users(id,name) VALUES(1,'Owner'),(2,'Student');
    INSERT INTO requests(id,owner,helper,state,title) VALUES(1,1,2,'accepted','Existing help');
    INSERT INTO requests(id,owner,title,created) VALUES(2,1,'Existing open request',1000);
    INSERT INTO messages(request,user,text) VALUES(1,2,'Hello');
    INSERT INTO sessions(token,user,expires) VALUES('test',1,50000);
  `);
  migrate(db);
  migrate(db);
  assert.equal(db.prepare('PRAGMA user_version').get().user_version, 11);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM users').get().n, 2);
  assert.equal(db.prepare('SELECT user FROM sessions').get().user, 1);
  const row = db.prepare('SELECT * FROM requests WHERE id=1').get();
  assert.equal(row.helper, 2);
  assert.equal(db.prepare('SELECT campusId FROM campus_requests WHERE id=1').get().campusId, 'HYD');
  assert.equal(row.state, 'accepted');
  assert.equal(row.spendLimit, 0);
  assert.equal(db.prepare('SELECT request FROM waves').get().request, 2);
  assert.equal(db.prepare('SELECT text FROM messages').get().text, 'Hello');
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
});

test('phase three upgrades only open, unpaid loans and preserves in-flight codes', (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  for (const file of ['001-initial.sql', '002-handoffs.sql'])
    db.exec(
      readFileSync(new URL('../../src/server/db/migrations/' + file, import.meta.url), 'utf8'),
    );
  db.exec(`PRAGMA user_version=2;
    INSERT INTO users(id,name) VALUES(1,'Owner'),(2,'Lender');
    INSERT INTO requests(id,owner,helper,state,category,spendLimit,created) VALUES
    (1,1,2,'accepted','Borrow',0,1),(2,1,NULL,'open','Borrow',0,2),(3,1,NULL,'open','Borrow',10,3);
    INSERT INTO handoffs(request,code,expires) VALUES(1,'9876',3000);
  `);
  migrate(db);
  assert.deepEqual(
    db
      .prepare('SELECT loanMinutes FROM requests ORDER BY id')
      .all()
      .map((r) => r.loanMinutes),
    [null, 30, null],
  );
  assert.equal(db.prepare('SELECT code FROM handoffs WHERE request=1').get().code, '9876');
});
test('academic connections exclude retired categories while preserving earlier posts', (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  migrate(db);
  db.exec("INSERT INTO users(id,name,campusId) VALUES(1,'Student','HYD')");
  const insert = db.prepare(
    "INSERT INTO academic_posts(author,kind,course,title,body,created,revision) VALUES(1,?,'CS F111','Title','Body',1,?)",
  );
  const kinds = ['partner', 'project', 'notes', 'review', 'tutor', 'session', 'doubt'];
  kinds.forEach((kind, index) => insert.run(kind, index + 1));
  assert.equal(db.prepare('SELECT count(*) n FROM academic_posts').get().n, 7);
  assert.deepEqual(
    db
      .prepare('SELECT kind FROM academic_connections ORDER BY kind')
      .all()
      .map((p) => p.kind),
    ['partner', 'project'],
  );
});

test('database rejects unknown campuses, changes to membership, foreign handoffs and foreign inbox writes', (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  migrate(db);
  assert.throws(() => db.exec("INSERT INTO users(name) VALUES('Unassigned')"), /Campus required/);
  assert.throws(() => db.exec("INSERT INTO users(campusId) VALUES('OTHER')"), /FOREIGN KEY/);
  db.exec(
    "INSERT INTO users(id,campusId) VALUES(1,'GOA'),(2,'PIL'); INSERT INTO requests(id,owner,created) VALUES(10,1,1)",
  );
  assert.throws(() => db.exec("UPDATE users SET campusId='HYD' WHERE id=1"), /fixed/);
  assert.throws(() => db.exec('INSERT INTO requests(owner,helper) VALUES(1,2)'), /helper campus/);
  assert.throws(() => db.exec('UPDATE requests SET helper=2 WHERE id=10'), /helper campus/);
  assert.throws(() => db.exec('INSERT INTO alerts(user,request) VALUES(2,10)'), /alert campus/);
  db.exec('INSERT INTO alerts(user,request) VALUES(1,10)');
});
