-- The café till and total sales (for café levels)
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS till        INTEGER NOT NULL DEFAULT 0;
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS total_sales INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS orders (
  id          SERIAL PRIMARY KEY,
  guild_id    TEXT NOT NULL,
  user_id     TEXT NOT NULL,
  item        TEXT NOT NULL,
  price       INTEGER NOT NULL,
  note        TEXT,
  status      TEXT NOT NULL DEFAULT 'waiting', -- waiting, brewing, served, cancelled
  barista_id  TEXT,
  channel_id  TEXT,
  message_id  TEXT,
  quality     TEXT,                            -- perfect, good, okay, airi
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  claimed_at  TIMESTAMPTZ,
  served_at   TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS orders_open ON orders (guild_id) WHERE status IN ('waiting', 'brewing');

-- Fresh items people are holding (they expire)
CREATE TABLE IF NOT EXISTS tray (
  id         SERIAL PRIMARY KEY,
  guild_id   TEXT NOT NULL,
  user_id    TEXT NOT NULL,
  item       TEXT NOT NULL,
  perfect    BOOLEAN NOT NULL DEFAULT false,
  made_by    TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tray_user ON tray (guild_id, user_id);
