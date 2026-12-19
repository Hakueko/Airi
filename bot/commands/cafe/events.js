// /events (admins): counting channel, rush drops and the weekly tournament on or off.
const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, MessageFlags } = require('discord.js');
const { getSettings, setSettings } = require('../../db');
const events = require('../../lib/events');

module.exports = {
  _was: '/events', // v1.3: now /cafe events …
  components: { raffle: (i) => require('../../lib/staffevents').join(i) },
  setup() { require('../../lib/staffevents').setup(); },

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
    // v1.3 (#60, #114): party, double XP, raffle
    const se = require('../../lib/staffevents');
    if (sub === 'party') {
      const later = interaction.options.getInteger('start_in') ?? 0; const minutes = interaction.options.getInteger('minutes') ?? 60;
      if (later) {
        await require('../../lib/scheduler').schedule('staff.party', new Date(Date.now() + later * 60e3), { gid, by: interaction.user.id, minutes });
        await require('../../lib/cafelog').log(interaction.client, gid, { content: `🎉 **A café party is coming <t:${Math.floor((Date.now() + later * 60e3) / 1000)}:R>!**\n-# a buffet of treats and draw & guess in the café Activity · bring friends`, allowedMentions: { parse: [] } }).catch(() => {});
        return interaction.reply({ content: `🎉 Party planned <t:${Math.floor((Date.now() + later * 60e3) / 1000)}:R> for ${minutes} minutes, and announced in the café news.`, flags: MessageFlags.Ephemeral });
      }
      await se.party(interaction.client, gid, interaction.user.id, minutes);
      return interaction.reply({ content: `🎉 **The party is on** for ${minutes} minutes! Announced in the café news.`, flags: MessageFlags.Ephemeral });
    }
    if (sub === 'doublexp') {
      const minutes = interaction.options.getInteger('minutes') ?? 60;
      await se.doubleXp(interaction.client, gid, minutes);
      return interaction.reply({ content: `✨ Double XP is on for ${minutes} minutes.`, flags: MessageFlags.Ephemeral });
    }
    if (sub === 'raffle') {
      const r = await se.raffle(interaction.client, gid, interaction.channel, interaction.user.id, interaction.options.getInteger('prize'), interaction.options.getInteger('minutes') ?? 60);
      return interaction.reply({ content: r.error ? `🎟️ ${r.error}` : `🎟️ Raffle started! ${r.url}`, flags: MessageFlags.Ephemeral });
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
