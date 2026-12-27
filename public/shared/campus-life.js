export const sports = [
  'Badminton',
  'Basketball',
  'Cricket',
  'Football',
  'Frisbee',
  'Hockey',
  'Running',
  'Squash',
  'Swimming',
  'Table tennis',
  'Tennis',
  'Volleyball',
  'Chess',
  'Other',
];
export const levels = ['All levels', 'Beginner', 'Intermediate', 'Advanced'];
export const playTimes = ['Flexible', 'Mornings', 'Afternoons', 'Evenings', 'Weekends'];
export const lifeKinds = {
  partner: [
    'Sports partners',
    'Find a partner',
    'users-round',
    'Meet someone who plays your sport.',
  ],
  match: ['Matches', 'Organize a match', 'volleyball', 'Set a time and fill the remaining spots.'],
  poll: ['Polls', 'Create a poll', 'list-filter', 'Ask the whole campus or just your hostel.'],
};
export function hostelKey(name) {
  return name
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .replace(/^HOSTEL /, '')
    .replace(/ (?:HOSTEL|BHAVAN|BHAWAN)$/, '');
}
export function spots(p) {
  return p.capacity - p.reserved - p.joined;
}
export function ended(p, now = Date.now()) {
  return Boolean(
    p.closed || (p.kind === 'match' && p.starts <= now) || (p.kind === 'poll' && p.deadline <= now),
  );
}
