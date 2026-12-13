-- Levels ("Regulars"): the level someone last reached (NULL = not checked yet, set quietly the first time)
ALTER TABLE wallets ADD COLUMN IF NOT EXISTS level INT;
-- Roles a server gives at a level
CREATE TABLE IF NOT EXISTS level_roles (
  guild_id TEXT NOT NULL,
  level INT NOT NULL,
  role_id TEXT NOT NULL,
  PRIMARY KEY (guild_id, level)
);
-- A short line about yourself on /profile (the same everywhere)
ALTER TABLE users ADD COLUMN IF NOT EXISTS bio TEXT;
