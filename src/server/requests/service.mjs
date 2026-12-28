import { handoffCodes } from './codes.mjs';
import { categories } from '../../../public/shared/campus.js';
import { inPerson, reward } from '../../../public/shared/handoffs.js';
import { fail, field, landmark } from '../validation.mjs';
import { createLoans, loanDuration } from './loans.mjs';

const minute = 60000;

function rupees(value) {
  if (!Number.isSafeInteger(value) || value < 0) fail('Enter a non-negative whole rupee amount.');
  return value;
}
export function createRequests(storage, matching, notify) {
  const { run, get, transaction } = storage;
  const { issueCode, checkCode } = handoffCodes(storage);
  const loans = createLoans(storage, notify, issueCode);
  function post(me, b, now) {
    if (
      typeof b.category !== 'string' ||
      !Object.hasOwn(categories, b.category) ||
      ![15, 30, 60, 120, 240].includes(b.duration)
    )
      fail('Check the category and duration.');
    if (
      get(
        "SELECT COUNT(*) n FROM requests WHERE owner=? AND itemDate IS NULL AND state IN ('accepted','open')",
        me.id,
      ).n >= 5
    )
      fail('You can have up to five active requests.');
    const { lastInsertRowid: id } = run(
      `INSERT INTO requests(owner,title,details,category,pickup,meet,created,expires,spendLimit,loanMinutes)
      VALUES (?,?,?,?,?,?,?,?,?,?)`,
      me.id,
      field(b.title, 'the title', 70),
      field(b.details, 'the details', 360),
      b.category,
      landmark(b.category === 'Borrow' ? b.meet : b.pickup, me.campusId),
      landmark(b.meet, me.campusId),
      now,
      now + b.duration * minute,
      rupees(b.spendLimit ?? 0),
      loanDuration(b),
    );
    matching.tick();
    return { id };
  }

  function verify(r, code, now) {
    checkCode(r.id, code, now);
    if (r.loanMinutes && !r.borrowedAt) return loans.checkout(r, now);
    transaction(() => {
      const result = run(
        `UPDATE requests SET state='completed',completedAt=?
        WHERE id=? AND helper=? AND state='accepted'`,
        now,
        r.id,
        r.helper,
      );
      if (!result.changes) fail('Already closed.', 409);
      run(
        'INSERT INTO karma(request,helper,points,awarded) VALUES(?,?,?,?)',
        r.id,
        r.helper,
        reward,
        now,
      );
      run('DELETE FROM messages WHERE request=?', r.id);
    });
  }

  function action(me, b, now) {
    if (!Number.isInteger(b.id)) fail('Choose a request.');
    const r = get('SELECT * FROM campus_requests WHERE id=? AND campusId=?', b.id, me.campusId);
    if (!r) fail('Request unavailable.', 404);
    const owner = me.id === r.owner,
      helper = me.id === r.helper;
    const other = owner ? r.helper : r.owner;
    if (
      ['accept', 'message'].includes(b.action) &&
      get(
        'SELECT 1 FROM blocks WHERE (actor=? AND subject=?) OR (actor=? AND subject=?)',
        me.id,
        other,
        other,
        me.id,
      )
    )
      fail('Contact is unavailable.', 403);
    const matched = r.state === 'accepted';
    if (r.itemDate && b.action !== 'message') fail('Use Lost & found for this post.', 403);
    const ready = r.loanMinutes
      ? !r.borrowedAt || r.returnRequestedAt
      : inPerson(r)
        ? r.pickedAt
        : r.enRouteAt;
    const returning = !!r.returnRequestedAt;
    const update = (text) => notify(r.owner, r.id, me.name + ' ' + text + ' “' + r.title + '”');
    if (b.action === 'accept' && !owner) {
      transaction(() => {
        const result = run(
          "UPDATE requests SET state='accepted',helper=? WHERE id=? AND state='open' AND expires>?",
          me.id,
          r.id,
          now,
        );
        if (!result.changes) fail('This request is no longer open.', 409);
        run(
          "UPDATE availability SET mode='busy',origin=NULL,destination=NULL,until=NULL WHERE user=? AND origin IS NOT NULL",
          me.id,
        );
        if (r.loanMinutes) issueCode(r.id, now);
      });
      update('agreed to help with');
    } else if (b.action === 'message' && matched && (owner || helper)) {
      run(
        'INSERT INTO messages(request,user,text,created) VALUES(?,?,?,?)',
        r.id,
        me.id,
        field(b.text, 'the message', 500),
        now,
      );
      notify(owner ? r.helper : r.owner, r.id, me.name + ' sent a message about “' + r.title + '”');
    } else if (b.action === 'return' && owner && matched && r.borrowedAt && !returning) {
      loans.startReturn(r, now);
    } else if (b.action === 'pickup' && !r.loanMinutes && helper && matched && !r.pickedAt) {
      const cost = rupees(r.spendLimit ? b.spent : (b.spent ?? 0));
      if (cost > r.spendLimit) fail('The amount exceeds the requester’s spending limit.');
      transaction(() => {
        run('UPDATE requests SET pickedAt=?,spent=? WHERE id=?', now, cost, r.id);
        if (inPerson(r)) issueCode(r.id, now);
      });
      update(inPerson(r) ? 'started helping with' : 'picked up');
    } else if (
      b.action === 'travel' &&
      !r.loanMinutes &&
      helper &&
      matched &&
      !inPerson(r) &&
      r.pickedAt &&
      !r.enRouteAt
    ) {
      transaction(() => {
        run('UPDATE requests SET enRouteAt=? WHERE id=?', now, r.id);
        issueCode(r.id, now);
      });
      update('is on the way with');
    } else if (b.action === 'renew' && (returning ? helper : owner) && matched && ready) {
      issueCode(r.id, now);
    } else if (b.action === 'verify' && (returning ? owner : helper) && matched && ready) {
      verify(r, b.code, now);
      if (!r.loanMinutes || returning) {
        if (!returning) update('completed');
        notify(
          r.helper,
          r.id,
          (returning ? 'Return' : 'Handoff') + ' verified. You earned ' + reward + ' karma points.',
        );
      }
    } else if (b.action === 'release' && matched && helper && !r.borrowedAt) {
      transaction(() => {
        run(
          `UPDATE requests SET helper=NULL,poolId=NULL,state=?,spent=NULL,pickedAt=NULL,enRouteAt=NULL
          WHERE id=?`,
          r.expires > now ? 'open' : 'expired',
          r.id,
        );
        run('DELETE FROM messages WHERE request=?', r.id);
        if (r.expires > now) matching.resume(r, me.id, now);
      });
      update('can no longer help with');
    } else if (b.action === 'cancel' && owner && !r.borrowedAt && (matched || r.state === 'open')) {
      transaction(() => {
        run("UPDATE requests SET state='cancelled' WHERE id=?", r.id);
        run('DELETE FROM messages WHERE request=?', r.id);
      });
      if (r.helper) notify(r.helper, r.id, me.name + ' cancelled “' + r.title + '”');
    } else fail('This action is unavailable.', 403);
    return { ok: true };
  }
  return { post, action, remind: loans.remind };
}
