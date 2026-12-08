-- Tips, daily specials and rush hour on orders
ALTER TABLE orders ADD COLUMN IF NOT EXISTS tip     INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS special BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS rush    BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE cafes  ADD COLUMN IF NOT EXISTS rush_until TIMESTAMPTZ;
ALTER TABLE cafes  ADD COLUMN IF NOT EXISTS last_rush  TIMESTAMPTZ;

-- Badges people earn in a server
CREATE TABLE IF NOT EXISTS badges (
  guild_id  TEXT NOT NULL,
  user_id   TEXT NOT NULL,
  badge     TEXT NOT NULL,
  earned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (guild_id, user_id, badge)
);

-- The server's guest book
CREATE TABLE IF NOT EXISTS guestbook (
  id        SERIAL PRIMARY KEY,
  guild_id  TEXT NOT NULL,
  user_id   TEXT NOT NULL,
  text      TEXT NOT NULL,
  signed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS guestbook_guild ON guestbook (guild_id, signed_at DESC);

-- Things Airi finds around the café
CREATE TABLE IF NOT EXISTS lost_found (
  id         SERIAL PRIMARY KEY,
  guild_id   TEXT NOT NULL,
  thing      TEXT NOT NULL,
  reward     INTEGER NOT NULL,
  claimed_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Last time Airi saw someone (for "welcome back")
ALTER TABLE wallets ADD COLUMN IF NOT EXISTS last_seen TIMESTAMPTZ;

-- Counters for badges
ALTER TABLE wallets ADD COLUMN IF NOT EXISTS gifts  INTEGER NOT NULL DEFAULT 0;
ALTER TABLE wallets ADD COLUMN IF NOT EXISTS shares INTEGER NOT NULL DEFAULT 0;
