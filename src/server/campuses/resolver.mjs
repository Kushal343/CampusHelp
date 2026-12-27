import { campuses } from '../../../public/shared/campuses.js';
import { fail } from '../validation.mjs';

const domains = new Map(Object.values(campuses).map(({ domain, id }) => [domain, id]));

// Store this decision with the challenge. The browser never supplies membership.
export function resolveCampus(email) {
  const match = /^[fhp]\d{8}@([^@]+)$/.exec(email);
  const id = match && domains.get(match[1]);
  if (!id) fail('Use a student email from BITS Hyderabad, Goa or Pilani.');
  return id;
}
