-- v1.3.1: the café radio in voice channels (staff can turn it off)
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS radio_on BOOLEAN NOT NULL DEFAULT true;
