-- Before this migration only Hyderabad accounts could sign in. Never default
-- new registrations to Hyderabad when a campus cannot be resolved.
CREATE TABLE campuses (id TEXT PRIMARY KEY NOT NULL);
INSERT INTO campuses VALUES ('HYD'), ('GOA'), ('PIL');
ALTER TABLE users ADD COLUMN campusId TEXT REFERENCES campuses(id);
UPDATE users SET campusId='HYD';
CREATE TRIGGER require_campus BEFORE INSERT ON users WHEN NEW.campusId IS NULL
BEGIN SELECT RAISE(ABORT, 'Campus required'); END;
CREATE TRIGGER fixed_campus BEFORE UPDATE OF campusId ON users WHEN NEW.campusId IS NOT OLD.campusId
BEGIN SELECT RAISE(ABORT, 'Campus is fixed at registration'); END;
CREATE INDEX users_by_campus ON users(campusId,id);

-- The creator is the single source of truth for a resource's campus.
CREATE VIEW campus_requests AS
  SELECT r.*,u.campusId FROM requests r JOIN users u ON u.id=r.owner;
CREATE VIEW campus_academics AS
  SELECT p.*,u.campusId FROM academic_connections p JOIN users u ON u.id=p.author;
CREATE VIEW campus_life AS
  SELECT p.*,u.campusId FROM life_posts p JOIN users u ON u.id=p.host;
CREATE INDEX campus_owner_requests ON requests(owner,state,created);
CREATE INDEX campus_host_plans ON plans(host,state);
CREATE INDEX campus_seller_listings ON listings(seller,state);
CREATE INDEX campus_author_posts ON academic_posts(author,revision);
CREATE INDEX campus_host_life ON life_posts(host,revision);

-- Guard the handoff and outgoing inbox at the database boundary too. All
-- push-producing paths commit their inbox entry before dispatch.
CREATE TRIGGER same_campus_helper_insert BEFORE INSERT ON requests
WHEN NEW.helper IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM users a JOIN users b ON a.campusId=b.campusId
  WHERE a.id=NEW.owner AND b.id=NEW.helper
)
BEGIN SELECT RAISE(ABORT, 'Invalid helper campus'); END;

CREATE TRIGGER same_campus_helper BEFORE UPDATE OF owner,helper ON requests
WHEN NEW.helper IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM users a JOIN users b ON a.campusId=b.campusId
  WHERE a.id=NEW.owner AND b.id=NEW.helper
)
BEGIN SELECT RAISE(ABORT, 'Invalid helper campus'); END;

CREATE TRIGGER same_campus_alert BEFORE INSERT ON alerts
WHEN NOT EXISTS (
  SELECT 1 FROM users recipient WHERE recipient.id=NEW.user
  AND (NEW.request IS NULL OR EXISTS (
    SELECT 1 FROM campus_requests WHERE id=NEW.request AND campusId=recipient.campusId))
  AND (NEW.planId IS NULL OR EXISTS (
    SELECT 1 FROM plans p JOIN users u ON u.id=p.host WHERE p.id=NEW.planId AND u.campusId=recipient.campusId))
  AND (NEW.listingId IS NULL OR EXISTS (
    SELECT 1 FROM listings l JOIN users u ON u.id=l.seller WHERE l.id=NEW.listingId AND u.campusId=recipient.campusId))
  AND (NEW.academicId IS NULL OR EXISTS (
    SELECT 1 FROM campus_academics WHERE id=NEW.academicId AND campusId=recipient.campusId))
  AND (NEW.lifeId IS NULL OR EXISTS (
    SELECT 1 FROM campus_life WHERE id=NEW.lifeId AND campusId=recipient.campusId))
)
BEGIN SELECT RAISE(ABORT, 'Invalid alert campus'); END;
