import { filterBar, searchField, emptyState } from '../components/board.js';
import { categories, kinds, states, price, matchesWish } from '../../shared/market.js';
import { esc, icon, avatar, age, options } from '../ui.js';

const filters = ['All', ...Object.values(kinds), 'Graduation sale', 'My activity', 'Wishlist'];
export function marketControls() {
  return `<div class="market-search">
    ${searchField('Search marketplace', 'Search items or pickup spots')}
    <select name="marketCategory" aria-label="Filter by category"><option value="">All categories</option>${options(Object.keys(categories))}</select>
    <select name="marketSort" aria-label="Sort listings">${options(['Newest', 'Lowest price', 'Highest price'])}</select>
  </div>`;
}

export function listingBadge(l) {
  const type = { sale: 'For sale', free: 'Free', rental: 'For rent' }[l.kind];
  return `<span class="badge market-${l.kind}">${icon({ sale: 'tag', rental: 'repeat-2', free: 'gift' }[l.kind], 15)}${type}</span>`;
}
export function listingImage(l) {
  return l.hasPhoto
    ? `<img class="market-photo" src="/api/market-photo/${l.id}" alt="${esc(l.title)}" loading="lazy">`
    : `<div class="market-art tone-${l.kind}">${icon(categories[l.category], 63)}</div>`;
}

function listingCard(l, me) {
  const own = l.seller === me.id;
  return `<article class="market-card" data-id="${l.id}">
    <div class="market-visual">${listingImage(l)}${listingBadge(l)}
    ${l.graduation ? `<span class="senior">${icon('graduation-cap', 16)}Graduation sale</span>` : ''}</div>
    <div class="market-copy">
      <div class="meta"><b class="asking">${price(l.kind, l.price)}</b><small>${age(l.created)}</small></div>
      <h3><button class="title" data-act="viewListing">${esc(l.title)}</button></h3>
      <div class="market-sub">${esc(l.category)} · ${esc(l.condition)}</div>
      <div class="market-sub">${icon('map-pin', 15)}${esc(l.place)}</div>
      <div class="card-footer"><div class="person">${avatar(l)}<div><b>${own ? 'You' : esc(l.name)}</b>
      <small>${l.awaitingReply ? l.awaitingReply + ' awaiting reply' : states[l.state]}</small></div></div>
      <button class="help" data-act="viewListing">${own ? 'Manage' : l.involved ? 'My offers' : 'View item'}</button></div>
    </div>
  </article>`;
}
function wishes(data) {
  return `<section class="wish-panel">
    <div class="meta"><div><h3>Wishlist</h3><small>Get alerts for new listings matching your saved searches.</small></div>
      <button class="help" data-act="newWish">${icon('plus', 16)}Add wish</button></div>
    <div class="wish-list">${data.wishes
      .map(
        (
          w,
        ) => `<div><span><b>${esc(w.keywords)}</b><small>${[w.category || 'Any category', kinds[w.kind] || 'Any type', w.maxPrice ? 'Up to ₹' + w.maxPrice : ''].filter(Boolean).join(' · ')}</small></span>
      <button class="danger" data-act="removeWish" data-id="${w.id}" aria-label="Remove wish for ${esc(w.keywords)}">${icon('trash-2', 17)}</button></div>`,
      )
      .join('')}</div>
  </section>`;
}

export function marketBoard(data, filter, query, category, sort) {
  const wishlist = filter === 'Wishlist',
    mine = filter === 'My activity',
    graduation = filter === 'Graduation sale';
  const text = query.trim().toLowerCase();
  const rows = data.listings.filter((l) => {
    if (category && l.category !== category) return false;
    if (![l.title, l.category, l.description, l.place].join(' ').toLowerCase().includes(text))
      return false;
    if (mine) return l.seller === data.me.id || l.involved;
    if (l.state !== 'open') return false;
    if (wishlist) return l.seller !== data.me.id && data.wishes.some((w) => matchesWish(w, l));
    if (graduation) return l.graduation;
    return filter === 'All' || kinds[l.kind] === filter;
  });
  if (sort === 'Lowest price') rows.sort((a, b) => a.price - b.price);
  if (sort === 'Highest price') rows.sort((a, b) => b.price - a.price);
  return `${filterBar(filters, filter, { classes: 'market-tabs', symbols: { 'Graduation sale': 'graduation-cap', Wishlist: 'heart' } })}
    ${wishlist ? wishes(data) : ''}
    ${graduation ? `<section class="graduation-panel">${icon('graduation-cap', 29)}<div><h3>Graduation sale</h3><small>Items from students who say they’re graduating. Check condition and price at pickup.</small></div></section>` : ''}
    ${
      rows.length
        ? `<div class="grid">${rows.map((l) => listingCard(l, data.me)).join('')}</div>`
        : emptyState(
            'store',
            mine ? 'No matching activity' : wishlist ? 'No matches yet' : 'No matching listings',
            wishlist ? 'New items that match your wishes will appear here.' : '',
            wishlist ? '' : mine ? 'newListing' : 'newWish',
            mine ? 'List an item' : 'Save a wish for later',
          )
    }`;
}
