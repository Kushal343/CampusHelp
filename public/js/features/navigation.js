import { sections } from '../core/sections.js';
import { $, icon, logo, esc } from '../ui.js';

const sidebar = $('#sidebar');
const mobile = matchMedia('(max-width: 1000px)');
const compact = matchMedia('(max-width: 1179px)');
const preference = 'campushelp.sidebar';
let drawerOpen = false;

function group(title) {
  const links = sections
    .map(({ name, symbol, group }, index) =>
      group !== title
        ? ''
        : `<button data-act="tab" data-value="${index}" aria-label="${esc(name)}" title="${esc(name)}">
 ${icon(symbol, 20)}<span>${esc(name)}</span></button>`,
    )
    .join('');
  return `<div class="nav-group"><div class="nav-label">${title}</div>${links}</div>`;
}
function collapsed() {
  const choice = localStorage.getItem(preference);
  return !mobile.matches && (choice === null ? compact.matches : choice === 'collapsed');
}
export function syncToggle() {
  const small = collapsed();
  document.body.classList.toggle('nav-compact', small);
  const button = $('[data-act=toggleNav]');
  if (!button) return;
  const label = mobile.matches ? 'Open navigation' : small ? 'Expand sidebar' : 'Collapse sidebar';
  button.setAttribute('aria-expanded', String(mobile.matches ? drawerOpen : !small));
  button.setAttribute('aria-label', label);
  button.title = label;
}

function setDrawer(open) {
  drawerOpen = open;
  document.body.classList.toggle('nav-open', open);
  $('header').inert = open;
  $('main').inert = open;
  if (open) {
    sidebar.setAttribute('role', 'dialog');
    sidebar.setAttribute('aria-modal', 'true');
    sidebar.setAttribute('aria-label', 'Navigation');
  } else {
    for (const key of ['role', 'aria-modal', 'aria-label']) sidebar.removeAttribute(key);
  }
  syncToggle();
}
export function closeNavigation(restoreFocus = true) {
  if (!drawerOpen) return false;
  setDrawer(false);
  if (restoreFocus) $('[data-act=toggleNav]')?.focus({ preventScroll: true });
  return true;
}
export function toggleNavigation() {
  if (mobile.matches) {
    setDrawer(true);
    sidebar.querySelector('[aria-current=page]').focus();
  } else {
    localStorage.setItem(preference, collapsed() ? 'expanded' : 'collapsed');
    syncToggle();
  }
}
export function renderNavigation(signedIn, page, campus) {
  document.body.classList.toggle('with-sidebar', signedIn);
  if (!signedIn) {
    closeNavigation(false);
    sidebar.hidden = true;
    return '';
  }
  sidebar.hidden = false;
  if (sidebar.dataset.campus !== campus) {
    sidebar.dataset.campus = campus;
    sidebar.innerHTML = `<div class="sidebar-brand">${logo}<button aria-label="Close navigation" data-act="closeNav">${icon('x', 21)}</button></div>
   <nav aria-label="Main">${group('Requests')}${group('Explore')}</nav>
   <div class="sidebar-campus" title="BITS Pilani · ${campus} campus">${icon('university', 21)}<div>BITS Pilani<small>${campus} campus</small></div></div>`;
  }
  for (const button of sidebar.querySelectorAll('[data-act=tab]')) {
    if (Number(button.dataset.value) === page) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  return `<div class="page-heading">
   <button data-act="toggleNav" aria-controls="sidebar">${icon('panel-left', 21)}${icon('menu', 22)}</button>
   <span>${esc(sections[page].name)}</span>${logo}</div>`;
}
mobile.addEventListener('change', () => {
  const inside = sidebar.contains(document.activeElement);
  closeNavigation(false);
  syncToggle();
  if (inside && mobile.matches) $('[data-act=toggleNav]')?.focus();
});
compact.addEventListener('change', syncToggle);
document.addEventListener('keydown', (event) => {
  if (!drawerOpen) return;
  if (event.key === 'Escape') closeNavigation();
  if (event.key === 'Tab') {
    const buttons = sidebar.querySelectorAll('button');
    const first = buttons[0],
      last = buttons[buttons.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
});
