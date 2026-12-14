// /events (admins): counting channel, rush drops and the weekly tournament on or off.
const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, MessageFlags } = require('discord.js');
const { getSettings, setSettings } = require('../../db');
const events = require('../../lib/events');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('events')
    .setDescription('Server events: counting channel, rush-hour bean drops, weekly tournament')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false)
    .addSubcommand((s) => s.setName('counting').setDescription('Pick the counting channel (leave empty to turn counting off)')
      .addChannelOption((o) => o.setName('channel').setDescription('Where people count 1, 2, 3…').addChannelTypes(ChannelType.GuildText)))
    .addSubcommand((s) => s.setName('drops').setDescription('Bean drops during rush hour: first three to grab win credits')
      .addBooleanOption((o) => o.setName('on').setDescription('On or off').setRequired(true)))
    .addSubcommand((s) => s.setName('tournament').setDescription('The weekly game tournament (every game win counts)')
      .addBooleanOption((o) => o.setName('on').setDescription('On or off').setRequired(true)))
    .addSubcommand((s) => s.setName('status').setDescription('What\'s on in this server')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand(); const gid = interaction.guildId;
    const intent = process.env.MESSAGE_CONTENT_INTENT === 'true';
    if (sub === 'counting') {
      const ch = interaction.options.getChannel('channel');
      await events.setCounting(gid, ch?.id ?? null);
      return interaction.reply({ content: ch ? `🔢 Counting is on in ${ch}! Start with **1**. No counting twice in a row; a wrong number starts it over. Every ${100} gives the counter 25 credits.${intent ? '' : '\n-# Heads up: Airi needs the Message Content intent to read the numbers.'}` : '🔢 Counting is off.', flags: MessageFlags.Ephemeral });
    }
    if (sub === 'drops' || sub === 'tournament') {
      const on = interaction.options.getBoolean('on');
      await setSettings(gid, sub === 'drops' ? { dropsOff: !on } : { tourneyOff: !on });
      return interaction.reply({ content: sub === 'drops' ? `🫘 Bean drops during rush hour are **${on ? 'on' : 'off'}**.` : `🏆 The weekly tournament is **${on ? 'on' : 'off'}**.`, flags: MessageFlags.Ephemeral });
    }
    const s = await getSettings(gid); const cc = events.countCh.get(gid);
    return interaction.reply({ content: [
      '## 🎪 Server events',
      `🔢 Counting: ${cc ? `<#${cc}>` : 'off'}`,
      `🫘 Bean drops in rush hour: ${s.dropsOff ? 'off' : 'on'}`,
      `🏆 Weekly tournament: ${s.tourneyOff ? 'off' : 'on'} (ends <t:${Math.floor(events.weekEnd() / 1000)}:R>)`,
    ].join('\n'), flags: MessageFlags.Ephemeral });
  },
};
