// /wyr: Would You Rather, with two vote buttons and live percentages
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const { card } = require('../../lib/ui');
const { colors } = require('../../config');
const { question } = require('../../lib/games');
const votes = require('../../lib/votes');

// "Would you rather swim with sharks or skydive?" -> ['Swim with sharks', 'Skydive']
function split(q) {
  const body = q.replace(/^would you rather\s*/i, '').replace(/\?+\s*$/, '');
  const i = body.toLowerCase().lastIndexOf(' or ');
  if (i < 0) return null;
  const cap = (s) => s.trim().replace(/^./, (c) => c.toUpperCase());
  return [cap(body.slice(0, i)), cap(body.slice(i + 4))];
}

function view(q, opts, c, rating) {
  const total = c[0] + c[1];
  return {
    embeds: [card(colors.main).setAuthor({ name: '🤔 Would you rather…' })
      .setDescription(opts ? [`🅰️ **${opts[0]}**`, votes.bar(c[0], total), '', `🅱️ **${opts[1]}**`, votes.bar(c[1], total)].join('\n') : `**${q}**\n\n🅰️ ${votes.bar(c[0], total)}\n🅱️ ${votes.bar(c[1], total)}`)
      .setFooter({ text: `${total} vote${total === 1 ? '' : 's'} · ${rating === 'pg13' ? 'PG-13' : 'PG'}` })],
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('wyr:v:0').setLabel((opts?.[0] ?? 'This one').slice(0, 78)).setEmoji('🅰️').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('wyr:v:1').setLabel((opts?.[1] ?? 'That one').slice(0, 78)).setEmoji('🅱️').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId(`wyr:next:${rating}`).setLabel('Next').setEmoji('🔄').setStyle(ButtonStyle.Secondary))],
  };
}

async function fresh(rating) {
  const q = await question('wyr', rating);
  return view(q, split(q), [0, 0], rating);
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('wyr')
    .setDescription('Would you rather…? Vote and see what everyone picked 🤔')
    .addStringOption((o) => o.setName('rating').setDescription('How spicy (PG if empty)').addChoices({ name: 'PG', value: 'pg' }, { name: 'PG-13', value: 'pg13' })),

  async execute(interaction) {
    await interaction.deferReply();
    return interaction.editReply(await fresh(interaction.options.getString('rating') ?? 'pg'));
  },

  components: {
    wyr: async (interaction, [action, arg]) => {
      if (action === 'next') { await interaction.deferReply(); return interaction.editReply(await fresh(arg)); }
      const c = await votes.vote(interaction.message.id, interaction.user.id, Number(arg));
      const e = interaction.message.embeds[0];
      const labels = interaction.message.components[0].components.slice(0, 2).map((b) => b.label);
      const opts = labels[0] === 'This one' ? null : labels;
      const q = opts ? null : e.description.split('\n')[0].replace(/\*\*/g, '');
      const rating = interaction.message.components[0].components[2].customId.split(':')[2];
      await interaction.update(view(q, opts, c, rating));
      return interaction.followUp({ content: `You picked ${Number(arg) === 0 ? '🅰️' : '🅱️'}!`, flags: MessageFlags.Ephemeral });
    },
  },
};
