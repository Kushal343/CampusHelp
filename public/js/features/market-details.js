import { price, states } from '../../shared/market.js';
import { displayTime } from '../../shared/groups.js';
import { open, dialog, esc, icon, submit, avatar } from '../ui.js';
import { listingBadge } from './market.js';

function action(mode, label, style = 'link') {
  return `<button type="button" class="${style}" data-act="marketAction" data-mode="${mode}">${label}</button>`;
}
function offerRow(l, o, me) {
  const free = l.kind === 'free';
  const mine = o.proposedBy === me.id;
  const seller = l.seller === me.id;
  const pending = o.status === 'pending';
  const status = {
    accepted: 'Accepted',
    withdrawn: 'Withdrawn',
    declined: 'Declined',
    cancelled: 'Cancelled',
    completed: 'Completed',
  }[o.status];
  const value =
    l.kind === 'rental'
      ? `${price(l.kind, o.amount)} × ${o.days} day${o.days === 1 ? '' : 's'} · ₹${(o.days * o.amount).toLocaleString('en-IN')} total`
      : price(l.kind, o.amount);
  return `<section class="bid" data-offer="${o.id}" data-version="${o.version}">
    <div class="meta"><b>${seller ? esc(o.name) : free ? 'Your request' : !mine ? 'Seller’s counteroffer' : 'Your offer'}</b>
    <small>${pending ? (mine ? 'Awaiting reply' : 'Your turn') : status}</small></div>
    <strong>${value}</strong>
    ${
      pending
        ? mine
          ? action('withdraw', free ? 'Withdraw request' : 'Withdraw offer', 'link danger')
          : `<div class="bid-actions">${action('accept', free ? 'Choose recipient' : 'Accept', 'help')}${free ? '' : action('counter', 'Counter', 'help')}${action('decline', 'Decline', 'danger')}</div>`
        : ''
    }
  </section>`;
}
function handoff({ listing: l, code, expires }, offer, seller) {
  const returning = l.state === 'returning',
    holder = returning ? seller : !seller;
  const step = returning ? 'return' : 'pickup';
  const due = offer.dueAt
    ? `<strong class="${offer.dueAt <= Date.now() ? 'danger' : ''}">${offer.dueAt <= Date.now() ? 'Overdue' : 'Return due'} · ${displayTime(offer.dueAt)}</strong>`
    : '';
  if (l.state === 'rented')
    return (
      due +
      (seller
        ? '<small>The renter can start the return when you meet.</small>'
        : action('return', 'Start return', 'primary full'))
    );
  const panel = holder
    ? `<div class="handoff">
    <strong>Your ${step} code</strong>
    ${code && expires > Date.now() ? `<output>${code}</output><small>Share only after receiving the item. Valid until ${displayTime(expires)}.</small>` : '<small>Code expired or locked. Generate a new code to continue.</small>'}
    ${action('renew', 'Generate a new code')}</div>`
    : `<form class="handoff" data-form="marketVerify">
    <label>${returning ? 'Return' : 'Pickup'} code<input name="code" required pattern="[0-9]{4}" maxlength="4" inputmode="numeric" autocomplete="off" placeholder="4 digits"></label>
    <small>Ask the other student for their code after they receive the item.</small>
    ${submit('Verify ' + step, 'shield-check')}</form>`;
  return due + panel;
}
function chat(messages, me) {
  return `<div class="chat">${messages.map((m) => `<div class="bubble ${m.author === me.id ? 'mine' : ''}">${esc(m.body)}</div>`).join('') || '<small>Arrange a public meeting in private chat. Messages disappear when the exchange ends.</small>'}</div>
    <form data-form="marketChat"><input name="body" aria-label="Private message" placeholder="Message the other student…" autocomplete="off" required maxlength="500"><button class="primary" aria-label="Send private message">${icon('send')}</button></form>`;
}
export function listingDialog(details, me, refresh = false) {
  const { listing: l, offers, messages } = details;
  const seller = l.seller === me.id;
  const deal = offers.find((x) => x.status === 'accepted');
  const agreed = deal ?? offers.find((o) => o.status === 'completed');
  const pending = offers.some((x) => x.status === 'pending');
  const person = seller && deal ? deal : l;
  const free = l.kind === 'free';
  const input = refresh ? dialog.querySelector('input:focus') : null;
  const draft = input ? { name: input.name, value: input.value } : null;
  const scroll = dialog.scrollTop;
  open(
    l.title,
    `<section class="detail listing-detail" data-id="${l.id}">
    <div class="meta">${listingBadge(l)}<b>${states[l.state]}</b></div>
    ${l.hasPhoto ? `<img class="full-photo" src="/api/market-photo/${l.id}" alt="${esc(l.title)}">` : ''}
    <strong class="asking">${agreed && !free ? 'Agreed · ' : ''}${price(l.kind, agreed?.amount ?? l.price)}${l.graduation ? ' · Graduation sale' : ''}</strong>
    <p>${esc(l.description)}</p>
    <div class="market-sub">${esc(l.category)} · ${esc(l.condition)} · ${esc(l.place)}</div>
    <div class="person">${avatar(person)}<div><b>${person === l && seller ? 'You' : esc(person.name)}</b><small>${seller && deal ? (free ? 'Recipient' : l.kind === 'rental' ? 'Renter' : 'Buyer') : free ? 'Giver' : l.kind === 'rental' ? 'Owner' : 'Seller'}</small></div></div>
    ${l.state === 'open' && !seller && !pending ? `<button class="primary full" data-act="makeOffer">${free ? 'Request giveaway' : l.kind === 'rental' ? 'Request rental' : 'Make an offer'}</button>` : ''}
    ${
      deal
        ? `<div class="active-deal" data-offer="${deal.id}">
      ${offerRow(l, deal, me)}
      ${handoff(details, deal, seller)}
      ${chat(messages, me)}
      ${l.state === 'reserved' ? action('cancel', 'Cancel reservation', 'link danger') : ''}
      </div>`
        : ''
    }
    ${seller && l.state === 'open' && !pending ? `<small>No pending ${free ? 'requests' : 'offers'} yet.</small>` : ''}
    ${offers
      .filter((o) => o !== deal)
      .map((o) => offerRow(l, o, me))
      .join('')}
    ${seller && l.state === 'open' ? action('withdrawListing', 'Withdraw listing', 'link danger') : ''}
    ${seller && ['returned', 'withdrawn'].includes(l.state) ? '<button class="help" data-act="relist">List again</button>' : ''}
    <div class="error-text" role="alert"></div>
  </section>`,
    'marketDetails',
  );
  dialog.dataset.listing = l.id;
  dialog.dataset.revision = l.revision;
  const box = dialog.querySelector('.chat');
  if (box) box.scrollTop = box.scrollHeight;
  if (refresh) {
    if (draft) {
      const next = dialog.querySelector('input[name=' + draft.name + ']');
      if (next) {
        next.value = draft.value;
        next.focus({ preventScroll: true });
      }
    }
    dialog.scrollTop = scroll;
  }
}

export function confirmMarket(mode, l, offer) {
  const [title, body] = {
    withdrawListing: [
      'Withdraw listing',
      'This removes the listing from the market and declines pending offers.',
    ],
    accept: [
      l.kind === 'free' ? 'Confirm recipient' : 'Accept offer',
      l.kind === 'free'
        ? `Give this item to ${esc(offer?.name)}? Other pending requests will be declined.`
        : `Reserve this item at ${offer ? price(l.kind, offer.amount) : ''}${l.kind === 'rental' && offer ? ` for ${offer.days} days (₹${(offer.amount * offer.days).toLocaleString('en-IN')} total)` : ''}? Other pending offers will be declined.`,
    ],
    cancel: ['Cancel reservation', 'This clears the chat and puts the item back on the market.'],
  }[mode];
  open(
    title + '?',
    `<p>${body}</p>
    <div class="error-text" role="alert"></div>
    <button class="primary full" data-act="marketAction" data-offer="${offer?.id ?? ''}" data-mode="${mode}" data-confirmed="yes">${title}</button>
    <button class="link" data-act="viewListing" data-id="${l.id}">Go back</button>`,
    'confirmMarket',
  );
}
