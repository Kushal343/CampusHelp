import { campusDate, itemKinds } from '../../../public/shared/services.js';
import { fail, field, landmark } from '../validation.mjs';

const fortnight = 14 * 86400000;
export function createItems({ get, run, transaction }, notify) {
  function post(me, b, now) {
    const date = b.itemDate;
    if (
      !itemKinds.includes(b.category) ||
      typeof date !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) ||
      campusDate(Date.parse(date)) !== date ||
      date > campusDate(now)
    )
      fail('Choose Lost or Found and a valid date up to today.');
    if (
      get(
        "SELECT COUNT(*) n FROM requests WHERE owner=? AND itemDate IS NOT NULL AND state IN ('open','accepted')",
        me.id,
      ).n >= 5
    )
      fail('You can have up to five active posts.');
    const place = landmark(b.pickup, me.campusId);
    const { lastInsertRowid: id } = run(
      `INSERT INTO requests(owner,title,details,category,pickup,meet,itemDate,created,expires)
      VALUES(?,?,?,?,?,?,?,?,?)`,
      me.id,
      field(b.title, 'the title', 70),
      field(b.details, 'the description', 360),
      b.category,
      place,
      place,
      date,
      now,
      now + fortnight,
    );
    return { id };
  }
  return function items(me, b, now) {
    if (b.action === 'post') return post(me, b, now);
    if (!Number.isSafeInteger(b.id)) fail('Choose a post.');
    const r = get(
      'SELECT * FROM campus_requests WHERE id=? AND campusId=? AND itemDate IS NOT NULL',
      b.id,
      me.campusId,
    );
    if (!r) fail('Post unavailable.', 404);
    const owner = r.owner === me.id,
      open = r.state === 'open',
      matched = r.state === 'accepted';
    if (!open && !matched) fail('This post has closed.', 409);
    const alert = (user, text) => notify(user, r.id, text + ' “' + r.title + '”');
    if (b.action === 'reply' && open && !owner) {
      if (
        !run(
          'INSERT OR IGNORE INTO item_replies(request,author,body,created) VALUES(?,?,?,?)',
          r.id,
          me.id,
          field(b.body, 'your reply', 500),
          now,
        ).changes
      )
        fail('You already replied.', 409);
      alert(r.owner, 'New private reply to');
    } else if (owner && open && ['match', 'decline'].includes(b.action)) {
      if (!Number.isSafeInteger(b.reply)) fail('Choose a reply.');
      const reply = get(
        "SELECT * FROM item_replies WHERE request=? AND id=? AND status='pending'",
        r.id,
        b.reply,
      );
      if (!reply) fail('Reply unavailable.', 409);
      const match = b.action === 'match';
      transaction(() => {
        run(
          'UPDATE item_replies SET status=? WHERE id=?',
          match ? 'matched' : 'declined',
          reply.id,
        );
        if (match)
          run("UPDATE requests SET state='accepted',helper=? WHERE id=?", reply.author, r.id);
      });
      alert(reply.author, match ? 'Private chat opened for' : 'Your reply wasn’t a match for');
    } else if (matched && b.action === 'reopen' && (owner || me.id === r.helper)) {
      transaction(() => {
        run('DELETE FROM messages WHERE request=?', r.id);
        run(
          "UPDATE item_replies SET status='declined' WHERE request=? AND author=?",
          r.id,
          r.helper,
        );
        run(
          "UPDATE requests SET state='open',helper=NULL,expires=? WHERE id=?",
          now + fortnight,
          r.id,
        );
      });
      alert(owner ? r.helper : r.owner, 'Match ended for');
    } else if (owner && (b.action === 'resolve' || b.action === 'withdraw')) {
      const resolved = b.action === 'resolve';
      transaction(() => {
        run(
          'UPDATE requests SET state=?,completedAt=? WHERE id=?',
          resolved ? 'completed' : 'cancelled',
          resolved ? now : null,
          r.id,
        );
        run('DELETE FROM messages WHERE request=?', r.id);
        run('DELETE FROM item_replies WHERE request=?', r.id);
      });
      if (matched) alert(r.helper, resolved ? 'Marked reunited' : 'Post withdrawn for');
    } else fail('This action is unavailable.', 403);
    return { ok: true };
  };
}
