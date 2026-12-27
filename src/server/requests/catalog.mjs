import { categories, conditions, kinds, matchesWish } from '../../../public/shared/market.js';
import { field, fail, landmark } from '../validation.mjs';
import { quiet } from '../matching/scheduler.mjs';

export function amount(value, min = 1) {
  if (!Number.isSafeInteger(value) || value < min || value > 1000000)
    fail('Enter a whole rupee amount up to ₹10,00,000.');
  return value;
}
function validKey(dict, value) {
  return typeof value === 'string' && Object.hasOwn(dict, value);
}
function decodePhoto(photo) {
  if (photo == null) return null;
  if (
    typeof photo !== 'string' ||
    photo.length > 360000 ||
    !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(photo)
  )
    fail('Choose a smaller photo.');
  const jpeg = Buffer.from(photo.split(',')[1], 'base64');
  if (
    jpeg.length < 100 ||
    jpeg[0] !== 255 ||
    jpeg[1] !== 216 ||
    jpeg[2] !== 255 ||
    jpeg.at(-2) !== 255 ||
    jpeg.at(-1) !== 217
  )
    fail('Invalid photo.');
  return jpeg;
}

export function createCatalog({ run, all, get, transaction }, notify) {
  const summary = `SELECT l.*,u.name,u.avatar,
    EXISTS(SELECT 1 FROM listing_photos ph WHERE ph.listing=l.id) hasPhoto,
    EXISTS(SELECT 1 FROM offers o WHERE o.listing=l.id AND o.buyer=:viewer) involved,
    (SELECT COUNT(*) FROM offers o WHERE o.listing=l.id AND o.status='pending'
      AND o.proposedBy<>:viewer AND (o.buyer=:viewer OR l.seller=:viewer)) awaitingReply
    FROM listings l JOIN users u ON u.id=l.seller
    WHERE u.campusId=:campus AND (l.state='open' OR l.seller=:viewer OR EXISTS(SELECT 1 FROM offers o WHERE o.listing=l.id AND o.buyer=:viewer))`;
  function list(me) {
    return {
      listings: all(summary + ' ORDER BY l.created DESC,l.id DESC', {
        campus: me.campusId,
        viewer: me.id,
      }),
      wishes: all('SELECT * FROM wishes WHERE user=? ORDER BY id DESC', me.id),
    };
  }
  function visible(me, id) {
    if (!Number.isSafeInteger(id)) fail('Choose a listing.');
    const row = get(summary + ' AND l.id=:id', { campus: me.campusId, viewer: me.id, id });
    if (!row) fail('Listing unavailable.', 404);
    return row;
  }
  function photo(me, id) {
    visible(me, id);
    const row = get('SELECT jpeg FROM listing_photos WHERE listing=?', id);
    if (!row) fail('Photo unavailable.', 404);
    return row.jpeg;
  }

  function wishlist(me, b) {
    if (b.action === 'removeWish') {
      if (
        !Number.isSafeInteger(b.id) ||
        !run('DELETE FROM wishes WHERE user=? AND id=?', me.id, b.id).changes
      )
        fail('Wish unavailable.', 404);
      return { ok: true };
    }
    const { category = '', kind = '', maxPrice = 0 } = b;
    if (
      (category !== '' && !validKey(categories, category)) ||
      (kind !== '' && !validKey(kinds, kind))
    )
      fail('Choose a category and type.');
    const keywords = field(b.keywords, 'the keywords', 60).toLowerCase().replace(/\s+/g, ' ');
    if (get('SELECT COUNT(*) n FROM wishes WHERE user=?', me.id).n >= 25)
      fail('You can save up to 25 wishes.');
    const result = run(
      'INSERT OR IGNORE INTO wishes(user,keywords,category,kind,maxPrice) VALUES(?,?,?,?,?)',
      me.id,
      keywords,
      category,
      kind,
      amount(maxPrice, 0),
    );
    if (!result.changes) fail('This wish is already saved.', 409);
    return { id: result.lastInsertRowid };
  }
  function announce(listing, now, campusId) {
    const seen = new Set();
    const wishes = all(
      `SELECT w.* FROM wishes w JOIN users u ON u.id=w.user WHERE u.campusId=? AND w.user<>? AND (category='' OR category=?) AND
      (kind='' OR kind=?) AND (maxPrice=0 OR maxPrice>=?)`,
      campusId,
      listing.seller,
      listing.category,
      listing.kind,
      listing.price,
    );
    for (const wish of wishes) {
      if (seen.has(wish.user) || !matchesWish(wish, listing)) continue;
      seen.add(wish.user);
      const recent = get(
        "SELECT 1 FROM alerts WHERE user=? AND listingId IS NOT NULL AND created>? AND text LIKE 'Wishlist match%' LIMIT 1",
        wish.user,
        now - 20 * 60000,
      );
      notify(wish.user, listing.id, 'Wishlist match · ' + listing.title, !recent && !quiet(now));
    }
  }
  function post(me, b, now) {
    if (
      !validKey(kinds, b.kind) ||
      !validKey(categories, b.category) ||
      !conditions.includes(b.condition)
    )
      fail('Choose a listing type, category and condition.');
    if (b.graduation !== undefined && typeof b.graduation !== 'boolean')
      fail('Check the graduation sale option.');
    if (b.graduation && b.kind !== 'sale')
      fail('Only items for sale can be part of a graduation sale.');
    if (b.kind === 'free' && b.price !== 0) fail('Giveaways must be free.');
    if (
      get(
        "SELECT COUNT(*) n FROM listings WHERE seller=? AND sample=0 AND state IN ('open','reserved')",
        me.id,
      ).n >= 25
    )
      fail('You can have 25 active listings.');
    const jpeg = decodePhoto(b.photo);
    const id = transaction(() => {
      const result = run(
        `INSERT INTO listings(seller,title,description,category,condition,kind,price,graduation,place,created)
        VALUES(?,?,?,?,?,?,?,?,?,?)`,
        me.id,
        field(b.title, 'the title', 70),
        field(b.description, 'the description', 500),
        b.category,
        b.condition,
        b.kind,
        amount(b.price, b.kind === 'free' ? 0 : 1),
        b.graduation ? 1 : 0,
        landmark(b.place, me.campusId),
        now,
      );
      if (jpeg)
        run('INSERT INTO listing_photos(listing,jpeg) VALUES(?,?)', result.lastInsertRowid, jpeg);
      return result.lastInsertRowid;
    });
    announce(visible(me, id), now, me.campusId);
    return { id };
  }
  return { list, visible, photo, wishlist, post };
}
