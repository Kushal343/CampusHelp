import { categories } from '../../shared/campus.js';
import { inPerson, milestones, reasons, stage } from '../../shared/handoffs.js';
import { $, esc, icon, avatar, placeInput, submit, options, age, open, label } from '../ui.js';
import { badge } from './feed.js';
import { feedback } from './community.js';
import { loanTerms } from '../../shared/services.js';
import { termSelector, loanProgress, setBorrowing } from './loans.js';
import { itemContent, itemStatus, itemActions, itemBadge } from './items.js';
export function ask(data, trip, category) {
  const me = data.me;
  open(
    'Ask for help',
    `<form data-form="ask">
    <label>What do you need?<input required name="title" maxlength="70" placeholder="e.g. Pack of tennis balls"></label>
    <label>Details<textarea name="details" required maxlength="360" rows="3" placeholder="What should your helper know?"></textarea></label>
    <div class="pair"><label>Category<select name="category">${options(Object.keys(categories), category)}</select></label>
    <label>Keep open for<select name="duration"><option value="15">15 minutes</option><option value="30">30 minutes</option><option value="60" selected>1 hour</option><option value="120">2 hours</option><option value="240">4 hours</option></select></label></div>
    <label>Spending limit (₹)<input type="number" name="spendLimit" min="0" step="1" inputmode="numeric" placeholder="0 · No purchase needed"></label>
    <label>Pickup or help location${placeInput('pickup', trip?.origin, 'Where should your helper start?')}</label>
    ${termSelector}
    <label><span data-meet>Meet me at</span>${placeInput('meet', trip?.destination ?? (data.areaActive && !data.gps ? me.place : null))}</label>
    <small>${trip ? 'Students taking this route get priority, subject to alert limits. ' : ''}Landmarks appear in the campus feed. Keep private details for chat.</small>
    ${submit('Post request', 'send')}</form>`,
    'ask',
  );
  setBorrowing($('[data-form=ask]'));
}
export function conversation(data, r) {
  const me = data.me;
  const notes = data.messages.filter((m) => m.request === r.id);
  return notes.length
    ? notes
        .map((m) => `<div class="bubble ${m.user === me.id ? 'mine' : ''}">${esc(m.text)}</div>`)
        .join('')
    : '<small>Agree on a public meeting spot here. Messages disappear when the match ends.</small>';
}

function progress(r, owner) {
  if (r.loanMinutes) return loanProgress(r, owner, codePanel);
  const local = inPerson(r);
  const done = r.state === 'completed';
  const step = stage(r);
  const timeline = `<ol class="steps" aria-label="Request progress">${milestones(r)
    .map(
      (name, i) =>
        `<li class="${i <= step ? 'reached' : ''}" ${i === step ? 'aria-current="step"' : ''}>
      <span>${i <= step ? icon('check', 14) : i + 1}</span>${name}</li>`,
    )
    .join('')}</ol>`;
  if (done)
    return r.awarded
      ? `${timeline}<div class="verified">${icon('shield-check', 20)}Handoff verified · ${owner ? 'Helper earned ' : 'You earned '}${r.awarded} karma</div>`
      : '';
  if (owner && !r.pickedAt) return timeline;
  if (!r.pickedAt)
    return (
      timeline +
      `<form class="handoff" data-form="pickup">
    ${
      r.spendLimit
        ? `<label>Actual cost (₹)<input required min="0" max="${r.spendLimit}" type="number" inputmode="numeric" name="spent" placeholder="Up to ₹${r.spendLimit}"></label>
    <small>Settle up directly at handoff.</small>`
        : ''
    }
    ${submit(local ? 'Start helping' : 'Mark picked up', 'check')}</form>`
    );
  if (!local && !r.enRouteAt)
    return (
      timeline +
      (owner ? '' : '<button class="primary full" data-act="travel">I’m on the way</button>')
    );
  return timeline + codePanel(r, owner, 'handoff');
}
function codePanel(r, holder, step) {
  const person = step === 'return' ? 'lender' : step === 'pickup' ? 'borrower' : 'requester';
  if (holder) {
    return `<div class="handoff">
      ${
        r.handoffCode
          ? `<strong>Your ${step} code</strong><output>${r.handoffCode}</output>
        <small>Share only after you receive the item or help. Expires at ${new Date(r.codeExpires).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.</small>`
          : `<strong>Code ${r.codeLocked ? 'locked' : 'expired'}</strong>`
      }
      <button class="link" data-act="renew">Generate a new code</button></div>`;
  }
  if (r.codeLocked || r.codeExpires <= Date.now())
    return `<small>Ask the ${person} to generate a new code.</small>`;
  return `<form data-form="verifyHandoff" class="handoff">
    <label>${step[0].toUpperCase() + step.slice(1)} code<input required inputmode="numeric" name="code" maxlength="4" pattern="[0-9]{4}" placeholder="4 digits" autocomplete="off"></label>
    <small>Ask for the ${person}’s code after completing the handoff.</small>
    ${submit('Verify ' + step, 'shield-check')}</form>`;
}

export function reportDialog(data, r) {
  if (!r) return;
  const owner = r.owner === data.me.id;
  open(
    'Report a concern',
    `<form data-form="report">
    <p>Report ${esc(owner ? r.helperName : r.name)} for “${esc(r.title)}”. Only the review team can read your report.</p>
    <input type="hidden" name="subject" value="${owner ? r.helper : r.owner}">
    <label>Reason<select required name="reason"><option value="">Choose a reason</option>${options(reasons)}</select></label>
    <label>What happened?<textarea name="details" rows="4" maxlength="600" required placeholder="Describe your concern without sharing private codes or bank details."></textarea></label>
    <small>Reporting won’t change the request status or notify the other student.</small>
    ${submit('Submit report', 'send')}</form>
    <button class="link" data-act="details" data-id="${r.id}">Back to request</button>`,
    'report',
  );
}

export function showRequest(data, r) {
  if (!r) return open('Request unavailable', '<p>This request is no longer open.</p>', 'gone');
  const owner = data.me.id === r.owner,
    matched = r.state === 'accepted';
  const person = owner && r.helper ? { name: r.helperName, avatar: r.helperAvatar } : r;
  const karma = owner && r.helper ? r.helperKarma : r.ownerKarma;
  const canReport = !owner || r.helper;
  const role =
    owner && r.helper
      ? r.itemDate
        ? 'Matched student'
        : r.loanMinutes
          ? 'Lender'
          : matched
            ? 'Helping you'
            : 'Helper'
      : (r.itemDate ? 'Posted ' : 'Requested ') + age(r.created);
  open(
    r.title,
    `<section class="detail">
    <div class="meta">${r.itemDate ? itemBadge(r) : badge(r)}<small>${r.itemDate ? itemStatus(r) : r.state === 'open' ? Math.max(1, Math.ceil((r.expires - Date.now()) / 60000)) + ' min left' : label[r.state]}</small></div>
    <p>${esc(r.details)}</p>
    ${
      r.itemDate
        ? itemContent(data, r, owner)
        : r.loanMinutes
          ? `<div class="journey"><small>Exchange at</small><b>${esc(r.meet)}</b><small>Free loan</small><b>${loanTerms.get(r.loanMinutes)}</b></div>`
          : `<div class="journey"><small>Pickup / start</small><b>${esc(r.pickup)}</b><small>Meet at</small><b>${esc(r.meet)}</b>
      <small>Limit</small><b>${r.spendLimit ? '₹' + r.spendLimit : 'No spending approved'}</b>
      ${r.spent !== null && r.spendLimit ? `<small>Actual cost</small><b>₹${r.spent}</b>` : ''}</div>`
    }
    <div class="person">${avatar(person)}<div><b>${esc(person.name)}</b><small>${role} · ${karma} karma</small></div>
    <button class="view-profile" data-act="helperProfile">View profile ${icon('chevron-right', 15)}</button></div>
    ${!r.itemDate && (matched || r.state === 'completed') ? progress(r, owner) : ''}
    ${feedback(r, owner)}
    ${
      matched
        ? `<div class="chat">${conversation(data, r)}</div>
      <form data-form="message"><input name="text" required autocomplete="off" maxlength="500" placeholder="Write a message…" aria-label="Message"><button class="primary" aria-label="Send message">${icon('send')}</button></form>`
        : ''
    }
    <div class="error-text" role="alert"></div>
    ${
      r.itemDate
        ? itemActions(r, owner)
        : r.borrowedAt
          ? ''
          : `
    ${r.state === 'open' && !owner ? `<button data-act="accept" class="primary full">${icon('hand-heart')}${r.loanMinutes ? 'Offer to lend' : 'Confirm I can help'}</button>` : ''}
    ${owner && (matched || r.state === 'open') ? '<button class="link danger" data-act="cancel">Cancel request</button>' : ''}
    ${matched && !owner ? '<button class="link danger" data-act="release">I can no longer help</button>' : ''}`
    }
    ${canReport ? (r.reported ? '<small class="reported">Report submitted for review</small>' : '<button data-act="report" class="report-link">Report a concern</button>') : ''}
    </section>`,
    'details',
  );
  scrollChat();
}
export function scrollChat() {
  if ($('.chat')) $('.chat').scrollTop = $('.chat').scrollHeight;
}
