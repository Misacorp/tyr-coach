-- The bookkeeping of the hosted part, in Cloudflare D1. Safe to run again.
CREATE TABLE IF NOT EXISTS replays (
  person TEXT NOT NULL,
  -- SHA-256 of the replay. Stays after the replay is gone, so nobody resends it.
  hash TEXT NOT NULL,
  -- How many addresses were given out. Each one is for a file of its own.
  tries INTEGER NOT NULL DEFAULT 1,
  -- asked, read, or why it could not be read.
  state TEXT NOT NULL DEFAULT 'asked',
  -- Milliseconds. When the state changed.
  at INTEGER NOT NULL,
  -- Bytes of the report, which is in KV.
  size INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (person, hash)
);
CREATE INDEX IF NOT EXISTS replays_by_size ON replays (person, size);
CREATE INDEX IF NOT EXISTS replays_by_time ON replays (at);

-- Addresses given out per day. '*' is everybody together.
CREATE TABLE IF NOT EXISTS days (
  who TEXT NOT NULL,
  day TEXT NOT NULL,
  used INTEGER NOT NULL,
  PRIMARY KEY (who, day)
) WITHOUT ROWID;

-- With any row in here, nobody gets an address.
CREATE TABLE IF NOT EXISTS stopped (at INTEGER NOT NULL);
