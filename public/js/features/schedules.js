import { weekdays, displayTime } from '../../shared/groups.js';
import { placeInput, submit, icon, open, esc } from '../ui.js';
import { preferences, durationInput } from './availability.js';

export function routeBoard(data) {
  const rows = data.schedules;
  return `<div class="route-intro"><div><h3>Recurring routes</h3><small>Only you see this schedule. A trip appears on campus when its time arrives.</small></div>
    <button class="help" data-act="newRoute">${icon('plus', 16)}Add route</button></div>
    ${
      rows.length
        ? `<div class="grid">${rows
            .map((r) => {
              const active = data.availability.scheduleId === r.id;
              return `<article class="schedule-card" data-id="${r.id}">
      <div class="meta"><span class="badge recurring">${icon('repeat-2', 16)}${active ? 'On a trip' : r.nextAt ? 'Scheduled' : 'Paused'}</span><b>${r.departure} IST</b></div>
      <h3>${esc(r.origin)} → ${esc(r.destination)}</h3>
      <p>${r.weekdays.map((n) => weekdays[n]).join(' · ')}</p>
      <small>${r.duration} min · Capacity ${r.capacity} · ${r.preferences.join(', ')}</small>
      <div class="schedule-next">${r.nextAt ? 'Next trip · ' + displayTime(r.nextAt) : 'No trips scheduled'}</div>
      ${r.lastStatus ? `<small>Last run · ${esc(r.lastStatus)} · ${displayTime(r.lastRun)}</small>` : ''}
      ${active ? '<button data-act="trip" class="link">View current trip</button>' : ''}
      <div class="card-footer"><button class="help" data-act="schedule" data-mode="${r.nextAt ? 'pause' : 'resume'}">${r.nextAt ? 'Pause' : 'Resume'}</button>
      ${r.nextAt ? '<button data-act="schedule" data-mode="skip">Skip next</button>' : ''}
      <button class="danger" data-act="deleteRoute" aria-label="Delete route">${icon('trash-2')}</button></div>
      </article>`;
            })
            .join('')}</div>`
        : `<section class="empty">${icon('calendar-clock', 36)}<h3>No recurring routes yet</h3><p>Schedule a regular trip between campus landmarks.</p></section>`
    }`;
}
export function newRoute(data) {
  const a = data.availability;
  open(
    'Schedule a route',
    `<form data-form="schedule">
    <label>Starting at${placeInput('origin', a.origin || data.me.place)}</label>
    <label>Heading to${placeInput('destination', a.destination)}</label>
    <fieldset class="choices weekdays"><legend>Repeat every week</legend>
    ${[1, 2, 3, 4, 5, 6, 0].map((i) => `<label><input type="checkbox" name="weekdays" value="${i}">${weekdays[i]}</label>`).join('')}</fieldset>
    <div class="pair"><label>Start time (IST)<input required type="time" name="departure" value="09:00"></label>
    <label>Share for${durationInput(20)}</label></div>
    <label>Trip capacity<select name="capacity">${[1, 2, 3, 4, 5].map((n) => `<option ${n === 3 ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    ${preferences(data)}
    <small>Your name and route will be shared at each start time, even when you’re Busy or the app is closed. Each trip ends in Busy. Pause or skip from Groups. Overlapping trips and active handoffs are skipped.</small>
    ${submit('Schedule route', 'calendar-clock')}</form>`,
    'schedule',
  );
}
export function scheduleValues(form) {
  const fields = new FormData(form);
  return {
    action: 'create',
    ...Object.fromEntries(fields),
    weekdays: fields.getAll('weekdays').map(Number),
    duration: Number(fields.get('duration')),
    capacity: Number(fields.get('capacity')),
    preferences: fields.getAll('preferences'),
  };
}
export function confirmDelete(id) {
  open(
    'Delete recurring route?',
    `<p>This stops future trips and ends any current trip from this schedule.</p>
   <button data-act="schedule" data-id="${id}" data-mode="delete" class="primary full">Delete route</button>`,
    'confirm',
  );
}
