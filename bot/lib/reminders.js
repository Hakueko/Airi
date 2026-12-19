// v1.3 (#116): opt-in reminders by DM, only the ones a player turns on (/profile reminders):
// daily tip ready · pet back from a trip · board shift ending in 10 minutes · a season pass tier ready to claim.
const { query } = require('../db');
const { WORLD } = require('./world');

const KINDS = {
  daily: { emoji: '💰', name: 'Daily tip ready', about: 'when your next /daily is ready' },
  pet: { emoji: '🧭', name: 'Pet back home', about: 'when your pet comes back from a trip' },
  shift: { emoji: '⏱️', name: 'Shift ending', about: '10 minutes before your board shift ends' },
  season: { emoji: '🎐', name: 'Season reward ready', about: 'when a season pass tier is ready to claim (once a day at most)' },
};

async function of(uid) {
  const w = (await query('SELECT reminders, remind_daily FROM wallets WHERE guild_id = $1 AND user_id = $2', [WORLD, uid])).rows[0];
  const set = new Set(w?.reminders ?? []);
  if (w?.remind_daily) set.add('daily');
  return set;
}
async function set(uid, kinds) {
  const list = kinds.filter((k) => KINDS[k]);
  await query(`INSERT INTO wallets (guild_id, user_id, reminders, remind_daily) VALUES ($1, $2, $3, $4)
    ON CONFLICT (guild_id, user_id) DO UPDATE SET reminders = $3, remind_daily = $4`, [WORLD, uid, list, list.includes('daily')]);
  return list;
}
// Sends a reminder DM if the player turned this kind on
async function send(client, uid, kind, text) {
  if (!(await of(uid)).has(kind)) return false;
  const u = await client.users.fetch(uid).catch(() => null);
  if (!u) return false;
  await u.send(`${text}\n-# you turned this reminder on · change it with **/profile reminders**`).catch(() => {});
  return true;
}

// Season tier: checked when points land; a DM at most once a day
const seasonSent = new Map();
async function seasonTier(uid, client = require('./cafe').getClient()) {
  if (!client || seasonSent.get(uid) === new Date().toISOString().slice(0, 10)) return;
  const s = require('./seasons');
  const m = await s.mine(uid).catch(() => null);
  if (!m || !(m.tier > m.claimed)) return;
  seasonSent.set(uid, new Date().toISOString().slice(0, 10));
  await send(client, uid, 'season', `🎐 **A season reward is ready!** ${m.tier - m.claimed} tier${m.tier - m.claimed === 1 ? '' : 's'} to claim in **/world season**`);
}

function setup() {
  const sch = require('./scheduler');
  sch.on('remind.shift', async (client, { uid, until }) => {
    const r = (await query('SELECT until FROM board_shifts WHERE user_id = $1', [uid])).rows[0];
    if (!r || new Date(r.until).toISOString() !== until) return; // clocked out, or extended
    await send(client, uid, 'shift', `⏱️ **Your shift on the order board ends in 10 minutes.** Clock in again with **/counter board** to keep going`);
  });
}

module.exports = { KINDS, of, set, send, seasonTier, setup };
