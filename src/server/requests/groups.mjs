import { fail, field, landmark } from '../validation.mjs';
import { activePlan, cartCost, planName, share, day } from '../../../public/shared/groups.js';

function integer(value, min, max, label) {
  if (!Number.isSafeInteger(value) || value < min || value > max) fail('Check ' + label + '.');
  return value;
}
function cartFor(kind, items) {
  if (kind === 'cab') return '[]';
  if (!Array.isArray(items) || items.length < 1 || items.length > 10) fail('Add one to ten items.');
  return JSON.stringify(
    items.map((x) => ({
      name: field(x?.name, 'the item name', 70),
      price: integer(x.price, 1, 100000, 'the unit price'),
      quantity: integer(x.quantity, 1, 50, 'the quantity'),
    })),
  );
}
export function createGroups({ all, get, run, transaction }, notify) {
  const summary = `SELECT p.*,u.name,u.avatar,
    (SELECT COUNT(*) FROM plan_members m WHERE m.plan=p.id) AS size,
    EXISTS(SELECT 1 FROM plan_members m WHERE m.plan=p.id AND m.user=?) AS joined
    FROM plans p JOIN users u ON u.id=p.host`;

  function list(me) {
    return all(
      summary +
        ` WHERE u.campusId=? AND (p.state='open' OR p.id IN (SELECT plan FROM plan_members WHERE user=?))
      ORDER BY p.state IN ('open','locked') DESC, p.deadline,p.id`,
      me.id,
      me.campusId,
      me.id,
    );
  }
  function tick(now) {
    run(
      "UPDATE plans SET state='expired',revision=revision+1 WHERE state IN ('open','locked') AND deadline<=?",
      now - day,
    );
    run(
      "UPDATE plans SET state='locked',revision=revision+1 WHERE state='open' AND deadline<=?",
      now,
    );
  }
  function details(me, id) {
    if (!Number.isSafeInteger(id)) fail('Choose a group.');
    const plan = get(summary + ' WHERE u.campusId=? AND p.id=?', me.id, me.campusId, id);
    if (!plan || (!plan.joined && plan.state !== 'open'))
      fail('This group is no longer available.', 404);
    if (!plan.joined) return { plan };
    const members = all(
      `SELECT m.user,m.cart,u.name,u.avatar FROM plan_members m
      JOIN users u ON u.id=m.user WHERE m.plan=? ORDER BY m.joined,m.rowid`,
      id,
    );
    let total = plan.cost * 100;
    for (const [i, member] of members.entries()) {
      const cart = JSON.parse(member.cart);
      const amount = cartCost(cart) * 100;
      total += amount;
      member.fee = share(plan.cost, members.length, i);
      if (me.id === plan.host || me.id === member.user) {
        member.cart = cart;
        member.total = amount + member.fee;
      } else delete member.cart;
    }
    const messages = all(
      `SELECT m.id,m.user,m.body,m.created,u.name FROM plan_messages m
      JOIN users u ON u.id=m.user WHERE m.plan=? ORDER BY m.id DESC LIMIT 80`,
      id,
    ).reverse();
    return { plan, members, messages, ...(me.id === plan.host ? { total } : {}) };
  }

  function create(me, b, now) {
    if (!['cab', 'order'].includes(b.kind)) fail('Choose cab sharing or a group order.');
    const cab = b.kind === 'cab';
    if (!Number.isSafeInteger(b.deadline) || b.deadline <= now || b.deadline > now + 60 * day)
      fail('Choose a future time within the next 60 days.');
    if (
      get(
        "SELECT COUNT(*) n FROM plans WHERE host=? AND state IN ('open','locked') AND sample=0",
        me.id,
      ).n >= 5
    )
      fail('Finish a group first. You can host five active groups.');
    const title = field(b.title, cab ? 'the city stop' : 'the shop', 60);
    const place = landmark(b.landmark, me.campusId);
    if (cab && title.toLowerCase() === place.toLowerCase()) fail('Choose a different stop.');
    if (cab && typeof b.inbound !== 'boolean') fail('Choose a cab direction.');
    const capacity = integer(b.capacity, 2, cab ? 8 : 30, 'the group size');
    const cost = integer(b.cost, 0, 100000, 'the shared cost');
    const notes = b.notes ? field(b.notes, 'the notes', 280) : '';
    const cart = cartFor(b.kind, b.cart);
    return transaction(() => {
      const { lastInsertRowid: id } = run(
        `INSERT INTO plans(host,kind,title,landmark,inbound,deadline,capacity,cost,notes,created)
        VALUES(?,?,?,?,?,?,?,?,?,?)`,
        me.id,
        b.kind,
        title,
        place,
        cab && b.inbound ? 1 : 0,
        b.deadline,
        capacity,
        cost,
        notes,
        now,
      );
      run('INSERT INTO plan_members(plan,user,cart,joined) VALUES(?,?,?,?)', id, me.id, cart, now);
      return { id };
    });
  }
  function action(me, b, now) {
    if (b.action === 'create') return create(me, b, now);
    if (b.action === 'details') return details(me, b.id);
    if (!Number.isSafeInteger(b.id)) fail('Choose a group.');
    const id = b.id;
    const { targets, text } = transaction(() => {
      const p = get(summary + ' WHERE u.campusId=? AND p.id=?', me.id, me.campusId, id);
      if (!p || !activePlan(p)) fail('This group has closed.', 409);
      const host = p.host === me.id;
      const open = p.state === 'open' && p.deadline > now;
      let targets = [],
        text = '';
      if (b.action === 'join') {
        if (!open || p.joined || p.size >= p.capacity)
          fail('This group is full, closed or already joined.', 409);
        run(
          'INSERT INTO plan_members(plan,user,cart,joined) VALUES(?,?,?,?)',
          id,
          me.id,
          cartFor(p.kind, b.cart),
          now,
        );
      } else if (!p.joined) fail('Join this group first.', 403);
      else if (b.action === 'leave' && !host && open) {
        run('DELETE FROM plan_members WHERE plan=? AND user=?', id, me.id);
        run('DELETE FROM plan_messages WHERE plan=? AND user=?', id, me.id);
      } else if (b.action === 'edit' && p.kind === 'order' && open) {
        run(
          'UPDATE plan_members SET cart=? WHERE plan=? AND user=?',
          cartFor('order', b.cart),
          id,
          me.id,
        );
      } else if (b.action === 'message') {
        run(
          'INSERT INTO plan_messages(plan,user,body,created) VALUES(?,?,?,?)',
          id,
          me.id,
          field(b.body, 'the message', 500),
          now,
        );
      } else if (host && ['lock', 'complete', 'cancel'].includes(b.action)) {
        if (b.action === 'lock' && !open) fail('Already locked.', 409);
        if (b.action === 'complete' && open) fail('Close joining first.', 409);
        const next = { lock: 'locked', complete: 'completed', cancel: 'cancelled' }[b.action];
        run('UPDATE plans SET state=? WHERE id=?', next, id);
        targets = all('SELECT user FROM plan_members WHERE plan=? AND user<>?', id, me.id).map(
          (m) => m.user,
        );
        text = { lock: 'Joining closed for ', complete: 'Completed ', cancel: 'Cancelled ' }[
          b.action
        ];
      } else fail('This action is unavailable.', 403);
      if (b.action === 'join' || b.action === 'leave') {
        // Keep one recent inbox entry instead of sending a push for every seat change.
        const size = p.size + (b.action === 'join' ? 1 : -1);
        text = size + '/' + p.capacity + ' joined · ';
        const recent = run(
          'UPDATE alerts SET text=?,seen=0 WHERE planId=? AND user=? AND created>?',
          text + planName(p),
          id,
          p.host,
          now - 15 * 60000,
        );
        if (!recent.changes) targets = [p.host];
      }
      run('UPDATE plans SET revision=revision+1 WHERE id=?', id);
      return { targets, text: text + planName(p) };
    });
    for (const user of targets) notify(user, id, text);
    return { id };
  }
  return { action, list, tick };
}
