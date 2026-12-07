-- Who pressed "Wish happy birthday" on which birthday card
CREATE TABLE IF NOT EXISTS birthday_wishes (
  message_id TEXT NOT NULL,
  user_id    TEXT NOT NULL,
  wished_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, user_id)
);
