ALTER TABLE users ADD COLUMN googleSubject TEXT;
CREATE UNIQUE INDEX unique_google_identity ON users(googleSubject) WHERE googleSubject IS NOT NULL;
