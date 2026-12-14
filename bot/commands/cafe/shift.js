// /shift: baristas clock in and out (on-duty baristas get the order pings and +2 per brew),
// and anyone can work a solo shift: five regulars in a row, just for you (v1.1).
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const { query } = require('../../db');
const scheduler = require('../../lib/scheduler');
const { getCafe, closedText } = require('../../lib/cafe');
const { duration } = require('../../lib/time');
const barista = require('../../lib/barista');

async function endShift(guildId, userId) {
  const r = await query('UPDATE shifts SET ended_at = now() WHERE guild_id = $1 AND user_id = $2 AND ended_at IS NULL RETURNING *', [guildId, userId]);
  return r.rows[0] ?? null;
}

const summary = (s) => `⏱️ **Shift over** after ${duration(new Date(s.ended_at) - new Date(s.started_at))}\n-# ${s.served} order${s.served === 1 ? '' : 's'} brewed · ${s.earned} credits earned · thank you! ☕`;
const solo = require('../../lib/solo');
const soloRow = (gid, uid) => new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('solo:start').setLabel(`Solo shift · ${solo.left(gid, uid)} left today`)
  .setEmoji('🧑‍🍳').setStyle(ButtonStyle.Primary).setDisabled(solo.left(gid, uid) <= 0));

module.exports = {
  data: new SlashCommandBuilder()
    .setName('shift')
    .setDescription('Clock in or out as a barista, or work a solo shift serving the regulars ⏱️')
    .setDMPermission(false),

  async execute(interaction) {
    const gid = interaction.guildId;
    const uid = interaction.user.id;
    const cafe = await getCafe(gid);
    if (!cafe.is_open) return interaction.reply({ content: closedText, flags: MessageFlags.Ephemeral });
    if (!cafe.barista_role || !interaction.member.roles.cache.has(cafe.barista_role)) {
      return interaction.reply({
        content: `🧑‍🍳 **Solo shift**\n-# five regulars come in one after another, just for you · brew each one cleanly for combos, tips and hearts · it all counts for the café${cafe.barista_role ? ` · clocking in for the order board is for <@&${cafe.barista_role}>` : ''}`,
        components: [soloRow(gid, uid)], flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] },
      });
    }
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const open = await barista.openShift(gid, uid);
    const n = await barista.brews(gid, uid);
    const rank = barista.rankFor(n);
    const next = barista.nextRank(n);
    const rankLine = `-# ${rank.emoji} ${rank.name} · ${n} brews${next ? ` · ${next.min - n} more to ${next.emoji} ${next.name}` : ''}`;
    if (open) {
      const s = await endShift(gid, uid);
      const ch = await require('../../lib/cafelog').logChannel(interaction.client, gid);
      await ch?.send({ content: `-# 🔴 <@${uid}> clocked out`, allowedMentions: { parse: [] } }).catch(() => {});
      return interaction.editReply({ content: `${summary(s)}\n${rankLine}`, components: [soloRow(gid, uid)] });
    }
    const s = (await query('INSERT INTO shifts (guild_id, user_id) VALUES ($1, $2) RETURNING *', [gid, uid])).rows[0];
    await scheduler.schedule('shift.end', new Date(Date.now() + barista.SHIFT.maxHours * 3600e3), { guildId: gid, userId: uid, id: s.id });
    const ch = await require('../../lib/cafelog').logChannel(interaction.client, gid);
    await ch?.send({ content: `-# 🟢 <@${uid}> clocked in · ${rank.emoji} ${rank.name} on duty`, allowedMentions: { parse: [] } }).catch(() => {});
    return interaction.editReply({ content: `🟢 **You're on shift!**\n-# new orders ping you instead of the whole role · every brew pays +${barista.SHIFT.brewBonus} credits · **/shift** again to clock out (or it ends after ${barista.SHIFT.maxHours} hours)\n${rankLine}`, components: [soloRow(gid, uid)] });
  },

  components: {
    solo: async (interaction, [action, arg]) => {
      const gid = interaction.guildId; const uid = interaction.user.id;
      if (action === 'start') {
        const r = await solo.start(gid, uid);
        if (r.text) return interaction.reply({ content: r.text, flags: MessageFlags.Ephemeral });
        return interaction.reply({ ...r, flags: MessageFlags.Ephemeral });
      }
      if (action === 'step') return interaction.update(await solo.press(interaction.client, gid, uid, arg));
      if (action === 'art') return interaction.update(await solo.press(interaction.client, gid, uid, 'art', arg));
      if (action === 'end') return interaction.update(await solo.end(gid, uid, interaction.client));
      return interaction.deferUpdate();
    },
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
