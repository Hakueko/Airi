// Owner-only lines, typed as normal messages (no slash command, so nobody else sees them):
//   airi give xp @user 500          → XP (level-ups and role rewards work as usual)
//   airi give credits @user 500     → credits
//   airi take credits @user 200     → removes credits (never below 0)
//   airi cafe max / airi cafe level 12 → sets this server's café level (20 = every unlock)
const { query } = require('../../db');

const LINE = /^airi,?\s+(give|take)\s+(xp|credits?)\s+<@!?(\d+)>\s+(\d{1,7})\s*$/i;
const CAFE = /^airi,?\s+caf[eé]\s+(?:level\s+)?(max|\d{1,2})\s*$/i;
const isOwnerLine = (t) => LINE.test(t) || CAFE.test(t);

module.exports = {
  LINE, CAFE, isOwnerLine,
  setup(client) {
    client.on('messageCreate', async (message) => {
      const t = message.content?.trim(); const m = t && LINE.exec(t); const c = t && CAFE.exec(t);
      if (!message.guild || message.author.bot || (!m && !c)) return;
      const owners = await require('./showroom').ownerIds(client).catch(() => []);
      if (!owners.includes(message.author.id)) return;
      if (c) {
        const lv = c[1].toLowerCase() === 'max' ? 20 : Math.max(1, Math.min(99, Number(c[1])));
        await query('INSERT INTO cafes (guild_id) VALUES ($1) ON CONFLICT DO NOTHING', [message.guild.id]);
        await query('UPDATE cafes SET level = $2, xp = 0 WHERE guild_id = $1', [message.guild.id, lv]);
        const p = require('../../lib/cafelevel').perks(lv);
        return message.reply({ content: `☕ This café is now **level ${lv}**: ${p.customDrinks} house drink${p.customDrinks === 1 ? '' : 's'}, trays hold ${p.trayMax}, rush hours last ${p.rushMinutes} min.${p.customDrinks ? '\n-# Design the drinks with /house-drinks.' : ''}`, allowedMentions: { parse: [] } }).catch(() => {});
      }
      const [, verb, what, uid, num] = m; const n = Number(num); const gid = message.guild.id;
      const take = verb.toLowerCase() === 'take';
      const member = await message.guild.members.fetch(uid).catch(() => null);
      const name = member?.displayName ?? 'them';
      if (member?.user.bot) return message.reply('🤖 Bots don\'t need that!').catch(() => {});
      try {
        if (/^xp$/i.test(what)) {
          if (take) return message.reply('XP can only be given, not taken.').catch(() => {});
          const levels = require('../../lib/levels');
          await require('../../lib/economy').touchWallet(gid, uid);
          await levels.check(client, gid, uid); // first time: quietly records their start level
          await query('UPDATE wallets SET xp = xp + $3 WHERE guild_id = $1 AND user_id = $2', [gid, uid, n]);
          const r = await levels.check(client, gid, uid);
          return message.reply({ content: `✨ **${name}** got **${n} XP**.${r ? ` Now level **${r.level}** (+${r.credits} credits${r.roles.length ? `, role ${r.roles.join(', ')}` : ''}).` : ''}`, allowedMentions: { parse: [] } });
        }
        const r = await query(
          `INSERT INTO wallets (guild_id, user_id, credits) VALUES ($1, $2, GREATEST(0, $3::int))
           ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = GREATEST(0, wallets.credits + $3::int) RETURNING credits`,
          [gid, uid, take ? -n : n]);
        return message.reply({ content: `🪙 ${take ? `Took **${n}** credits from` : `Gave **${n}** credits to`} **${name}**. They have **${r.rows[0].credits}** now.`, allowedMentions: { parse: [] } });
      } catch (e) {
        console.error('[owner line]', e);
        return message.reply('⚠️ That didn\'t work, check the logs.').catch(() => {});
      }
    });
  },
};
