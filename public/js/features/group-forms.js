import { campusTime, day, minute, money, cartCost, planName } from '../../shared/groups.js';
import { esc, icon, open, submit, placeInput } from '../ui.js';

export function chooseGroup() {
  open(
    'Start a group',
    `<div class="group-menu">
  ${[
    ['cab', 'car', 'Cab sharing', 'Share a ride to or from campus'],
    ['order', 'shopping-basket', 'Group order', 'Combine orders and split the delivery fee'],
    ['route', 'repeat-2', 'Recurring route', 'Share a regular trip between campus landmarks'],
  ]
    .map(
      ([kind, ico, title, hint]) =>
        `<button data-act="${kind === 'route' ? 'newRoute' : 'newGroup'}" data-kind="${kind}"><span class="symbol">${icon(ico, 22)}</span><span><b>${title}</b><small>${hint}</small></span>${icon('chevron-right')}</button>`,
    )
    .join('')}</div>`,
    'groupMenu',
  );
}

function cartRow(line = {}) {
  return `<div class="cart-row">
    <label>Item<input name="item" maxlength="70" required value="${esc(line.name)}" placeholder="Item or variant"></label>
    <label>Qty<input name="quantity" type="number" required min="1" max="50" value="${line.quantity ?? 1}"></label>
    <label>Each (₹)<input name="price" type="number" min="1" max="100000" required value="${line.price ?? ''}"></label>
    <button type="button" data-act="removeLine" aria-label="Remove item">${icon('x', 16)}</button></div>`;
}
function cartEditor(lines = [{}]) {
  return `<fieldset class="cart-editor"><legend>Your items</legend><div class="cart-lines">${lines.map(cartRow).join('')}</div>
    <div class="meta"><button type="button" class="help" data-act="addLine">${icon('plus', 15)}Add item</button><output>Items · ${money(cartCost(lines.filter((x) => x.price)) * 100)}</output></div></fieldset>`;
}
function readCart(form) {
  return [...form.querySelectorAll('.cart-row')].map((row) => ({
    name: row.querySelector('[name=item]').value,
    price: Number(row.querySelector('[name=price]').value),
    quantity: Number(row.querySelector('[name=quantity]').value),
  }));
}
export function updateCart(form, button) {
  const lines = form.querySelector('.cart-lines');
  if (button?.dataset.act === 'addLine' && lines.children.length < 10)
    lines.insertAdjacentHTML('beforeend', cartRow());
  if (button?.dataset.act === 'removeLine' && lines.children.length > 1)
    button.closest('.cart-row').remove();
  form.querySelector('[data-act=addLine]').disabled = lines.children.length >= 10;
  form.querySelector('output').textContent = 'Items · ' + money(cartCost(readCart(form)) * 100);
}

export function newGroup(kind) {
  const cab = kind === 'cab',
    now = Date.now();
  open(
    cab ? 'Share a cab' : 'Start a group order',
    `<form data-form="group" data-kind="${kind}" data-mode="create">
    ${cab ? `<label>Direction<select name="direction"><option value="out">From campus</option><option value="in">To campus</option></select></label>` : ''}
    <label>${cab ? 'City stop' : 'Shop or restaurant'}<input name="title" maxlength="60" required placeholder="${cab ? 'e.g. Railway station' : 'e.g. Campus bakery'}"></label>
    <label>${cab ? 'Campus stop' : 'Collect at'}${placeInput('landmark', cab ? 'Main Gate' : null)}</label>
    <label>${cab ? 'Departure' : 'Order cutoff'} (IST)<input type="datetime-local" required name="when" min="${campusTime(now + minute)}" max="${campusTime(now + 60 * day)}" value="${campusTime(now + (cab ? 120 : 60) * minute)}"></label>
    <div class="pair"><label>${cab ? 'Seats incl. you' : 'People incl. you'}<input required type="number" min="2" max="${cab ? 8 : 30}" name="capacity" value="${cab ? 4 : 6}"></label>
    <label>${cab ? 'Total fare (₹)' : 'Delivery fee (₹)'}<input type="number" required min="0" max="100000" name="cost" placeholder="Total estimate"></label></div>
    ${cab ? '' : cartEditor()}
    <label>Public notes (optional)<textarea name="notes" rows="2" maxlength="280" placeholder="${cab ? 'Meeting spot, luggage allowance…' : 'Menu details, pickup instructions…'}"></textarea></label>
    <small>Everyone signed in can see the listing. Keep phone numbers and exact addresses private. ${cab ? 'Arrange the booking' : 'Place the order'} and settle costs directly. Joining closes at the selected time.</small>
    ${submit(cab ? 'Post cab share' : 'Post group order', 'send')}</form>`,
    'newGroup',
  );
}

export function orderCart({ plan, members }, me) {
  const mine = members?.find((x) => x.user === me.id);
  open(
    mine ? 'Edit my items' : 'Join group order',
    `<form data-form="group" data-mode="${mine ? 'edit' : 'join'}" data-id="${plan.id}" data-kind="order">
    <strong>${esc(plan.title)} · ${esc(plan.landmark)}</strong>
    ${cartEditor(mine?.cart)}
    <small>Only you and the organizer see your items. The ${money(plan.cost * 100)} delivery fee is divided equally at closing. Confirm prices with the organizer.</small>
    ${submit(mine ? 'Save items' : 'Join order', 'check')}</form>`,
    'cart',
  );
}
export function groupValues(form) {
  const data = Object.fromEntries(new FormData(form));
  const values = { action: form.dataset.mode, kind: form.dataset.kind };
  if (values.action === 'create') {
    Object.assign(values, {
      title: data.title,
      landmark: data.landmark,
      deadline: Date.parse(data.when + ':00+05:30'),
      inbound: data.direction === 'in',
      capacity: Number(data.capacity),
      cost: Number(data.cost),
      notes: data.notes,
    });
  } else values.id = Number(form.dataset.id);
  if (values.kind === 'order') values.cart = readCart(form);
  return values;
}

export function confirmGroup(plan, action) {
  const [title, description] = {
    leave: ['Leave group', 'Your spot will be released and your messages and items removed.'],
    lock: [
      'Close joining',
      'This fixes the cost split. Members will no longer be able to join, leave or change their items.',
    ],
    cancel: ['Cancel group', 'All members will be notified and the group chat will be deleted.'],
    complete: [
      'Mark complete',
      'Settle costs directly before closing. Completing deletes the group chat.',
    ],
  }[action];
  open(
    title + '?',
    `<p><b>${esc(planName(plan))}</b></p><p>${description}</p>
  <button class="primary full" data-act="groupAction" data-id="${plan.id}" data-mode="${action}">${title}</button>
  <button class="link" data-act="viewGroup" data-id="${plan.id}">Go back</button>`,
    'confirm',
  );
}
