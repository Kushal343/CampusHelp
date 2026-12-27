import { postLife } from '../requests/life-posts.mjs';
import { campusTime, day } from '../../../public/shared/groups.js';

export function seedLife(db, now) {
  if (db.prepare('SELECT 1 FROM life_posts LIMIT 1').get()) return;
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  const tomorrow = campusTime(now + day).slice(0, 11);
  const posts = [
    {
      kind: 'partner',
      sport: 'Tennis',
      level: 'Intermediate',
      availability: 'Weekends',
      place: 'Tennis Courts',
      title: 'Weekend tennis rallies',
      body: 'Looking for someone to practise serves and play a set on Saturday mornings.',
    },
    {
      kind: 'match',
      sport: 'Badminton',
      level: 'Beginner',
      starts: tomorrow + '18:00',
      place: 'Student Activity Centre',
      title: 'Badminton doubles',
      capacity: 4,
      reserved: 2,
      body: 'Bring a racket. We have extra shuttles.',
    },
    {
      kind: 'poll',
      scope: 'campus',
      title: 'Which event should we organize next?',
      choices: ['Open mic', 'Quiz night', 'Outdoor film screening'],
      deadline: campusTime(now + day * 3),
    },
    {
      kind: 'match',
      sport: 'Football',
      level: 'All levels',
      starts: tomorrow + '17:30',
      place: 'Sports Ground',
      title: 'Five-a-side football',
      capacity: 10,
      reserved: 7,
      body: 'Meet by the goalposts ten minutes before kickoff.',
    },
    {
      kind: 'partner',
      sport: 'Badminton',
      level: 'All levels',
      availability: 'Evenings',
      place: 'Student Activity Centre',
      title: 'After-class badminton',
      body: 'Looking for a regular partner for a few relaxed games each week.',
    },
  ];
  posts.forEach((post, i) =>
    postLife(run, { id: 2 + (i % 3), campusId: 'HYD' }, post, now - (posts.length - i) * 600000),
  );
}
