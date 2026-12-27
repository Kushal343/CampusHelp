import { Page } from './core/sections.js';
import { api, setViewer } from './api.js';
import { pushSupported } from './device.js';
import { $, dialog, setCampus } from './ui.js';
import { bindEvents } from './core/events.js';
import { createPages } from './core/pages.js';
import { startSession } from './core/session.js';
import { toast } from './components/feedback.js';
import { renderHeader } from './features/account.js';
import { closeNavigation } from './features/navigation.js';
import { refreshGroup } from './features/groups.js';
import { groupActions } from './features/group-actions.js';
import { marketActions } from './features/market-actions.js';
import { lifeActions } from './features/life-actions.js';
import { academicActions } from './features/academic-actions.js';
import { accountActions } from './features/account-actions.js';
import { availabilityActions } from './features/availability-actions.js';
import { requestActions } from './features/request-actions.js';

let data = {},
  revision = 0;
const view = {};
const state = () => data;
const signedIn = () => Boolean(data.me?.name);
const context = {
  state,
  signedIn,
  view,
  page: () => view.page,
  setPage,
  refresh,
  toast,
  render: () => pages.render(),
  refreshFeed: () => pages.refreshFeed(),
};
const groups = groupActions(context);
const account = accountActions(context);
const requests = requestActions(context);
const availability = availabilityActions(context);
const life = lifeActions(context);
const academics = academicActions(context);
const pages = createPages(context, { account, academics, life });
const market = marketActions({ ...context, controls: pages.marketSettings });
const events = bindEvents(context, [
  pages,
  account,
  requests,
  availability,
  groups,
  market,
  academics,
  life,
]);

function resetView(page = Page.feed, filter = 'All') {
  Object.assign(view, { page, filter, query: '', sort: 'Newest first' });
}
function setPage(page, filter) {
  const fromDrawer = closeNavigation(false);
  resetView(page, filter);
  pages.render();
  window.scrollTo(0, 0);
  if (fromDrawer) $('main').focus({ preventScroll: true });
}
function notify(alert) {
  if (
    !document.hidden &&
    !(data.pushEnabled && pushSupported && Notification.permission === 'granted')
  )
    toast(alert.text);
}
async function refresh(force = false) {
  const key = ++revision;
  const next = await api('state');
  if (key !== revision) return;
  const old = data;
  const changed = JSON.stringify(next) !== JSON.stringify(old);
  const switched = old.me?.id !== next.me?.id;
  data = next;
  setCampus(data.me?.campusId);
  setViewer(data.me?.id);
  if (switched || old.me?.hostel !== next.me?.hostel) life.reset();
  if (switched) {
    academics.reset();
    account.reset();
    dialog.close();
    closeNavigation(false);
    resetView();
  }
  if (force || switched || (!old.me?.name && signedIn())) pages.render();
  else if (signedIn()) {
    if (changed) {
      if (!$('.menu') || $('.menu').hidden) renderHeader(data, view.page);
      if (data.alerts[0]?.id > (old.alerts?.[0]?.id ?? 0) && !data.alerts[0].seen)
        notify(data.alerts[0]);
    }
    if ((changed || Math.floor(Date.now() / 4000) % 15 === 0) && !$('.sort select:focus'))
      pages.refreshFeed();
  }
  if (!signedIn()) return;
  if (changed) {
    requests.sync(old);
    availability.sync(old);
    await refreshGroup(data);
  }
  await market.sync();
  await academics.sync();
  await life.sync();
}
resetView();
startSession(context, events, { life, academics, market, requests, availability });
