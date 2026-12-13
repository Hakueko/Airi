const {
  SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
} = require('discord.js');
const { card } = require('../../lib/ui');
const { colors, emoji, version, news, supportUrl } = require('../../config');

function aboutCard(interaction) {
  const { client } = interaction;
  const response = Math.max(0, Date.now() - interaction.createdTimestamp);
  const shard = interaction.guild?.shardId ?? 0;
  return card(colors.dark)
    .setTitle('About Airi')
    .setThumbnail(client.user.displayAvatarURL({ size: 256 }))
    .setDescription([
      '## ☕ Airi, your cozy café bot',
      'Run a coffee shop with your server, adopt a pet, play games and hang out together.',
      '',
      `**Status** · updated <t:${Math.floor(Date.now() / 1000)}:T>`,
      `${emoji.ping} **Ping:** \`${Math.max(0, Math.round(client.ws.ping))} ms\``,
      `${emoji.response} **Response:** \`${response} ms\``,
      `${emoji.node} **Node:** \`Frankfurt\` · **Shard:** \`${shard}\``,
      `${emoji.state} **State:** ${emoji.online} Online and brewing`,
      '',
      '**Bot**',
      `${emoji.version} **Version:** \`${version}\` · **Servers:** \`${client.guilds.cache.size}\``,
      '',
      "**What's new**",
      `> ${news}`,
    ].join('\n'))
    .setFooter({ text: `Thanks for hanging out at the café! · build ${(process.env.RENDER_GIT_COMMIT ?? 'local').slice(0, 7)}` });
}

function buttons(client) {
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('about:refresh').setLabel('Refresh').setEmoji('🔄').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setLabel('Invite Airi').setEmoji('💌').setStyle(ButtonStyle.Link)
      .setURL(`https://discord.com/oauth2/authorize?client_id=${client.user.id}&permissions=${require('../../lib/register').INVITE_PERMISSIONS}&scope=bot+applications.commands`),
    new ButtonBuilder().setLabel('Vote').setEmoji('⭐').setStyle(ButtonStyle.Link)
      .setURL(`https://top.gg/bot/${client.user.id}/vote`),
  );
  if (supportUrl) {
    row.addComponents(new ButtonBuilder().setLabel('Support').setEmoji('🛟').setStyle(ButtonStyle.Link).setURL(supportUrl));
  }
  return [row];
}

module.exports = {
  data: new SlashCommandBuilder().setName('about').setDescription('Meet Airi: status, version and useful links ☕'),
  async execute(interaction) {
    await interaction.reply({ embeds: [aboutCard(interaction)], components: buttons(interaction.client) });
  },
  components: {
    about: async (interaction) => {
      await interaction.update({ embeds: [aboutCard(interaction)], components: buttons(interaction.client) });
    },
  },
};
