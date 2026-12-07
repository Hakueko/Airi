const {
  SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
} = require('discord.js');
const { card } = require('../../lib/ui');
const { colors, emoji, version, news, supportUrl } = require('../../config');

function aboutCard(client) {
  const up = Math.floor((Date.now() - client.uptime) / 1000);
  return card(colors.dark)
    .setTitle('About Airi')
    .setDescription([
      '## ☕ Airi, your cozy café bot',
      'Run a coffee shop with your server, adopt a pet, play games and hang out together.',
      '',
      `**Status** · updated <t:${Math.floor(Date.now() / 1000)}:T>`,
      `${emoji.arrow} **Ping:** \`${Math.round(client.ws.ping)} ms\``,
      `${emoji.arrow} **Online since:** <t:${up}:R>`,
      `${emoji.arrow} **Servers:** \`${client.guilds.cache.size}\``,
      '',
      '**Bot**',
      `${emoji.arrow} **Version:** \`${version}\``,
      '',
      "**What's new**",
      `> ${news}`,
    ].join('\n'))
    .setFooter({ text: 'Thanks for hanging out at the café!' });
}

function buttons(client) {
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('about:refresh').setLabel('Refresh').setEmoji('🔄').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setLabel('Invite').setStyle(ButtonStyle.Link)
      .setURL(`https://discord.com/oauth2/authorize?client_id=${client.user.id}&scope=bot+applications.commands`),
    new ButtonBuilder().setLabel('Vote').setStyle(ButtonStyle.Link)
      .setURL(`https://top.gg/bot/${client.user.id}/vote`),
  );
  if (supportUrl) {
    row.addComponents(new ButtonBuilder().setLabel('Support').setStyle(ButtonStyle.Link).setURL(supportUrl));
  }
  return [row];
}

module.exports = {
  data: new SlashCommandBuilder().setName('about').setDescription('Meet Airi: status, version and useful links ☕'),
  async execute(interaction) {
    await interaction.reply({ embeds: [aboutCard(interaction.client)], components: buttons(interaction.client) });
  },
  components: {
    about: async (interaction) => {
      await interaction.update({ embeds: [aboutCard(interaction.client)], components: buttons(interaction.client) });
    },
  },
};
