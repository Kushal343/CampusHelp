import { filterBar, searchField, emptyState } from '../components/board.js';
import { subjects, courseKey, compatibility, full } from '../../shared/academics.js';
import { esc, avatar, icon, options } from '../ui.js';

export function courseList(posts) {
  return [...new Set(posts.map((p) => p.course))].sort();
}
export function academicControls(posts) {
  return `<div class="market-search study-search">
 ${searchField('Search academics', 'Search courses, topics or skills')}
 <select name="academicCourse" aria-label="Filter by course"><option value="">All courses</option>${options(courseList(posts))}</select></div>`;
}
export function studyBadge(kind) {
  const [label, , symbol] = subjects[kind];
  return `<span class="badge study-${kind}">${icon(symbol, 16)}${label}</span>`;
}
export function postInfo(p) {
  return p.kind === 'partner'
    ? [p.availability, p.mode].join(' · ')
    : p.teamType + ' · ' + p.skills;
}
function card(p, me) {
  const own = p.author === me;
  const status =
    p.status === 'pending'
      ? 'Request sent'
      : p.status === 'declined'
        ? 'Declined'
        : p.kind === 'partner'
          ? full(p)
            ? 'Connected'
            : 'Available'
          : `${p.memberCount}/${p.capacity} joined`;
  return `<article class="study-card" data-id="${p.id}">
 <div class="meta">${studyBadge(p.kind)}<strong>${esc(p.course)}</strong></div>
 <h3><button class="title" data-act="viewAcademic">${esc(p.title)}</button></h3>
 <div class="study-info">${esc(postInfo(p))}</div>
 <p>${esc(p.preview)}</p>
 ${p.matches?.length ? `<div class="study-match">${icon('check', 16)}${p.matches.join(' · ')}</div>` : ''}
 <div class="card-footer"><div class="person">${avatar(p)}<div><b>${own ? 'You' : esc(p.name)}</b><small>${status}</small></div></div>
 <button class="help" data-act="viewAcademic">${own ? 'Manage' : p.status === 'joined' ? 'Open chat' : 'View details'}</button></div></article>`;
}
export function academicBoard(posts, me, filter, query, course) {
  const filters = ['All', ...Object.values(subjects).map((v) => v[0]), 'My posts', 'Joined'];
  const kind = Object.keys(subjects).find((k) => subjects[k][0] === filter);
  const mine = posts.filter((p) => p.author === me && p.kind === 'partner');
  const search = courseKey(query);
  const rows = posts
    .filter((p) => {
      if (course && p.course !== course) return false;
      if (kind && p.kind !== kind) return false;
      if (filter === 'My posts' && p.author !== me) return false;
      if (filter === 'Joined' && (p.author === me || !['joined', 'pending'].includes(p.status)))
        return false;
      if (full(p) && p.kind === 'partner' && p.status !== 'joined') return false;
      return [p.course, p.title, p.preview, p.name, p.skills, p.teamType]
        .join(' ')
        .toUpperCase()
        .includes(search);
    })
    .map((p) =>
      p.kind === 'partner'
        ? {
            ...p,
            matches: compatibility(
              mine.find((x) => x.course === p.course),
              p,
            ),
          }
        : p,
    );
  if (kind === 'partner') rows.sort((a, b) => b.matches.length - a.matches.length);
  return `${filterBar(filters, filter, { classes: 'market-tabs study-tabs' })}
 ${kind ? `<div class="study-guide"><small>${kind === 'partner' ? 'Post your course and preferences to see matches ranked by study time and mode.' : subjects[kind][3]}</small><button class="help" data-act="academicKind" data-kind="${kind}">${subjects[kind][1]}</button></div>` : ''}
 ${rows.length ? `<div class="grid">${rows.map((p) => card(p, me)).join('')}</div>` : emptyState('book-open', 'No matching posts', 'Try another course or start a new post.', 'newAcademic', 'New post')}`;
}
