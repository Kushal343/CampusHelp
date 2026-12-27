import { saveAcademicPost } from '../requests/academic-posts.mjs';

export function seedAcademics(db, now) {
  if (db.prepare('SELECT 1 FROM academic_connections LIMIT 1').get()) return;
  const storage = {
    get: (sql, ...args) => db.prepare(sql).get(...args),
    run: (sql, ...args) => db.prepare(sql).run(...args),
  };
  const samples = [
    {
      kind: 'project',
      course: 'Computer science',
      title: 'Build a campus shuttle tracker',
      body: 'We have a working map and need someone to build a mobile interface. Beginners welcome.',
      skills: 'UI design, JavaScript',
      capacity: 4,
      teamType: 'Hackathon',
    },
    {
      kind: 'partner',
      course: 'CS F111',
      title: 'Weekly C programming practice',
      body: 'Looking for a partner to debug small programs and compare solutions before lab.',
      availability: 'Evenings',
      mode: 'On campus',
    },
  ];
  samples.forEach((sample, i) =>
    saveAcademicPost(storage, 2 + (i % 2), sample, now - (samples.length - i) * 600000),
  );
}
