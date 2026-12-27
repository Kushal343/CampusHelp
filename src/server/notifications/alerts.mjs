import { validSubscription } from './push.mjs';
import { fail } from '../validation.mjs';
function payload(request, text, { lifeId, academicId, listingId, planId }) {
  if (lifeId) return { title: 'CampusHelp · Sports', body: 'You have a sports update.', lifeId };
  if (academicId)
    return { title: 'CampusHelp · Academics', body: 'You have a study update.', academicId };
  if (listingId)
    return {
      title: 'CampusHelp · Market',
      body: text.startsWith('Wishlist match')
        ? 'A student listed an item on your wishlist.'
        : 'You have a marketplace update.',
      listingId,
    };
  if (planId)
    return { title: 'CampusHelp', body: 'Your group has an update. Tap to view.', planId };
  return { title: 'CampusHelp', body: 'There’s an update on your request. Tap to view.', request };
}
export function createAlerts({ run }, push) {
  return function alertUser(
    id,
    request,
    text,
    { planId = null, listingId = null, sendPush = true, academicId = null, lifeId = null } = {},
  ) {
    run(
      'INSERT INTO alerts(user,request,text,created,planId,listingId,academicId,lifeId) VALUES(?,?,?,?,?,?,?,?)',
      id,
      request,
      text,
      Date.now(),
      planId,
      listingId,
      academicId,
      lifeId,
    );
    if (!sendPush) return;

    void push.notify(id, payload(request, text, { lifeId, academicId, listingId, planId }), 300);
  };
}
export async function configurePush(push, me, b, token) {
  if (b.user !== me.id) fail('Account changed. Reopen notifications.', 409);
  if (b.disable) push.disable(token);
  else if (b.test) {
    if (!(await push.test(token)))
      fail('Push service unavailable. Check your connection or re-enable notifications.', 503);
  } else {
    if (!validSubscription(b.subscription))
      fail('This browser’s push subscription is unsupported.');
    push.subscribe(token, b.subscription);
  }
  return { ok: true };
}
