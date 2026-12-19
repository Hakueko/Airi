// How people earn credits in a server's café. Numbers in one place so they're easy to tune.
const { query } = require('../db');
const { WORLD } = require('./world'); // v1.3: players, pets, badges… are global

const RULES = {
  chat: { credits: 2, xp: 10, cooldownMs: 60_000, dailyCap: 60 }, // one reward per minute of chatting
  voice: { credits: 1, xp: 5, everyMs: 5 * 60_000, dailyCap: 60 }, // per 5 minutes in a voice channel
  game: { credits: 3, xp: 15, dailyCap: 45 }, // per game won (trivia, flags, brewdle, tic-tac-toe…)
  daily: { base: 10, perStreak: 2, maxStreakBonus: 20, weekBonus: 25, graceHours: 48 },
  newAccountDays: 7, // accounts younger than this earn half from chat and voice
  perk: { minutes: 60, xp: 10, perfectXp: 20, biteXp: 15, shareBites: 3 }, // enjoying something from your tray
};

const COL = { chat: 'chat_today', voice: 'voice_today', game: 'game_today' }; // fixed names, never user input

// Makes sure the wallet exists and today's counters are fresh.
async function touchWallet(guildId, userId) {
  await query(
    `INSERT INTO wallets (guild_id, user_id, earn_day) VALUES ($1, $2, CURRENT_DATE)
     ON CONFLICT (guild_id, user_id) DO UPDATE SET
       chat_today  = CASE WHEN wallets.earn_day = CURRENT_DATE THEN wallets.chat_today  ELSE 0 END,
       voice_today = CASE WHEN wallets.earn_day = CURRENT_DATE THEN wallets.voice_today ELSE 0 END,
       game_today  = CASE WHEN wallets.earn_day = CURRENT_DATE THEN wallets.game_today  ELSE 0 END,
       earn_day = CURRENT_DATE`,
    [WORLD, userId],
  );
}

// Adds credits and XP from chat or voice, respecting the daily cap.
async function earn(guildId, userId, source, { credits, xp, minutes = 0, message = false }) {
  const col = COL[source];
  const cap = RULES[source].dailyCap;
  await touchWallet(guildId, userId);
  await query(
    `UPDATE wallets SET
       credits = credits + LEAST($3, GREATEST(0, $4 - ${col})),
       ${col}  = ${col}  + LEAST($3, GREATEST(0, $4 - ${col})),
       -- XP bonuses: something from your tray (perk) and sitting at a table with someone (+10%)
       xp = xp + ROUND($5 * (100 + CASE WHEN perk_until > now() THEN perk_xp ELSE 0 END
         + CASE WHEN EXISTS (SELECT 1 FROM table_seats me JOIN table_seats other
             ON other.guild_id = me.guild_id AND other.table_no = me.table_no AND other.user_id <> me.user_id
             WHERE me.guild_id = $8 AND me.user_id = $2 AND me.sat_at > now() - interval '2 hours' AND other.sat_at > now() - interval '2 hours')
           THEN 10 ELSE 0 END) / 100.0)::int,
       voice_min = voice_min + $6,
       messages = messages + $7
     WHERE guild_id = $1 AND user_id = $2`,
    [WORLD, userId, credits, cap, Math.round(xp * require('./staffevents').xpX(guildId)), minutes, message ? 1 : 0, guildId],
  );
  require('./world').seen(guildId, userId).catch(() => {});
  if (message) require('./achieve').bump(userId, 'messages', 1).catch(() => {});
  if (minutes) require('./achieve').bump(userId, 'voice_min', minutes).catch(() => {});
}

module.exports = { RULES, earn, touchWallet };
