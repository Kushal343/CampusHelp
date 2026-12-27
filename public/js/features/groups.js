import { filterBar, emptyState } from '../components/board.js';
import { displayTime, activePlan, planName, money, share } from '../../shared/groups.js';
import { esc, avatar, icon, open, dialog } from '../ui.js';
import { routeBoard } from './schedules.js';
import { api } from '../api.js';

const filters = ['All', 'Cab sharing', 'Group orders', 'My groups', 'Recurring routes'];
const badge = (p) =>
  `<span class="badge ${p.kind}">${p.kind === 'cab' ? icon('car', 16) + 'Cab sharing' : icon('shopping-basket', 16) + 'Group order'}</span>`;
const status = (p) =>
  p.state === 'open'
    ? p.size === p.capacity
      ? 'Full'
      : p.capacity - p.size + ' left'
    : {
        locked: 'Joining closed',
        cancelled: 'Cancelled',
        completed: 'Completed',
        expired: 'Expired',
      }[p.state];
const costName = (p) => (p.kind === 'cab' ? 'Total fare' : 'Delivery fee');
function card(p, me) {
  const cab = p.kind === 'cab';
  const shareCount = Math.min(p.capacity, p.size + (p.joined ? 0 : 1));
  return `<article data-id="${p.id}" class="plan-card">
    <div class="meta">${badge(p)}<span class="time">${icon('users-round', 16)}${p.size}/${p.capacity} · ${status(p)}</span></div>
    <h3><button class="title" data-act="viewGroup">${esc(planName(p))}</button></h3>
    <div class="plan-info">
      <div>${icon('calendar-clock', 16)}${cab ? 'Leaves' : 'Closes'} ${displayTime(p.deadline)}</div>
      ${cab ? '' : `<div>${icon('map-pin', 16)}Collect at ${esc(p.landmark)}</div>`}
      <div>${icon(cab ? 'car' : 'shopping-basket', 16)}${costName(p)} · ${money(p.cost * 100)}</div>
    </div>
    <div class="estimate">${p.joined && (p.cost * 100) % shareCount ? '≈ ' : ''}${money(p.joined ? Math.round((p.cost * 100) / shareCount) : share(p.cost, shareCount, shareCount - 1))} ${cab ? 'per rider' : 'delivery per person'}${p.state === 'open' && !p.joined && p.size < p.capacity ? ' if you join' : ''}</div>
    <div class="card-footer"><div class="person">${avatar(p)}<div><b>${me.id === p.host ? 'You' : esc(p.name)}</b><small>${p.joined && me.id !== p.host ? 'Joined' : 'Organizer'}</small></div></div>
    <button class="help" data-act="viewGroup">${p.joined ? 'View group' : p.size === p.capacity ? 'View details' : cab ? 'View ride' : 'View order'}</button></div>
  </article>`;
}
export function groupsBoard(data, filter, query) {
  const tabs = filterBar(filters, filter, { symbols: { 'Recurring routes': 'repeat-2' } });
  if (filter === 'Recurring routes') return tabs + routeBoard(data);
  const rows = data.plans.filter(
    (p) =>
      (filter === 'My groups'
        ? p.joined
        : p.state === 'open' &&
          (filter === 'All' || p.kind === (filter === 'Cab sharing' ? 'cab' : 'order'))) &&
      [p.title, p.landmark, p.notes].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    tabs +
    (rows.length
      ? `<div class="grid">${rows.map((p) => card(p, data.me)).join('')}</div>`
      : emptyState(
          'users-round',
          'No matching groups',
          'Try another search or start a group.',
          'chooseGroup',
          'Start a group',
        ))
  );
}

function roster({ plan: p, members, total }, me) {
  return `<div class="group-roster"><strong>${p.kind === 'cab' ? 'Riders' : 'Group members'} · ${p.size}/${p.capacity}</strong>
    ${members
      .map(
        (
          m,
        ) => `<div><div class="meta"><b>${esc(m.name)}${m.user === p.host ? ' · Host' : m.user === me.id ? ' · You' : ''}</b>
      <b>${money(m.total ?? m.fee)}${m.total === undefined && p.kind === 'order' ? ' fee' : ''}</b></div>
      ${m.cart?.length ? `<small>${m.cart.map((i) => `${i.quantity} × ${esc(i.name)} (${money(i.price * 100)} each)`).join('<br>')}<br>Delivery share · ${money(m.fee)}</small>` : ''}
    </div>`,
      )
      .join('')}
    ${total !== undefined ? `<div class="meta"><b>Group total</b><b>${money(total)}</b></div>` : ''}</div>`;
}
function chat(rows, me) {
  return `<small>Group chat · Visible to current and future members until the group closes.</small>
  <div class="chat">${rows.map((m) => `<div class="bubble ${m.user === me.id ? 'mine' : ''}"><b>${esc(m.name)}</b>${esc(m.body)}</div>`).join('')}</div>
  <form data-form="groupChat"><input name="body" autocomplete="off" required maxlength="500" aria-label="Group message" placeholder="Message the group…"><button class="primary" aria-label="Send group message">${icon('send')}</button></form>`;
}
function actions(p, host) {
  const canJoin = p.state === 'open' && p.size < p.capacity;
  if (!p.joined)
    return !canJoin
      ? '<small>All spots are taken.</small>'
      : p.kind === 'cab'
        ? `<button class="primary full" data-act="groupAction" data-mode="join">Join cab · Est. ${money(share(p.cost, p.size + 1, p.size))}</button>`
        : '<button class="primary full" data-act="cart">Add my items</button>';
  if (!activePlan(p)) return '';
  const button = (mode, title, style = 'link danger') =>
    `<button class="${style}" data-act="confirmGroup" data-mode="${mode}">${title}</button>`;
  const edit =
    p.kind === 'order' && p.state === 'open'
      ? '<button data-act="cart" class="help">Edit my items</button>'
      : '';
  if (!host) return edit + (p.state === 'open' ? button('leave', 'Leave group') : '');
  return (
    edit +
    (p.state === 'open'
      ? button('lock', 'Close joining', 'primary full')
      : button('complete', 'Mark complete', 'primary full')) +
    button('cancel', 'Cancel group')
  );
}
export async function viewGroup(id, me, refresh = false) {
  const current = () =>
    dialog.open && dialog.dataset.view === 'group' && Number(dialog.dataset.group) === id;
  const details = await api('groups', { action: 'details', id });
  if (refresh && !current()) return;
  const { plan: p, messages } = details;
  const input = refresh && dialog.querySelector('[name=body]');
  const draft = input?.value,
    focused = document.activeElement === input,
    top = dialog.scrollTop;
  open(
    planName(p),
    `<section class="detail plan-detail" data-id="${id}">
    <div class="meta">${badge(p)}<b>${status(p)}</b></div>
    <div class="journey"><small>${p.kind === 'cab' ? 'Departure' : 'Cutoff'}</small><b>${displayTime(p.deadline)}</b>
    <small>${p.kind === 'cab' ? 'Campus stop' : 'Collection'}</small><b>${esc(p.landmark)}</b>
    <small>${costName(p)}</small><b>${money(p.cost * 100)} · ${p.size}/${p.capacity} joined</b></div>
    ${p.notes ? `<p>${esc(p.notes)}</p>` : ''}
    ${p.joined ? roster(details, me) : `<div class="person">${avatar(p)}<div><b>${esc(p.name)}</b><small>Organizer</small></div></div>`}
    ${activePlan(p) ? `<small>${p.state === 'open' ? 'Shares change until joining closes. ' : ''}Arrange ${p.kind === 'cab' ? 'the booking' : 'the order'} and payments directly. CampusHelp collects no money.</small>` : ''}
    ${p.joined && activePlan(p) ? chat(messages, me) : ''}
    <div class="error-text" role="alert"></div>
    ${actions(p, p.host === me.id)}
    </section>`,
    'group',
  );
  dialog.dataset.group = id;
  dialog.dataset.revision = p.revision;
  const box = dialog.querySelector('.chat');
  if (box) box.scrollTop = box.scrollHeight;
  if (refresh) {
    const next = dialog.querySelector('[name=body]');
    if (next && draft) next.value = draft;
    if (next && focused) next.focus({ preventScroll: true });
    dialog.scrollTop = top;
  }
}
export async function refreshGroup(data) {
  if (!dialog.open || dialog.dataset.view !== 'group') return;
  const id = Number(dialog.dataset.group);
  const plan = data.plans.find((p) => p.id === id);
  if (!plan) return open('Group unavailable', '<p>Joining has closed.</p>', 'gone');
  if (plan.revision !== Number(dialog.dataset.revision)) await viewGroup(id, data.me, true);
}
