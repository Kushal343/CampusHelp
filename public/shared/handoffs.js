export const reward = 10;
export const reasons = [
  'Harassment',
  'Fraud or payment issue',
  'Misleading request',
  'Unsafe behaviour',
  'Spam',
  'Other',
];
export function inPerson(r) {
  return r.pickup === r.meet && !r.spendLimit;
}
export function stage(r) {
  if (r.state === 'completed') return 3;
  if (r.enRouteAt) return 2;
  return r.pickedAt ? 1 : 0;
}
export function milestones(r) {
  return inPerson(r)
    ? ['Accepted', 'Helping', 'Completed']
    : ['Accepted', 'Picked up', 'On the way', 'Delivered'];
}
