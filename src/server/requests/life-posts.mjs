import { sports, levels, playTimes, lifeKinds } from '../../../public/shared/campus-life.js';
import { campusTime } from '../../../public/shared/groups.js';
import { fail, field, landmark } from '../validation.mjs';

function choice(value, allowed) {
  if (!allowed.includes(value)) fail('Select a valid option.');
  return value;
}
function count(value, min, max) {
  const n = Number(value);
  if (!['string', 'number'].includes(typeof value) || !Number.isInteger(n) || n < min || n > max)
    fail(`Choose a player count between ${min} and ${max}.`);
  return n;
}
function future(value, now) {
  const time = field(value, 'date and time', 16);
  const timestamp = Date.parse(time + ':00+05:30');
  if (!Number.isFinite(timestamp) || campusTime(timestamp) !== time || timestamp <= now)
    fail('Choose a future time in IST.');
  return timestamp;
}
function poll(me, b, now) {
  const scope = choice(b.scope, ['campus', 'hostel']);
  if (scope === 'hostel' && !me.hostel) fail('Add your hostel in Edit profile first.');
  if (!Array.isArray(b.choices) || b.choices.length < 2 || b.choices.length > 6)
    fail('Enter two to six choices.');
  const choices = b.choices.map((c) => field(c, 'poll choice', 80).replace(/\s+/g, ' '));
  if (new Set(choices.map((c) => c.toUpperCase())).size !== choices.length)
    fail('Each poll choice must be different.');
  return {
    hostel: scope === 'hostel' ? me.hostel : null,
    choices: JSON.stringify(choices),
    deadline: future(b.deadline, now),
  };
}
function game(kind, b, now, campusId) {
  const base = {
    sport: choice(b.sport, sports),
    level: choice(b.level, levels),
    place: landmark(b.place, campusId),
  };
  if (kind === 'partner')
    return { ...base, availability: choice(b.availability, playTimes), capacity: 2, reserved: 1 };
  const capacity = count(b.capacity, 2, 50);
  return {
    ...base,
    starts: future(b.starts, now),
    capacity,
    reserved: count(b.reserved, 1, capacity - 1),
  };
}
export function postLife(run, me, b, now) {
  const kind = choice(b.kind, Object.keys(lifeKinds));
  const values = {
    host: me.id,
    kind,
    title: field(b.title, kind === 'poll' ? 'question' : 'title', 120),
    body: b.body ? field(b.body, 'details', 800) : '',
    created: now,
    ...(kind === 'poll' ? poll(me, b, now) : game(kind, b, now, me.campusId)),
  };
  const keys = Object.keys(values);
  return Number(
    run(
      `INSERT INTO life_posts(revision,${keys}) VALUES((SELECT coalesce(max(revision),0)+1 FROM life_posts),${keys.map(() => '?')})`,
      ...Object.values(values),
    ).lastInsertRowid,
  );
}
