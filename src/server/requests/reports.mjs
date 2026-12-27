import { fail, field } from '../validation.mjs';
import { reasons } from '../../../public/shared/handoffs.js';

export function fileReport({ get, run }, me, body, now) {
  if (!Number.isInteger(body.id) || !reasons.includes(body.reason))
    fail('Choose a request and reason.');
  const request = get(
    'SELECT owner,helper,state FROM campus_requests WHERE id=? AND campusId=?',
    body.id,
    me.campusId,
  );
  if (!request) fail('Request unavailable.', 404);
  const participant = [request.owner, request.helper].includes(me.id);
  const subject = request.owner === me.id ? request.helper : request.owner;
  if (!subject || (!participant && request.state !== 'open') || subject !== body.subject)
    fail('You cannot report this person on this request.', 403);
  const details = field(body.details, 'what happened', 600);
  const result = run(
    `INSERT INTO reports(request,reporter,subject,reason,details,created)
    VALUES(?,?,?,?,?,?) ON CONFLICT(request,reporter,subject) DO NOTHING`,
    body.id,
    me.id,
    subject,
    body.reason,
    details,
    now,
  );
  if (!result.changes) fail('You already reported this student for this request.', 409);
  return { id: result.lastInsertRowid };
}
