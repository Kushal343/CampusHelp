import { loanTerms } from '../../shared/services.js';
import { icon } from '../ui.js';
export const termSelector = `<label hidden>Borrow for<select name="loanMinutes" disabled>
  ${[...loanTerms].map(([n, label]) => `<option value="${n}">${label}</option>`).join('')}</select>
  <small>Free loan. Time starts at verified pickup. Meet at the same spot to return it.</small></label>`;

export function setBorrowing(form) {
  const loan = form.elements.category.value === 'Borrow';
  for (const [field, hidden] of [
    ['spendLimit', loan],
    ['loanMinutes', !loan],
    ['pickup', loan],
  ]) {
    const input = form.elements[field];
    input.disabled = hidden;
    input.closest('label').hidden = hidden;
  }
  form.querySelector('[data-meet]').textContent = loan ? 'Exchange location' : 'Meet me at';
}
export function loanLabel(r) {
  if (r.state === 'completed') return 'Returned';
  if (!r.borrowedAt)
    return r.state === 'accepted'
      ? 'Awaiting pickup'
      : 'Borrow for ' + loanTerms.get(r.loanMinutes);
  const date = new Date(r.dueAt).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
  return (r.dueAt <= Date.now() ? 'Overdue · ' : 'Due ') + date + ' IST';
}
export function loanProgress(r, owner, codePanel) {
  if (r.state === 'completed')
    return `<div class="verified">${icon('shield-check')}Returned · ${owner ? 'Lender earned' : 'You earned'} ${r.awarded} karma</div>`;
  if (!r.borrowedAt) return codePanel(r, owner, 'pickup');
  const due = `<strong class="${r.dueAt <= Date.now() ? 'danger' : ''}">${loanLabel(r)}</strong>`;
  if (r.returnRequestedAt) return due + codePanel(r, !owner, 'return');
  return (
    due +
    (owner
      ? `<button class="primary full" data-act="return">${icon('repeat-2')}Start return</button>`
      : '<small>Ask the borrower to start the return when you meet. You’ll get a code to confirm receipt.</small>')
  );
}
