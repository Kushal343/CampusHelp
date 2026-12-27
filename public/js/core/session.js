import { Page } from './sections.js';
import { api } from '../api.js';
import { worker } from '../device.js';
import { closeNavigation } from '../features/navigation.js';
import { viewGroup } from '../features/groups.js';
import { startupFailure } from '../components/feedback.js';

export async function startSession(
  { state, signedIn, setPage, refresh, toast },
  events,
  { life, academics, market, requests, availability },
) {
  const targets = [
    ['life', 'lifeId', Page.life, life.view],
    ['academic', 'academicId', Page.academics, academics.view],
    ['listing', 'listingId', Page.market, market.view],
    ['group', 'planId', Page.groups, (id) => viewGroup(id, state().me)],
    ['request', 'request', Page.feed, requests.details],
  ];
  async function follow(source, initial) {
    for (const [query, field, page, show] of targets) {
      const id = initial ? Number(source.get(query)) : source[field];
      if (!Number.isSafeInteger(id) || id <= 0) continue;
      if (!initial) {
        closeNavigation();
        await refresh();
      }
      if (!signedIn()) return;
      if (initial) {
        history.replaceState(null, '', '/');
        setPage(page, query === 'group' ? 'My groups' : 'All');
      }
      await events.execute(async () => {
        if (initial && page === Page.life) await life.sync();
        if (initial && page === Page.academics) await academics.sync();
        await show(id);
      });
      return;
    }
  }
  try {
    const initial = await api('state');
    if (initial.demo && !initial.me && !localStorage.getItem('visited'))
      await api('demo', { id: 1 });
    localStorage.setItem('visited', '1');
    await refresh(true);
  } catch {
    startupFailure();
    return;
  }
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', (e) =>
      follow(e.data || {}, false).catch(() => toast('Could not open the notification.', true)),
    );
    worker().catch(() => {});
  }
  await follow(new URLSearchParams(location.search), true);
  const gpsPoll = () => {
    if (!events.busy) availability.updateGPS(true).catch(() => {});
  };
  gpsPoll();
  setInterval(gpsPoll, 60000);
  document.addEventListener('visibilitychange', gpsPoll);
  const poll = () => {
    if (signedIn() && !events.busy)
      refresh().catch(() => toast('Reconnecting to CampusHelp…', true));
  };
  setInterval(poll, 4000);
  window.addEventListener('focus', poll);
}
