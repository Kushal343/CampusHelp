import { fail } from '../validation.mjs';
import { nextOccurrence, minute } from '../../../public/shared/groups.js';
import { hasHandoff, validatePreferences, validateTrip } from './availability.mjs';

export function createSchedules({ all, get, run, transaction }) {
  function list(me) {
    return all('SELECT * FROM schedules WHERE user=? ORDER BY nextAt IS NULL,nextAt,id', me.id).map(
      (row) => ({
        ...row,
        weekdays: JSON.parse(row.weekdays),
        preferences: JSON.parse(row.preferences),
      }),
    );
  }
  function action(me, b, now) {
    if (b.action === 'create') {
      validateTrip(b, me.campusId);
      validatePreferences(b.preferences);
      const { weekdays, departure } = b;
      if (
        !Array.isArray(weekdays) ||
        !weekdays.length ||
        weekdays.length > 7 ||
        new Set(weekdays).size !== weekdays.length ||
        weekdays.some((n) => !Number.isInteger(n) || n < 0 || n > 6) ||
        typeof departure !== 'string' ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(departure)
      )
        fail('Select weekdays and a valid departure time.');
      if (get('SELECT COUNT(*) n FROM schedules WHERE user=?', me.id).n >= 10)
        fail('You can save ten recurring routes.');
      const next = nextOccurrence(weekdays, departure, now);
      const { lastInsertRowid: id } = run(
        `INSERT INTO schedules(user,origin,destination,weekdays,departure,duration,capacity,preferences,nextAt)
        VALUES(?,?,?,?,?,?,?,?,?)`,
        me.id,
        b.origin,
        b.destination,
        JSON.stringify(weekdays.sort()),
        departure,
        b.duration,
        b.capacity,
        JSON.stringify(b.preferences),
        next,
      );
      return { id };
    }
    if (!Number.isSafeInteger(b.id)) fail('Select a route.');
    const row = get('SELECT * FROM schedules WHERE id=? AND user=?', b.id, me.id);
    if (!row) fail('Route unavailable.', 404);
    return transaction(() => {
      if (b.action === 'pause' || b.action === 'delete') {
        run(
          "UPDATE availability SET mode='busy',origin=NULL,destination=NULL,until=NULL,scheduleId=NULL WHERE user=? AND scheduleId=?",
          me.id,
          b.id,
        );
        if (b.action === 'delete') run('DELETE FROM schedules WHERE id=?', b.id);
        else run('UPDATE schedules SET nextAt=NULL WHERE id=?', b.id);
      } else if ((b.action === 'resume' && !row.nextAt) || (b.action === 'skip' && row.nextAt)) {
        const next = nextOccurrence(
          JSON.parse(row.weekdays),
          row.departure,
          b.action === 'skip' ? row.nextAt : now,
        );
        run('UPDATE schedules SET nextAt=? WHERE id=?', next, b.id);
      } else fail('That schedule has changed.', 409);
      return { ok: true };
    });
  }
  function tick(now) {
    for (const route of all('SELECT * FROM schedules WHERE nextAt<=? ORDER BY nextAt,id', now)) {
      transaction(() => {
        if (!get('SELECT 1 FROM schedules WHERE id=? AND nextAt=?', route.id, route.nextAt)) return;
        const days = JSON.parse(route.weekdays);
        const duration = route.duration * minute;
        const next = nextOccurrence(days, route.departure, now);
        // After downtime only the current occurrence may still be live.
        const candidate = nextOccurrence(days, route.departure, now - duration);
        const start = candidate <= now && candidate >= route.nextAt ? candidate : route.nextAt;
        const until = start + duration;
        let status = 'Shared';
        if (until <= now) status = 'Missed';
        else if (
          hasHandoff(get, route.user) ||
          get(
            "SELECT 1 FROM availability WHERE user=? AND mode='timed' AND until>? AND origin IS NOT NULL",
            route.user,
            now,
          )
        )
          status = 'Skipped while helping or on a trip';
        else
          run(
            `INSERT OR REPLACE INTO availability(user,mode,until,preferences,origin,destination,updated,capacity,scheduleId)
          VALUES(?,'timed',?,?,?,?,?,?,?)`,
            route.user,
            until,
            route.preferences,
            route.origin,
            route.destination,
            start,
            route.capacity,
            route.id,
          );
        run(
          'UPDATE schedules SET nextAt=?,lastRun=?,lastStatus=? WHERE id=?',
          next,
          start,
          status,
          route.id,
        );
      });
    }
  }
  return { action, list, tick };
}
