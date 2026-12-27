import { loanTerms } from '../../../public/shared/services.js';
import { fail } from '../validation.mjs';

export function loanDuration(body) {
  if (body.category !== 'Borrow') return null;
  const minutes = body.loanMinutes ?? 30;
  if (!loanTerms.has(minutes) || body.spendLimit)
    fail('Choose a loan duration. Borrowing is free.');
  return minutes;
}

export function createLoans({ all, run, transaction }, notify, issueCode) {
  function remind(now) {
    const overdue = all(
      "SELECT id,title,owner,helper FROM requests WHERE state='accepted' AND borrowedAt IS NOT NULL AND remindedAt IS NULL AND dueAt<=?",
      now,
    );
    for (const r of overdue) {
      if (
        !run('UPDATE requests SET remindedAt=? WHERE id=? AND remindedAt IS NULL', now, r.id)
          .changes
      )
        continue;
      for (const user of [r.owner, r.helper])
        notify(user, r.id, 'Return due for “' + r.title + '”. Arrange the handoff in chat.');
    }
  }
  function checkout(r, now) {
    transaction(() => {
      run(
        'UPDATE requests SET borrowedAt=?,dueAt=? WHERE id=?',
        now,
        now + r.loanMinutes * 60000,
        r.id,
      );
      run('DELETE FROM handoffs WHERE request=?', r.id);
    });
    notify(
      r.owner,
      r.id,
      'You borrowed “' + r.title + '” for ' + loanTerms.get(r.loanMinutes) + '.',
    );
  }
  function startReturn(r, now) {
    transaction(() => {
      run('UPDATE requests SET returnRequestedAt=? WHERE id=?', now, r.id);
      issueCode(r.id, now);
    });
    notify(
      r.helper,
      r.id,
      'Return requested for “' + r.title + '”. Share your code once you have the item back.',
    );
  }
  return { remind, checkout, startReturn };
}
