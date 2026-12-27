import assert from 'node:assert/strict';
import test from 'node:test';
import { start, student } from '../support/client.mjs';
const listing = {
  action: 'post',
  title: 'Travel camera',
  category: 'Cameras',
  condition: 'Good',
  place: 'Library',
  description: 'With lens',
  kind: 'sale',
  price: 5400,
  graduation: true,
};
async function setup(t) {
  const clock = {};
  const url = await start(t, false, clock);
  const users = [student(url), student(url), student(url)];
  for (const [i, u] of users.entries()) await u('demo', { id: i + 1 });
  return [...users, clock];
}
const market = (user, body, status) => user('market', body, status);
const details = (user, id) => market(user, { action: 'details', id });
const offer = (user, id, amount, days) => market(user, { action: 'offer', id, amount, days });

test('private negotiations reject stale prices, reserve one item, and enforce pickup code ownership', async (t) => {
  const [a, b, c] = await setup(t);
  const { id } = await market(a, listing);
  await market(a, { action: 'offer', id, amount: 5000 }, 403);
  await offer(b, id, 4000);
  assert.equal((await details(a, id)).listing.awaitingReply, 1);
  assert.equal((await details(c, id)).listing.awaitingReply, 0);
  await market(b, { action: 'offer', id, amount: 4500 }, 409);
  assert.deepEqual((await details(c, id)).offers, []);
  const first = (await details(a, id)).offers[0];
  const initial = { id, offer: first.id, version: 1 };
  await market(b, { ...initial, action: 'accept' }, 403);
  await market(c, { ...initial, action: 'counter', amount: 1 }, 403);
  await market(a, { ...initial, action: 'counter', amount: 5000 });
  assert.equal((await details(b, id)).listing.awaitingReply, 1);
  await market(b, { ...initial, action: 'accept' }, 409);
  await market(b, { ...initial, version: 2, action: 'counter', amount: 4700 });
  await offer(c, id, 4600);
  const rival = (await details(c, id)).offers[0];
  const chosen = { ...initial, version: 3 };
  await market(a, { ...chosen, action: 'accept' });
  await market(a, { id, offer: rival.id, version: 1, action: 'accept' }, 409);
  const buyer = await details(b, id);
  assert.equal(buyer.listing.state, 'reserved');
  assert.equal(buyer.offers[0].amount, 4700);
  assert.match(buyer.code, /^\d{4}$/);
  assert.equal((await details(a, id)).code, undefined);
  await market(a, { ...chosen, action: 'message', body: 'Meet outside' });
  assert.equal((await details(b, id)).messages[0].body, 'Meet outside');
  const rejected = await details(c, id);
  assert.equal(rejected.offers.length, 1);
  assert.equal(rejected.offers[0].status, 'declined');
  assert.equal(rejected.code, undefined);
  assert.equal(rejected.messages, undefined);
  await market(c, { ...chosen, action: 'message', body: 'Test' }, 403);
  await market(b, { ...chosen, action: 'verify', code: buyer.code }, 403);
  await market(a, { ...chosen, action: 'verify', code: buyer.code });
  assert.equal((await details(b, id)).listing.state, 'sold');
  await market(a, { ...chosen, action: 'verify', code: buyer.code }, 409);
});
test('rental starts at pickup, sends one reminder and reverses the code for return', async (t) => {
  const [a, b, c, clock] = await setup(t);
  const { id } = await market(a, { ...listing, graduation: false, kind: 'rental', price: 300 });
  await market(b, { action: 'offer', id, amount: 290, days: 31 }, 400);
  await offer(b, id, 280, 2);
  const deal = { id, offer: (await details(a, id)).offers[0].id, version: 1 };
  await market(a, { ...deal, action: 'accept' });
  await clock.advance(16 * 60000);
  await market(a, { ...deal, action: 'verify', code: '1234' }, 409);
  await market(b, { ...deal, action: 'renew' });
  const pickup = (await details(b, id)).code;
  await market(a, { ...deal, action: 'verify', code: pickup });
  const rented = await details(b, id);
  assert.equal(rented.listing.state, 'rented');
  assert.equal(rented.offers[0].dueAt, Date.parse('2026-01-03T12:16:00+05:30'));
  await market(b, { ...deal, action: 'cancel' }, 403);
  await market(c, { id, action: 'details' }, 404);
  await clock.advance(2 * 86400000);
  for (const user of [a, b, c, b]) {
    const state = await user('state');
    assert.equal(
      state.alerts.filter((x) => x.listingId === id && x.text.startsWith('Rental return due'))
        .length,
      user === c ? 0 : 1,
    );
  }
  await market(b, { ...deal, action: 'return' });
  const code = (await details(a, id)).code;
  assert.equal((await details(b, id)).code, undefined);
  await market(a, { ...deal, action: 'verify', code }, 403);
  await market(b, { ...deal, action: 'verify', code });
  assert.equal((await details(a, id)).listing.state, 'returned');
});
test('giveaways are free, cannot be countered and support cancelling and reopening a reservation', async (t) => {
  const [a, b, c] = await setup(t);
  await market(a, { ...listing, kind: 'free', price: 0 }, 400);
  await market(a, { ...listing, kind: 'free', graduation: false }, 400);
  await market(a, { ...listing, photo: 'not a photo' }, 400);
  const { id } = await market(a, { ...listing, kind: 'free', price: 0, graduation: false });
  await market(b, { action: 'offer', id, amount: 100 }, 400);
  await offer(b, id, 0);
  const first = { id, offer: (await details(b, id)).offers[0].id, version: 1 };
  await market(a, { ...first, action: 'counter', amount: 1 }, 403);
  await market(a, { ...first, action: 'accept' });
  await market(b, { ...first, action: 'cancel' });
  assert.equal((await details(c, id)).listing.state, 'open');
  await offer(c, id, 0);
  const next = { id, offer: (await details(c, id)).offers[0].id, version: 1 };
  await market(a, { ...next, action: 'accept' });
  await market(a, { ...next, action: 'verify', code: (await details(c, id)).code });
  assert.equal((await details(c, id)).listing.state, 'given');
});
test('wishlist matches all keywords, filters, no self-alerts or duplicate alerts, and private removal', async (t) => {
  const [a, b, c] = await setup(t);
  const wish = {
    action: 'wish',
    keywords: 'Camera  lens',
    category: 'Cameras',
    kind: 'sale',
    maxPrice: 5400,
  };
  await market(a, wish);
  const w = await market(b, wish);
  await market(b, wish, 409);
  const w2 = await market(b, { ...wish, keywords: 'Travel' });
  await market(c, { ...wish, maxPrice: 4500 });
  await market(c, { action: 'removeWish', id: w.id }, 404);
  const { id } = await market(a, listing);
  const matches = async (user) => (await user('state')).alerts.filter((x) => x.listingId === id);
  assert.equal((await matches(a)).length, 0);
  assert.equal((await matches(c)).length, 0);
  assert.equal((await matches(b)).length, 1);
  assert.equal((await b('state')).wishes.length, 2);
  assert.equal((await b('state')).listings.find((l) => l.id === id).graduation, 1);
  for (const { id } of [w, w2]) await market(b, { action: 'removeWish', id });
  const second = await market(a, listing);
  assert.equal((await b('state')).alerts.filter((x) => x.listingId === second.id).length, 0);
  await market(b, { id, action: 'withdrawListing' }, 403);
  await market(a, { id, action: 'withdrawListing' });
  await market(b, { id, action: 'details' }, 404);
});

test('the last reservation cannot be replaced and locked pickup codes can only be renewed by the recipient', async (t) => {
  const [a, b, c] = await setup(t);
  const { id } = await market(a, listing);
  await Promise.all([offer(b, id, 4500), offer(c, id, 5100)]);
  const offers = (await details(a, id)).offers;
  const attempts = await Promise.allSettled(
    offers.map((o) => market(a, { action: 'accept', id, offer: o.id, version: 1 })),
  );
  assert.equal(attempts.filter((x) => x.status === 'fulfilled').length, 1);
  const accepted = (await details(a, id)).offers.filter((o) => o.status === 'accepted');
  assert.equal(accepted.length, 1);
  const buyer = accepted[0].buyer === 2 ? b : c;
  const deal = { id, offer: accepted[0].id };
  const code = (await details(buyer, id)).code;
  const wrong = code === '1111' ? '2222' : '1111';
  for (let i = 0; i < 5; i++) await market(a, { ...deal, action: 'verify', code: wrong }, 400);
  await market(a, { ...deal, action: 'verify', code }, 409);
  await market(a, { ...deal, action: 'renew' }, 403);
  await market(buyer, { ...deal, action: 'renew' });
  const renewed = (await details(buyer, id)).code;
  assert.notEqual(renewed, code);
  await market(a, { ...deal, action: 'verify', code: renewed });
});
