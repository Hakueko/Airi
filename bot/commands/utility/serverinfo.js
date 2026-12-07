const { SlashCommandBuilder, MessageFlags, ChannelType } = require('discord.js');
const { card } = require('../../lib/ui');
const { emoji } = require('../../config');
const { stamp } = require('../../lib/time');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('serverinfo')
    .setDescription('See everything about this server ☕')
    .setDMPermission(false),
  async execute(interaction) {
    const g = interaction.guild;
    const channels = g.channels.cache.filter((c) => c.type !== ChannelType.GuildCategory).size;
    const embed = card()
      .setAuthor({ name: g.name, iconURL: g.iconURL() ?? undefined })
      .setThumbnail(g.iconURL({ size: 512 }))
      .setDescription([
        '## 🏠 About this server',
        `${emoji.arrow} **Owner:** <@${g.ownerId}>`,
        `${emoji.arrow} **Created:** ${stamp(g.createdAt, 'D')} (${stamp(g.createdAt)})`,
        `${emoji.arrow} **Members:** \`${g.memberCount}\``,
        '',
        '**Inside**',
        `${emoji.arrow} **Channels:** \`${channels}\` · **Roles:** \`${g.roles.cache.size - 1}\``,
        `${emoji.arrow} **Boosts:** \`${g.premiumSubscriptionCount ?? 0}\` · **Level:** \`${g.premiumTier}\``,
      ].join('\n'))
      .setFooter({ text: `Server ID: ${g.id}` });
    await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  },
};
