import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createMatching, quiet } from '../../src/server/matching/scheduler.mjs';

import { migrate } from '../../src/server/db/database.mjs';
const noon = Date.parse('2026-01-01T12:00:00+05:30');
const minute = 60000;
function setup(t, count = 1) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  migrate(db);
  const sent = [];
  const deliver = (user, row, until) => sent.push({ user, id: row.id, until });
  const queue = createMatching(db, deliver);
  const run = (sql, ...params) => db.prepare(sql).run(...params);
  run("INSERT INTO users(id,campusId) VALUES(999,'HYD')");
  for (let user = 1; user <= count; user++) {
    run(
      "INSERT INTO users(id,place,checked,campusId) VALUES(?,'Connaught Place',?,'HYD')",
      user,
      noon,
    );
    run(
      `INSERT INTO availability(user,mode,until,preferences,origin,destination,updated,capacity) VALUES(?,'on',NULL,'["Errands","Borrow"]',NULL,NULL,?,3)`,
      user,
      noon,
    );
  }
  function post(when = noon) {
    return run(
      `INSERT INTO requests(owner,category,title,pickup,meet,created,expires)
      VALUES (999,'Errands','Tennis ball','Connaught Place','Gandhi Bhavan',?,?)`,
      when,
      when + 60 * minute,
    ).lastInsertRowid;
  }
  return { db, run, sent, post, queue, deliver };
}

test('lost and found posts never schedule nearby invitations', (t) => {
  const { db, run, queue, sent } = setup(t, 10);
  for (const kind of ['Lost', 'Found'])
    run(
      "INSERT INTO requests(owner,category,title,pickup,meet,created,expires,itemDate) VALUES (999,?,'Water bottle','Library','Library',?,?,'2026-01-01')",
      kind,
      noon,
      noon + 60000,
    );
  assert.equal(db.prepare('SELECT COUNT(*) n FROM waves').get().n, 0);
  queue.tick(noon);
  assert.equal(sent.length, 0);
});

test('3 + 3 + 5 distinct helpers, with durable scheduling and a hard cutoff', (t) => {
  const { queue, post, db, sent, deliver } = setup(t, 18);
  post();
  queue.tick(noon);
  assert.equal(sent.length, 3);
  queue.tick(noon + 44999);
  assert.equal(sent.length, 3);
  const restored = createMatching(db, deliver);
  restored.tick(noon + 45000);
  assert.equal(sent.length, 6);
  restored.tick(noon + 89999);
  assert.equal(sent.length, 6);
  restored.tick(noon + 90000);
  assert.equal(sent.length, 11);
  restored.tick(noon + 180000);
  assert.equal(new Set(sent.map((s) => s.user)).size, 11);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM alerts').get().n, 11);
  post(noon);
  restored.tick(noon + 180000);
  assert.equal(sent.length, 11);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM waves').get().n, 0);
});

test('accept, cancellation and expiry prevent pending waves and release never restarts a campaign', (t) => {
  const { queue, post, run, sent, db } = setup(t, 30);
  const id = post();
  queue.tick(noon);
  run("UPDATE requests SET state='accepted',helper=4");
  queue.tick(noon + 45000);
  assert.equal(sent.length, 3);
  const row = db.prepare('SELECT * FROM requests WHERE id=?').get(id);
  run("UPDATE requests SET state='open',helper=NULL");
  queue.resume(row, 4, noon + 60000);
  queue.tick(noon + 90000);
  assert.equal(sent.length, 8);
  assert.ok(!sent.some((s) => s.user === 4));
  for (const state of ['cancelled', 'expired']) {
    const other = post(noon + 100000);
    queue.tick(noon + 100000);
    run('UPDATE requests SET state=? WHERE id=?', state, other);
  }
  queue.tick(noon + 150000);
  assert.equal(sent.length, 14);
});

test('rank matching trips first and exclude Busy, stale, wrong category, wrong destination or far away', (t) => {
  const { queue, post, run, sent } = setup(t, 9);
  run("UPDATE availability SET mode='busy' WHERE user=1");
  run('UPDATE users SET checked=? WHERE id=2', noon - 16 * minute);
  run(`UPDATE availability SET preferences='["Food"]' WHERE user=3`);
  run("UPDATE users SET place='Library' WHERE id=4");
  run(
    "UPDATE availability SET mode='timed',until=?,origin='Connaught Place',destination='Library' WHERE user IN (5,9)",
    noon + 20 * minute,
  );
  run("UPDATE availability SET destination='Gandhi Bhavan' WHERE user=9");
  run('UPDATE users SET checked=? WHERE id=6', noon - 13 * minute);
  run(`UPDATE availability SET preferences='["Errands"]' WHERE user=8`);
  post();
  queue.tick(noon);
  assert.deepEqual(
    sent.map((s) => s.user),
    [9, 8, 7],
  );
  queue.tick(noon + 45000);
  assert.deepEqual(
    sent.map((s) => s.user),
    [9, 8, 7, 6],
  );
});

test('limits apply to overlapping requests and repeated check-ins across rolling windows', (t) => {
  const { queue, post, run, sent } = setup(t);
  for (const [minutes, total] of [
    [0, 1],
    [0, 1],
    [19, 1],
    [20, 2],
    [41, 2],
    [60, 3],
    [80, 4],
    [120, 5],
    [140, 6],
    [210, 6],
    [1440, 7],
  ]) {
    const now = noon + minutes * minute;
    run('UPDATE users SET checked=?', now);
    post(now);
    queue.tick(now);
    assert.equal(sent.length, total, 'minute ' + minutes);
  }
});

test('quiet hours follow IST and do not replay old requests at 7 am', (t) => {
  const ist = (s) => Date.parse('2026-01-01T' + s + ':00+05:30');
  assert.equal(quiet(ist('22:59')), false);
  assert.equal(quiet(ist('23:00')), true);
  assert.equal(quiet(ist('06:59')), true);
  assert.equal(quiet(ist('07:00')), false);
  const { queue, post, sent, run } = setup(t);
  run('UPDATE users SET checked=?', ist('06:59'));
  post(ist('06:59'));
  queue.tick(ist('06:59'));
  queue.tick(ist('07:00'));
  assert.equal(sent.length, 0);
  post(ist('07:00'));
  queue.tick(ist('07:00'));
  assert.equal(sent.length, 1);
});

test('personal hours skip earlier posts and cap push delivery at the end of the window', (t) => {
  const { queue, post, run, sent } = setup(t);
  run('INSERT INTO invite_limits VALUES(1,6,20,12,13)');
  run('UPDATE users SET checked=?', noon - minute);
  post(noon - minute);
  queue.tick(noon - minute);
  queue.tick(noon);
  assert.equal(sent.length, 0);
  const beforeEnd = noon + 59 * minute;
  run('UPDATE users SET checked=?', beforeEnd);
  post(beforeEnd);
  queue.tick(beforeEnd);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].until, noon + 60 * minute);
  post(noon + 90 * minute);
  run('UPDATE users SET checked=?', noon + 90 * minute);
  queue.tick(noon + 90 * minute);
  assert.equal(sent.length, 1);
});

test('a paused student and longer personal intervals are respected across invitation waves', (t) => {
  const { queue, post, run, sent } = setup(t, 2);
  run('INSERT INTO invite_limits VALUES(1,0,20,7,23),(2,6,120,7,23)');
  for (const n of [0, 60, 120]) {
    const now = noon + n * minute;
    run('UPDATE users SET checked=?', now);
    post(now);
    queue.tick(now);
    queue.tick(now + 45000);
    queue.tick(now + 90000);
    assert.equal(sent.length, n === 120 ? 2 : 1);
  }
  assert.deepEqual(
    sent.map((x) => x.user),
    [2, 2],
  );
});

test('1,000 simultaneous requests cannot overwhelm a pool of 50 students', (t) => {
  const { queue, post, sent } = setup(t, 50);
  for (let i = 0; i < 1000; i++) post();
  for (const ms of [0, 45000, 90000, 180000]) queue.tick(noon + ms);
  assert.equal(sent.length, 50);
  assert.equal(new Set(sent.map((s) => s.user)).size, 50);
});
