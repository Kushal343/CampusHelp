import { campuses } from './campuses.js';
export const categories = {
  Errands: 'shopping-bag',
  Food: 'utensils',
  Academics: 'book-open',
  Borrow: 'backpack',
  Other: 'ellipsis',
};
export const checkinMinutes = [10, 15, 20, 30];
export function onRoute(trip, row) {
  return (
    nearby(trip.origin, row.pickup, row.campusId) &&
    nearby(trip.destination, row.meet, row.campusId)
  );
}
export function nearby(a, b, campusId) {
  return (
    a === b ||
    Object.entries(campuses[campusId].areas).some(
      ([name, items]) => name !== 'Other landmarks' && items.includes(a) && items.includes(b),
    )
  );
}
