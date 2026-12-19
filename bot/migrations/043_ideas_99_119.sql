-- v1.3: the rest of ideas 99–119 (comeback gifts, Airi's outfits, moments, duo brews, the mystery regular,
-- guest-designed cups, reminders, study at a café table)
ALTER TABLE wallets ADD COLUMN IF NOT EXISTS last_active TIMESTAMPTZ;
ALTER TABLE wallets ADD COLUMN IF NOT EXISTS reminders TEXT[] NOT NULL DEFAULT '{}';     -- daily, pet, shift, season
ALTER TABLE airi_bond ADD COLUMN IF NOT EXISTS last_bday INTEGER;                          -- the year Airi last wished happy birthday
CREATE TABLE IF NOT EXISTS moments (id BIGSERIAL PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, detail TEXT, item TEXT, at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS moments_user ON moments (user_id, at DESC);
CREATE TABLE IF NOT EXISTS outfit_votes (season INTEGER NOT NULL, user_id TEXT NOT NULL, outfit TEXT NOT NULL, PRIMARY KEY (season, user_id));
CREATE TABLE IF NOT EXISTS duo_brews (id SERIAL PRIMARY KEY, a TEXT NOT NULL, b TEXT NOT NULL, recipe TEXT NOT NULL, step INTEGER NOT NULL DEFAULT 0,
  mistakes INTEGER NOT NULL DEFAULT 0, started_at TIMESTAMPTZ NOT NULL DEFAULT now(), state TEXT NOT NULL DEFAULT 'open', guild_id TEXT, channel_id TEXT);
CREATE TABLE IF NOT EXISTS mystery_regular (week TEXT PRIMARY KEY, npc TEXT NOT NULL, winner TEXT, won_at TIMESTAMPTZ);
CREATE TABLE IF NOT EXISTS mystery_serves (week TEXT NOT NULL, guild_id TEXT NOT NULL, user_id TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (week, guild_id, user_id));
CREATE TABLE IF NOT EXISTS guest_items (id TEXT PRIMARY KEY, name TEXT NOT NULL, artist TEXT NOT NULL, png BYTEA NOT NULL, season INTEGER, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS study_tables (user_id TEXT PRIMARY KEY, guild_id TEXT, started_at TIMESTAMPTZ NOT NULL DEFAULT now(), minutes INTEGER NOT NULL DEFAULT 25);
ALTER TABLE airi_bond ADD COLUMN IF NOT EXISTS outfit TEXT;
ALTER TABLE wallets ADD COLUMN IF NOT EXISTS first_drink BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS raffles (message_id TEXT PRIMARY KEY, guild_id TEXT NOT NULL, channel_id TEXT NOT NULL, prize INTEGER NOT NULL, ends_at TIMESTAMPTZ NOT NULL, by_user TEXT, people TEXT[] NOT NULL DEFAULT '{}', done BOOLEAN NOT NULL DEFAULT false);
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS xp_boost_until TIMESTAMPTZ;
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS overlay_key TEXT;
ALTER TABLE world_road ADD COLUMN IF NOT EXISTS chapter_start INTEGER;
ALTER TABLE world_road ADD COLUMN IF NOT EXISTS warned BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE academy_runs ADD COLUMN IF NOT EXISTS mentor TEXT;
ALTER TABLE wallets ADD COLUMN IF NOT EXISTS title TEXT;
ALTER TABLE wallets ADD COLUMN IF NOT EXISTS frame TEXT;
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS plaza_news BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE plaza ADD COLUMN IF NOT EXISTS hidden BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS guild_inviters (guild_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now(), rewarded BOOLEAN NOT NULL DEFAULT false);
CREATE TABLE IF NOT EXISTS story_club (month TEXT PRIMARY KEY, npc TEXT NOT NULL, options TEXT[] NOT NULL, text TEXT, state TEXT NOT NULL DEFAULT 'open', message_id TEXT, channel_id TEXT);
CREATE TABLE IF NOT EXISTS club_votes (month TEXT NOT NULL, user_id TEXT NOT NULL, choice INTEGER NOT NULL, PRIMARY KEY (month, user_id));
CREATE TABLE IF NOT EXISTS recipe_ideas (id SERIAL PRIMARY KEY, author TEXT NOT NULL, author_name TEXT, name TEXT NOT NULL, about TEXT, hot BOOLEAN NOT NULL DEFAULT true, voters TEXT[] NOT NULL DEFAULT '{}', state TEXT NOT NULL DEFAULT 'open', message_id TEXT, at TIMESTAMPTZ NOT NULL DEFAULT now());
ALTER TABLE plaza ADD COLUMN IF NOT EXISTS reports TEXT[] NOT NULL DEFAULT '{}';
