-- v1.3.2: the radio remembers the server's last station, volume, sound layer, play order and panel access
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS radio_prefs JSONB NOT NULL DEFAULT '{}'::jsonb;
