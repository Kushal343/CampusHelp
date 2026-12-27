import { defaultLimits, cooldowns } from '../../../public/shared/community.js';
import { fail } from '../validation.mjs';

const minute = 60000,
  hour = 60 * minute,
  day = 24 * hour;

export function saveLimits({ run }, me, { dailyLimit, cooldown, startHour, endHour }) {
  if (!Number.isInteger(dailyLimit) || dailyLimit < 0 || dailyLimit > defaultLimits.dailyLimit)
    fail('Choose a daily maximum from zero to six.');
  if (!cooldowns.includes(cooldown)) fail('Choose a listed interval.');
  if (
    !Number.isInteger(startHour) ||
    !Number.isInteger(endHour) ||
    startHour < defaultLimits.startHour ||
    endHour > defaultLimits.endHour ||
    startHour >= endHour
  )
    fail('Choose a start before the end, between 7 am and 11 pm IST.');
  run(
    `INSERT OR REPLACE INTO invite_limits(user,dailyLimit,cooldown,startHour,endHour)
    VALUES(?,?,?,?,?)`,
    me.id,
    dailyLimit,
    cooldown,
    startHour,
    endHour,
  );
  return { ok: true };
}

// Use the same rolling invitation history across GPS, manual check-ins and trips.
export function invitationWindow(candidate, now) {
  const { dailyLimit, startHour, endHour, cooldown } =
    candidate.dailyLimit == null ? defaultLimits : candidate;
  const midnight = now - ((now + 330 * minute) % day);
  const start = midnight + startHour * hour,
    end = midnight + endHour * hour;
  if (now < start || now >= end) return { reason: 'Quiet hours' };
  if (!dailyLimit) return { reason: 'Invites paused' };
  if (candidate.daily >= dailyLimit) return { reason: 'Daily limit reached' };
  if (candidate.hourly >= 2) return { reason: 'Hourly limit reached' };
  if (candidate.lastAlert != null && now - candidate.lastAlert < cooldown * minute)
    return { reason: 'Between invites' };
  return { start, end };
}

export function inviteSettings(db) {
  const query = db.prepare(`SELECT l.dailyLimit,l.cooldown,l.startHour,l.endHour,
    COUNT(i.sent) daily,COUNT(CASE WHEN i.sent>? THEN 1 END) hourly,MAX(i.sent) lastAlert
    FROM users u LEFT JOIN invite_limits l ON l.user=u.id
    LEFT JOIN invitations i ON i.user=u.id AND i.sent>? WHERE u.id=? GROUP BY u.id`);
  return (id, now) => {
    const row = query.get(now - hour, now - day, id);
    const limits = row.dailyLimit === null ? defaultLimits : row;
    const { dailyLimit, cooldown, startHour, endHour } = limits;
    const { reason } = invitationWindow(row, now);
    return { dailyLimit, cooldown, startHour, endHour, sent: row.daily, reason: reason ?? null };
  };
}
