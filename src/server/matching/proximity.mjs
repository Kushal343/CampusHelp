import { campuses } from '../../../public/shared/campuses.js';
export const radius = 200;
export const lifetime = 15 * 60 * 1000;
export function distance([a, b], [c, d]) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((a - c) * rad) / 2) ** 2 +
    Math.cos(a * rad) * Math.cos(c * rad) * Math.sin(((b - d) * rad) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(Math.min(1, h)));
}
export function pickups({ latitude, longitude, accuracy }, campusId) {
  if (
    ![latitude, longitude, accuracy].every(Number.isFinite) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180 ||
    accuracy < 0 ||
    accuracy > 100
  )
    return null;
  const { places, coordinates } = campuses[campusId];
  return places
    .map((name) => [name, distance([latitude, longitude], coordinates[name])])
    .filter(([, metres]) => metres <= radius)
    .sort((a, b) => a[1] - b[1])
    .map(([name]) => name);
}
