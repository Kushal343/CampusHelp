import { esc, icon } from '../ui.js';

export function filterBar(labels, active, { symbols = {}, classes = '', sort = '' } = {}) {
  const buttons = labels.map((label) => {
    const selected = label === active;
    const symbol = Object.hasOwn(symbols, label) ? symbols[label] : null;
    return `<button type="button" data-act="filter" data-value="${esc(label)}" aria-pressed="${selected}" class="chip${selected ? ' selected' : ''}">${symbol ? icon(symbol, 16) : ''}${esc(label)}</button>`;
  });
  return `<div class="tools"><div class="filters ${classes}" role="group" aria-label="Filter posts">${buttons.join('')}</div>${sort}</div>`;
}
export function searchField(label, placeholder) {
  return `<label class="board-search">${icon('search', 19)}<input name="itemSearch" type="search" aria-label="${esc(label)}" placeholder="${esc(placeholder)}"></label>`;
}
export function emptyState(symbol, title, hint = '', action = '', label = '') {
  return `<section class="empty"><span class="empty-icon">${icon(symbol, 26)}</span><h3>${esc(title)}</h3>
 ${hint ? `<small>${esc(hint)}</small>` : ''}
 ${action ? `<button class="help" data-act="${action}">${esc(label)}</button>` : ''}</section>`;
}
export function loadingCards() {
  return `<div class="grid skeleton" role="status" aria-label="Loading posts">${'<div aria-hidden="true"><i></i><i></i><i></i><i></i></div>'.repeat(3)}</div>`;
}
