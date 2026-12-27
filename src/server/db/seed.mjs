import { campusDate } from '../../../public/shared/services.js';
import { seedAcademics } from './seed-academics.mjs';
import { seedLife } from './seed-life.mjs';

function seedMarket(db, now) {
  const items = [
    [
      2,
      'Scientific calculator',
      'Calculators',
      'sale',
      650,
      'Academic Block',
      1,
      'Includes the case and a fresh battery. Pick up after class.',
    ],
    [
      3,
      'Mirrorless camera kit',
      'Cameras',
      'rental',
      350,
      'Student Activity Centre',
      0,
      'Includes a 16–50 mm lens, strap and charger. Bring your own memory card.',
    ],
    [
      2,
      'First-year textbooks',
      'Books',
      'free',
      0,
      'Library',
      0,
      'A set of calculus and physics books. Some chapters have pencil notes.',
    ],
    [
      3,
      'Campus bicycle',
      'Cycles',
      'sale',
      2600,
      'Hostel Gate',
      1,
      'Single speed with a basket, working brakes and a lock.',
    ],
    [
      2,
      'Bluetooth speaker',
      'Audio',
      'rental',
      80,
      'Mess 1',
      0,
      'Compact speaker with charging cable. Available for short rentals.',
    ],
    [
      3,
      'Badminton racket',
      'Sports',
      'sale',
      550,
      'Sports Ground',
      0,
      'Lightweight racket with a spare grip and cover.',
    ],
  ];
  const exists = db.prepare('SELECT 1 FROM listings WHERE sample=1 AND title=?');
  const add =
    db.prepare(`INSERT INTO listings(seller,title,category,kind,price,place,graduation,description,condition,created,sample)
    VALUES(?,?,?,?,?,?,?,?,'Good',?,1)`);
  items.forEach((item, i) => {
    if (!exists.get(item[1])) add.run(...item, now - (i + 1) * 300000);
  });
}

function seedGroups(db, now) {
  const samples = [
    [
      2,
      'cab',
      'Hyderabad airport',
      'Main Gate',
      4,
      1800,
      240,
      'Meeting by the gate. One small bag per person.',
      [],
    ],
    [
      3,
      'order',
      'Pizza night',
      'Student Activity Centre',
      6,
      90,
      90,
      'Add your pizza and meet outside the SAC.',
      [{ name: 'Margherita', price: 199, quantity: 1 }],
    ],
    [
      2,
      'order',
      'Chai and snacks',
      'Library',
      8,
      40,
      45,
      'Collect at the main entrance.',
      [{ name: 'Chai', price: 20, quantity: 1 }],
    ],
  ];
  for (const [host, kind, title, place, capacity, cost, minutes, notes, cart] of samples) {
    if (db.prepare('SELECT 1 FROM plans WHERE sample=1 AND title=? AND deadline>?').get(title, now))
      continue;
    const { lastInsertRowid: id } = db
      .prepare(
        `INSERT INTO plans(host,kind,title,landmark,capacity,cost,deadline,notes,created,sample)
      VALUES(?,?,?,?,?,?,?,?,?,1)`,
      )
      .run(host, kind, title, place, capacity, cost, now + minutes * 60000, notes, now);
    db.prepare('INSERT INTO plan_members(plan,user,cart,joined) VALUES(?,?,?,?)').run(
      id,
      host,
      JSON.stringify(cart),
      now,
    );
  }
}

function seedBoard(db, now) {
  const examples = [
    [
      2,
      'Lost',
      'Black glasses case',
      'Last seen on the benches near the courts after practice.',
      'Tennis Courts',
    ],
    [
      3,
      'Found',
      'Insulated water bottle',
      'Picked up after the afternoon lecture. Tell me the colour and the sticker on it.',
      'Academic Block',
    ],
  ];
  const exists = db.prepare('SELECT 1 FROM requests WHERE sample=1 AND title=? AND expires>?');
  const insert =
    db.prepare(`INSERT INTO requests(owner,category,title,details,pickup,meet,itemDate,created,expires,sample)
    VALUES(?,?,?,?,?,?,?,?,?,1)`);
  for (const [owner, kind, title, description, place] of examples) {
    if (!exists.get(title, now))
      insert.run(
        owner,
        kind,
        title,
        description,
        place,
        place,
        campusDate(now),
        now,
        now + 14 * 86400000,
      );
  }
}

export function seed(db) {
  const now = Date.now();
  const students = [
    ['Aarav Mehta', 'Connaught Place'],
    ['Rohan Sharma', 'Tennis Courts'],
    ['Ananya Rao', 'Library'],
    ['Ishita Patel', 'Academic Block'],
    ['Arjun Shah', 'Mess 1'],
    ['Diya Iyer', 'Student Activity Centre'],
    ['Kabir Singh', 'Main Gate'],
    ['Riya Nair', 'Auditorium'],
    ['Dev Reddy', 'Library'],
  ];
  const samples = [
    [
      'Errands',
      'Tennis ball from CP',
      'Could someone pick up a tennis ball from the sports shop? I’ll pay via UPI.',
      'Connaught Place',
      'Tennis Courts',
      2,
    ],
    [
      'Food',
      'Cold coffee from the cafeteria',
      'Stuck in the library studying. Can someone grab me a cold coffee on their way?',
      'Cafeteria',
      'Library',
      5,
    ],
    [
      'Academics',
      'Pick up my printouts',
      'I have a few pages ready at the stationery shop. Can you bring them to the AC block?',
      'Stationery Shop',
      'Academic Block',
      8,
    ],
    [
      'Borrow',
      'Need a USB-C charger',
      'My laptop is at 5%. Could I borrow a charger for half an hour?',
      'Mess 1',
      'Mess 1',
      12,
    ],
    [
      'Errands',
      'Collect a parcel at the gate',
      'My parcel just arrived. Can anyone heading to the SAC collect it for me?',
      'Main Gate',
      'Student Activity Centre',
      16,
    ],
    [
      'Other',
      'Help carrying a guitar',
      'Looking for an extra pair of hands to carry music gear after practice.',
      'Auditorium',
      'Main Gate',
      21,
    ],
    [
      'Food',
      'A packet of biscuits',
      'Can someone passing by the supermarket bring a pack of biscuits?',
      'Supermarket',
      'Auditorium',
      28,
    ],
    [
      'Academics',
      'Calculus study buddy',
      'Anyone free to work through a few practice problems together?',
      'Library',
      'Library',
      35,
    ],
  ];
  const add = db.prepare(
    "INSERT OR IGNORE INTO users(email,name,place,avatar,checked,campusId) VALUES (?,?,?,?,?,'HYD')",
  );
  students.forEach(([name, place], i) =>
    add.run('student' + i + '@example.invalid', name, place, i, now),
  );
  seedBoard(db, now);
  seedGroups(db, now);
  seedMarket(db, now);
  seedAcademics(db, now);
  seedLife(db, now);
  if (
    !db
      .prepare(
        "SELECT id FROM requests WHERE sample=1 AND title='Sports drink for practice' AND expires>?",
      )
      .get(now)
  )
    db.prepare(
      `INSERT INTO requests(owner,category,title,details,pickup,meet,created,expires,sample,spendLimit)
      VALUES(5,'Food','Sports drink for practice','Could you bring a chilled sports drink to the courts?','Supermarket','Tennis Courts',?,?,1,60)`,
    ).run(now - 38 * 60000, now + 86400000);
  if (
    db
      .prepare(
        "SELECT id FROM requests WHERE sample=1 AND itemDate IS NULL AND title!='Sports drink for practice' AND state='open' AND expires>?",
      )
      .get(now)
  )
    return;
  const request = db.prepare(
    'INSERT INTO requests(owner,category,title,details,pickup,meet,created,expires,sample) VALUES (?,?,?,?,?,?,?,?,1)',
  );
  samples.forEach(([category, title, details, from, to, minutes], i) => {
    const result = request.run(
      i + 2,
      category,
      title,
      details,
      from,
      to,
      now - minutes * 60000,
      now + 86400000,
    );
    const limit = [150, 80, 50, 0, 0, 0, 40, 0][i];
    if (category === 'Borrow')
      db.prepare('UPDATE requests SET loanMinutes=30 WHERE id=?').run(result.lastInsertRowid);
    if (limit)
      db.prepare('UPDATE requests SET spendLimit=? WHERE id=?').run(limit, result.lastInsertRowid);
  });
}
