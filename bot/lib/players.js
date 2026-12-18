// v1.3: a player's standing in the Airi world: new-account limits (so alts can't farm the market and trades),
// owner mutes (no trading, gifts, market or public posts for a while) and bans (Airi ignores them).
const { query } = require('../db');

const NEW = { days: 7, level: 5 };
const LIMITS = {
  giftsPerDay: 5, giftCreditsPerDay: 300, newGiftCreditsPerDay: 50, tradesPerDay: 10, listings: 10,
  marketFee: 0.05, tradeFee: 0.03,
};

async function flags(uid) {
  return (await query('SELECT * FROM player_flags WHERE user_id = $1', [uid])).rows[0] ?? null;
}
const banCache = new Map();
async function isBanned(uid) {
  const c = banCache.get(uid);
  if (c && Date.now() - c.at < 60e3) return c.yes;
  const yes = Boolean((await flags(uid).catch(() => null))?.banned);
  banCache.set(uid, { yes, at: Date.now() });
  return yes;
}
// Banned people get one quiet note and nothing else
async function blocked(interaction) {
  if (!(await isBanned(interaction.user.id))) return false;
  if (interaction.isRepliable?.() && !interaction.replied && !interaction.deferred) {
    await interaction.reply({ content: '🚪 You can\'t use Airi right now.', flags: 64 }).catch(() => {});
  }
  return true;
}
async function muted(uid) {
  const f = await flags(uid);
  return f?.muted_until && new Date(f.muted_until) > new Date() ? f : null;
}

// May this player trade, sell and send big gifts? Returns null, or a kind reason why not.
async function canTrade(uid) {
  const m = await muted(uid);
  if (m) return `You can't trade right now (until <t:${Math.floor(new Date(m.muted_until).getTime() / 1000)}:D>).`;
  const w = (await query("SELECT joined_at, level FROM wallets WHERE guild_id = '0' AND user_id = $1", [uid])).rows[0];
  const days = w?.joined_at ? (Date.now() - new Date(w.joined_at).getTime()) / 86400e3 : 0;
  if (days < NEW.days || (w?.level ?? 0) < NEW.level) {
    const left = Math.max(0, Math.ceil(NEW.days - days));
    return `Trading and the market open after ${NEW.days} days in the Airi world and level ${NEW.level}${left ? ` (${left} day${left === 1 ? '' : 's'} to go` : ' ('}${(w?.level ?? 0) < NEW.level ? `${left ? ', ' : ''}you're level ${w?.level ?? 0})` : ')'}. It keeps the market fair for everyone.`;
  }
  return null;
}
async function isNew(uid) {
  const w = (await query("SELECT joined_at, level FROM wallets WHERE guild_id = '0' AND user_id = $1", [uid])).rows[0];
  const days = w?.joined_at ? (Date.now() - new Date(w.joined_at).getTime()) / 86400e3 : 0;
  return days < NEW.days || (w?.level ?? 0) < NEW.level;
}

async function setFlag(uid, patch, actor) {
  const cur = (await flags(uid)) ?? {};
  const next = { ...cur, ...patch };
  await query(`INSERT INTO player_flags (user_id, muted_until, banned, reason) VALUES ($1, $2, $3, $4)
    ON CONFLICT (user_id) DO UPDATE SET muted_until = $2, banned = $3, reason = $4, at = now()`,
  [uid, next.muted_until ?? null, Boolean(next.banned), next.reason ?? null]);
  banCache.delete(uid);
  await require('./audit').log(patch.banned !== undefined ? (patch.banned ? 'player.ban' : 'player.unban') : 'player.mute', { actor, target: uid, data: patch });
}

const credits = async (uid) => (await query("SELECT credits FROM wallets WHERE guild_id = '0' AND user_id = $1", [uid])).rows[0]?.credits ?? 0;

module.exports = { NEW, LIMITS, flags, isBanned, blocked, muted, canTrade, isNew, setFlag, credits };
