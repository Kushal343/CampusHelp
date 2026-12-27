import { lifeKinds, spots, ended } from '../../shared/campus-life.js';
import { dialog, open, esc, avatar, age, submit, icon } from '../ui.js';
import { lifeBadge, lifeInfo, lifeStatus } from './campus-life.js';

function button(action, label, value = '', style = 'help') {
  return `<button class="${style}" data-act="lifeAction" data-action="${action}" data-value="${value}">${label}</button>`;
}
function poll(p, host) {
  const voted = p.myVote !== null;
  const closed = ended(p);
  return `<div class="poll-options">
 ${p.choices
   .map(({ label, count }, i) => {
     const percent = p.votes ? Math.round((100 * count) / p.votes) : 0;
     const result = `<div class="meta"><b>${p.myVote === i ? icon('check', 16) : ''}${esc(label)}</b><span>${percent}% · ${count}</span></div><progress value="${count}" max="${Math.max(p.votes, 1)}"></progress>`;
     return voted || closed
       ? `<div class="life-result ${p.myVote === i ? 'picked' : ''}">${result}</div>`
       : button('vote', esc(label), i, 'life-option');
   })
   .join('')}
 </div><small>${lifeStatus(p)}${closed ? ' · Final results' : voted ? '' : ' · Select one option to vote and see results. Votes are final.'}</small>
 ${host && !closed ? button('confirmClose', 'End poll', '', 'link danger') : ''}`;
}
function sports(p, me) {
  const partner = p.kind === 'partner';
  const host = p.host === me.id;
  if (ended(p)) return `<p class="note">${lifeStatus(p)}</p>`;
  if (p.status === 'pending')
    return `<p>Waiting for approval</p>${button('leave', 'Withdraw request')}`;
  if (p.status === 'declined')
    return '<p>This request was declined or the player found a partner.</p>';
  if (!host && p.status !== 'joined') {
    if (!spots(p)) return '<p>All spots are filled.</p>';
    return partner
      ? `<form data-form="lifeResponse" data-action="join"><label>Introduce yourself<textarea name="intro" maxlength="300" required placeholder="When can you play?"></textarea></label>${submit('Send request', 'send')}</form>`
      : button('join', 'Join match', '', 'primary full');
  }
  const requests = p.requests?.length
    ? `<section class="study-section"><h3>Partner requests</h3>${p.requests.map((r) => `<div class="study-reply"><b>${esc(r.name)}</b><p>${esc(r.intro)}</p>${button('accept', 'Accept', r.user)} ${button('decline', 'Decline', r.user)}</div>`).join('')}</section>`
    : '';
  const chat =
    partner && spots(p)
      ? '<small>Accept a partner to start chatting.</small>'
      : `<section class="study-section">
 <h3>${partner ? 'Partner chat' : 'Match chat'}</h3><small>${[p.name, ...p.players.map((m) => m.name)].map(esc).join(' · ')}${p.reserved > 1 ? ' + ' + (p.reserved - 1) + ' with organizer' : ''}</small>
 <div class="study-messages">${p.messages.map((m) => `<div class="${m.user === me.id ? 'mine' : ''}"><b>${esc(m.name)}</b><p>${esc(m.body)}</p></div>`).join('')}</div>
 <form data-form="lifeResponse" data-action="message"><label>Message<textarea name="body" maxlength="600" required></textarea></label>${submit('Send message', 'send')}</form></section>`;
  return (
    requests +
    chat +
    button(
      host ? 'confirmClose' : 'confirmLeave',
      host
        ? partner
          ? 'Close partner search'
          : 'Cancel match'
        : partner
          ? 'End partnership'
          : 'Leave match',
      '',
      'link danger',
    )
  );
}
export function lifeDetails(p, me, background) {
  const draft = background && dialog.querySelector('textarea');
  const focused = draft && document.activeElement === draft;
  const scroll = dialog.scrollTop;
  open(
    lifeKinds[p.kind][0],
    `<div class="study-details life-details">
 <div class="meta">${lifeBadge(p)}</div><h3>${esc(p.title)}</h3>
 <div class="person">${avatar(p)}<div><b>${esc(p.name)}</b><small>${age(p.created)}</small></div></div>
 <div class="study-info">${esc(lifeInfo(p))}</div>
 ${p.kind === 'match' ? `<div class="life-spots"><progress value="${p.joined + p.reserved}" max="${p.capacity}"></progress><b>${p.joined + p.reserved}/${p.capacity} players · ${lifeStatus(p)}</b></div>` : ''}
 ${p.body ? `<p>${esc(p.body)}</p>` : ''}
 ${p.kind === 'poll' ? poll(p, p.host === me.id) : sports(p, me)}
 </div>`,
    'lifeDetails',
  );
  const input = dialog.querySelector('textarea');
  if (input && draft && input.name === draft.name) {
    input.value = draft.value;
    if (focused) {
      input.focus({ preventScroll: true });
      input.setSelectionRange(draft.selectionStart, draft.selectionEnd);
    }
  }
  const chat = dialog.querySelector('.study-messages');
  if (chat) chat.scrollTop = chat.scrollHeight;
  if (background) dialog.scrollTop = scroll;
}
export function confirmLife(p, action) {
  const leaving = action === 'confirmLeave';
  const text =
    p.kind === 'poll'
      ? 'Voting will end immediately and the totals will stay visible.'
      : p.kind === 'partner'
        ? 'This closes the search and ends access to partner chat.'
        : leaving
          ? 'Your spot will be available to another player.'
          : 'All players will be notified that the match was cancelled.';
  open(
    leaving ? 'Leave this game?' : p.kind === 'poll' ? 'End this poll?' : 'Close this post?',
    `<p>${text}</p>
 ${button(leaving ? 'leave' : 'close', 'Confirm', '', 'primary full')}
 <button class="link" data-act="viewLife" data-id="${p.id}">Go back</button>`,
    'lifeConfirm',
  );
}
