CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,email TEXT UNIQUE,name TEXT,place TEXT,checked INTEGER,avatar INTEGER);
 CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user INTEGER,expires INTEGER);
 CREATE TABLE IF NOT EXISTS requests(id INTEGER PRIMARY KEY,owner INTEGER,category TEXT,title TEXT,details TEXT,
  pickup TEXT,meet TEXT,created INTEGER,expires INTEGER,state TEXT DEFAULT 'open',helper INTEGER,sample INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS alerts(id INTEGER PRIMARY KEY,user INTEGER,request INTEGER,text TEXT,created INTEGER,seen INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY,request INTEGER,user INTEGER,text TEXT,created INTEGER);
 CREATE INDEX IF NOT EXISTS alerts_by_user ON alerts(user,id);
 CREATE INDEX IF NOT EXISTS messages_by_request ON messages(request,id);
 CREATE TABLE IF NOT EXISTS fixes(user INTEGER PRIMARY KEY,token TEXT,matched TEXT,expires INTEGER);
 CREATE TRIGGER IF NOT EXISTS forget_location AFTER DELETE ON sessions BEGIN
    DELETE FROM fixes WHERE token=old.token;
 END;
 CREATE INDEX IF NOT EXISTS alerts_for_request ON alerts(user,request);

CREATE TABLE IF NOT EXISTS availability(
      user INTEGER PRIMARY KEY, mode TEXT NOT NULL, until INTEGER, preferences TEXT NOT NULL,
      origin TEXT, destination TEXT, updated INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS checkins(user INTEGER PRIMARY KEY, duration INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS invitations(
      user INTEGER, request INTEGER, sent INTEGER, PRIMARY KEY(user,request));
    CREATE INDEX IF NOT EXISTS recent_invites ON invitations(user,sent);
    CREATE TABLE IF NOT EXISTS waves(request INTEGER PRIMARY KEY, due INTEGER NOT NULL, skip INTEGER);
    CREATE INDEX IF NOT EXISTS waves_due ON waves(due);
    CREATE INDEX IF NOT EXISTS helping ON requests(helper,state);
    CREATE INDEX IF NOT EXISTS open_expiration ON requests(state,expires);
    CREATE TRIGGER IF NOT EXISTS schedule_invites AFTER INSERT ON requests
      WHEN new.state='open' AND new.sample=0 BEGIN
      INSERT INTO waves(request,due) VALUES(new.id,new.created);
    END;
    CREATE TRIGGER IF NOT EXISTS stop_invites AFTER UPDATE OF state ON requests
      WHEN new.state!='open' BEGIN
      DELETE FROM waves WHERE request=new.id;
    END;

CREATE TABLE IF NOT EXISTS vapid(id INTEGER PRIMARY KEY,publicKey TEXT,privateKey TEXT);
    CREATE TABLE IF NOT EXISTS subscriptions(token TEXT PRIMARY KEY,endpoint TEXT UNIQUE,subscription TEXT);
    CREATE TRIGGER IF NOT EXISTS unsubscribe AFTER DELETE ON sessions BEGIN
      DELETE FROM subscriptions WHERE token=old.token;
    END;

-- Earlier previews kept fixes for 30 minutes.
UPDATE fixes SET expires=expires-900000;
