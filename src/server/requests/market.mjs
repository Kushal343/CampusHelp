import { createCatalog, amount } from './catalog.mjs';
import { handoffCodes } from './codes.mjs';
import { fail, field } from '../validation.mjs';

const day = 86400000;
export function createMarket(storage, notify) {
  const { get, all, run, transaction } = storage;
  const catalog = createCatalog(storage, notify);
  const { activeCode, issueCode, checkCode } = handoffCodes(storage, true);

  function details(me, listing, now) {
    const offers = all(
      `SELECT o.*,u.name,u.avatar FROM offers o JOIN users u ON u.id=o.buyer
      WHERE o.listing=? AND (?=1 OR o.buyer=?) ORDER BY o.updated DESC,o.id DESC`,
      listing.id,
      listing.seller === me.id ? 1 : 0,
      me.id,
    );
    const deal = offers.find((o) => o.status === 'accepted');
    if (!deal) return { listing, offers };
    const messages = all(
      `SELECT author,body FROM market_messages WHERE offer=? ORDER BY id DESC LIMIT 80`,
      deal.id,
    ).reverse();
    const holder = listing.state === 'returning' ? listing.seller : deal.buyer;
    const code = holder === me.id ? activeCode(deal.id, now) : null;
    return { listing, offers, messages, code: code?.code, expires: code?.expires };
  }

  function action(me, b, now) {
    if (b.action === 'post') return catalog.post(me, b, now);
    if (['wish', 'removeWish'].includes(b.action)) return catalog.wishlist(me, b);
    const l = catalog.visible(me, b.id);
    if (b.action === 'details') return details(me, l, now);
    const seller = me.id === l.seller;
    const open = l.state === 'open';
    const alerts = [];
    const alert = (user, text) => alerts.push([user, text + ' · ' + l.title]);
    const update = (state) =>
      run('UPDATE listings SET state=?,revision=revision+1 WHERE id=?', state, l.id);
    const touch = () => update(l.state);
    function closeOthers() {
      for (const o of all("SELECT buyer FROM offers WHERE listing=? AND status='pending'", l.id))
        alert(o.buyer, 'Item no longer available');
      run(
        "UPDATE offers SET status='declined',updated=? WHERE listing=? AND status='pending'",
        now,
        l.id,
      );
    }

    if (b.action === 'offer' && open && !seller) {
      const free = l.kind === 'free';
      const days = l.kind === 'rental' ? b.days : 1;
      if (!Number.isSafeInteger(days) || days < 1 || days > 30)
        fail('Choose a rental of 1 to 30 days.');
      if (free && b.amount !== 0) fail('Giveaways must be free.');
      const result = run(
        `INSERT OR IGNORE INTO offers(listing,buyer,amount,days,proposedBy,updated)
        VALUES(?,?,?,?,?,?)`,
        l.id,
        me.id,
        amount(b.amount, free ? 0 : 1),
        days,
        me.id,
        now,
      );
      if (!result.changes) fail('You already have an active offer.', 409);
      alert(l.seller, free ? 'New giveaway request' : 'New offer');
      touch();
    } else if (b.action === 'withdrawListing' && open && seller) {
      transaction(() => {
        closeOthers();
        update('withdrawn');
      });
    } else {
      if (!Number.isSafeInteger(b.offer)) fail('Choose an offer.', 403);
      const o = get('SELECT * FROM offers WHERE listing=? AND id=?', l.id, b.offer);
      if (!o || (!seller && me.id !== o.buyer)) fail('Offer unavailable.', 403);
      const peer = seller ? o.buyer : l.seller;
      if (o.status === 'pending' && open) {
        if (b.version !== o.version) fail('The offer changed. Review the current terms.', 409);
        const turn = me.id !== o.proposedBy;
        if (b.action === 'counter' && turn && l.kind !== 'free') {
          if (o.amount === b.amount) fail('Enter a different price or accept the offer.');
          run(
            'UPDATE offers SET amount=?,version=version+1,proposedBy=?,updated=? WHERE id=?',
            amount(b.amount),
            me.id,
            now,
            o.id,
          );
          alert(peer, 'New counteroffer');
          touch();
        } else if (b.action === 'accept' && turn) {
          transaction(() => {
            run("UPDATE offers SET status='accepted',updated=? WHERE id=?", now, o.id);
            closeOthers();
            issueCode(o.id, now);
            update('reserved');
          });
          alert(peer, 'Offer accepted. Arrange pickup');
        } else if ((b.action === 'decline' && turn) || (b.action === 'withdraw' && !turn)) {
          run(
            'UPDATE offers SET status=?,updated=? WHERE id=?',
            turn ? 'declined' : 'withdrawn',
            now,
            o.id,
          );
          alert(peer, turn ? 'Offer declined' : 'Offer withdrawn');
          touch();
        } else fail('This offer is waiting on the other student.', 403);
      } else if (o.status === 'accepted') {
        const returning = l.state === 'returning';
        const holder = returning ? seller : !seller;
        const hasCode = returning || l.state === 'reserved';
        if (b.action === 'message') {
          run(
            'INSERT INTO market_messages(offer,author,body,created) VALUES(?,?,?,?)',
            o.id,
            me.id,
            field(b.body, 'the message', 500),
            now,
          );
          alert(peer, 'New marketplace message');
          touch();
        } else if (b.action === 'cancel' && l.state === 'reserved') {
          transaction(() => {
            run("UPDATE offers SET status='cancelled',updated=? WHERE id=?", now, o.id);
            run('DELETE FROM market_codes WHERE offer=?', o.id);
            run('DELETE FROM market_messages WHERE offer=?', o.id);
            update('open');
          });
          alert(peer, 'Reservation cancelled');
        } else if (b.action === 'return' && l.state === 'rented' && !seller) {
          transaction(() => {
            issueCode(o.id, now);
            update('returning');
          });
          alert(peer, 'Renter is ready to return your item');
        } else if (b.action === 'renew' && hasCode && holder) {
          issueCode(o.id, now);
          touch();
        } else if (b.action === 'verify' && hasCode && !holder) {
          checkCode(o.id, b.code, now);
          const checkout = l.kind === 'rental' && !returning;
          transaction(() => {
            run('DELETE FROM market_codes WHERE offer=?', o.id);
            if (checkout) {
              run('UPDATE offers SET dueAt=? WHERE id=?', now + o.days * day, o.id);
              update('rented');
            } else {
              run("UPDATE offers SET status='completed',updated=? WHERE id=?", now, o.id);
              run('DELETE FROM market_messages WHERE offer=?', o.id);
              update(returning ? 'returned' : l.kind === 'free' ? 'given' : 'sold');
            }
          });
          alert(
            peer,
            checkout ? 'Rental started' : returning ? 'Return confirmed' : 'Pickup confirmed',
          );
        } else fail('This action is unavailable.', 403);
      } else fail('The offer is no longer active.', 409);
    }
    for (const [user, text] of alerts) notify(user, l.id, text);
    return { id: l.id };
  }
  function remind(now) {
    const due = all(
      `SELECT o.id,o.listing,o.buyer,l.seller,l.title FROM offers o JOIN listings l ON l.id=o.listing
      WHERE o.status='accepted' AND o.remindedAt IS NULL AND o.dueAt<=?`,
      now,
    );
    for (const o of due) {
      if (
        !run('UPDATE offers SET remindedAt=? WHERE id=? AND remindedAt IS NULL', now, o.id).changes
      )
        continue;
      for (const user of [o.seller, o.buyer])
        notify(user, o.listing, 'Rental return due · ' + o.title);
      run('UPDATE listings SET revision=revision+1 WHERE id=?', o.listing);
    }
  }
  return { action, remind, list: catalog.list, photo: catalog.photo };
}
