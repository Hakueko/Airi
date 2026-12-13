// /airi: how Airi chats in this server (off / shy / normal / chatty), her chat channel, and today's usage.
// Also listens to messages and lets Airi answer (bot/lib/airichat.js).
const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags, ChannelType } = require('discord.js');
const { query } = require('../../db');
const chat = require('../../lib/airichat');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('airi')
    .setDescription('How Airi chats in this server ☕')
    .setDMPermission(false)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((s) => s.setName('mode').setDescription('How chatty Airi is')
      .addStringOption((o) => o.setName('mode').setDescription('Pick one').setRequired(true).addChoices(
        { name: 'Off: Airi doesn\'t chat', value: 'off' },
        { name: 'Shy: answers when mentioned or replied to', value: 'shy' },
        { name: 'Normal: also answers everything in her chat channel', value: 'normal' },
        { name: 'Chatty: also reacts and joins in when something fits', value: 'chatty' })))
    .addSubcommand((s) => s.setName('channel').setDescription('Airi\'s chat channel (empty to remove it)')
      .addChannelOption((o) => o.setName('channel').setDescription('Where Airi answers every message').addChannelTypes(ChannelType.GuildText)))
    .addSubcommand((s) => s.setName('status').setDescription('Airi\'s chat settings and today\'s replies')),

  async execute(interaction) {
    const gid = interaction.guildId; const sub = interaction.options.getSubcommand();
    await query('INSERT INTO cafes (guild_id) VALUES ($1) ON CONFLICT DO NOTHING', [gid]);
    const intent = process.env.MESSAGE_CONTENT_INTENT === 'true';
    const needIntent = '\n-# Heads up: to read every message in her channel, Airi needs the **Message Content** permission (Developer Portal → Bot → Privileged Gateway Intents, then `MESSAGE_CONTENT_INTENT=true` in Render). Mentions work without it.';
    if (sub === 'mode') {
      const mode = interaction.options.getString('mode');
      await query('UPDATE cafes SET chat_mode = $2 WHERE guild_id = $1', [gid, mode]); chat.forget(gid);
      return interaction.reply({ content: `☕ Airi chat: **${mode}** · ${chat.MODES[mode]}.${(mode === 'normal' || mode === 'chatty') && !intent ? needIntent : ''}`, flags: MessageFlags.Ephemeral });
    }
    if (sub === 'channel') {
      const ch = interaction.options.getChannel('channel');
      await query('UPDATE cafes SET chat_channel_id = $2 WHERE guild_id = $1', [gid, ch?.id ?? null]); chat.forget(gid);
      return interaction.reply({ content: ch ? `☕ Airi's chat channel is now <#${ch.id}>. Set the mode to **normal** or **chatty** so she answers everything there.${!intent ? needIntent : ''}` : '☕ No chat channel anymore: Airi only answers when mentioned.', flags: MessageFlags.Ephemeral });
    }
    const c = (await query('SELECT chat_mode, chat_channel_id FROM cafes WHERE guild_id = $1', [gid])).rows[0];
    const u = await chat.usageToday(gid);
    return interaction.reply({
      content: [
        `☕ **Airi chat** · mode **${c.chat_mode}** (${chat.MODES[c.chat_mode]})`,
        `Chat channel: ${c.chat_channel_id ? `<#${c.chat_channel_id}>` : 'none'}`,
        `Today: **${u.replies}/${chat.LIMITS.perDay}** replies · ${u.in_tokens + u.out_tokens} tokens`,
        `-# ${process.env.ANTHROPIC_API_KEY ? `Model ${chat.MODEL}` : 'Not set up yet: ANTHROPIC_API_KEY is missing in Render'}${intent ? '' : ' · Message Content off (mentions only)'}`,
      ].join('\n'),
      flags: MessageFlags.Ephemeral,
    });
  },

  setup(client) {
    client.on('messageCreate', (message) => { chat.onMessage(message).catch((e) => console.error('[airi chat]', e.message)); });
  },
};
