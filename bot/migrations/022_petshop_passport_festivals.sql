-- Pet shop and tricks: what a pet owns, wears and knows
ALTER TABLE pets ADD COLUMN IF NOT EXISTS owned TEXT[] NOT NULL DEFAULT '{}';     -- toys and things to wear
ALTER TABLE pets ADD COLUMN IF NOT EXISTS wearing TEXT;                           -- one accessory at a time
ALTER TABLE pets ADD COLUMN IF NOT EXISTS snacks JSONB NOT NULL DEFAULT '{}';     -- { biscuit: 2, bowl: 1 }
ALTER TABLE pets ADD COLUMN IF NOT EXISTS tricks TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE pets ADD COLUMN IF NOT EXISTS training TEXT;                          -- the trick being learned
ALTER TABLE pets ADD COLUMN IF NOT EXISTS lessons INT NOT NULL DEFAULT 0;         -- lessons done for it
ALTER TABLE pets ADD COLUMN IF NOT EXISTS trained_at TIMESTAMPTZ;
ALTER TABLE pets ADD COLUMN IF NOT EXISTS played_at TIMESTAMPTZ;
ALTER TABLE pets ADD COLUMN IF NOT EXISTS shows INT NOT NULL DEFAULT 0;           -- tricks shown off in the café

-- Café passport: one stamp per server café someone has ordered at (it follows them everywhere)
CREATE TABLE IF NOT EXISTS passport (
  user_id TEXT NOT NULL,
  guild_id TEXT NOT NULL,
  cafe_name TEXT NOT NULL,
  orders INT NOT NULL DEFAULT 1,
  stamped_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, guild_id)
);

-- Seasonal festivals: each café's progress, and each person's festival drinks
CREATE TABLE IF NOT EXISTS festival_cafes (
  guild_id TEXT NOT NULL,
  festival TEXT NOT NULL,   -- e.g. christmas-2026
  served INT NOT NULL DEFAULT 0,
  announced BOOLEAN NOT NULL DEFAULT false,
  done BOOLEAN NOT NULL DEFAULT false,
  PRIMARY KEY (guild_id, festival)
);
CREATE TABLE IF NOT EXISTS festival_people (
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  festival TEXT NOT NULL,
  drinks INT NOT NULL DEFAULT 0,
  PRIMARY KEY (guild_id, user_id, festival)
);
