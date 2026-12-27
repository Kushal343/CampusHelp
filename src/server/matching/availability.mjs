import { checkinMinutes, categories } from '../../../public/shared/campus.js';
import { hostelKey } from '../../../public/shared/campus-life.js';
import { pickups, lifetime } from './proximity.mjs';
import { field, landmark, fail } from '../validation.mjs';
import { maxPool } from '../../../public/shared/services.js';
const minute = 60000;
export function validatePreferences(prefs) {
  if (
    !Array.isArray(prefs) ||
    !prefs.length ||
    prefs.length > Object.keys(categories).length ||
    prefs.some((p) => typeof p !== 'string' || !Object.hasOwn(categories, p)) ||
    new Set(prefs).size !== prefs.length
  )
    fail('Choose at least one category.');
}
export function validateTrip(b, campusId) {
  const origin = landmark(b.origin, campusId),
    destination = landmark(b.destination, campusId);
  if (origin === destination) fail('Choose two different landmarks for the trip.');
  if (!checkinMinutes.includes(b.duration)) fail('Choose a trip duration.');
  if (!Number.isInteger(b.capacity) || b.capacity < 1 || b.capacity > maxPool)
    fail('Select a trip capacity.');
}
export function hasHandoff(get, id) {
  return get(
    "SELECT id FROM requests WHERE helper=? AND state='accepted' AND borrowedAt IS NULL AND itemDate IS NULL",
    id,
  );
}
export function createAvailability({ get, run }, matching) {
  function checkin({ id, campusId }, place, duration, now) {
    if (!checkinMinutes.includes(duration)) fail('Select a valid check-in time.');
    run('UPDATE users SET place=?,checked=? WHERE id=?', landmark(place, campusId), now, id);
    run('INSERT OR REPLACE INTO checkins VALUES(?,?)', id, duration);
    run('DELETE FROM fixes WHERE user=?', id);
  }
  function availability(me, b, now) {
    const old = matching.status(me, now).availability;
    const prefs = b.preferences ?? old.preferences;
    validatePreferences(prefs);
    const capacity = b.capacity ?? 3;
    let mode = b.mode,
      origin = null,
      destination = null,
      until = null;
    if (mode === 'trip') {
      validateTrip({ ...b, capacity }, me.campusId);
      origin = b.origin;
      destination = b.destination;
      if (hasHandoff(get, me.id)) fail('Finish your current handoff before sharing another trip.');
      mode = 'timed';
      until = now + b.duration * minute;
    } else {
      if (!['on', 'timed', 'busy'].includes(mode)) fail('Choose an availability status.');
      if (mode === 'timed') until = now + 30 * minute;
      if (mode !== 'busy' && b.place !== undefined) checkin(me, b.place, b.duration, now);
    }
    run(
      'INSERT OR REPLACE INTO availability(user,mode,until,preferences,origin,destination,updated,capacity) VALUES(?,?,?,?,?,?,?,?)',
      me.id,
      mode,
      until,
      JSON.stringify(prefs),
      origin,
      destination,
      now,
      b.mode === 'trip' ? capacity : 3,
    );
    return { ok: true };
  }

  function profile(me, b, now) {
    const name = field(b.name, 'your display name', 40);
    let hostel = me.hostel ?? null;
    if (b.hostel !== undefined) {
      hostel = b.hostel === '' ? null : hostelKey(field(b.hostel, 'hostel name', 48));
      if (hostel !== null && !/^[A-Z][A-Z0-9 .-]{0,47}$/.test(hostel))
        fail('Enter your hostel name without a room number.');
    }
    if (!me.name || b.place !== undefined) checkin(me, b.place, b.duration ?? 15, now);
    run('UPDATE users SET name=?,hostel=? WHERE id=?', name, hostel, me.id);
    return { ok: true };
  }

  function gps(me, b, token, now) {
    if (b.user !== me.id) fail('Account changed. Please reopen location settings.', 409);
    if (b.stop) {
      run('DELETE FROM fixes WHERE user=?', me.id);
      run('UPDATE users SET checked=NULL WHERE id=?', me.id);
      return { ok: true };
    }
    if (
      b.automatic &&
      !get('SELECT 1 FROM fixes WHERE user=? AND token=? AND expires>?', me.id, token, now)
    )
      fail('GPS check-in has ended.', 409);
    const matches = pickups(b, me.campusId);
    if (!matches) fail('Location too imprecise. Try outdoors or choose a landmark.');
    run('UPDATE users SET checked=NULL WHERE id=?', me.id);
    run(
      'INSERT OR REPLACE INTO fixes VALUES(?,?,?,?)',
      me.id,
      token,
      JSON.stringify(matches),
      now + lifetime,
    );
    // Newly arrived helpers become eligible for the next scheduled wave.
    return { ok: true };
  }

  return { profile, availability, gps };
}
