const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { card } = require('../../lib/ui');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('avatar')
    .setDescription("See someone's avatar in full size 🖼️")
    .addUserOption((o) => o.setName('user').setDescription('Whose avatar? (you if empty)')),
  async execute(interaction) {
    const user = interaction.options.getUser('user') ?? interaction.user;
    const member = interaction.inGuild()
      ? await interaction.guild.members.fetch(user.id).catch(() => null) : null;
    const global = user.displayAvatarURL({ size: 4096 });
    const server = member?.avatar ? member.displayAvatarURL({ size: 4096 }) : null;
    const shown = server ?? global;

    const embed = card()
      .setTitle(`${member?.displayName ?? user.username}'s avatar`)
      .setDescription(server ? 'This is their **server** avatar. Their main one is in the corner.' : 'Looking good! ✨')
      .setImage(shown);
    if (server) embed.setThumbnail(global);
    if (user.id !== interaction.user.id) embed.setFooter({ text: `Requested by ${interaction.user.username}` });

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setLabel('Open full size').setStyle(ButtonStyle.Link).setURL(shown),
    );
    if (server) row.addComponents(new ButtonBuilder().setLabel('Main avatar').setStyle(ButtonStyle.Link).setURL(global));
    await interaction.reply({ embeds: [embed], components: [row] });
  },
};
