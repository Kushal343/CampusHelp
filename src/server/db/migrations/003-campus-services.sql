CREATE TABLE pools (
  id INTEGER PRIMARY KEY,
  helper INTEGER NOT NULL REFERENCES users(id),
  created INTEGER NOT NULL
);
ALTER TABLE requests ADD COLUMN poolId INTEGER REFERENCES pools(id);
CREATE INDEX requests_by_pool ON requests(poolId);
ALTER TABLE availability ADD COLUMN capacity INTEGER NOT NULL DEFAULT 3 CHECK(capacity BETWEEN 1 AND 5);

ALTER TABLE requests ADD COLUMN loanMinutes INTEGER;
ALTER TABLE requests ADD COLUMN borrowedAt INTEGER;
ALTER TABLE requests ADD COLUMN dueAt INTEGER;
ALTER TABLE requests ADD COLUMN returnRequestedAt INTEGER;
ALTER TABLE requests ADD COLUMN remindedAt INTEGER;
CREATE INDEX pending_returns ON requests(dueAt) WHERE borrowedAt IS NOT NULL AND state='accepted' AND remindedAt IS NULL;
-- Preserve already accepted legacy handoffs. Upgrade open, unpaid borrowing requests.
UPDATE requests SET loanMinutes=30 WHERE category='Borrow' AND state='open' AND spendLimit=0;

ALTER TABLE requests ADD COLUMN itemDate TEXT;
CREATE TABLE item_replies (
  id INTEGER PRIMARY KEY,
  request INTEGER NOT NULL REFERENCES requests(id),
  author INTEGER NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  created INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','declined','matched')),
  UNIQUE(request,author)
);
CREATE INDEX replies_by_author ON item_replies(author,request);
CREATE TRIGGER expire_replies AFTER UPDATE OF state ON requests
WHEN new.itemDate IS NOT NULL AND new.state='expired' BEGIN
  DELETE FROM item_replies WHERE request=new.id;
END;
-- Lost and found posts never participate in nearby invitation waves.
DROP TRIGGER IF EXISTS schedule_invites;
CREATE TRIGGER schedule_invites AFTER INSERT ON requests
WHEN new.state='open' AND new.sample=0 AND new.itemDate IS NULL BEGIN
  INSERT INTO waves(request,due) VALUES(new.id,new.created);
END;
