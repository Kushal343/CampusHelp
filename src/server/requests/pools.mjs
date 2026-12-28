import { onRoute } from '../../../public/shared/campus.js';
import { maxPool, poolKey } from '../../../public/shared/services.js';
import { fail } from '../validation.mjs';

export function createPool({ get, run, transaction }, matching, notify) {
  return function acceptPool(me, { ids }, now) {
    if (
      !Array.isArray(ids) ||
      ids.length < 2 ||
      ids.length > maxPool ||
      !ids.every(Number.isSafeInteger) ||
      new Set(ids).size !== ids.length
    )
      fail('Select two to five different requests.');
    const { poolId, rows } = transaction(() => {
      const trip = matching.status(me, now).availability;
      if (ids.length > (trip.capacity ?? maxPool)) fail('This exceeds your trip capacity.');
      const rows = ids.map((id) =>
        get('SELECT * FROM campus_requests WHERE id=? AND campusId=?', id, me.campusId),
      );
      if (rows.some((row) => !row || row.state !== 'open' || row.expires <= now))
        fail('A request is no longer open. Review the pool again.', 409);
      if (rows.some((row) => row.owner === me.id)) fail('You cannot accept your own request.', 403);
      if (
        rows.some((row) =>
          get(
            'SELECT 1 FROM blocks WHERE (actor=? AND subject=?) OR (actor=? AND subject=?)',
            me.id,
            row.owner,
            row.owner,
            me.id,
          ),
        )
      )
        fail('Contact is unavailable.', 403);
      const key = poolKey(rows[0]);
      if (!key || rows.some((row) => poolKey(row) !== key))
        fail('Choose deliveries from one area to the same destination.');
      if (
        trip.origin &&
        rows.some((row) => !onRoute(trip, row) || !trip.preferences.includes(row.category))
      )
        fail('Choose deliveries that match your trip.');
      const { lastInsertRowid: poolId } = run(
        'INSERT INTO pools(helper,created) VALUES(?,?)',
        me.id,
        now,
      );
      for (const row of rows) {
        run(
          "UPDATE requests SET state='accepted',helper=?,poolId=? WHERE id=?",
          me.id,
          poolId,
          row.id,
        );
      }
      if (trip.origin)
        run(
          "UPDATE availability SET mode='busy',origin=NULL,destination=NULL,until=NULL WHERE user=?",
          me.id,
        );
      return { poolId, rows };
    });
    for (const r of rows)
      notify(r.owner, r.id, me.name + ' agreed to help with “' + r.title + '” on a pooled trip.');
    return { poolId };
  };
}
