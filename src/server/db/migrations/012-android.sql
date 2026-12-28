CREATE TABLE android_devices (
  session TEXT PRIMARY KEY NOT NULL,
  registration TEXT UNIQUE NOT NULL
);
CREATE TRIGGER remove_android_device AFTER DELETE ON sessions BEGIN
  DELETE FROM android_devices WHERE session=old.token;
END;
CREATE TABLE blocks (
  actor INTEGER NOT NULL,
  subject INTEGER NOT NULL,
  PRIMARY KEY(actor,subject)
);
