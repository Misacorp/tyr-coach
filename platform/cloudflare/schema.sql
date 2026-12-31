-- The bookkeeping of the hosted part, in Cloudflare D1. Safe to run again.
CREATE TABLE IF NOT EXISTS replays (
  person TEXT NOT NULL,
  -- SHA-256 of the replay. Stays after the replay is gone, so nobody resends it.
  hash TEXT NOT NULL,
  -- How many addresses were given out. Each one is for a file of its own.
  tries INTEGER NOT NULL DEFAULT 1,
  -- asked, read, removed by whoever sent it, or why it could not be read.
  state TEXT NOT NULL DEFAULT 'asked',
  -- Milliseconds. When the state changed.
  at INTEGER NOT NULL,
  -- Bytes of the report, which is in KV.
  size INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (person, hash)
);
DROP INDEX IF EXISTS replays_by_size;
CREATE INDEX IF NOT EXISTS replays_by_time ON replays (at);
-- Few, so that each look can ask for them.
CREATE INDEX IF NOT EXISTS replays_unread ON replays (person, at)
  WHERE state NOT IN ('asked', 'read');
-- What somebody sent, newest first, for the settings.
CREATE INDEX IF NOT EXISTS replays_by_sender ON replays (person, at)
  WHERE state NOT IN ('asked', 'removed');

-- Bytes of everybody's reports, so that nobody has to add up all replays. This
-- counts them again each time.
CREATE TABLE IF NOT EXISTS rooms (
  person TEXT PRIMARY KEY,
  used INTEGER NOT NULL
) WITHOUT ROWID;
INSERT OR REPLACE INTO rooms (person, used)
  SELECT person, sum(size) FROM replays GROUP BY person;

-- Addresses given out per day. '*' is everybody together. Also what one Discord
-- account wrote, as 'insights <account>', and 'insights' for everybody.
CREATE TABLE IF NOT EXISTS days (
  who TEXT NOT NULL,
  day TEXT NOT NULL,
  used INTEGER NOT NULL,
  PRIMARY KEY (who, day)
) WITHOUT ROWID;

-- With any row in here, nobody gets an address.
CREATE TABLE IF NOT EXISTS stopped (at INTEGER NOT NULL);

-- The SHA-256 of the code in the owner's join link. No row: nobody can join.
CREATE TABLE IF NOT EXISTS joining (code TEXT PRIMARY KEY) WITHOUT ROWID;

-- Who made an upload link in the app. The others are in people.ts.
CREATE TABLE IF NOT EXISTS senders (
  -- 'd-' and the Discord account.
  person TEXT PRIMARY KEY,
  -- In the game. Their replays are read for this player.
  name TEXT NOT NULL,
  -- The SHA-256 of the key. A new link replaces it.
  key TEXT NOT NULL UNIQUE,
  made INTEGER NOT NULL,
  -- When an uploader first used the key. A new link begins without it. A
  -- database that had this table before needs once:
  -- ALTER TABLE senders ADD COLUMN used INTEGER;
  used INTEGER,
  -- 1 when the owner wants no more replays from them.
  blocked INTEGER NOT NULL DEFAULT 0
) WITHOUT ROWID;

-- Everybody who was in a recorded match, on either team.
CREATE TABLE IF NOT EXISTS players (
  -- The number that browsers see.
  id INTEGER PRIMARY KEY,
  -- The account in the game. Stays the same when the name changes.
  account TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  -- The name in the form that a search compares.
  fold TEXT NOT NULL,
  -- Recordings made by somebody on the player's own team.
  seen INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS players_by_name ON players (fold);
CREATE INDEX IF NOT EXISTS players_by_seen ON players (seen);

-- One row for each player in each recording. The replay is gone afterwards, so
-- this also keeps what is not used yet, such as the other team.
CREATE TABLE IF NOT EXISTS seats (
  player INTEGER NOT NULL,
  -- The same as in replays.
  at INTEGER NOT NULL,
  person TEXT NOT NULL,
  hash TEXT NOT NULL,
  -- The game's own id of the match, or the hash if the replay had none.
  game TEXT NOT NULL,
  -- The player's id in the report.
  seat TEXT NOT NULL,
  -- 1 on the team of whoever recorded.
  own INTEGER NOT NULL,
  -- The name in that recording. A database from before 26 December 2026 needs
  -- once: ALTER TABLE seats ADD COLUMN name TEXT;
  name TEXT,
  PRIMARY KEY (player, at, person, hash)
) WITHOUT ROWID;
-- For the owner, who looks at one recording and not at one player.
CREATE INDEX IF NOT EXISTS seats_by_hash ON seats (hash);

-- What lists and graphs show of one match, for each player in each recording. A
-- few hundred bytes, so that a browser need not load reports for that.
CREATE TABLE IF NOT EXISTS briefs (
  player INTEGER NOT NULL,
  -- When the match began, on the clock of the recording computer.
  played TEXT NOT NULL,
  person TEXT NOT NULL,
  hash TEXT NOT NULL,
  -- These four are the same as in seats.
  game TEXT NOT NULL,
  at INTEGER NOT NULL,
  seat TEXT NOT NULL,
  own INTEGER NOT NULL,
  tank TEXT,
  -- JSON. See src/brief.ts.
  brief TEXT NOT NULL,
  PRIMARY KEY (player, played, person, hash)
) WITHOUT ROWID;

-- Which player a Discord account says it is. Everybody may say anything.
CREATE TABLE IF NOT EXISTS links (
  discord TEXT PRIMARY KEY,
  player INTEGER NOT NULL
) WITHOUT ROWID;

-- What players write about their matches. See src/insight.ts.
CREATE TABLE IF NOT EXISTS insights (
  discord TEXT NOT NULL,
  game TEXT NOT NULL,
  -- tank, map, match, or the kind of a tip.
  about TEXT NOT NULL,
  player INTEGER NOT NULL,
  played TEXT NOT NULL,
  tank TEXT,
  map TEXT NOT NULL,
  -- The version of the tips that the player saw.
  rules INTEGER NOT NULL,
  text TEXT NOT NULL,
  -- 1 when a tip is right, 0 when it is wrong.
  fits INTEGER,
  -- Seconds into the replay.
  t INTEGER,
  at INTEGER NOT NULL,
  PRIMARY KEY (discord, game, about)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS insights_by_time ON insights (at);
