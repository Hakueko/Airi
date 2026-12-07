const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { card } = require('../../lib/ui');
const { emoji } = require('../../config');
const { stamp } = require('../../lib/time');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('userinfo')
    .setDescription("See someone's profile 👤")
    .addUserOption((o) => o.setName('user').setDescription('Who? (you if empty)')),
  async execute(interaction) {
    const user = interaction.options.getUser('user') ?? interaction.user;
    const member = interaction.inGuild()
      ? await interaction.guild.members.fetch(user.id).catch(() => null) : null;
    const lines = [
      `## 👤 ${user}`,
      `${emoji.arrow} **Account created:** ${stamp(user.createdAt, 'D')} (${stamp(user.createdAt)})`,
    ];
    if (member?.joinedAt) {
      lines.push(`${emoji.arrow} **Joined this server:** ${stamp(member.joinedAt, 'D')} (${stamp(member.joinedAt)})`);
    }
    const embed = card()
      .setAuthor({ name: member?.displayName ?? user.username, iconURL: user.displayAvatarURL() })
      .setThumbnail(user.displayAvatarURL({ size: 512 }))
      .setDescription(lines.join('\n'))
      .setFooter({ text: `User ID: ${user.id}` });
    await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  },
};
