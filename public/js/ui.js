import { campuses } from '../shared/campuses.js';
export let activeCampus;
export function setCampus(id) {
  activeCampus = campuses[id];
}
export const $ = (s) => document.querySelector(s);
export const dialog = $('dialog');
export const esc = (x) =>
  String(x ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export const icon = (name, size = 18) =>
  `<svg width="${size}" height="${size}" aria-hidden="true"><use href="/assets/icons.svg?v=7#${name}"/></svg>`;
export const first = (name) => esc(name.split(/\s+/)[0]);
export const avatar = (u) =>
  `<span class="avatar ${u.avatar === null ? 'initials' : 'face' + u.avatar}">${u.avatar === null ? esc(u.name.slice(0, 1).toUpperCase()) : ''}</span>`;
export const logo = `<button class="logo" aria-label="CampusHelp" data-act="home"><span>${icon('hand-heart', 27)}</span><b>CampusHelp</b></button>`;
export const label = {
  open: 'Open',
  accepted: 'In progress',
  cancelled: 'Cancelled',
  completed: 'Completed',
  expired: 'Expired',
};
export const age = (t) => {
  const m = Math.max(0, Math.floor((Date.now() - t) / 60000));
  return m < 1
    ? 'Just now'
    : m < 60
      ? m + ' min ago'
      : m < 1440
        ? Math.floor(m / 60) + ' hr ago'
        : Math.floor(m / 1440) + 'd ago';
};
export function options(list, value) {
  return list.map((x) => `<option ${x === value ? 'selected' : ''}>${esc(x)}</option>`).join('');
}
export function placeInput(key, value, placeholder = 'Choose a landmark') {
  return `<select name="${key}" required><option value="">${placeholder}</option>
    ${Object.entries(activeCampus.areas)
      .map(([name, list]) => `<optgroup label="${name}">${options(list, value)}</optgroup>`)
      .join('')}</select>`;
}
export function submit(name, ico = '') {
  return `<div class="error-text" role="alert"></div><button type="submit" class="primary full">${ico ? icon(ico) : ''}${name}</button>`;
}
export function open(title, content, type) {
  dialog.dataset.view = type;
  dialog.innerHTML = `<div class="dialog-head"><h2 id="dialogTitle">${esc(title)}</h2><button data-act="close" aria-label="Close">${icon('x', 22)}</button></div>${content}`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
