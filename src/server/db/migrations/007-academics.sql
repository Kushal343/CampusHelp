CREATE TABLE academic_posts (
  id INTEGER PRIMARY KEY,
  author INTEGER NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL CHECK(kind IN ('partner','notes','tutor','session','review','project','doubt')),
  course TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  created INTEGER NOT NULL,
  revision INTEGER NOT NULL,
  closed INTEGER NOT NULL DEFAULT 0,
  capacity INTEGER,
  starts INTEGER,
  place TEXT,
  availability TEXT,
  mode TEXT,
  teamType TEXT,
  skills TEXT,
  term TEXT,
  score INTEGER,
  workload INTEGER,
  link TEXT
);
CREATE INDEX academic_by_course ON academic_posts(course,kind,created);
CREATE UNIQUE INDEX academic_by_revision ON academic_posts(revision);
CREATE UNIQUE INDEX academic_one_per_course ON academic_posts(author,course,kind)
  WHERE closed=0 AND kind IN ('partner','review');

CREATE TABLE academic_files (
  post INTEGER PRIMARY KEY REFERENCES academic_posts(id),
  content BLOB NOT NULL
);
CREATE TABLE academic_members (
  post INTEGER NOT NULL REFERENCES academic_posts(id),
  user INTEGER NOT NULL REFERENCES users(id),
  status TEXT NOT NULL CHECK(status IN ('pending','joined','declined')),
  intro TEXT NOT NULL,
  PRIMARY KEY(post,user)
);
CREATE INDEX academic_by_user ON academic_members(user,status);
CREATE TABLE academic_messages (
  id INTEGER PRIMARY KEY,
  post INTEGER NOT NULL REFERENCES academic_posts(id),
  user INTEGER NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE INDEX academic_chat ON academic_messages(post,id);
CREATE TABLE academic_answers (
  id INTEGER PRIMARY KEY,
  post INTEGER NOT NULL REFERENCES academic_posts(id),
  user INTEGER NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  created INTEGER NOT NULL,
  accepted INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX academic_thread ON academic_answers(post,id);
CREATE UNIQUE INDEX academic_solution ON academic_answers(post) WHERE accepted=1;
ALTER TABLE alerts ADD COLUMN academicId INTEGER REFERENCES academic_posts(id);
