// v1.3 (#100): when a player comes back after 14+ days away, Airi has a little gift ready: a Vote Crate and their seat.
// Also keeps wallets.last_active fresh (at most once an hour per player) and remembers who was away a while,
// so Airi can say she missed them when they order (bond greeting).
const { MessageFlags } = require('discord.js');
const { query } = require('../db');
const { WORLD } = require('./world');

const AWAY_DAYS = 14;
const touched = new Map(); // uid -> last write (ms)
const away = new Map(); // uid -> { days, until } · "was away" for an hour after coming back
const pending = new Map(); // uid -> days (the gift to show after the command)

async function check(interaction) {
  const uid = interaction.user.id;
  if (interaction.user.bot) return;
  if (Date.now() - (touched.get(uid) ?? 0) < 3600e3) return;
  touched.set(uid, Date.now());
  try {
    const r = (await query(`UPDATE wallets SET last_active = now() WHERE guild_id = $1 AND user_id = $2
      RETURNING (SELECT last_active FROM wallets WHERE guild_id = $1 AND user_id = $2) AS before`, [WORLD, uid])).rows[0];
    const before = r?.before ? new Date(r.before) : null;
    if (!before) return;
    const days = Math.floor((Date.now() - before.getTime()) / 86400e3);
    if (days >= 7) away.set(uid, { days, until: Date.now() + 3600e3 });
    if (days >= AWAY_DAYS) {
      await require('./collect').grantCrate(uid, 'vote', 1);
      pending.set(uid, days);
    }
  } catch { /* never block a command */ }
}
const wasAway = (uid) => (away.get(uid)?.until ?? 0) > Date.now();

async function flush(interaction) {
  const days = pending.get(interaction.user.id);
  if (!days || !(interaction.replied || interaction.deferred)) return;
  pending.delete(interaction.user.id);
  const fav = (await query(`SELECT item, count(*)::int AS n FROM orders WHERE user_id = $1 AND status = 'served' GROUP BY item ORDER BY n DESC LIMIT 1`, [interaction.user.id]).catch(() => ({ rows: [] }))).rows[0];
  const it = fav && require('./cafe').ITEM[fav.item];
  const t = require('./i18n').t(interaction.locale);
  await interaction.followUp({
    content: [t('comeback.title', { name: interaction.user.globalName ?? interaction.user.username }),
      t('comeback.line', { days }),
      it ? t('comeback.fav', { drink: `${it.emoji} ${it.name}` }) : null].filter(Boolean).join('\n'),
    flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] },
  }).catch(() => {});
}

module.exports = { AWAY_DAYS, check, flush, wasAway };
