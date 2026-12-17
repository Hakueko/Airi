-- v1.2 "The Café Road": the server's road, the town, materials, errands, roles; and a small key/value store
CREATE TABLE IF NOT EXISTS bot_state (
  key   TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb
);

-- One road per server
CREATE TABLE IF NOT EXISTS road (
  guild_id    TEXT PRIMARY KEY,
  level       INTEGER NOT NULL DEFAULT 1,        -- the level being played now (1..300)
  parts       JSONB NOT NULL DEFAULT '[]'::jsonb,  -- the current level's goal: [{ k, have, need }], sizes fixed when it starts
  started_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  stars       JSONB NOT NULL DEFAULT '{}'::jsonb,  -- { "1": 3, "2": 2, ... }
  titles      JSONB NOT NULL DEFAULT '[]'::jsonb,  -- café titles earned at chapter ends
  map_msg     TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Who helped on which level (for rewards, top helpers and roles)
CREATE TABLE IF NOT EXISTS road_help (
  guild_id TEXT NOT NULL,
  level    INTEGER NOT NULL,
  user_id  TEXT NOT NULL,
  amount   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (guild_id, level, user_id)
);
-- Per-person counts for roles and titles (barista, supplier, critic, host, decorator)
CREATE TABLE IF NOT EXISTS roles_xp (
  guild_id TEXT NOT NULL,
  user_id  TEXT NOT NULL,
  role     TEXT NOT NULL,
  xp       INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (guild_id, user_id, role)
);

-- The town: buildings on plots
CREATE TABLE IF NOT EXISTS town (
  guild_id   TEXT NOT NULL,
  building   TEXT NOT NULL,                      -- garden, bakery, terrace, roastery, …
  level      INTEGER NOT NULL DEFAULT 0,         -- 0 = being built for the first time
  building_to INTEGER NOT NULL DEFAULT 1,        -- the level being built (level + 1), or = level when nothing is being built
  given      JSONB NOT NULL DEFAULT '{}'::jsonb, -- materials given toward the current construction
  helps      INTEGER NOT NULL DEFAULT 0,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (guild_id, building)
);
CREATE TABLE IF NOT EXISTS town_help (
  guild_id TEXT NOT NULL,
  building TEXT NOT NULL,
  user_id  TEXT NOT NULL,
  amount   INTEGER NOT NULL DEFAULT 0,
  last_help DATE,
  PRIMARY KEY (guild_id, building, user_id)
);
-- What to build on a newly opened plot
CREATE TABLE IF NOT EXISTS town_votes (
  guild_id TEXT NOT NULL,
  plot     INTEGER NOT NULL,                   -- 1..4, the plots that open on the road
  user_id  TEXT NOT NULL,
  choice   TEXT NOT NULL,
  PRIMARY KEY (guild_id, plot, user_id)
);
-- Everyone's own materials (from errands and play), per café
CREATE TABLE IF NOT EXISTS materials (
  guild_id TEXT NOT NULL,
  user_id  TEXT NOT NULL,
  item     TEXT NOT NULL,
  qty      INTEGER NOT NULL DEFAULT 0 CHECK (qty >= 0),
  PRIMARY KEY (guild_id, user_id, item)
);
-- Errands done today (3 a day)
CREATE TABLE IF NOT EXISTS errands (
  guild_id TEXT NOT NULL,
  user_id  TEXT NOT NULL,
  day      DATE NOT NULL,
  done     INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (guild_id, user_id, day)
);
-- The request board: someone asks for materials or ingredients for the café
CREATE TABLE IF NOT EXISTS requests (
  id        SERIAL PRIMARY KEY,
  guild_id  TEXT NOT NULL,
  user_id   TEXT NOT NULL,
  item      TEXT NOT NULL,
  qty       INTEGER NOT NULL,
  filled    INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed    BOOLEAN NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS requests_open ON requests (guild_id) WHERE NOT closed;
-- A plot's vote: open until closes_at (then the most votes wins; staff can start it sooner)
CREATE TABLE IF NOT EXISTS town_plots (
  guild_id  TEXT NOT NULL,
  plot      INTEGER NOT NULL,
  building  TEXT,                              -- null while the vote runs
  closes_at TIMESTAMPTZ,
  PRIMARY KEY (guild_id, plot)
);
-- Café extras unlocked on the road: titles, decorations, art patterns, menu items
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS unlocks JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS house_blend TEXT;
