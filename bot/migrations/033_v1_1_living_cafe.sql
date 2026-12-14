-- v1.1 "The Living Café": pantry, menu book reviews, regulars, lab, pets, barista skills, goals, living café, story

-- Pantry: every purchase is its own batch (no stacking) with a real expiry; used oldest first
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS pantry_mode TEXT NOT NULL DEFAULT 'auto';   -- auto (Airi restocks) | managed
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS budget_left INT;                            -- today's supplier budget left
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS budget_day DATE;
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS till_locked BOOLEAN NOT NULL DEFAULT false; -- only the daily budget may buy
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS staff_channel_id TEXT;                      -- 📋 barista news (private)
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS missed_msg_id TEXT;                         -- today's "missed orders" note
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS missed_day DATE;
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS special_item TEXT;                          -- special picked from expiring stock
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS special_day DATE;
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS stars NUMERIC(3,2);                         -- café stars 1-5
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS merchant_until TIMESTAMPTZ;                 -- travelling merchant in the café
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS merchant_stock JSONB;
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS surprise TEXT;                              -- power cut, busker, snow day…
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS surprise_until TIMESTAMPTZ;
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS mystery_key TEXT;                           -- this week's mystery
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS mystery_week DATE;
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS mystery_clues INT NOT NULL DEFAULT 0;
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS mystery_solver TEXT;
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS regulars_on BOOLEAN NOT NULL DEFAULT true;  -- regulars walk in and order

CREATE TABLE IF NOT EXISTS pantry (
  id         BIGSERIAL PRIMARY KEY,
  guild_id   TEXT NOT NULL,
  ing        TEXT NOT NULL,
  qty        INT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  bought_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  source     TEXT                                   -- user id, 'airi', 'merchant', 'pet'
);
CREATE INDEX IF NOT EXISTS pantry_guild ON pantry (guild_id, ing, expires_at);

-- Baked sweets on the counter (a batch of 6, sold until gone or stale)
CREATE TABLE IF NOT EXISTS counter (
  id         BIGSERIAL PRIMARY KEY,
  guild_id   TEXT NOT NULL,
  item       TEXT NOT NULL,
  qty        INT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  baked_by   TEXT,
  baked_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS counter_guild ON counter (guild_id, item, expires_at);

-- What happened in the pantry: buy, bake, waste, missed (for the barista news and the morning report)
CREATE TABLE IF NOT EXISTS pantry_log (
  id       BIGSERIAL PRIMARY KEY,
  guild_id TEXT NOT NULL,
  at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  kind     TEXT NOT NULL,
  what     TEXT NOT NULL,
  detail   TEXT,
  qty      INT NOT NULL DEFAULT 1,
  cost     INT NOT NULL DEFAULT 0,
  user_id  TEXT
);
CREATE INDEX IF NOT EXISTS pantry_log_guild ON pantry_log (guild_id, kind, at);

-- Reviews of menu items (one per served order)
CREATE TABLE IF NOT EXISTS reviews (
  id       BIGSERIAL PRIMARY KEY,
  guild_id TEXT NOT NULL,
  user_id  TEXT NOT NULL,
  item     TEXT NOT NULL,
  stars    SMALLINT NOT NULL CHECK (stars BETWEEN 1 AND 5),
  note     TEXT,
  order_id INT UNIQUE,
  at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS reviews_item ON reviews (item, guild_id);

-- Orders from regulars (npc), latte art pattern, solo shift orders
ALTER TABLE orders ADD COLUMN IF NOT EXISTS npc TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS art TEXT;

-- Regulars: friendship per player, and how each regular feels about this café
CREATE TABLE IF NOT EXISTS npc_hearts (
  guild_id TEXT NOT NULL,
  user_id  TEXT NOT NULL,
  npc      TEXT NOT NULL,
  hearts   INT NOT NULL DEFAULT 0,
  served   INT NOT NULL DEFAULT 0,
  talked_at TIMESTAMPTZ,
  last_at  TIMESTAMPTZ,
  PRIMARY KEY (guild_id, user_id, npc)
);
CREATE TABLE IF NOT EXISTS npc_state (
  guild_id  TEXT NOT NULL,
  npc       TEXT NOT NULL,
  visits    INT NOT NULL DEFAULT 0,
  happy     INT NOT NULL DEFAULT 0,          -- served happily
  unhappy   INT NOT NULL DEFAULT 0,          -- left without their drink
  last_visit TIMESTAMPTZ,
  PRIMARY KEY (guild_id, npc)
);

-- Recipe lab: secret drinks a café discovered (the first discoverer is remembered)
CREATE TABLE IF NOT EXISTS discovered (
  guild_id TEXT NOT NULL,
  key      TEXT NOT NULL,
  user_id  TEXT NOT NULL,
  at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (guild_id, key)
);

-- Pets: expeditions, café jobs, playdates
ALTER TABLE pets ADD COLUMN IF NOT EXISTS trip_until TIMESTAMPTZ;
ALTER TABLE pets ADD COLUMN IF NOT EXISTS trip_hours INT;
ALTER TABLE pets ADD COLUMN IF NOT EXISTS trips INT NOT NULL DEFAULT 0;
ALTER TABLE pets ADD COLUMN IF NOT EXISTS job TEXT;
ALTER TABLE pets ADD COLUMN IF NOT EXISTS playdate_at TIMESTAMPTZ;
ALTER TABLE pets ADD COLUMN IF NOT EXISTS souvenirs TEXT[] NOT NULL DEFAULT '{}';

-- Barista skills (one point per rank)
ALTER TABLE wallets ADD COLUMN IF NOT EXISTS skills JSONB NOT NULL DEFAULT '{}';
ALTER TABLE wallets ADD COLUMN IF NOT EXISTS solo_best INT NOT NULL DEFAULT 0;

-- Daily cozy goals
CREATE TABLE IF NOT EXISTS daily_goals (
  guild_id TEXT NOT NULL,
  user_id  TEXT NOT NULL,
  day      DATE NOT NULL,
  goals    JSONB NOT NULL,                   -- [{ key, need, have }]
  claimed  BOOLEAN NOT NULL DEFAULT false,
  PRIMARY KEY (guild_id, user_id, day)
);

-- Café league: weekly results between servers
CREATE TABLE IF NOT EXISTS league_results (
  week     DATE NOT NULL,
  guild_id TEXT NOT NULL,
  rank     INT NOT NULL,
  cups     INT NOT NULL,
  PRIMARY KEY (week, guild_id)
);

-- Which update log a café has seen (the Update Log is sent once)
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS seen_version TEXT;
