// Barista ranks (from orders brewed in a server) and shifts.
const { query } = require('../db');

const RANKS = [
  { min: 0, name: 'Trainee', emoji: '🌱', bonus: 0 },
  { min: 25, name: 'Barista', emoji: '☕', bonus: 0.05 },
  { min: 100, name: 'Senior barista', emoji: '🎖️', bonus: 0.1 },
  { min: 250, name: 'Head barista', emoji: '👑', bonus: 0.15 },
  { min: 600, name: 'Master roaster', emoji: '🔥', bonus: 0.2 },
];
const SHIFT = { maxHours: 4, brewBonus: 2 };

const rankFor = (n) => [...RANKS].reverse().find((r) => n >= r.min);
const nextRank = (n) => RANKS.find((r) => r.min > n) ?? null;

async function brews(guildId, userId) {
  return (await query("SELECT count(*)::int AS n FROM orders WHERE guild_id = $1 AND barista_id = $2 AND status = 'served' AND barista_id <> user_id", [guildId, userId])).rows[0].n;
}

async function openShift(guildId, userId) {
  return (await query('SELECT * FROM shifts WHERE guild_id = $1 AND user_id = $2 AND ended_at IS NULL', [guildId, userId])).rows[0] ?? null;
}

async function onDuty(guildId) {
  return (await query(
    `SELECT user_id FROM shifts WHERE guild_id = $1 AND ended_at IS NULL AND started_at > now() - make_interval(hours => $2)`,
    [guildId, SHIFT.maxHours])).rows.map((r) => r.user_id);
}

module.exports = { RANKS, SHIFT, rankFor, nextRank, brews, openShift, onDuty };
