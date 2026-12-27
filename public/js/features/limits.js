import { cooldowns, defaultLimits, hourLabel } from '../../shared/community.js';
import { icon, open, submit } from '../ui.js';

const hours = Array.from(
  { length: defaultLimits.endHour - defaultLimits.startHour + 1 },
  (_, i) => defaultLimits.startHour + i,
);
function select(name, values, current, label) {
  return `<select name="${name}">${values.map((v) => `<option value="${v}" ${v === current ? 'selected' : ''}>${label(v)}</option>`).join('')}</select>`;
}
export function limitsSummary({ dailyLimit, cooldown, startHour, endHour }) {
  return dailyLimit
    ? `Up to ${dailyLimit} in 24 hours · ${cooldown} min apart · ${hourLabel(startHour)}–${hourLabel(endHour)} IST`
    : 'Nearby invitations paused';
}
export function limitsDialog(data) {
  const { dailyLimit, cooldown, startHour, endHour, sent } = data.limits;
  open(
    'Invitation limits',
    `<form data-form="limits">
    <div class="limit-info">${icon('bell', 20)}<div><strong>${sent} invitation${sent === 1 ? '' : 's'} in the last 24 hours</strong>
      <small>Applies to nearby and trip requests on all your devices. Chat, handoffs and loan reminders still get through.</small></div></div>
    <label>Maximum in 24 hours${select('dailyLimit', [0, 1, 2, 3, 4, 5, 6], dailyLimit, (v) => v || 'Pause invitations')}</label>
    <label>Minimum time between invitations${select('cooldown', cooldowns, cooldown, (v) => v + ' minutes')}</label>
    <div class="pair"><label>From (IST)${select('startHour', hours.slice(0, -1), startHour, hourLabel)}</label>
      <label>Until (IST)${select('endHour', hours.slice(1), endHour, hourLabel)}</label></div>
    <small>Campus limits always apply. At most two invitations per hour, with quiet hours from 11 pm to 7 am IST. Changing these settings keeps your current availability.</small>
    ${submit('Save limits', 'check')}
    <button type="button" data-act="resetLimits">Restore campus defaults</button>
    </form>`,
    'limits',
  );
}
export function resetLimits(form) {
  for (const [name, value] of Object.entries(defaultLimits)) form.elements[name].value = value;
}
