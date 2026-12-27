export const subjects = {
  partner: [
    'Study partners',
    'Find a study partner',
    'users-round',
    'Compare study times and connect one on one.',
  ],
  project: ['Teammates', 'Recruit teammates', 'package', 'Build a project or hackathon team.'],
};
export const times = ['Mornings', 'Afternoons', 'Evenings', 'Weekends', 'Flexible'];
export const modes = ['On campus', 'Online', 'Either'];
export const teamTypes = ['Course project', 'Hackathon', 'Personal project'];
export function courseKey(value) {
  return value
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .replace(/^([A-Z]{2,6}) ?(F\d{3}[A-Z]?)$/, '$1 $2');
}
export const full = (p) => p.capacity && p.memberCount >= p.capacity;

export function compatibility(a, b) {
  if (!a || a.course !== b.course || a.author === b.author || full(a) || full(b)) return [];
  const matches = ['Same course'];
  if (a.availability === b.availability || [a.availability, b.availability].includes('Flexible'))
    matches.push('Study time');
  if (a.mode === b.mode || [a.mode, b.mode].includes('Either')) matches.push('Study mode');
  return matches;
}
