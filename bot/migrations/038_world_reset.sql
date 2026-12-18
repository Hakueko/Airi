-- v1.3 "Airi World": players are global (their rows use guild_id '0', see lib/world.js), and the world starts fresh.
-- Approved by the owner on 18 Dec 2026: Airi had an open café in 2 servers, so every bit of game progress is reset.
-- Kept: each server's setup (café name, channels, roles, settings, house drinks, level roles, onboarding),
-- birthdays, reminders, polls, votes on bot lists, and the bot's own state.

-- Where players are: one row per player per server they play in
CREATE TABLE IF NOT EXISTS branch_members (
  guild_id   TEXT NOT NULL,
  user_id    TEXT NOT NULL,
  first_seen TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen  TIMESTAMPTZ NOT NULL DEFAULT now(),
  welcomed   BOOLEAN NOT NULL DEFAULT false,
  PRIMARY KEY (guild_id, user_id)
);
CREATE INDEX IF NOT EXISTS branch_members_user ON branch_members (user_id);
CREATE INDEX IF NOT EXISTS branch_members_recent ON branch_members (guild_id, last_seen DESC);

-- The fresh start
TRUNCATE wallets, inventory, tray, pets, badges, orders, reviews, shifts, shares, mishaps, lost_found,
  guest_requests, counter, pantry, pantry_log, npc_hearts, npc_state, passport, festival_cafes, festival_people,
  game_stats, daily_goals, discovered, drink_drafts, coffee_dates, bonds, interactions, tourney, league_results,
  milestone_claims, brewdle, guestbook, road, road_help, roles_xp, town, town_help, town_plots, town_votes,
  materials, errands, requests, table_seats, counting, favorites;
UPDATE cafes SET till = DEFAULT, total_sales = DEFAULT, xp = DEFAULT, level = DEFAULT, served = DEFAULT,
  week_goal = DEFAULT, week_start = DEFAULT, week_done = DEFAULT, last_guest = DEFAULT, last_party = DEFAULT,
  rush_until = DEFAULT, last_rush = DEFAULT, budget_left = DEFAULT, budget_day = DEFAULT, till_locked = DEFAULT,
  missed_msg_id = DEFAULT, missed_day = DEFAULT, special_item = DEFAULT, special_day = DEFAULT, stars = DEFAULT,
  merchant_until = DEFAULT, merchant_stock = DEFAULT, surprise = DEFAULT, surprise_until = DEFAULT,
  mystery_key = DEFAULT, mystery_week = DEFAULT, mystery_clues = DEFAULT, mystery_solver = DEFAULT,
  seen_version = DEFAULT, unlocks = DEFAULT, house_blend = DEFAULT;
-- timers that belonged to things now gone (orders, guests, pets, shifts, drops…); recurring ones stay
DELETE FROM jobs WHERE NOT done AND kind IN ('order.abandon', 'order.auto', 'guest.leave', 'mishap.expire', 'pet.trip',
  'pet.mischief', 'shift.end', 'drop.fall', 'rush.end', 'town.vote', 'living.surpriseEnd');
DELETE FROM bot_state WHERE key LIKE 'plate:%';

-- Pop-up cafés: every server has a café the moment Airi joins (run by Airi until an admin opens the real one)
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS popup BOOLEAN NOT NULL DEFAULT false;
UPDATE cafes SET popup = true, is_open = true WHERE channel_id IS NULL OR NOT is_open;

-- Streak freezes: one earned every 7-day streak (max 2); a missed day uses one instead of losing the streak
ALTER TABLE wallets ADD COLUMN IF NOT EXISTS streak_freezes SMALLINT NOT NULL DEFAULT 0;
-- The first time someone plays anywhere (for Airi's personal welcome)
ALTER TABLE wallets ADD COLUMN IF NOT EXISTS first_seen TIMESTAMPTZ;
