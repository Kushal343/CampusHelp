import { onRoute } from '../../shared/campus.js';
import { groupDeliveries, maxPool, poolKey } from '../../shared/services.js';
import { $, esc, icon, open, submit } from '../ui.js';

function eligible(data, rows) {
  const a = data.availability;
  if (a.capacity === 1) return [];
  return groupDeliveries(
    rows.filter(
      (r) =>
        r.owner !== data.me.id &&
        (!a.origin || (onRoute(a, r) && a.preferences.includes(r.category))),
    ),
  );
}
export function poolSuggestions(data, rows) {
  const routes = eligible(data, rows).map(
    (
      group,
    ) => `<button class="pool-route" data-act="pool" data-ids="${group.map((r) => r.id).join(',')}">
    ${icon('bike', 22)}<span><b>${esc(poolKey(group[0]))}</b><small>${group.length} requests on this route</small></span>
    <strong>Plan a pool ${icon('chevron-right', 16)}</strong></button>`,
  );
  if (routes.length <= 2) return routes.join('');
  return (
    routes[0] +
    `<details class="more-pools"><summary>${routes.length - 1} more routes to pool</summary>${routes.slice(1).join('')}</details>`
  );
}
export function planPool(data, ids) {
  const [group] = eligible(
    data,
    data.requests.filter((r) => ids.includes(r.id)),
  );
  if (!group)
    return open(
      'Pool unavailable',
      '<p>There are fewer than two matching requests left.</p>',
      'gone',
    );
  const limit = data.availability.capacity ?? maxPool;
  open(
    'Pool requests',
    `<form data-form="pool" data-limit="${limit}">
    <strong>${esc(poolKey(group[0]))}</strong>
    <small>Choose 2–${limit} deliveries. Each has a separate chat, spending limit and handoff code.${data.availability.origin ? ' Accepting ends your shared trip.' : ''}</small>
    <div class="pool-list">${group
      .map(
        (
          r,
          i,
        ) => `<label><input type="checkbox" name="ids" data-limit="${r.spendLimit}" value="${r.id}" ${i < limit ? 'checked' : ''}>
    <span>${esc(r.title)}<small>${esc(r.pickup)} · ${esc(r.name)}</small><small>${esc(r.details)}</small></span><b>₹${r.spendLimit}</b></label>`,
      )
      .join('')}</div>
    <output aria-live="polite"></output>${submit('Accept pool', 'check')}</form>`,
    'pool',
  );
  updateSelection();
}
export function updateSelection() {
  const form = $('[data-form=pool]');
  const checked = [...form.querySelectorAll('input:checked')];
  const limit = Number(form.dataset.limit);
  form
    .querySelectorAll('input')
    .forEach((box) => (box.disabled = !box.checked && checked.length >= limit));
  form.querySelector('output').textContent =
    checked.length +
    ' selected · Up to ₹' +
    checked.reduce((sum, x) => sum + Number(x.dataset.limit), 0) +
    ' total';
  form.querySelector('button').disabled = checked.length < 2;
}
export function pooledTrips(rows, card) {
  const groups = new Map();
  for (const row of rows) {
    if (!row.poolId) continue;
    if (!groups.has(row.poolId)) groups.set(row.poolId, []);
    groups.get(row.poolId).push(row);
  }
  const rest = rows.filter((r) => !r.poolId);
  return (
    [...groups]
      .map(
        ([
          id,
          group,
        ]) => `<section class="pool-group"><h3>${icon('bike')} Pool #${id} · ${esc(poolKey(group[0]))}</h3>
    <div class="grid">${group.map(card).join('')}</div></section>`,
      )
      .join('') + (rest.length ? `<div class="grid">${rest.map(card).join('')}</div>` : '')
  );
}
