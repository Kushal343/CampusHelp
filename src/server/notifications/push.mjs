import webpush from 'web-push';

// Never POST to an arbitrary URL supplied by a browser.
const providers = [
  'fcm.googleapis.com',
  'updates.push.services.mozilla.com',
  'web.push.apple.com',
  'notify.windows.com',
];
export function validSubscription(s) {
  if (typeof s?.endpoint !== 'string' || s.endpoint.length > 2048 || !URL.canParse(s.endpoint))
    return false;
  const url = new URL(s.endpoint);
  if (
    url.protocol !== 'https:' ||
    url.port ||
    url.username ||
    url.password ||
    url.href !== s.endpoint ||
    !providers.some(
      (domain) =>
        url.hostname === domain ||
        (domain === 'notify.windows.com' && url.hostname.endsWith('.' + domain)),
    )
  )
    return false;
  if (
    typeof s.keys?.auth !== 'string' ||
    typeof s.keys?.p256dh !== 'string' ||
    !/^[\w-]{22}$/.test(s.keys.auth) ||
    !/^[\w-]{87}$/.test(s.keys.p256dh)
  )
    return false;
  try {
    webpush.generateRequestDetails(s, 'check', { vapidDetails: null });
    return true;
  } catch {
    return false;
  }
}

export function createPush(db, subject, send = webpush.sendNotification.bind(webpush)) {
  let keys = db.prepare('SELECT publicKey,privateKey FROM vapid WHERE id=1').get();
  if (!keys) {
    keys = webpush.generateVAPIDKeys();
    db.prepare('INSERT OR IGNORE INTO vapid VALUES(1,?,?)').run(keys.publicKey, keys.privateKey);
    keys = db.prepare('SELECT publicKey,privateKey FROM vapid WHERE id=1').get();
  }
  const vapidDetails = { subject, ...keys };
  const remove = db.prepare('DELETE FROM subscriptions WHERE token=? AND endpoint=?');
  async function deliver(row, message, ttl) {
    try {
      await send(JSON.parse(row.subscription), JSON.stringify(message), {
        vapidDetails,
        TTL: ttl,
        urgency: 'high',
        timeout: 10000,
      });
      return true;
    } catch (e) {
      if ([404, 410].includes(e.statusCode)) remove.run(row.token, row.endpoint);
      else console.warn('Web Push delivery failed', e.statusCode || 'connection error');
      return false;
    }
  }
  return {
    publicKey: keys.publicKey,
    enabled: (token) => Boolean(db.prepare('SELECT 1 FROM subscriptions WHERE token=?').get(token)),
    subscribe(token, sub) {
      db.prepare('INSERT OR REPLACE INTO subscriptions VALUES(?,?,?)').run(
        token,
        sub.endpoint,
        JSON.stringify(sub),
      );
    },
    disable: (token) => db.prepare('DELETE FROM subscriptions WHERE token=?').run(token),
    async test(token) {
      const sub = db.prepare('SELECT * FROM subscriptions WHERE token=?').get(token);
      return (
        sub &&
        deliver(
          sub,
          { title: 'CampusHelp', body: 'Test notification received. Push alerts are on.' },
          60,
        )
      );
    },
    async notify(user, message, ttl) {
      const rows = db
        .prepare(
          `SELECT p.* FROM subscriptions p JOIN sessions s ON p.token=s.token
        WHERE s.user=? AND s.expires>?`,
        )
        .all(user, Date.now());
      await Promise.all(rows.map((row) => deliver(row, message, ttl)));
    },
  };
}
