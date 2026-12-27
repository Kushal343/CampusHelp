import { categories, checkinMinutes, onRoute } from '../../shared/campus.js';
import { icon, avatar, esc, open, placeInput, submit, age } from '../ui.js';
import { pushSupported, needsInstall } from '../device.js';
import { poolSuggestions } from './pools.js';
import { limitsSummary } from './limits.js';
const minutesLeft = (until) => Math.max(0, Math.ceil((until - Date.now()) / 60000));
export function controls(data) {
  const a = data.availability;
  const status =
    a.mode === 'busy'
      ? 'Busy'
      : a.until
        ? 'Available · ' + minutesLeft(a.until) + ' min'
        : 'Available to help';
  let hint = data.gps ? 'GPS active' : 'Checked in';
  if (a.mode === 'busy') hint = 'Nearby alerts off';
  else if (data.limits.reason) hint = data.limits.reason;
  else if (a.origin) hint = 'On a trip';
  else if (!data.areaActive) hint = 'Check in to get alerts';
  return `<button data-act="availability" class="status ${a.mode}">
    <span class="symbol"><i></i></span><span><b>${status}</b><small>${hint}</small></span>${icon('chevron-down', 16)}</button>
    <button data-act="trip"><span class="symbol">${icon('bike', 22)}</span><span><b>${a.origin ? 'My trip' : 'Going somewhere?'}</b>
    <small>${a.origin ? esc(a.origin) + ' → ' + esc(a.destination) : 'Share your route'}</small></span>${icon('chevron-right', 16)}</button>
    <button data-act="trips"><span class="symbol">${icon('map-pinned', 20)}</span>
      <span><b>Campus trips${data.trips.length ? ' (' + data.trips.length + ')' : ''}</b><small>Find a student heading your way</small></span>${icon('chevron-right', 16)}</button>`;
}
export function durationInput(duration) {
  return `<select name="duration">${checkinMinutes.map((m) => `<option value="${m}" ${duration === m ? 'selected' : ''}>${m} minutes</option>`).join('')}</select>`;
}
export function preferences(data) {
  return `<fieldset class="choices"><legend>Requests I can help with</legend>
    ${Object.keys(categories)
      .map(
        (c) =>
          `<label><input type="checkbox" name="preferences" value="${c}" ${data.availability.preferences.includes(c) ? 'checked' : ''}>${c}</label>`,
      )
      .join('')}</fieldset>`;
}
export function availabilityDialog(data) {
  const me = data.me;
  const a = data.availability;
  open(
    'Available to help',
    `<form data-form="availability">
    ${a.origin ? '<small>Saving a new status ends your current trip.</small>' : ''}
    <div class="modes">${[
      ['on', 'Available to help'],
      ['timed', 'Available for 30 minutes'],
      ['busy', 'Busy · Nearby alerts off'],
    ]
      .map(
        ([value, text]) =>
          `<label><input type="radio" value="${value}" name="mode" ${value === a.mode ? 'checked' : ''}>${text}</label>`,
      )
      .join('')}</div>
    <div class="checkin" ${a.mode === 'busy' ? 'hidden' : ''}>
      ${
        data.gps
          ? `<small>Using GPS within ${data.radius} m of a pickup. Your last fix lasts 15 minutes.</small>`
          : `<label>Private check-in${placeInput('place', me.place)}</label><label>Stay here for${durationInput(data.duration)}</label>`
      }
    </div>
    ${preferences(data)}
    <small>${limitsSummary(data.limits)}. Chat and handoff updates still get through.</small>
    ${submit('Save availability', 'check')}</form>
    ${data.schedules.some((r) => r.nextAt) ? `<small class="credit">Scheduled trips can still start while Busy.</small><button class="link" data-act="routes">${icon('repeat-2')}Manage recurring routes</button>` : ''}
    <button class="link" data-act="limits">${icon('sliders-horizontal')}Invitation limits</button>
    <button class="link" data-act="location">${icon('locate-fixed')}Change location or use GPS</button>
    ${data.pushEnabled ? '' : '<small class="credit">For alerts when the site is closed, enable push from the bell.</small>'}`,
    'availability',
  );
}
export function tripDialog(data) {
  const me = data.me;
  const a = data.availability;
  if (a.origin) {
    const matches = data.requests.filter(
      (r) =>
        r.owner !== me.id &&
        r.state === 'open' &&
        onRoute(a, r) &&
        a.preferences.includes(r.category),
    );
    open(
      'My trip',
      `<div class="device-panel"><strong>${icon('bike')}${esc(a.origin)} → ${esc(a.destination)}</strong>
       <small>Shared for ${minutesLeft(a.until)} more minutes · Capacity ${a.capacity}. Accepting a request or pool ends your trip.</small>
       <button class="primary" data-act="endTrip">End trip</button>
       ${a.scheduleId ? `<button class="link" data-act="routes">${icon('repeat-2')}Manage recurring routes</button>` : ''}
       ${data.pushEnabled ? '' : '<button class="link" data-act="alerts">Set up push notifications</button>'}</div>
       <h3>Requests on your way</h3>
       ${poolSuggestions(data, matches)}
       <div class="alerts">${matches.map((r) => `<button data-act="details" data-id="${r.id}">${icon(categories[r.category])}<span>${esc(r.title)}<small>${esc(r.pickup)} → ${esc(r.meet)}</small></span>${icon('chevron-right')}</button>`).join('') || '<p>No matching requests yet.</p>'}</div>`,
      'myTrip',
    );
    return;
  }
  open(
    'Going somewhere?',
    `<form data-form="trip">
    <label>Starting at${placeInput('origin', data.areaActive && !data.gps ? me.place : null)}</label>
    <label>Heading to${placeInput('destination', null, 'Choose a destination')}</label>
    <div class="pair"><label>Offer help for${durationInput(20)}</label><label>Trip capacity<select name="capacity">${[1, 2, 3, 4, 5].map((n) => `<option value="${n}" ${n === 3 ? 'selected' : ''}>${n} request${n === 1 ? '' : 's'}</option>`).join('')}</select></label></div>${preferences(data)}
    <small>Your name and route will appear in Campus trips. You’ll be available for matching requests until you end the trip, accept a request or time runs out. Then your status returns to Busy.</small>
    ${submit('Share trip', 'bike')}</form>
    <button class="link" data-act="routes">${icon('repeat-2')}Recurring routes</button>`,
    'trip',
  );
}
export function tripsDialog(data) {
  const me = data.me;
  const trips = data.trips.filter((t) => t.until > Date.now());
  open(
    'Campus trips',
    `<p>See who’s already on the way. Choose a route to start a campus request.</p>
    <div class="trip-list">${
      trips
        .map(
          (
            t,
          ) => `<button data-act="${t.user === me.id ? 'trip' : 'routeAsk'}" data-value="${t.user}">${avatar(t)}
      <span><b>${esc(t.origin)} → ${esc(t.destination)}</b>
      <small>${t.user === me.id ? 'You' : esc(t.name)} · ${minutesLeft(t.until)} min left · Capacity ${t.capacity}</small></span>${icon('chevron-right')}</button>`,
        )
        .join('') || '<p>No trips shared right now.</p>'
    }</div>
    <button class="primary full" data-act="trip">${icon('bike')}${data.availability.origin ? 'View my trip' : 'Share a trip'}</button>`,
    'trips',
  );
}
export function locationDialog(data) {
  const me = data.me;
  const gps = data.gps;
  const status = gps
    ? gps.places.length
      ? 'Near ' + esc(gps.places[0])
      : 'No pickup points in range'
    : 'Use device location';
  open(
    'Nearby requests',
    `<div class="device-panel">
    <strong>${icon('locate-fixed', 20)}${status}</strong>
    <small>Find pickups within ${data.radius} m. GPS updates every minute while this page is visible. Only nearby pickup names are saved, for 15 minutes after the last fix.</small>
    ${gps ? `<small>${gps.local ? 'This device' : 'Another device'} · Last fix valid until ${new Date(gps.expires).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small>` : ''}
    <button data-act="gps" class="primary full">${icon('navigation')}${gps ? 'Refresh GPS' : 'Use my GPS location'}</button>
    ${gps ? '<button data-act="stopGps" class="link">Turn off GPS and clear check-in</button>' : ''}
    </div>
    <form data-form="location"><label>Or choose a private landmark${placeInput('place', me.place)}</label>
    <label>Stay here for${durationInput(data.duration)}</label>
    ${submit('Update location', 'map-pin')}</form>
    <button data-act="availability" class="link">${icon('hand-heart')}${data.availability.mode === 'busy' ? 'Busy · Set availability' : 'Manage availability'}</button>
    <button data-act="alerts" class="link">${icon('bell')}${data.pushEnabled ? 'Manage push notifications' : 'Set up notifications when closed'}</button>
    <small class="credit">Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a></small>`,
    'location',
  );
}
export function alerts(data) {
  const me = data.me;
  const on = data.pushEnabled && pushSupported && Notification.permission === 'granted';
  const hint = needsInstall
    ? 'On iPhone or iPad, use Share → Add to Home Screen, then open CampusHelp from that icon.'
    : !pushSupported
      ? 'Use a browser with Web Push support over HTTPS.'
      : Notification.permission === 'denied'
        ? 'Allow notifications in your browser’s site settings to receive pop-ups.'
        : 'Receive pop-ups for nearby requests and updates even after you close CampusHelp.';
  open(
    'Notifications',
    `<div class="device-panel">
    <strong>${icon('bell-ring', 19)}Push notifications ${on ? 'on' : 'off'}</strong><small>${hint}</small>
    ${
      on
        ? `<button data-act="testPush" class="primary full">Send test notification</button>
      <button data-act="disable" class="link">Turn off for this device</button>`
        : pushSupported && !needsInstall
          ? '<button data-act="enable" class="primary full">Enable push notifications</button>'
          : ''
    }
    <div class="error-text" role="alert"></div><small role="status" class="test-status"></small>
    </div>
    <button class="limit-link" data-act="limits">${icon('sliders-horizontal')}<span>Invitation limits<small>${limitsSummary(data.limits)}</small></span>${icon('chevron-right', 16)}</button>
    <button data-act="availability" class="link">${icon('hand-heart')}${data.availability.mode === 'busy' ? 'Busy · Set availability' : 'Manage availability'}</button>
    <button data-act="location" class="link">${icon('map-pin')}${data.gps ? 'GPS · ' + data.radius + ' m' : data.areaActive ? esc(me.place) + ' · Change location' : 'Choose a location'}</button>
    <div class="alerts">${data.alerts.map((a) => `<button class="${a.seen ? '' : 'unread'}" data-act="${a.lifeId ? 'viewLife' : a.academicId ? 'viewAcademic' : a.listingId ? 'viewListing' : a.planId ? 'viewGroup' : 'details'}" data-id="${a.lifeId ?? a.academicId ?? a.listingId ?? a.planId ?? a.request}">${icon('bell-ring')}<span>${esc(a.text)}<small>${age(a.created)}</small></span></button>`).join('') || '<p>No notifications yet.</p>'}</div>`,
    'alerts',
  );
}
