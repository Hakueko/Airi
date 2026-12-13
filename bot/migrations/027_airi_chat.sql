-- Airi chat: how chatty Airi is in a server, her chat channel, and how many replies she gave each day (cost control)
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS chat_mode TEXT NOT NULL DEFAULT 'shy';   -- off | shy | normal | chatty
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS chat_channel_id TEXT;
CREATE TABLE IF NOT EXISTS chat_usage (
  guild_id TEXT NOT NULL,
  day DATE NOT NULL,
  replies INT NOT NULL DEFAULT 0,
  in_tokens INT NOT NULL DEFAULT 0,
  out_tokens INT NOT NULL DEFAULT 0,
  PRIMARY KEY (guild_id, day)
);
