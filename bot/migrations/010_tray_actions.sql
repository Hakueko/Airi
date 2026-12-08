-- What you're enjoying right now gives a small XP boost
ALTER TABLE wallets ADD COLUMN IF NOT EXISTS perk_item  TEXT;
ALTER TABLE wallets ADD COLUMN IF NOT EXISTS perk_xp    SMALLINT NOT NULL DEFAULT 0;
ALTER TABLE wallets ADD COLUMN IF NOT EXISTS perk_until TIMESTAMPTZ;

-- Sharing something with the table: a few people can grab a bite
CREATE TABLE IF NOT EXISTS shares (
  id         SERIAL PRIMARY KEY,
  guild_id   TEXT NOT NULL,
  user_id    TEXT NOT NULL,
  item       TEXT NOT NULL,
  takers     TEXT[] NOT NULL DEFAULT '{}',
  max_takers SMALLINT NOT NULL DEFAULT 3,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
