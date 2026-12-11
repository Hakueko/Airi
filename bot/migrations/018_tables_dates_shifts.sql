-- Tables, coffee dates and barista shifts
CREATE TABLE IF NOT EXISTS table_seats (
  guild_id TEXT NOT NULL,
  user_id  TEXT NOT NULL,
  table_no INTEGER NOT NULL,
  sat_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (guild_id, user_id)
);

CREATE TABLE IF NOT EXISTS coffee_dates (
  guild_id TEXT NOT NULL,
  a        TEXT NOT NULL,  -- the smaller user id
  b        TEXT NOT NULL,
  streak   INTEGER NOT NULL DEFAULT 0,
  best     INTEGER NOT NULL DEFAULT 0,
  total    INTEGER NOT NULL DEFAULT 0,
  last_day DATE,
  PRIMARY KEY (guild_id, a, b)
);

CREATE TABLE IF NOT EXISTS shifts (
  id         SERIAL PRIMARY KEY,
  guild_id   TEXT NOT NULL,
  user_id    TEXT NOT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at   TIMESTAMPTZ,
  served     INTEGER NOT NULL DEFAULT 0,
  earned     INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS shifts_open ON shifts (guild_id) WHERE ended_at IS NULL;
