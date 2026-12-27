import { openDatabase } from '../src/server/db/database.mjs';

import { campuses } from '../public/shared/campuses.js';
const [target, action, ...args] = process.argv.slice(2);
const [id, campus = 'HYD'] = action === 'list' ? [null, ...args] : args;
if (
  !Object.hasOwn(campuses, campus) ||
  !['preview', 'live'].includes(target) ||
  !['list', 'resolve', 'dismiss'].includes(action) ||
  (action !== 'list' && !/^[1-9]\d*$/.test(id))
) {
  console.error(
    'Usage: node scripts/reports.mjs preview|live list|resolve|dismiss [report-id] [HYD|GOA|PIL]',
  );
  process.exit(1);
}
const { db, all, run } = openDatabase({ demo: target === 'preview' });
try {
  if (action === 'list') {
    const rows = all(
      `SELECT r.*,q.title,q.campusId FROM reports r JOIN campus_requests q ON q.id=r.request
      WHERE q.campusId=? AND r.status='pending' ORDER BY r.created`,
      campus,
    );
    console.log(JSON.stringify(rows, null, 2));
  } else {
    const status = action === 'resolve' ? 'resolved' : 'dismissed';
    const updated = run(
      "UPDATE reports SET status=?,reviewed=? WHERE id=? AND status='pending' AND request IN (SELECT id FROM campus_requests WHERE campusId=?)",
      status,
      Date.now(),
      Number(id),
      campus,
    );
    if (!updated.changes) throw Error('No pending report with that ID.');
    console.log('Report ' + id + ' ' + status + '.');
  }
} finally {
  db.close();
}
