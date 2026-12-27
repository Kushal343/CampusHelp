export const compliments = [
  'On time',
  'Kept me updated',
  'Handled with care',
  'Went the extra mile',
];
export const cooldowns = [20, 30, 60, 120];
export const defaultLimits = { dailyLimit: 6, cooldown: 20, startHour: 7, endHour: 23 };
export function hourLabel(hour) {
  return (hour % 12 || 12) + (hour >= 12 ? ' pm' : ' am');
}

export const achievements = [
  {
    key: 'verified',
    target: 1,
    title: 'First handoff',
    icon: 'hand-heart',
    detail: 'Complete one verified handoff',
  },
  {
    key: 'students',
    target: 5,
    title: 'Campus regular',
    icon: 'university',
    detail: 'Help five different students',
  },
  {
    key: 'pooled',
    target: 2,
    title: 'Pool partner',
    icon: 'bike',
    detail: 'Deliver two pooled requests',
  },
  {
    key: 'loans',
    target: 1,
    title: 'Lending hand',
    icon: 'repeat-2',
    detail: 'Complete a verified loan return',
  },
  {
    key: 'verified',
    target: 10,
    title: 'Helping habit',
    icon: 'medal',
    detail: 'Complete ten verified handoffs',
  },
  {
    key: 'categories',
    target: 3,
    title: 'All-rounder',
    icon: 'award',
    detail: 'Help in three categories',
  },
];
