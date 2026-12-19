// /vote: the top.gg link, and claims the rewards for your votes in this server.
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const topgg = require('../../lib/topgg');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('vote')
    .setDescription('Vote for Airi on top.gg and collect your thank-you credits here 💌'),

  async execute(interaction) {
    if (!interaction.inGuild()) return interaction.reply({ content: 'Use this in a server, so I know where to put your reward ☕', flags: MessageFlags.Ephemeral });
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const r = await topgg.claim(interaction.client, interaction.guildId, interaction.user.id);
    const soon = r.next && r.next > new Date();
    const lines = r.votes
      ? [`🎁 Thank you for voting! **+${r.credits} credits**, **+${r.xp} XP** and ${r.crates === 1 ? 'a 💌 **Vote Crate**' : `${r.crates} 💌 **Vote Crates**`} (open in /collection).${r.level ? ` You reached **level ${r.level.level}**!` : ''}`,
        `-# 🔥 ${r.streak}-vote streak${r.star ? ' · 🌟 **a Star Crate for 7 in a row!**' : ` · every 7 in a row (within 36 hours of each other) adds a 🌟 Star Crate`}`]
      : [soon ? `💌 Thanks for your vote! No reward waiting right now.` : `💌 Vote for Airi on top.gg and get **${topgg.REWARD.credits} credits** and **${topgg.REWARD.xp} XP** (double on weekends).`];
    if (r.badge) lines.push(`${r.badge.emoji} New badge: **${r.badge.name}**!`);
    lines.push(`-# ${soon ? `You can vote again <t:${Math.floor(r.next / 1000)}:R>.` : 'You can vote every 12 hours.'} Rewards wait ${topgg.KEEP_DAYS} days and go to the server where you use /vote.${r.total ? ` Votes so far: ${r.total}.` : ''}`);
    const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setLabel(soon ? 'Vote page' : 'Vote on top.gg').setEmoji('⭐').setStyle(ButtonStyle.Link)
      .setURL(`https://top.gg/bot/${interaction.client.user.id}/vote`));
    return interaction.editReply({ content: lines.join('\n'), components: [row] });
  },

  setup(client) { topgg.watchStats(client); require('../../lib/botlists').watch(client); }, // server count on top.gg and the other bot lists
};
