import { filterBar, searchField, emptyState } from '../components/board.js';
import { sports, lifeKinds, spots, ended } from '../../shared/campus-life.js';
import { displayTime } from '../../shared/groups.js';
import { esc, avatar, icon, options } from '../ui.js';

export const lifeControls = `<div class="market-search study-search">
 ${searchField('Search sports and polls', 'Search sports, venues or polls')}
 <select name="lifeSport" aria-label="Filter by sport"><option value="">All sports</option>${options(sports)}</select></div>`;
export function lifeBadge(p) {
  const [, , symbol] = lifeKinds[p.kind];
  return `<span class="badge life-${p.kind}">${icon(symbol, 16)}${p.kind === 'poll' ? 'Poll' : p.kind === 'match' ? 'Match' : 'Partner'}</span>
 <strong>${esc(p.kind === 'poll' ? p.hostel || 'Campus-wide' : p.sport)}</strong>`;
}
export function lifeInfo(p) {
  if (p.kind === 'poll') return ended(p) ? 'Voting closed' : 'Closes ' + displayTime(p.deadline);
  if (p.kind === 'partner') return [p.level, p.availability, p.place].join(' · ');
  return displayTime(p.starts) + ' · ' + p.place + ' · ' + p.level;
}
export function lifeStatus(p) {
  if (p.kind === 'poll')
    return p.votes + (p.votes === 1 ? ' vote' : ' votes') + (p.myVote !== null ? ' · Voted' : '');
  if (p.closed) return p.kind === 'match' ? 'Cancelled' : 'Closed';
  if (ended(p)) return 'Started';
  if (p.kind === 'match')
    return spots(p) === 0 ? 'Full' : spots(p) + (spots(p) === 1 ? ' spot left' : ' spots left');
  if (p.status === 'pending') return 'Request sent';
  if (p.status === 'declined') return 'Declined';
  return spots(p) ? 'Looking for a partner' : 'Paired';
}
function card(p, me) {
  const poll = p.kind === 'poll';
  const action = poll
    ? ended(p) || p.myVote !== null
      ? 'Results'
      : 'Vote'
    : p.host === me
      ? 'Manage'
      : p.status === 'joined'
        ? 'My game'
        : 'View details';
  return `<article class="study-card life-card" data-id="${p.id}">
 <div class="meta">${lifeBadge(p)}</div>
 <h3><button class="title" data-act="viewLife">${esc(p.title)}</button></h3>
 <div class="study-info">${esc(lifeInfo(p))}</div>
 ${p.kind === 'match' ? `<div class="life-spots"><progress value="${p.reserved + p.joined}" max="${p.capacity}" aria-label="Players confirmed"></progress><b>${p.reserved + p.joined}/${p.capacity} players</b></div>` : ''}
 ${p.preview ? `<p>${esc(p.preview)}</p>` : ''}
 <div class="card-footer"><div class="person">${avatar(p)}<div><b>${p.host === me ? 'You' : esc(p.name)}</b><small>${lifeStatus(p)}</small></div></div>
 <button class="help" data-act="viewLife">${action}</button></div></article>`;
}
export function lifeBoard(posts, me, filter, query, sport) {
  const kinds = Object.keys(lifeKinds);
  const kind = kinds.find((k) => lifeKinds[k][0] === filter);
  const filters = ['All', ...Object.values(lifeKinds).map((t) => t[0]), 'My activity'];
  const rows = posts.filter((p) => {
    const involved =
      p.host === me.id || p.status === 'joined' || p.status === 'pending' || p.myVote !== null;
    if (filter === 'My activity' && !involved) return false;
    if (kind && p.kind !== kind) return false;
    if (sport && p.sport !== sport) return false;
    if (
      p.kind !== 'poll' &&
      (ended(p) || (p.kind === 'partner' && !spots(p))) &&
      filter !== 'My activity' &&
      !involved
    )
      return false;
    return [
      p.title,
      p.sport,
      p.name,
      p.place,
      p.availability,
      p.level,
      p.kind === 'poll' ? p.hostel || 'campus-wide' : '',
      p.preview,
    ]
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase());
  });
  if (kind === 'match')
    rows.sort((a, b) => Number(ended(a)) - Number(ended(b)) || a.starts - b.starts);
  if (kind === 'poll') rows.sort((a, b) => Number(ended(a)) - Number(ended(b)));
  return `${filterBar(filters, filter, { classes: 'market-tabs study-tabs life-tabs' })}
 ${
   kind
     ? `<div class="study-guide"><small>${kind === 'poll' ? (me.hostel ? 'Campus-wide polls and polls for ' + esc(me.hostel) : 'Add your hostel in Edit profile to see hostel polls.') : lifeKinds[kind][3]}</small>
 <button class="help" data-act="lifeKind" data-kind="${kind}">${lifeKinds[kind][1]}</button></div>`
     : ''
 }
 ${rows.length ? `<div class="grid">${rows.map((p) => card(p, me.id)).join('')}</div>` : emptyState('volleyball', 'No matching posts', 'Try another sport or start a new post.', 'newLife', 'Start a new post')}`;
}
