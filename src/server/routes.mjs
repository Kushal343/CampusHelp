import { demo, GOOGLE_CLIENT_ID } from './config.mjs';
import { fail } from './validation.mjs';
import { saveLimits } from './matching/limits.mjs';
import { fileReport } from './requests/reports.mjs';
import { configurePush } from './notifications/alerts.mjs';
export function createRouter({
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
}) {
  const { run } = storage;
  const endpoints = new Map(
    [
      ['market', market.action],
      ['academics', academics.action],
      ['life', life.action],
      ['groups', groups.action],
      ['schedules', schedules.action],
      ['availability', location.availability],
      ['invite-limits', (me, b) => saveLimits(storage, me, b)],
      ['rating', community.rate],
      ['helper-profile', community.profile],
      ['leaderboard', community.leaderboard],
      ['leaderboard-membership', community.membership],
      ['request', requests.post],
      ['pool', acceptPool],
      ['items', items],
      ['action', requests.action],
      ['report', (me, b, now) => fileReport(storage, me, b, now)],
    ].map(([name, handler]) => ['/api/' + name, handler]),
  );
  return async function api(path, b, req, res) {
    const { response, me, token } = await authenticate(path, b, req, res);
    if (response) return response;
    const now = Date.now();
    if (!me) {
      if (path === '/api/state') return { demo, me: null, googleClientId: GOOGLE_CLIENT_ID };
      fail('Please sign in again.', 401);
    }

    if (path === '/api/profile') return location.profile(me, b, now);
    if (!me.name) {
      if (path === '/api/state') return { demo, me };
      fail('Finish your profile first.', 403);
    }
    run("UPDATE requests SET state='expired' WHERE state='open' AND expires<=?", now);

    schedules.tick(now);
    if (path === '/api/state' || path === '/api/groups') groups.tick(now);

    if (/^\/api\/market-photo\/\d+$/.test(path))
      return market.photo(me, Number(path.slice('/api/market-photo/'.length)));

    if (path === '/api/state') {
      requests.remind(now);
      market.remind(now);
      return state(me, token);
    }
    if (path === '/api/gps') return location.gps(me, b, token, now);

    if (path === '/api/push') return configurePush(push, me, b, token);
    if (path === '/api/android-push') return android.configure(me, b, token);
    if (path === '/api/block') {
      if (
        !Number.isSafeInteger(b.subject) ||
        b.subject === me.id ||
        !storage.get('SELECT 1 FROM users WHERE id=? AND campusId=?', b.subject, me.campusId)
      )
        fail('Invalid student.');
      if (b.undo === true) run('DELETE FROM blocks WHERE actor=? AND subject=?', me.id, b.subject);
      else run('INSERT OR IGNORE INTO blocks VALUES(?,?)', me.id, b.subject);
      return { ok: true };
    }
    if (path === '/api/read') {
      run('UPDATE alerts SET seen=1 WHERE user=? AND id<=?', me.id, Number(b.through));
      return { ok: true };
    }

    const handler = endpoints.get(path);
    if (!handler) fail('Unknown action.', 404);
    return handler(me, b, now);
  };
}
