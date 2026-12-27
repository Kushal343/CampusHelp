import { achievements, compliments } from '../../shared/community.js';
import { activeCampus, avatar, esc, icon, open, options, submit } from '../ui.js';
import { api } from '../api.js';

function backToRequest(id) {
  return `<button class="link" data-act="details" data-id="${id}">${icon('arrow-left', 16)}Back to request</button>`;
}

export function feedback(r, owner) {
  if (!owner || !r.awarded) return '';
  return r.myRating
    ? `<div class="reviewed">${icon('star', 17)} You rated this handoff ${r.myRating}/5${r.myCompliment ? ' · ' + esc(r.myCompliment) : ''}</div>`
    : `<button class="help" data-act="rate">${icon('star')}Rate your helper</button>`;
}

export function rateDialog(r) {
  if (!r?.awarded || r.myRating) return;
  open(
    'Rate your helper',
    `<form data-form="rating">
    <div class="profile-head">${avatar({ name: r.helperName, avatar: r.helperAvatar })}
      <div><strong>${esc(r.helperName)}</strong><small>${esc(r.title)}</small></div>
    </div>
    <fieldset class="rating-stars"><legend>How was your handoff?</legend>
      <div>${[1, 2, 3, 4, 5].map((n) => `<label><input type="radio" name="stars" value="${n}" aria-label="${n} star${n === 1 ? '' : 's'}" required>${icon('star', 31)}</label>`).join('')}</div>
    </fieldset>
    <label>Compliment (optional)<select name="compliment"><option value="">No compliment</option>${options(compliments)}</select></label>
    <small>Submit once per verified handoff. The helper’s profile shows the average, number of ratings and compliment counts. Your name stays off the profile.</small>
    ${submit('Submit rating', 'check')}</form>${backToRequest(r.id)}`,
    'rating',
  );
}

function milestones(profile) {
  return (
    achievements
      .filter((b) => profile.self || profile.badges.includes(b.title))
      .map((b) => {
        const earned = profile.badges.includes(b.title);
        const count = earned ? b.target : profile.progress[b.key];
        return `<div class="milestone ${earned ? 'earned' : ''}">
      <span>${icon(b.icon, 19)}</span><div><b>${b.title}</b><small>${b.detail}</small></div>
      ${earned ? `<span aria-label="Earned">${icon('check', 16)}</span>` : `<small>${count}/${b.target}</small>`}
      </div>`;
      })
      .join('') || '<small>No badges earned yet.</small>'
  );
}
function boardLink(period = 'week', name = 'Campus leaderboard') {
  return `<button class="link" data-act="leaderboard" data-period="${period}">${icon('trophy', 17)}${name}</button>`;
}

export async function showProfile({ request, user, period } = {}) {
  const profile = await api('helper-profile', { request, user });
  const { person, self, karma, verified, average, ratings, praise } = profile;
  open(
    self ? 'My helper profile' : 'Helper profile',
    `<section class="community">
    <div class="profile-head">${avatar(person)}<div><strong>${esc(person.name)}</strong>
      <small>BITS ${activeCampus.name} · ${profile.badges.length} badge${profile.badges.length === 1 ? '' : 's'}</small></div>
    </div>
    <div class="profile-stats"><div><strong>${karma}</strong>Karma</div>
    <div><strong>${verified}</strong>Verified</div>
    <div><strong>${average === null ? '—' : icon('star', 16) + ' ' + average.toFixed(1)}</strong>${ratings} rating${ratings === 1 ? '' : 's'}</div></div>
    ${praise.length ? `<h3>Compliments</h3><div class="praise">${praise.map((p) => `<span>${esc(p.compliment)} · ${p.total}</span>`).join('')}</div>` : ''}
    <h3>${self ? 'Badge progress' : 'Earned badges'}</h3>
    <div>${milestones(profile)}</div>
    ${self ? `<small>Only you see unfinished badges. Students who can see your requests can view your helper profile.</small>` : ''}
    </section>
    ${request ? backToRequest(request) : boardLink(period, user ? 'Back to leaderboard' : 'Campus leaderboard')}`,
    'helperProfile',
  );
}

export async function showLeaderboard(me, period = 'week') {
  const { listed, rows } = await api('leaderboard', { period });
  const week = period === 'week';
  open(
    'Campus leaderboard',
    `<section class="community">
    <div class="board-tabs">
    ${['week', 'all'].map((p) => `<button data-act="leaderboard" data-period="${p}" aria-pressed="${period === p}">${p === 'week' ? 'This week' : 'All time'}</button>`).join('')}</div>
    <small>Top 10 by verified karma${week ? ' since Monday, 12 am IST' : ''}. Equal scores share a rank.</small>
    <div class="board-rows">${
      rows
        .map(
          (
            r,
          ) => `<button data-act="boardProfile" data-period="${period}" data-value="${r.user}" class="${r.user === me.id ? 'own-row' : ''}">
      <span>${r.position === 1 ? icon('trophy', 19) : '#' + r.position}</span>${avatar(r)}
      <span><b>${esc(r.name)}${r.user === me.id ? ' (you)' : ''}</b><small>${r.verified} verified</small></span>
      <b>${r.points} karma</b>${icon('chevron-right', 15)}
      </button>`,
        )
        .join('') ||
      `<div class="board-empty">${icon('trophy', 32)}<b>No rankings yet</b><small>${listed ? 'Complete a verified handoff to appear here.' : 'Join and complete a verified handoff to appear here.'}</small></div>`
    }</div>
    <div class="board-privacy">
      <strong>${listed ? 'You’ve joined the leaderboard' : 'You’re off the leaderboard'}</strong>
      <small>${listed ? 'Your verified handoffs count toward both rankings. Leave at any time without losing karma.' : 'Joining makes your name, avatar, verified totals and helper profile visible to signed-in students on both boards. Past handoffs count.'}</small>
      <button class="${listed ? 'link danger' : 'primary full'}" data-act="membership" data-period="${period}" data-value="${listed ? 0 : 1}">${listed ? 'Leave leaderboard' : 'Join leaderboard'}</button>
    </div></section>`,
    'leaderboard',
  );
}
