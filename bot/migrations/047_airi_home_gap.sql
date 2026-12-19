-- v1.3.2: when Airi last started something herself (a chat starter, a game or an event), to keep an hour between them
ALTER TABLE airi_home ADD COLUMN IF NOT EXISTS last_action TIMESTAMPTZ;
