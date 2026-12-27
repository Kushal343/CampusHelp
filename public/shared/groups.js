export const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const day = 86400000;
export const minute = 60000;
const offset = 330 * minute;

export function campusTime(timestamp) {
  return new Date(timestamp + offset).toISOString().slice(0, 16);
}
export function displayTime(timestamp) {
  return (
    new Date(timestamp).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    }) + ' IST'
  );
}
export function nextOccurrence(days, time, after) {
  const local = new Date(after + offset);
  const [hours, minutes] = time.split(':').map(Number);
  local.setUTCHours(hours, minutes, 0, 0);
  for (let i = 0; i <= 7; i++) {
    const when = local.getTime() - offset;
    if (when > after && days.includes(local.getUTCDay())) return when;
    local.setUTCDate(local.getUTCDate() + 1);
  }
  throw Error('Select at least one weekday.');
}
export function planName(p) {
  if (p.kind === 'order') return p.title;
  return p.inbound ? p.title + ' → ' + p.landmark : p.landmark + ' → ' + p.title;
}
export const activePlan = (p) => ['open', 'locked'].includes(p.state);
export function cartCost(cart) {
  return cart.reduce((total, line) => total + line.quantity * line.price, 0);
}
// Split the total in paise. Assign leftover paise in join order.
export function share(rupees, count, index) {
  const total = rupees * 100;
  return Math.floor(total / count) + (index < total % count ? 1 : 0);
}
export function money(paise) {
  return (
    '₹' +
    (paise / 100).toLocaleString('en-IN', {
      minimumFractionDigits: paise % 100 ? 2 : 0,
      maximumFractionDigits: 2,
    })
  );
}
