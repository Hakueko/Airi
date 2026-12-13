-- The question behind each /wyr or /nhie message (so a vote can redraw the picture)
CREATE TABLE IF NOT EXISTS vote_polls (
  message_id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  question TEXT NOT NULL,
  a TEXT,
  b TEXT,
  rating TEXT NOT NULL DEFAULT 'pg',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
