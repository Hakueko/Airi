-- v1.3: your bond with Airi, Airi's diary, opt-in reminders
CREATE TABLE IF NOT EXISTS airi_bond (
  user_id    TEXT PRIMARY KEY,
  points     INTEGER NOT NULL DEFAULT 0,
  day        DATE NOT NULL DEFAULT CURRENT_DATE,
  day_points INTEGER NOT NULL DEFAULT 0,
  fav        TEXT
);
CREATE TABLE IF NOT EXISTS airi_diary (day DATE PRIMARY KEY, text TEXT NOT NULL);
ALTER TABLE wallets ADD COLUMN IF NOT EXISTS remind_daily BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS licence_role TEXT;  -- a role this server gives to licensed baristas
