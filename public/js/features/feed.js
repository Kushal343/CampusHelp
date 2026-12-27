import { Page } from '../core/sections.js';
import { filterBar, emptyState } from '../components/board.js';
import { categories, nearby } from '../../shared/campus.js';
import { icon, avatar, esc, age, options, label } from '../ui.js';
import { inPerson, stage, milestones } from '../../shared/handoffs.js';
import { poolSuggestions, pooledTrips } from './pools.js';
import { loanLabel } from './loans.js';
export function progressLabel(r) {
  if (r.loanMinutes && r.state === 'accepted')
    return r.returnRequestedAt ? 'Returning' : r.borrowedAt ? 'On loan' : 'Awaiting pickup';
  if (r.state !== 'accepted') return label[r.state];
  return milestones(r)[inPerson(r) && r.pickedAt ? 1 : stage(r)];
}
function route(r) {
  if (r.loanMinutes)
    return `<div class="route"><div>${icon('map-pin', 16)}Exchange at ${esc(r.meet)}</div></div>`;
  return `<div class="route">
    <div><i class="dot"></i>${esc(r.pickup)}</div><div>${icon('map-pin', 16)}${esc(r.meet)}</div>
  </div>`;
}
export const badge = (r) =>
  `<span class="badge ${r.category}">${icon(categories[r.category], 15)}${r.category}</span>`;
function card(r, me) {
  const own = r.owner === me.id,
    offer = !own && r.state === 'open';
  const person = own && r.helper ? { avatar: r.helperAvatar, name: r.helperName } : r;
  return `<article class="request-card" data-id="${r.id}">
    <div class="meta">${badge(r)}<span class="time">${icon('clock', 15)}${age(r.created)}</span></div>
    <h3><button class="title" data-act="details">${esc(r.title)}</button></h3>
    <p class="clamp">${esc(r.details)}</p>
    ${route(r)}${r.spendLimit ? `<div class="amount">Up to ₹${r.spendLimit}</div>` : ''}
    ${r.loanMinutes ? `<div class="amount ${r.state === 'accepted' && r.dueAt && r.dueAt <= Date.now() ? 'danger' : ''}">${loanLabel(r)}</div>` : ''}
    <div class="card-footer">
      <div class="person">${avatar(person)}<div><b>${own && !r.helper ? 'You' : esc(person.name)}</b>${offer ? `<small>${r.ownerKarma} karma</small>` : `<small>${progressLabel(r)}</small>`}</div></div>
      ${
        own && r.awarded && !r.myRating
          ? `<button class="help" data-act="rate">${icon('star', 16)}Rate helper</button>`
          : `<button class="help" data-act="details">${offer ? icon('hand-heart') + 'I can help' : r.state === 'accepted' ? icon('message-circle') + 'View progress' : 'View details'}</button>`
      }
    </div></article>`;
}
export function feed(data, page, filter, sort) {
  const me = data.me;
  let rows = data.requests
    .filter((r) => !r.itemDate)
    .filter((r) =>
      page === Page.requests
        ? r.owner === me.id
        : page === Page.helping
          ? r.helper === me.id
          : r.owner !== me.id && r.state === 'open',
    );
  if (page === Page.feed) {
    rows = rows.filter((r) => filter === 'All' || r.category === filter);
    if (sort === 'Near me')
      rows = rows.filter(
        (r) =>
          data.areaActive &&
          (data.gps ? data.gps.places.includes(r.pickup) : nearby(r.pickup, me.place, me.campusId)),
      );
    if (sort === 'Ending soon') rows.sort((a, b) => a.expires - b.expires);
  } else if (page === Page.requests && filter === 'To rate') {
    rows = rows.filter((r) => r.awarded && !r.myRating);
  } else if (filter !== 'All') {
    rows = rows.filter((r) =>
      filter === 'Active'
        ? ['accepted', 'open'].includes(r.state)
        : !['accepted', 'open'].includes(r.state),
    );
  }
  const filters =
    page === Page.feed ? ['All', ...Object.keys(categories)] : ['All', 'Active', 'History'];
  if (page === Page.requests) filters.push('To rate');
  const title =
    page === Page.feed
      ? 'Campus requests'
      : page === Page.requests
        ? 'Requests posted'
        : 'Requests accepted';
  const empty =
    page === Page.feed
      ? 'No matching requests'
      : page === Page.requests
        ? filter === 'To rate'
          ? 'No handoffs waiting for a rating'
          : 'No requests here yet'
        : 'No help requests here yet';
  return `<div class="section-title"><h2>${title}<span class="count">${rows.length}</span></h2>
    ${page === Page.feed ? `<button data-act="location" class="location">${icon(data.gps ? 'locate-fixed' : 'navigation', 16)}<span>${data.gps ? 'GPS · ' + data.radius + ' m' : data.areaActive ? esc(me.place) : 'Update location'}</span>${icon('chevron-down', 16)}</button>` : ''}
    </div>
    ${filterBar(filters, filter, { symbols: { All: 'layout-grid', ...categories }, sort: page === Page.feed ? `<label class="sort">${icon('arrow-up-down', 16)}${sort}${icon('chevron-down', 15)}<select aria-label="Sort or filter requests" name="sort">${options(['Newest first', 'Ending soon', 'Near me'], sort)}</select></label>` : '' })}
    ${page === Page.feed ? poolSuggestions(data, rows) : ''}
    ${
      rows.length
        ? page === Page.helping
          ? pooledTrips(rows, (r) => card(r, me))
          : `<div class="grid">${rows.map((r) => card(r, me)).join('')}</div>`
        : emptyState(
            'inbox',
            empty,
            page === Page.feed ? 'Try another category or check back later.' : '',
            page === Page.requests ? 'ask' : 'home',
            page === Page.requests
              ? 'Ask for help'
              : page === Page.helping
                ? 'Explore campus requests'
                : 'Show all campus requests',
          )
    }`;
}
