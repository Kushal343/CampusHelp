import { filterBar, emptyState } from '../components/board.js';
import { campusDate, itemKinds } from '../../shared/services.js';
import { icon, avatar, esc, open, options, submit, placeInput, label } from '../ui.js';

const itemDate = (r) =>
  new Date(r.itemDate).toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
export const itemStatus = (r) =>
  ({ accepted: 'Matched', completed: 'Reunited', cancelled: 'Withdrawn' })[r.state] ??
  label[r.state];
export const itemBadge = (r) =>
  `<span class="badge ${r.category}">${icon(r.category === 'Lost' ? 'circle-help' : 'package', 16)}${r.category}</span>`;

export function postItem(filter) {
  const today = campusDate();
  open(
    'Post an item',
    `<form data-form="item">
    <div class="pair"><label>I have<select name="category">${options(itemKinds, filter)}</select></label>
    <label>Date<input type="date" name="itemDate" required max="${today}" value="${today}"></label></div>
    <label>Item<input name="title" required maxlength="70" placeholder="e.g. Blue water bottle"></label>
    <label>Where on campus?${placeInput('pickup')}</label>
    <label>Public description<textarea name="details" rows="3" maxlength="360" required placeholder="Add the approximate time and location. Keep one identifying detail private."></textarea></label>
    <small>Visible for 14 days. Leave ID numbers and contact details out of your post. Only you can review private replies.</small>
    ${submit('Publish item', 'send')}</form>`,
    'item',
  );
}

function card(data, r) {
  const own = data.me.id === r.owner;
  const replies = data.replies.filter((x) => x.request === r.id);
  const pending = replies.filter((x) => x.status === 'pending').length;
  const status =
    r.state !== 'open'
      ? itemStatus(r)
      : own
        ? pending + ' pending'
        : replies.length
          ? replies[0].status === 'declined'
            ? 'Declined'
            : 'Replied'
          : 'Open';
  return `<article data-id="${r.id}"><div class="meta">${itemBadge(r)}<span class="time">${itemDate(r)}</span></div>
    <h3><button class="title" data-act="details">${esc(r.title)}</button></h3>
    <p class="clamp">${esc(r.details)}</p>
    <div class="route"><div>${icon('map-pin', 16)}${esc(r.pickup)}</div></div>
    <div class="card-footer"><div class="person">${avatar(r)}<div><b>${own ? 'You' : esc(r.name)}</b><small>${status}</small></div></div>
    <button class="help" data-act="details">${r.state === 'accepted' ? 'Open chat' : own ? 'Review' : replies.length ? 'View reply' : 'Reply privately'}</button></div></article>`;
}
export function itemBoard(data, filter, query) {
  const rows = data.requests.filter(
    (r) =>
      r.itemDate &&
      (filter === 'My posts'
        ? r.owner === data.me.id
        : filter === 'Matches'
          ? r.state === 'accepted'
          : r.state === 'open' && (filter === 'All' || filter === r.category)) &&
      [r.title, r.details, r.pickup].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
  );
  return `${filterBar(['All', ...itemKinds, 'My posts', 'Matches'], filter)}
    ${
      rows.length
        ? `<div class="grid">${rows.map((r) => card(data, r)).join('')}</div>`
        : emptyState(
            'package',
            query ? 'No matching items' : 'No items here yet',
            'Try a different landmark or description.',
            'postItem',
            'Post a lost or found item',
          )
    }`;
}
export function itemContent(data, r, owner) {
  const replies = data.replies.filter((x) => x.request === r.id);
  const matched = r.state === 'accepted';
  const place = `<div class="journey"><small>Landmark</small><b>${esc(r.pickup)}</b><small>Date</small><b>${itemDate(r)}</b></div>`;
  if (!matched && r.state !== 'open') return place;
  let body = '';
  if (matched)
    body = `<div class="item-reply"><b>Matched reply</b><p>${esc(replies.find((x) => x.status === 'matched')?.body)}</p><small>Confirm ownership before exchanging the item. Meet in a public place.</small></div>`;
  else if (owner || replies.length)
    body =
      `<strong>${owner ? 'Private replies' : 'Your private reply'}</strong>` +
      (replies
        .map(
          (x) => `<div class="item-reply"><b>${esc(x.name)}</b><p>${esc(x.body)}</p>
      ${
        owner && x.status === 'pending'
          ? `<div class="pair"><button class="help" data-act="itemAction" data-mode="match" data-value="${x.id}">Match & chat</button>
        <button data-act="itemAction" data-mode="decline" data-value="${x.id}">Decline</button></div>`
          : `<small>${x.status === 'pending' ? 'Awaiting review' : 'Declined'}</small>`
      }</div>`,
        )
        .join('') || '<small>No replies yet. We’ll notify you when someone responds.</small>');
  else
    body = `<form data-form="itemReply"><label>Private reply<textarea name="body" required rows="3" maxlength="500" placeholder="Describe a distinguishing detail so the poster can verify the item."></textarea></label>
    <small>Only the poster will see your reply. You can reply once.</small>${submit('Send private reply', 'send')}</form>`;
  return place + body;
}
export function itemActions(r, owner) {
  if (!['open', 'accepted'].includes(r.state)) return '';
  return (
    (owner
      ? '<button class="primary full" data-act="confirmItem" data-mode="resolve">Mark as reunited</button>'
      : '') +
    (r.state === 'accepted'
      ? '<button class="link danger" data-act="confirmItem" data-mode="reopen">End match and reopen</button>'
      : '') +
    (owner
      ? '<button class="link danger" data-act="confirmItem" data-mode="withdraw">Withdraw post</button>'
      : '')
  );
}
export function confirmItem(mode, id) {
  open(
    { resolve: 'Mark as reunited?', withdraw: 'Withdraw this post?', reopen: 'End this match?' }[
      mode
    ],
    `<p>${mode !== 'reopen' ? 'This closes the post and removes all replies and chat messages.' : 'This deletes the chat and reopens the post for other replies.'}</p>
    <button class="primary full" data-act="itemAction" data-mode="${mode}">Confirm</button>
    <button class="link" data-act="details" data-id="${id}">Go back</button>`,
    'confirm',
  );
}
