// /nhie: Never Have I Ever, as a café picture (two mugs fill with "I have" / "I haven't")
const { SlashCommandBuilder } = require('discord.js');
const { question } = require('../../lib/games');
const poll = require('../../lib/votepoll');

async function fresh(interaction, rating) {
  const q = (await question('nhie', rating)).replace(/^never have i ever\s*/i, '').replace(/^./, (x) => x.toUpperCase());
  return poll.post(interaction, 'nhie', { question: q, rating });
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('nhie')
    .setDescription('Never have I ever… press I have or I haven\'t 🙊')
    .addStringOption((o) => o.setName('rating').setDescription('How spicy (PG if empty)').addChoices({ name: 'PG', value: 'pg' }, { name: 'PG-13', value: 'pg13' })),

  async execute(interaction) {
    await interaction.deferReply();
    return fresh(interaction, interaction.options.getString('rating') ?? 'pg');
  },

  components: {
    nhie: async (interaction, [action, arg]) => {
      if (action === 'next') { await interaction.deferReply(); return fresh(interaction, arg); }
      return poll.onVote(interaction, 'nhie', Number(arg));
    },
  },
};
