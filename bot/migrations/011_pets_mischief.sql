-- One pet per person per server
CREATE TABLE IF NOT EXISTS pets (
  guild_id   TEXT NOT NULL,
  user_id    TEXT NOT NULL,
  type       TEXT NOT NULL,
  name       TEXT NOT NULL,
  happiness  INTEGER NOT NULL DEFAULT 70,  -- value at happy_at; drops 1 per hour after that
  happy_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  xp         INTEGER NOT NULL DEFAULT 0,
  level      INTEGER NOT NULL DEFAULT 1,
  fed_at     TIMESTAMPTZ,
  meals      INTEGER NOT NULL DEFAULT 0,
  mischief   INTEGER NOT NULL DEFAULT 0,
  adopted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (guild_id, user_id)
);

-- A pet knocked something over or stole it
CREATE TABLE IF NOT EXISTS mishaps (
  id         SERIAL PRIMARY KEY,
  guild_id   TEXT NOT NULL,
  victim_id  TEXT NOT NULL,
  owner_id   TEXT NOT NULL,
  item       TEXT NOT NULL,
  price      INTEGER NOT NULL,
  status     TEXT NOT NULL DEFAULT 'pending', -- pending, paid, refused, expired, own
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE wallets ADD COLUMN IF NOT EXISTS last_mishap DATE;
ALTER TABLE cafes   ADD COLUMN IF NOT EXISTS mischief BOOLEAN NOT NULL DEFAULT true;
