import { courseKey, subjects, times, modes, teamTypes } from '../../../public/shared/academics.js';
import { field, fail } from '../validation.mjs';

function choice(value, values) {
  if (!values.includes(value)) fail('Choose a valid option.');
  return value;
}
function integer(value, min, max) {
  const n = Number(value);
  if (!['number', 'string'].includes(typeof value) || !Number.isInteger(n) || n < min || n > max)
    fail(`Choose a number from ${min} to ${max}.`);
  return n;
}
export function saveAcademicPost({ run, get }, author, input, now) {
  const kind = choice(input.kind, Object.keys(subjects));
  const course = courseKey(field(input.course, 'course or subject', 60));
  const title = field(input.title, 'title', 100);
  const body = field(input.body, 'description', 2000);
  if (
    kind === 'partner' &&
    get(
      'SELECT id FROM academic_posts WHERE author=? AND kind=? AND course=? AND closed=0',
      author,
      kind,
      course,
    )
  )
    fail('You already have a post of this type for that course. Open it in My posts.', 409);
  const extra = {};
  if (kind === 'partner') {
    extra.capacity = 2;
    extra.availability = choice(input.availability, times);
    extra.mode = choice(input.mode, modes);
  }
  if (kind === 'project') {
    extra.teamType = choice(input.teamType, teamTypes);
    extra.skills = field(input.skills, 'skills needed', 120);
    extra.capacity = integer(input.capacity, 2, 20);
  }
  const columns = { author, kind, course, title, body, created: now, ...extra };
  const id = Number(
    run(
      `INSERT INTO academic_posts (revision,${Object.keys(columns)}) VALUES ((SELECT coalesce(max(revision),0)+1 FROM academic_posts),${Object.keys(columns).map(() => '?')})`,
      ...Object.values(columns),
    ).lastInsertRowid,
  );
  run("INSERT INTO academic_members VALUES(?,?,'joined','')", id, author);
  return id;
}
