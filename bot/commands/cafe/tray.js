const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { query } = require('../../db');
const { card } = require('../../lib/ui');
const { stamp } = require('../../lib/time');
const { colors } = require('../../config');
const { ITEM, TRAY_MAX, getCafe, closedText } = require('../../lib/cafe');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('tray')
    .setDescription("See what's on your tray and how long it stays fresh 🍽️")
    .setDMPermission(false),

  async execute(interaction) {
    const cafe = await getCafe(interaction.guildId);
    if (!cafe.is_open) return interaction.reply({ content: closedText, flags: MessageFlags.Ephemeral });
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    // Clear out what went cold
    await query('DELETE FROM tray WHERE guild_id = $1 AND user_id = $2 AND expires_at <= now()', [interaction.guildId, interaction.user.id]);
    const r = await query(
      'SELECT * FROM tray WHERE guild_id = $1 AND user_id = $2 ORDER BY expires_at', [interaction.guildId, interaction.user.id],
    );
    const lines = r.rows.map((t) => {
      const it = ITEM[t.item];
      const by = t.made_by === 'airi' ? 'Airi' : `<@${t.made_by}>`;
      return `${it.emoji} **${it.name}**${t.perfect ? ' ⭐' : ''}\n-# by ${by} · fresh ${stamp(t.expires_at)}`;
    });
    await interaction.editReply({
      embeds: [card(colors.main).setTitle(`🍽️ Your tray · ${r.rowCount}/${TRAY_MAX}`)
        .setDescription(lines.length ? lines.join('\n') : 'Your tray is empty. Order something with **/order**! ☕')
        .setFooter({ text: 'Drinks stay warm 2 hours, sweets stay fresh 6 hours' })],
      allowedMentions: { parse: [] },
    });
  },
};
