import { $, dialog, icon } from '../ui.js';
let timer;
export function toast(text, error = false) {
  const node = $('#toast');
  node.innerHTML = icon(error ? 'circle-alert' : 'circle-check', 19);
  node.append(document.createTextNode(text));
  node.className = error ? 'show error' : 'show';
  clearTimeout(timer);
  timer = setTimeout(() => (node.className = ''), 4500);
}
export function errorMessage(err) {
  const message =
    err.message === 'Failed to fetch' ? 'Connection lost. Please try again.' : err.message;
  const box = dialog.open ? $('dialog .error-text') : $('main .error-text');
  if (box) {
    box.textContent = message;
    box.scrollIntoView({ block: 'nearest' });
  } else if (dialog.open) {
    let banner = $('.dialog-error');
    if (!banner) {
      banner = document.createElement('p');
      banner.setAttribute('role', 'alert');
      banner.className = 'error-text dialog-error';
      $('.dialog-head').after(banner);
    }
    banner.textContent = message;
    banner.scrollIntoView({ block: 'nearest' });
  } else toast(message, true);
}
export function startupFailure() {
  $('main').innerHTML =
    `<div class="empty startup-error" role="alert"><span class="empty-icon">${icon('circle-alert', 26)}</span>
 <h3>Couldn’t open CampusHelp</h3><small>Check your connection and try again.</small>
 <button class="help" data-act="reload">${icon('refresh-cw', 16)}Try again</button></div>`;
}
