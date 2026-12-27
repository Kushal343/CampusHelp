import { Page, sections } from './sections.js';
import { itemBoard } from '../features/items.js';
import { groupsBoard } from '../features/groups.js';
import { $, dialog } from '../ui.js';
import { closeNavigation, toggleNavigation } from '../features/navigation.js';
import { renderHeader } from '../features/account.js';
import { feed } from '../features/feed.js';
import { lifeBoard } from '../features/campus-life.js';
import { marketBoard } from '../features/market.js';
import { academicBoard } from '../features/academics.js';
import { controls } from '../features/availability.js';
import { layout } from '../components/layout.js';
import { loadingCards } from '../components/board.js';

export function createPages({ state, view, signedIn, setPage }, { account, academics, life }) {
  function marketSettings() {
    return {
      filter: view.filter,
      query: view.query,
      category: $('[name=marketCategory]')?.value ?? '',
      sort: $('[name=marketSort]')?.value ?? 'Newest',
    };
  }
  function board() {
    const data = state();
    const { page, filter, sort, query } = view;
    switch (page) {
      case Page.life:
        return life.ready
          ? lifeBoard(life.posts, data.me, filter, query, life.sport())
          : loadingCards();
      case Page.academics:
        return academics.ready
          ? academicBoard(academics.posts, data.me.id, filter, query, academics.course())
          : loadingCards();
      case Page.market: {
        const settings = marketSettings();
        return marketBoard(data, filter, query, settings.category, settings.sort);
      }
      case Page.lost:
        return itemBoard(data, filter, query);
      case Page.groups:
        return groupsBoard(data, filter, query);
      default:
        return feed(data, page, filter, sort);
    }
  }
  function render() {
    renderHeader(state(), view.page);
    document.title = signedIn()
      ? sections[view.page].name + ' · CampusHelp'
      : 'CampusHelp · BITS Pilani';
    $('main').innerHTML = signedIn()
      ? layout(view.page, state(), academics.posts)
      : account.screen();
    if (!signedIn()) {
      if ($('main #google-signin')) account.googleLogin();
      return;
    }
    if ($('[name=itemSearch]')) $('[name=itemSearch]').value = view.query;
    refreshFeed();
  }
  function refreshFeed() {
    const root = $('#requests');
    if (!root) return;
    if (view.page === Page.groups) $('.board-search').hidden = view.filter === 'Recurring routes';
    if (view.page === Page.life) $('[name=lifeSport]').hidden = view.filter === 'Polls';
    if ($('#controls')) $('#controls').innerHTML = controls(state());
    const scroll = $('.filters')?.scrollLeft || 0;
    const expanded = $('.more-pools')?.open;
    const focused = document.activeElement.closest('.filters [data-value]')?.dataset.value;
    root.innerHTML = board();
    if (expanded && $('.more-pools')) $('.more-pools').open = true;
    if ($('.filters')) $('.filters').scrollLeft = scroll;
    if (focused)
      Array.from(root.querySelectorAll('.chip'))
        .find((b) => b.dataset.value === focused)
        ?.focus({ preventScroll: true });
  }
  const actions = {
    reload: () => location.reload(),
    toggleNav: toggleNavigation,
    closeNav: () => closeNavigation(),
    close: () => dialog.close(),
    home: () => (signedIn() ? setPage(Page.feed) : account.actions.resetEmail()),
    tab: async (button) => {
      const page = Number(button.dataset.value);
      setPage(page);
      if (page === Page.academics) await academics.sync();
      if (page === Page.life) await life.sync();
    },
    filter: (button) => {
      view.filter = button.dataset.value;
      if (view.page === Page.life && ['Polls', 'My activity'].includes(view.filter))
        $('[name=lifeSport]').value = '';
      if (view.page === Page.market && ['Wishlist', 'My activity'].includes(view.filter)) {
        view.query = '';
        $('[name=itemSearch]').value = '';
        $('[name=marketCategory]').value = '';
      }
      refreshFeed();
    },
  };
  return { actions, render, refreshFeed, marketSettings };
}
