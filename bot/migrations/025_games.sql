-- Games: credits from games today (capped like chat and voice)
ALTER TABLE wallets ADD COLUMN IF NOT EXISTS game_today INT NOT NULL DEFAULT 0;

-- Per person and game: played, won, current and best streak (trivia, flags, tic-tac-toe, brewdle)
CREATE TABLE IF NOT EXISTS game_stats (
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  game TEXT NOT NULL,
  played INT NOT NULL DEFAULT 0,
  won INT NOT NULL DEFAULT 0,
  streak INT NOT NULL DEFAULT 0,
  best INT NOT NULL DEFAULT 0,
  PRIMARY KEY (guild_id, user_id, game)
);

-- Brewdle: one café word a day for the whole server; each person's guesses
CREATE TABLE IF NOT EXISTS brewdle (
  guild_id TEXT NOT NULL,
  day DATE NOT NULL,
  user_id TEXT NOT NULL,
  guesses TEXT[] NOT NULL DEFAULT '{}',
  solved BOOLEAN NOT NULL DEFAULT false,
  PRIMARY KEY (guild_id, day, user_id)
);

-- Would you rather: one vote per person per question message
CREATE TABLE IF NOT EXISTS wyr_votes (
  message_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  choice SMALLINT NOT NULL,
  PRIMARY KEY (message_id, user_id)
);
