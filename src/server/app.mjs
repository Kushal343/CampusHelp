import { createRouter } from './routes.mjs';
import { createAlerts } from './notifications/alerts.mjs';
import { APP_ORIGIN, demo, TEST_DB } from './config.mjs';
import { openDatabase } from './db/database.mjs';
import { seed } from './db/seed.mjs';
import { createPush } from './notifications/push.mjs';
import { androidPush } from './notifications/android.mjs';
import { createMatching } from './matching/scheduler.mjs';
import { createAvailability } from './matching/availability.mjs';
import { createSchedules } from './matching/schedules.mjs';
import { createGroups } from './requests/groups.mjs';
import { createMarket } from './requests/market.mjs';
import { createAcademics } from './requests/academics.mjs';
import { createCampusLife } from './requests/campus-life.mjs';
import { radius } from './matching/proximity.mjs';
import { createRequests } from './requests/service.mjs';
import { createPool } from './requests/pools.mjs';
import { createItems } from './requests/items.mjs';
import { createCommunity } from './requests/community.mjs';
import { getFeed } from './requests/feed.mjs';
import { createAuth } from './auth.mjs';

export function createApp({ serverless = false, background = () => {} } = {}) {
  const storage = openDatabase({ demo, memory: TEST_DB === 'memory' });
  const { db, run, get } = storage;
  const push = createPush(
    db,
    process.env.VAPID_SUBJECT || APP_ORIGIN || 'mailto:preview@example.invalid',
  );
  const android = androidPush(db);
  const notifyWeb = push.notify;
  push.notify = (...args) => {
    const delivery = Promise.all([notifyWeb(...args), android.notify(...args)]);
    if (serverless) background(delivery);
    return delivery;
  };
  const matching = createMatching(db, (user, row, until) => {
    const ttl = Math.floor((until - Date.now()) / 1000);
    if (ttl > 0)
      void push.notify(
        user,
        {
          title: 'Help needed near ' + row.pickup,
          body: 'Tap to see the request in CampusHelp.',
          request: row.id,
        },
        ttl,
      );
  });
  function clean() {
    matching.clean(Date.now());
    run('DELETE FROM sessions WHERE expires<=?', Date.now());
    run('DELETE FROM fixes WHERE expires<=?', Date.now());
  }
  if (!serverless) {
    clean();
    setInterval(clean, 60000).unref();
  }
  if (demo) seed(db);
  const schedules = createSchedules(storage);
  const alertUser = createAlerts(storage, push);
  const groups = createGroups(storage, (user, planId, text) =>
    alertUser(user, null, text, { planId }),
  );
  function tick(now = Date.now()) {
    schedules.tick(now);
    groups.tick(now);
    matching.tick(now);
  }
  if (!serverless) {
    tick();
    setInterval(tick, 1000).unref();
  }

  const authenticate = createAuth(storage);
  const location = createAvailability(storage, matching);
  const requests = createRequests(storage, matching, alertUser);
  const acceptPool = createPool(storage, matching, alertUser);
  const items = createItems(storage, alertUser);
  const community = createCommunity(storage);
  const life = createCampusLife(storage, (user, lifeId, text) =>
    alertUser(user, null, text, { lifeId }),
  );
  const academics = createAcademics(storage, (user, academicId, text) =>
    alertUser(user, null, text, { academicId }),
  );
  const market = createMarket(storage, (user, listingId, text, sendPush) =>
    alertUser(user, null, text, { listingId, sendPush }),
  );
  if (!serverless) {
    market.remind(Date.now());
    setInterval(() => market.remind(Date.now()), 60000).unref();
    requests.remind(Date.now());
    setInterval(() => requests.remind(Date.now()), 60000).unref();
  }
  function state(me, token) {
    const now = Date.now();
    const fix = get('SELECT * FROM fixes WHERE user=? AND expires>?', me.id, now);
    const gps = fix
      ? { places: JSON.parse(fix.matched), expires: fix.expires, local: fix.token === token }
      : null;

    const settings = matching.status(me, now);
    return {
      demo,
      me,
      ...getFeed(storage, me, now),
      plans: groups.list(me),
      ...market.list(me),
      academicVersion: academics.version(me),
      lifeVersion: life.version(me),
      schedules: schedules.list(me),
      gps,
      radius,
      ...settings,
      areaActive: !!gps || settings.checkinEnd > now,
      pushEnabled: push.enabled(token),
      androidPush: android.status(token),
      blocked: storage.all('SELECT subject FROM blocks WHERE actor=?', me.id).map((r) => r.subject),
      pushKey: push.publicKey,
    };
  }

  const router = createRouter({
    storage,
    authenticate,
    android,
    state,
    push,
    requests,
    groups,
    market,
    academics,
    life,
    schedules,
    location,
    community,
    acceptPool,
    items,
  });
  if (!serverless) return router;
  let lastClean = 0;
  function maintain(now = Date.now()) {
    if (now - lastClean >= 60000) {
      clean();
      lastClean = now;
    }
    tick(now);
    requests.remind(now);
    market.remind(now);
  }
  function nextDue() {
    return get(`SELECT min(due) due FROM (
      SELECT min(due) due FROM waves UNION ALL
      SELECT min(nextAt) FROM schedules UNION ALL
      SELECT min(dueAt) FROM requests WHERE state='accepted' AND borrowedAt IS NOT NULL AND remindedAt IS NULL UNION ALL
      SELECT min(dueAt) FROM offers WHERE status='accepted' AND remindedAt IS NULL
    )`).due;
  }
  return { router, maintain, nextDue };
}
