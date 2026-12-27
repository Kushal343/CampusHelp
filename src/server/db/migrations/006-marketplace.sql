CREATE TABLE listings (
  id INTEGER PRIMARY KEY,
  seller INTEGER NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  condition TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('sale','rental','free')),
  price INTEGER NOT NULL CHECK(price BETWEEN 0 AND 1000000),
  graduation INTEGER NOT NULL DEFAULT 0 CHECK(graduation=0 OR kind='sale'),
  place TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'open' CHECK(state IN ('open','reserved','rented','returning','sold','given','returned','withdrawn')),
  created INTEGER NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  sample INTEGER NOT NULL DEFAULT 0,
  CHECK((kind='free')=(price=0))
);
CREATE INDEX listings_by_seller ON listings(seller,state);
CREATE INDEX listings_by_status ON listings(state,created);
CREATE TABLE listing_photos (
  listing INTEGER PRIMARY KEY REFERENCES listings(id),
  jpeg BLOB NOT NULL
);
CREATE TABLE offers (
  id INTEGER PRIMARY KEY,
  listing INTEGER NOT NULL REFERENCES listings(id),
  buyer INTEGER NOT NULL REFERENCES users(id),
  amount INTEGER NOT NULL,
  days INTEGER NOT NULL,
  proposedBy INTEGER NOT NULL REFERENCES users(id),
  version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','declined','withdrawn','cancelled','completed')),
  updated INTEGER NOT NULL,
  dueAt INTEGER,
  remindedAt INTEGER
);
CREATE UNIQUE INDEX one_live_bid ON offers(listing,buyer) WHERE status IN ('pending','accepted');
CREATE UNIQUE INDEX one_deal ON offers(listing) WHERE status='accepted';
CREATE INDEX offers_by_buyer ON offers(buyer,listing);
CREATE INDEX offers_by_listing ON offers(listing,status);
CREATE INDEX rentals_due ON offers(dueAt) WHERE status='accepted' AND remindedAt IS NULL;
CREATE TABLE market_messages (
  id INTEGER PRIMARY KEY,
  offer INTEGER NOT NULL REFERENCES offers(id),
  author INTEGER NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE INDEX messages_by_offer ON market_messages(offer,id);
CREATE TABLE market_codes (
  offer INTEGER PRIMARY KEY REFERENCES offers(id),
  code TEXT NOT NULL,
  expires INTEGER NOT NULL,
  failures INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE wishes (
  id INTEGER PRIMARY KEY,
  user INTEGER NOT NULL REFERENCES users(id),
  keywords TEXT NOT NULL,
  category TEXT NOT NULL,
  kind TEXT NOT NULL,
  maxPrice INTEGER NOT NULL,
  UNIQUE(user,keywords,category,kind,maxPrice)
);
ALTER TABLE alerts ADD COLUMN listingId INTEGER REFERENCES listings(id);
CREATE INDEX alerts_by_listing ON alerts(user,listingId,created) WHERE listingId IS NOT NULL;
