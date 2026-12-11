const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { getCafe, getWallet, closedText } = require('../../lib/cafe');
const { loyaltyCard } = require('../../lib/loyaltycard');

const MAX = 10;

module.exports = {
  data: new SlashCommandBuilder()
    .setName('loyalty')
    .setDescription('Your loyalty card: 10 stamps = a free drink 🎟️')
    .setDMPermission(false),

  async execute(interaction) {
    const cafe = await getCafe(interaction.guildId);
    if (!cafe.is_open) return interaction.reply({ content: closedText, flags: MessageFlags.Ephemeral });
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const w = await getWallet(interaction.guildId, interaction.user.id);
    const stamps = w.stamps ?? 0;
    const free = w.free_drinks ?? 0;
    const pic = await loyaltyCard({ name: interaction.member.displayName, stamps, max: MAX, free, filled: w.cards_filled ?? 0 });
    const line = free
      ? `-# 🎟️ Use a free drink with **/order** and **free: True** · cards filled: ${w.cards_filled ?? 0}`
      : `-# Every order you pay for adds a stamp (treats for friends too) · cards filled: ${w.cards_filled ?? 0}`;
    if (pic) return interaction.editReply({ content: line, files: [pic] });
    return interaction.editReply(`🎟️ **Loyalty card:** ${'🟥'.repeat(stamps)}${'⬜'.repeat(MAX - stamps)} (${stamps}/${MAX})${free ? `\n**${free}** free drink${free === 1 ? '' : 's'} waiting!` : ''}\n${line}`);
  },
};
