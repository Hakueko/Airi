// /shift: baristas clock in and out. On-duty baristas get the order pings (not the whole role) and +2 per brew.
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { query } = require('../../db');
const scheduler = require('../../lib/scheduler');
const { getCafe, closedText } = require('../../lib/cafe');
const { duration } = require('../../lib/time');
const barista = require('../../lib/barista');

async function endShift(guildId, userId) {
  const r = await query('UPDATE shifts SET ended_at = now() WHERE guild_id = $1 AND user_id = $2 AND ended_at IS NULL RETURNING *', [guildId, userId]);
  return r.rows[0] ?? null;
}

const summary = (s) => `⏱️ **Shift over** after ${duration(new Date(s.ended_at) - new Date(s.started_at))}: **${s.served}** order${s.served === 1 ? '' : 's'} brewed, **${s.earned}** credits earned. Thank you! ☕`;

module.exports = {
  data: new SlashCommandBuilder()
    .setName('shift')
    .setDescription('Baristas: clock in or out. On-duty baristas get the order pings ⏱️')
    .setDMPermission(false),

  async execute(interaction) {
    const gid = interaction.guildId;
    const uid = interaction.user.id;
    const cafe = await getCafe(gid);
    if (!cafe.is_open) return interaction.reply({ content: closedText, flags: MessageFlags.Ephemeral });
    if (!cafe.barista_role) return interaction.reply({ content: '🤖 This café has no barista role, so Airi brews everything herself.', flags: MessageFlags.Ephemeral });
    if (!interaction.member.roles.cache.has(cafe.barista_role)) return interaction.reply({ content: `🫖 Shifts are for <@&${cafe.barista_role}>.`, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const open = await barista.openShift(gid, uid);
    const n = await barista.brews(gid, uid);
    const rank = barista.rankFor(n);
    const next = barista.nextRank(n);
    const rankLine = `-# ${rank.emoji} ${rank.name} · ${n} brews${next ? ` · ${next.min - n} more to ${next.emoji} ${next.name}` : ''}`;
    if (open) {
      const s = await endShift(gid, uid);
      const ch = await interaction.client.channels.fetch(cafe.channel_id).catch(() => null);
      await ch?.send({ content: `-# 🔴 <@${uid}> clocked out`, allowedMentions: { parse: [] } }).catch(() => {});
      return interaction.editReply(`${summary(s)}\n${rankLine}`);
    }
    const s = (await query('INSERT INTO shifts (guild_id, user_id) VALUES ($1, $2) RETURNING *', [gid, uid])).rows[0];
    await scheduler.schedule('shift.end', new Date(Date.now() + barista.SHIFT.maxHours * 3600e3), { guildId: gid, userId: uid, id: s.id });
    const ch = await interaction.client.channels.fetch(cafe.channel_id).catch(() => null);
    await ch?.send({ content: `-# 🟢 <@${uid}> clocked in · ${rank.emoji} ${rank.name} on duty`, allowedMentions: { parse: [] } }).catch(() => {});
    return interaction.editReply(`🟢 **You're on shift!** New orders ping you (instead of the whole role), and every brew pays **+${barista.SHIFT.brewBonus}** credits.\n-# Use **/shift** again to clock out (it ends by itself after ${barista.SHIFT.maxHours} hours).\n${rankLine}`);
  },

  setup() {
    scheduler.on('shift.end', async (client, { guildId, userId, id }) => {
      const r = await query('UPDATE shifts SET ended_at = now() WHERE id = $1 AND ended_at IS NULL RETURNING *', [id]);
      if (!r.rowCount) return;
      const u = await client.users.fetch(userId).catch(() => null);
      await u?.send(`${summary(r.rows[0])}\n-# Your shift ended by itself after ${barista.SHIFT.maxHours} hours.`).catch(() => {});
      void guildId;
    });
  },
};
