-- Airi chats in every channel; admins can still open or close single channels for her
CREATE TABLE IF NOT EXISTS chat_channels (
  guild_id TEXT NOT NULL,
  channel_id TEXT NOT NULL,
  rule TEXT NOT NULL,              -- 'allow' (she may chat here) | 'block' (she never talks here)
  PRIMARY KEY (guild_id, channel_id)
);
