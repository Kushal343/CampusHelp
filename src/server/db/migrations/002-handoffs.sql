ALTER TABLE requests ADD COLUMN spendLimit INTEGER NOT NULL DEFAULT 0 CHECK(spendLimit >= 0);
ALTER TABLE requests ADD COLUMN spent INTEGER CHECK(spent BETWEEN 0 AND spendLimit);
ALTER TABLE requests ADD COLUMN pickedAt INTEGER;
ALTER TABLE requests ADD COLUMN enRouteAt INTEGER;
ALTER TABLE requests ADD COLUMN completedAt INTEGER;
CREATE INDEX requests_by_owner ON requests(owner,state);
CREATE INDEX messages_by_user ON messages(user,request);

-- Apply example limits only to demo fixtures created before this migration.
UPDATE requests SET spendLimit=CASE title
  WHEN 'Tennis ball from CP' THEN 150
  WHEN 'Cold coffee from the cafeteria' THEN 80
  WHEN 'Pick up my printouts' THEN 50
  WHEN 'A packet of biscuits' THEN 40
  ELSE 0 END
WHERE sample=1 AND state='open';

-- Codes must never be part of the public request row.
CREATE TABLE handoffs (
  request INTEGER PRIMARY KEY REFERENCES requests(id),
  code TEXT NOT NULL,
  expires INTEGER NOT NULL,
  failures INTEGER NOT NULL DEFAULT 0
);
CREATE TRIGGER invalidate_code AFTER UPDATE OF state ON requests
WHEN new.state <> 'accepted' BEGIN
  DELETE FROM handoffs WHERE request=new.id;
END;

CREATE TABLE karma (
  request INTEGER PRIMARY KEY REFERENCES requests(id),
  helper INTEGER NOT NULL REFERENCES users(id),
  points INTEGER NOT NULL CHECK(points>0),
  awarded INTEGER NOT NULL
);
CREATE INDEX karma_by_helper ON karma(helper);

CREATE TABLE reports (
  id INTEGER PRIMARY KEY,
  request INTEGER NOT NULL REFERENCES requests(id),
  reporter INTEGER NOT NULL REFERENCES users(id),
  subject INTEGER NOT NULL REFERENCES users(id),
  reason TEXT NOT NULL,
  details TEXT NOT NULL,
  created INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','resolved','dismissed')),
  reviewed INTEGER,
  UNIQUE(request,reporter,subject),
  CHECK(reporter<>subject)
);
CREATE INDEX pending_reports ON reports(status,created);
