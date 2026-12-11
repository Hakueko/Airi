-- House drinks: each café can design a few drinks of its own (slots unlock with café levels)
CREATE TABLE IF NOT EXISTS custom_drinks (
  id         SERIAL PRIMARY KEY,
  guild_id   TEXT NOT NULL,
  name       TEXT NOT NULL,
  emoji      TEXT NOT NULL DEFAULT '☕',
  price      INTEGER NOT NULL,
  recipe     JSONB NOT NULL,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by TEXT,
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ,
  deleted_by TEXT
);
CREATE INDEX IF NOT EXISTS custom_drinks_guild ON custom_drinks (guild_id);

-- What someone is building right now (kept in the database so a restart doesn't lose it)
CREATE TABLE IF NOT EXISTS drink_drafts (
  id         SERIAL PRIMARY KEY,
  guild_id   TEXT NOT NULL,
  user_id    TEXT NOT NULL,
  drink_id   INTEGER,
  recipe     JSONB NOT NULL,
  name       TEXT,
  emoji      TEXT,
  price      INTEGER,
  page       INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
