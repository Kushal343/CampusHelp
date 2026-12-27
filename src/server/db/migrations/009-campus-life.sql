ALTER TABLE users ADD COLUMN hostel TEXT;
CREATE TABLE life_posts (
  id INTEGER PRIMARY KEY,
  host INTEGER NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL CHECK(kind IN ('partner','match','poll')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  created INTEGER NOT NULL,
  revision INTEGER NOT NULL UNIQUE,
  closed INTEGER NOT NULL DEFAULT 0,
  sport TEXT,
  level TEXT,
  place TEXT,
  availability TEXT,
  starts INTEGER,
  capacity INTEGER,
  reserved INTEGER,
  hostel TEXT,
  choices TEXT,
  deadline INTEGER,
  CHECK (kind='poll' OR (hostel IS NULL AND capacity>=2 AND reserved>=1 AND reserved<capacity))
);
CREATE INDEX life_audience ON life_posts(hostel,revision);
CREATE TABLE life_players (
  post INTEGER NOT NULL REFERENCES life_posts(id),
  user INTEGER NOT NULL REFERENCES users(id),
  status TEXT NOT NULL CHECK(status IN ('pending','joined','declined')),
  intro TEXT,
  PRIMARY KEY(post,user)
);
CREATE TABLE life_messages (
  id INTEGER PRIMARY KEY,
  post INTEGER NOT NULL REFERENCES life_posts(id),
  user INTEGER NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE INDEX life_chat ON life_messages(post,id);
CREATE TABLE poll_votes (
  post INTEGER NOT NULL REFERENCES life_posts(id),
  user INTEGER NOT NULL REFERENCES users(id),
  choice INTEGER NOT NULL CHECK(choice BETWEEN 0 AND 5),
  PRIMARY KEY(post,user)
);
ALTER TABLE alerts ADD COLUMN lifeId INTEGER REFERENCES life_posts(id);
