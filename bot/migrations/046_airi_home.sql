-- v1.3.2: Airi's home server, where she's part of the staff (lib/airihome.js)
CREATE TABLE IF NOT EXISTS airi_home (
  guild_id     TEXT PRIMARY KEY,
  channels     JSONB NOT NULL DEFAULT '{}'::jsonb, -- chosen channels (chat, welcome, intros, support, log, events)
  role_id      TEXT,                               -- the opt-in ping role for her games
  paused       BOOLEAN NOT NULL DEFAULT false,
  day          DATE,                               -- today, Irish time, for the counters below
  starters     INTEGER NOT NULL DEFAULT 0,
  games        INTEGER NOT NULL DEFAULT 0,
  plan         JSONB NOT NULL DEFAULT '[]'::jsonb, -- today's pop-up game times (minutes after midnight)
  last_starter TIMESTAMPTZ,
  last_event   DATE
);
CREATE TABLE IF NOT EXISTS airi_home_seen (
  guild_id TEXT NOT NULL,
  user_id  TEXT NOT NULL,
  what     TEXT NOT NULL, -- 'welcome' | 'intro': Airi does each once per person
  at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (guild_id, user_id, what)
);
