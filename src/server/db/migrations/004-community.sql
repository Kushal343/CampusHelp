-- A verified handoff is the unit of feedback. Its requester and helper are authoritative.
CREATE TABLE ratings (
  request INTEGER PRIMARY KEY REFERENCES karma(request),
  stars INTEGER NOT NULL CHECK(stars BETWEEN 1 AND 5),
  compliment TEXT,
  created INTEGER NOT NULL
);

-- A missing row means the student is private on both leaderboards.
CREATE TABLE leaderboard_members (
  user INTEGER PRIMARY KEY REFERENCES users(id)
);
CREATE INDEX karma_by_date ON karma(awarded,helper);

CREATE TABLE invite_limits (
  user INTEGER PRIMARY KEY REFERENCES users(id),
  dailyLimit INTEGER NOT NULL CHECK(dailyLimit BETWEEN 0 AND 6),
  cooldown INTEGER NOT NULL CHECK(cooldown IN (20,30,60,120)),
  startHour INTEGER NOT NULL CHECK(startHour BETWEEN 7 AND 22),
  endHour INTEGER NOT NULL CHECK(endHour BETWEEN 8 AND 23 AND endHour>startHour)
);
