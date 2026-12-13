// /wyr: Would You Rather, as a café picture (two mugs fill with the votes) with ☕ A / ☕ B buttons
const { SlashCommandBuilder } = require('discord.js');
const { question } = require('../../lib/games');
const poll = require('../../lib/votepoll');

// "Would you rather swim with sharks or skydive?" -> ['Swim with sharks', 'Skydive']
function split(q) {
  const body = q.replace(/^would you rather\s*/i, '').replace(/\?+\s*$/, '');
  const i = body.toLowerCase().lastIndexOf(' or ');
  if (i < 0) return [q, null];
  const cap = (s) => s.trim().replace(/^./, (c) => c.toUpperCase());
  return [cap(body.slice(0, i)), cap(body.slice(i + 4))];
}

async function fresh(interaction, rating) {
  const q = await question('wyr', rating);
  const [a, b] = split(q);
  return poll.post(interaction, 'wyr', { question: q, a, b, rating });
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('wyr')
    .setDescription('Would you rather…? Vote and watch the mugs fill 🤔')
    .addStringOption((o) => o.setName('rating').setDescription('How spicy (PG if empty)').addChoices({ name: 'PG', value: 'pg' }, { name: 'PG-13', value: 'pg13' })),

  async execute(interaction) {
    await interaction.deferReply();
    return fresh(interaction, interaction.options.getString('rating') ?? 'pg');
  },

  components: {
    wyr: async (interaction, [action, arg]) => {
      if (action === 'next') { await interaction.deferReply(); return fresh(interaction, arg); }
      return poll.onVote(interaction, 'wyr', Number(arg));
    },
  },
};
