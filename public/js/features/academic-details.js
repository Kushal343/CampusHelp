import { dialog, esc, age, open, avatar, submit } from '../ui.js';
import { full, subjects } from '../../shared/academics.js';
import { postInfo, studyBadge } from './academics.js';

function action(name, label, value = '', style = 'help') {
  return `<button class="${style}" data-act="academicAction" data-value="${value}" data-action="${name}">${label}</button>`;
}
function response(name, label, button, max) {
  return `<form data-form="academicResponse" data-action="${name}">
 <label>${label}<textarea name="${name === 'join' ? 'intro' : 'body'}" maxlength="${max}" required></textarea></label>
 ${submit(button, 'send')}</form>`;
}
function membership({ post: p, applications, members, messages }, me) {
  const pair = p.kind === 'partner';
  if (p.status === 'pending')
    return `<p>Waiting for approval</p>${action('leave', 'Withdraw request')}`;
  if (p.status === 'declined')
    return '<p>Your request was declined or the last place was taken.</p>';
  if (!members) {
    if (full(p)) return '<p>All places are taken.</p>';
    const prompt = {
      partner: 'What would you like to study together?',
      project: 'How would you contribute to this team?',
    };
    return response(
      'join',
      prompt[p.kind],
      { partner: 'Request to connect', project: 'Apply to join' }[p.kind],
      350,
    );
  }
  const waiting = applications?.length
    ? `<section class="study-section"><h3>Requests (${applications.length})</h3>
 ${applications
   .map(
     (a) => `<div class="study-reply"><b>${esc(a.name)}</b><p>${esc(a.intro)}</p>
 ${action('accept', 'Accept', a.user)} ${action('decline', 'Decline', a.user)}</div>`,
   )
   .join('')}</section>`
    : '';
  const chat =
    pair && !full(p)
      ? '<small>Chat opens once you accept a request.</small>'
      : `<section class="study-section">
 <h3>${pair ? 'Private chat' : 'Group chat'}</h3>
 <small>${members.map((m) => esc(m.name)).join(' · ')}</small>
 <div class="study-messages">${messages.map((m) => `<div class="${m.user === me ? 'mine' : ''}"><b>${esc(m.name)}</b><p>${esc(m.body)}</p></div>`).join('')}</div>
 ${response('message', 'Message', 'Send message', 600)}</section>`;
  return (
    waiting +
    chat +
    (p.author !== me
      ? action('confirmLeave', pair ? 'End connection' : 'Leave group', '', 'link danger')
      : '')
  );
}
export function academicDetails(result, me, background = false) {
  const { post: p } = result;
  const own = p.author === me;
  const draft = background && dialog.querySelector('textarea');
  const focused = draft && document.activeElement === draft;
  const scroll = dialog.scrollTop;
  open(
    subjects[p.kind][0],
    `<div class="study-details">
 <div class="meta">${studyBadge(p.kind)}<strong>${esc(p.course)}</strong></div>
 <h3>${esc(p.title)}</h3>
 <div class="person">${avatar(p)}<div><b>${esc(p.name)}</b><small>${age(p.created)}</small></div></div>
 <div class="study-info">${esc(postInfo(p))}${p.kind === 'project' ? ` · ${p.memberCount}/${p.capacity} joined` : ''}</div>
 <p>${esc(p.body)}</p>
 ${membership(result, me)}
 ${own ? action('confirmClose', 'Close post', '', 'link danger') : ''}
 </div>`,
    'academicDetails',
  );
  dialog.dataset.academic = p.id;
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
export function confirmEnd(p, leaving) {
  const end = !leaving || p.kind === 'partner';
  open(
    end ? 'Close this post?' : 'Leave this group?',
    `<p>${end ? 'This removes the post and ends access to any discussion for everyone.' : 'You’ll lose access to this group’s messages.'}</p>
 ${action(leaving ? 'leave' : 'close', 'Confirm', '', 'primary full')}
 <button class="link" data-act="viewAcademic" data-id="${p.id}">Go back</button>`,
    'academicConfirm',
  );
}
