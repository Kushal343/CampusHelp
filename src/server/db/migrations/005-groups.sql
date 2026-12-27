CREATE TABLE plans (
  id INTEGER PRIMARY KEY,
  host INTEGER NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL CHECK(kind IN ('cab','order')),
  title TEXT NOT NULL,
  landmark TEXT NOT NULL,
  inbound INTEGER NOT NULL DEFAULT 0,
  deadline INTEGER NOT NULL,
  capacity INTEGER NOT NULL,
  cost INTEGER NOT NULL,
  notes TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  state TEXT NOT NULL DEFAULT 'open' CHECK(state IN ('open','locked','completed','cancelled','expired')),
  created INTEGER NOT NULL,
  sample INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX plans_by_status ON plans(state,deadline);
CREATE TABLE plan_members (
  plan INTEGER NOT NULL REFERENCES plans(id),
  user INTEGER NOT NULL REFERENCES users(id),
  cart TEXT NOT NULL DEFAULT '[]',
  joined INTEGER NOT NULL,
  PRIMARY KEY(plan,user)
);
CREATE INDEX memberships_by_user ON plan_members(user,plan);
CREATE TABLE plan_messages (
  id INTEGER PRIMARY KEY,
  plan INTEGER NOT NULL REFERENCES plans(id),
  user INTEGER NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE INDEX messages_by_plan ON plan_messages(plan,id);
ALTER TABLE alerts ADD COLUMN planId INTEGER REFERENCES plans(id);
CREATE INDEX alerts_by_plan ON alerts(planId,user,created) WHERE planId IS NOT NULL;
CREATE TRIGGER close_plan_chat AFTER UPDATE OF state ON plans
WHEN new.state IN ('completed','cancelled','expired') BEGIN
  DELETE FROM plan_messages WHERE plan=new.id;
END;

CREATE TABLE schedules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user INTEGER NOT NULL REFERENCES users(id),
  origin TEXT NOT NULL,
  destination TEXT NOT NULL,
  weekdays TEXT NOT NULL,
  departure TEXT NOT NULL,
  duration INTEGER NOT NULL,
  capacity INTEGER NOT NULL,
  preferences TEXT NOT NULL,
  nextAt INTEGER,
  lastRun INTEGER,
  lastStatus TEXT
);
CREATE INDEX schedules_by_user ON schedules(user);
CREATE INDEX schedules_by_time ON schedules(nextAt) WHERE nextAt IS NOT NULL;
ALTER TABLE availability ADD COLUMN scheduleId INTEGER;
