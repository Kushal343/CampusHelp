import { categories, nearby, onRoute } from '../../../public/shared/campus.js';
import { campuses } from '../../../public/shared/campuses.js';
import { distance, lifetime } from './proximity.mjs';
import { inviteSettings, invitationWindow } from './limits.mjs';

const minute = 60000,
  hour = 60 * minute;
const waves = [
  { at: 0, size: 3 },
  { at: 45000, size: 3 },
  { at: 90000, size: 5 },
];
const cutoff = 3 * minute;
const day = 24 * hour;
export function quiet(now) {
  const local = (now + 330 * minute) % day; // All three campuses use IST
  return local < 7 * hour || local >= 23 * hour;
}
export function createMatching(db, send) {
  const limits = inviteSettings(db);
  const pref = db.prepare(
    'SELECT mode,until,preferences,origin,destination,capacity,scheduleId FROM availability WHERE user=?',
  );
  const manual = db.prepare('SELECT duration FROM checkins WHERE user=?');
  const routes = db.prepare(`SELECT a.user,a.origin,a.destination,a.until,a.capacity,u.name,u.avatar
    FROM availability a JOIN users u ON u.id=a.user
    WHERE u.campusId=? AND a.mode='timed' AND a.until>? AND a.origin IS NOT NULL
      AND NOT EXISTS(SELECT 1 FROM requests r WHERE r.helper=a.user AND r.state='accepted' AND r.borrowedAt IS NULL AND r.itemDate IS NULL)
    ORDER BY a.until`);
  const candidates = db.prepare(`
    SELECT a.*,u.place,u.checked,COALESCE(c.duration,15) AS duration,
      l.dailyLimit,l.startHour,l.endHour,l.cooldown,
      f.matched,f.expires AS gpsEnd,
      (SELECT COUNT(*) FROM invitations i WHERE i.user=a.user AND sent>?) AS daily,
      (SELECT COUNT(*) FROM invitations i WHERE i.user=a.user AND sent>?) AS hourly,
      (SELECT MAX(sent) FROM invitations i WHERE i.user=a.user) AS lastAlert
    FROM availability a JOIN users u ON u.id=a.user
    LEFT JOIN invite_limits l ON l.user=a.user
    LEFT JOIN checkins c ON c.user=a.user LEFT JOIN fixes f ON f.user=a.user AND f.expires>?
    WHERE u.campusId=? AND (a.mode='on' OR (a.mode='timed' AND a.until>?)) AND a.user!=? AND a.user!=?
      AND NOT EXISTS(SELECT 1 FROM invitations i WHERE i.user=a.user AND i.request=?)
      AND NOT EXISTS(SELECT 1 FROM requests r WHERE r.state='accepted' AND r.helper=a.user AND r.borrowedAt IS NULL AND r.itemDate IS NULL)`);
  const due =
    db.prepare(`SELECT r.*,w.skip,w.due FROM waves w JOIN campus_requests r ON r.id=w.request
      WHERE w.due<=? ORDER BY w.due,r.id`);
  const remove = db.prepare('DELETE FROM waves WHERE request=?');
  const advance = db.prepare('UPDATE waves SET due=? WHERE request=?');
  const record = db.prepare('INSERT INTO invitations(user,request,sent) VALUES(?,?,?)');
  const inbox = db.prepare('INSERT INTO alerts(user,request,text,created) VALUES(?,?,?,?)');
  function rank(row, now) {
    const available = candidates.all(
      now - day,
      now - hour,
      now,
      row.campusId,
      now,
      row.owner,
      row.skip ?? 0,
      row.id,
    );
    const { coordinates } = campuses[row.campusId];
    const list = [];
    for (const u of available) {
      if (blocked.get(u.user, row.owner, row.owner, u.user)) continue;
      const window = invitationWindow(u, now);
      if (window.reason || row.created < window.start) continue;
      const prefs = JSON.parse(u.preferences);
      if (!prefs.includes(row.category)) continue;
      let metres, updated, expires;
      if (u.origin) {
        if (!onRoute(u, row)) continue;
        metres = distance(coordinates[u.origin], coordinates[row.pickup]);
        updated = u.updated;
        expires = u.until;
      } else if (u.matched) {
        // Classify by nearest-first order without saving precise user distances.
        const sorted = JSON.parse(u.matched);
        const position = sorted.indexOf(row.pickup);
        if (position < 0) continue;
        metres = (200 * position) / sorted.length;
        updated = u.gpsEnd - lifetime;
        expires = u.gpsEnd;
      } else {
        if (!u.checked || !nearby(u.place, row.pickup, row.campusId)) continue;
        metres = distance(coordinates[u.place], coordinates[row.pickup]);
        updated = u.checked;
        expires = updated + u.duration * minute;
      }
      const until = Math.min(
        expires,
        u.until ?? Infinity,
        row.expires,
        row.created + cutoff,
        window.end,
      );
      if (until <= now) continue;
      const exactRoute = u.origin === row.pickup && u.destination === row.meet;
      const score =
        (u.origin ? 500 : 0) +
        (exactRoute ? 100 : 0) -
        metres -
        ((now - updated) / minute) * 4 -
        u.daily * 50 -
        u.hourly * 50 +
        (Object.keys(categories).length - prefs.length) * 10;
      list.push({ user: u.user, until, score, last: u.lastAlert ?? 0 });
    }
    return list.sort((a, b) => b.score - a.score || a.last - b.last || a.user - b.user);
  }
  const blocked = db.prepare(
    'SELECT 1 FROM blocks WHERE (actor=? AND subject=?) OR (actor=? AND subject=?)',
  );
  function tick(now = Date.now()) {
    // Single Node process. Each wave, its account budgets and inbox entries commit together.
    for (const row of due.all(now)) {
      const elapsed = now - row.created;
      if (row.state !== 'open' || row.expires <= now || elapsed >= cutoff || quiet(now)) {
        remove.run(row.id);
        continue;
      }
      // A delayed server skips missed rounds instead of bursting all batches at once.
      const i = waves.findLastIndex((w) => elapsed >= w.at);
      if (i < 0) continue;
      let selected;
      db.exec('BEGIN IMMEDIATE');
      try {
        // Two function instances may receive the same wake-up.
        if (!db.prepare('SELECT 1 FROM waves WHERE request=? AND due=?').get(row.id, row.due)) {
          db.exec('COMMIT');
          continue;
        }
        selected = rank(row, now).slice(0, waves[i].size);
        if (waves[i + 1]) advance.run(row.created + waves[i + 1].at, row.id);
        else remove.run(row.id);
        for (const { user } of selected) {
          record.run(user, row.id, now);
          inbox.run(user, row.id, row.title + ' • ' + row.pickup + ' → ' + row.meet, now);
        }
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
      for (const { user, until } of selected) send(user, row, until);
    }
  }
  return {
    tick,
    resume(row, skip, now) {
      if (row.sample || quiet(now)) return;
      const next = waves.find((w) => row.created + w.at > now);
      if (next)
        db.prepare('INSERT OR REPLACE INTO waves VALUES(?,?,?)').run(
          row.id,
          row.created + next.at,
          skip,
        );
    },
    clean(now) {
      db.prepare(
        "UPDATE availability SET mode='busy',until=NULL,origin=NULL,destination=NULL WHERE until<=?",
      ).run(now);
      db.prepare('DELETE FROM invitations WHERE sent<=?').run(now - day);
    },
    status(me, now) {
      const a = pref.get(me.id);
      const active = a && (a.mode === 'on' || a.until > now);
      const duration = manual.get(me.id)?.duration ?? 15;
      return {
        availability: {
          mode: active ? a.mode : 'busy',
          until: active ? a.until : null,
          preferences: a ? JSON.parse(a.preferences) : Object.keys(categories),
          origin: active ? a.origin : null,
          destination: active ? a.destination : null,
          capacity: active && a.origin ? a.capacity : null,
          scheduleId: active && a.origin ? a.scheduleId : null,
        },
        checkinEnd: me.checked ? me.checked + duration * minute : 0,
        duration,
        trips: routes.all(me.campusId, now),
        quiet: quiet(now),
        limits: limits(me.id, now),
      };
    },
  };
}
