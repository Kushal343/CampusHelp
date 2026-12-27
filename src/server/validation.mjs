import { campuses } from '../../public/shared/campuses.js';
export function fail(message, status = 400) {
  throw Object.assign(Error(message), { status });
}
export function field(value, label, max) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max)
    fail('Check ' + label + '.');
  return value.trim();
}
export function landmark(value, campusId) {
  if (!campuses[campusId]?.places.includes(value)) fail('Select a campus landmark.');
  return value;
}
