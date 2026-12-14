-- v1.1: house drinks can list their own pantry ingredients (NULL = worked out from the drink's parts)
ALTER TABLE custom_drinks ADD COLUMN IF NOT EXISTS ingredients JSONB;
ALTER TABLE drink_drafts ADD COLUMN IF NOT EXISTS ingredients JSONB;
