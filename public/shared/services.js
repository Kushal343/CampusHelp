import { campuses } from './campuses.js';

export const loanTerms = new Map([
  [30, '30 minutes'],
  [60, '1 hour'],
  [180, '3 hours'],
  [1440, '1 day'],
  [4320, '3 days'],
  [10080, '1 week'],
]);
export const maxPool = 5;
export const itemKinds = ['Lost', 'Found'];
export function campusDate(time = Date.now()) {
  return new Date(time + 330 * 60000).toISOString().slice(0, 10);
}
export function pickupArea(place, campusId) {
  return (
    Object.entries(campuses[campusId].areas).find(
      ([name, places]) => name !== 'Other landmarks' && places.includes(place),
    )?.[0] ?? place
  );
}
export function poolKey(row) {
  if (row.itemDate || row.category === 'Borrow' || row.pickup === row.meet) return null;
  return pickupArea(row.pickup, row.campusId) + ' → ' + row.meet;
}
export function groupDeliveries(rows) {
  const groups = new Map();
  for (const r of rows) {
    const key = poolKey(r);
    if (!key || r.state !== 'open') continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  return [...groups.values()].filter((group) => group.length >= 2);
}
