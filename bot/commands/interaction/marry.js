// /marry: propose (with a ring), see who someone is married to, or part ways. Also handles bond:* buttons (marry and bestie).
const { SlashCommandBuilder, MessageFlags, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const bonds = require('../../lib/bonds');
const { stamp } = require('../../lib/time');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('marry')
    .setDescription('Propose with a ring, or see who someone is married to 💍')
    .setDMPermission(false)
    .addSubcommand((s) => s.setName('propose').setDescription(`Propose to someone (the ring costs ${bonds.RULES.ring} credits)`)
      .addUserOption((o) => o.setName('user').setDescription('Who?').setRequired(true)))
    .addSubcommand((s) => s.setName('status').setDescription('Who is someone married to?')
      .addUserOption((o) => o.setName('user').setDescription('Whose? (yours if empty)')))
    .addSubcommand((s) => s.setName('divorce').setDescription('Part ways with your partner')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const gid = interaction.guildId;
    if (sub === 'propose') return bonds.ask(interaction, 'partner', interaction.options.getUser('user'));
    if (sub === 'status') {
      const u = interaction.options.getUser('user') ?? interaction.user;
      const p = await bonds.partnerOf(gid, u.id);
      return interaction.reply({
        content: p ? `💍 <@${u.id}> is married to <@${p.id}> (since ${stamp(p.since, 'D')}).` : `💍 <@${u.id}> isn't married here.`,
        flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] },
      });
    }
    const p = await bonds.partnerOf(gid, interaction.user.id);
    if (!p) return interaction.reply({ content: '💍 You\'re not married here.', flags: MessageFlags.Ephemeral });
    return interaction.reply({
      content: `💔 Part ways with <@${p.id}>? (The ring isn't refunded.)`,
      components: [new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`bond:end:${p.id}`).setLabel('Yes, divorce').setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId('bond:keep').setLabel('Never mind').setStyle(ButtonStyle.Secondary))],
      flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] },
    });
  },

  components: {
    bond: async (interaction, args) => {
      if (args[0] === 'keep') return interaction.update({ content: '💞 Still together!', components: [] });
      if (args[0] === 'end') {
        const ok = await bonds.end(interaction.guildId, interaction.user.id, args[1], 'partner');
        return interaction.update({ content: ok ? '💔 You parted ways. Take care of yourself ☕' : 'You\'re not married to them anymore.', components: [] });
      }
      return bonds.onButton(interaction, args);
    },
  },
};
