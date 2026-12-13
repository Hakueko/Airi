// /nhie: Never Have I Ever, with "I have" / "I haven't" buttons and live counts
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { card } = require('../../lib/ui');
const { colors } = require('../../config');
const { question } = require('../../lib/games');
const votes = require('../../lib/votes');

function view(q, c, rating) {
  const total = c[0] + c[1];
  return {
    embeds: [card(colors.main).setAuthor({ name: '🙊 Never have I ever…' })
      .setDescription(`**${q.replace(/^never have i ever\s*/i, '').replace(/^./, (x) => x.toUpperCase())}**\n\n🙋 I have · **${c[0]}**\n🙅 I haven't · **${c[1]}**`)
      .setFooter({ text: `${total} answer${total === 1 ? '' : 's'} · ${rating === 'pg13' ? 'PG-13' : 'PG'}` })],
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('nhie:v:0').setLabel('I have').setEmoji('🙋').setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId('nhie:v:1').setLabel('I haven\'t').setEmoji('🙅').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`nhie:next:${rating}`).setLabel('Next').setEmoji('🔄').setStyle(ButtonStyle.Secondary))],
  };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('nhie')
    .setDescription('Never have I ever… press I have or I haven\'t 🙊')
    .addStringOption((o) => o.setName('rating').setDescription('How spicy (PG if empty)').addChoices({ name: 'PG', value: 'pg' }, { name: 'PG-13', value: 'pg13' })),

  async execute(interaction) {
    await interaction.deferReply();
    const rating = interaction.options.getString('rating') ?? 'pg';
    return interaction.editReply(view(await question('nhie', rating), [0, 0], rating));
  },

  components: {
    nhie: async (interaction, [action, arg]) => {
      if (action === 'next') { await interaction.deferReply(); return interaction.editReply(view(await question('nhie', arg), [0, 0], arg)); }
      const c = await votes.vote(interaction.message.id, interaction.user.id, Number(arg));
      const q = interaction.message.embeds[0].description.split('\n')[0].replace(/\*\*/g, '');
      const rating = interaction.message.components[0].components[2].customId.split(':')[2];
      return interaction.update(view(q, c, rating));
    },
  },
};
