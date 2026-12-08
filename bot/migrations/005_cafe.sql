-- One café per server
CREATE TABLE IF NOT EXISTS cafes (
  guild_id     TEXT PRIMARY KEY,
  name         TEXT,
  tagline      TEXT,
  channel_id   TEXT,
  barista_role TEXT,
  welcome_gift INTEGER NOT NULL DEFAULT 50,
  is_open      BOOLEAN NOT NULL DEFAULT false,
  opened_at    TIMESTAMPTZ
);

-- Each person's café life in one server
CREATE TABLE IF NOT EXISTS wallets (
  guild_id TEXT NOT NULL,
  user_id  TEXT NOT NULL,
  credits  INTEGER NOT NULL DEFAULT 0 CHECK (credits >= 0),
  sold     INTEGER NOT NULL DEFAULT 0,
  welcomed BOOLEAN NOT NULL DEFAULT false,
  PRIMARY KEY (guild_id, user_id)
);

CREATE TABLE IF NOT EXISTS inventory (
  guild_id TEXT NOT NULL,
  user_id  TEXT NOT NULL,
  item     TEXT NOT NULL,
  qty      INTEGER NOT NULL DEFAULT 0 CHECK (qty >= 0),
  PRIMARY KEY (guild_id, user_id, item)
);
