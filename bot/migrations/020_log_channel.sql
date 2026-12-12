-- A second channel for the café's small news (badges, seats, upgrades…), so the café channel stays about orders
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS log_channel_id TEXT;
