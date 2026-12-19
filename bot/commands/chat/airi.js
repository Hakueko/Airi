// /airi: how Airi chats in this server (off / shy / normal / chatty), channels she skips or may chat in, and today's usage.
// Also listens to messages and lets Airi answer (bot/lib/airichat.js).
const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags, ChannelType } = require('discord.js');
const { query } = require('../../db');
const chat = require('../../lib/airichat');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('airi')
    .setDescription('Airi herself: your bond, her diary, and how she chats here ☕')
    .setDMPermission(false)
    .addSubcommand((s) => s.setName('bond').setDescription('Your friendship with Airi'))
    .addSubcommand((s) => s.setName('diary').setDescription('Airi\'s diary: what happened in the Airi world'))
    .addSubcommand((s) => s.setName('mode').setDescription('How chatty Airi is')
      .addStringOption((o) => o.setName('mode').setDescription('Pick one').setRequired(true).addChoices(
        { name: 'Off: Airi doesn\'t chat', value: 'off' },
        { name: 'Shy: answers when mentioned or replied to', value: 'shy' },
        { name: 'Normal: also her name, reactions and café news', value: 'normal' },
        { name: 'Chatty: also joins conversations when something fits', value: 'chatty' })))
    .addSubcommand((s) => s.setName('channel').setDescription('Let Airi chat in a channel, or keep her out of it')
      .addChannelOption((o) => o.setName('channel').setDescription('The channel').setRequired(true)
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildForum, ChannelType.GuildVoice))
      .addStringOption((o) => o.setName('rule').setDescription('What Airi does there').setRequired(true).addChoices(
        { name: 'Keep out: she never talks there', value: 'block' },
        { name: 'Chat: she may chat there (even if it looks like an info channel)', value: 'allow' },
        { name: 'Auto: she decides from the channel', value: 'auto' })))
    .addSubcommand((s) => s.setName('status').setDescription('Airi\'s chat settings and today\'s replies')),

  async execute(interaction) {
    const gid = interaction.guildId; const sub = interaction.options.getSubcommand();
    if (sub === 'bond') {
      const bond = require('../../lib/bond');
      const b = await bond.get(interaction.user.id);
      const perks = Object.entries(bond.PERKS).map(([lv, t]) => `-# ${b.level >= Number(lv) ? '✅' : '▫️'} level ${lv}: ${t}`);
      return interaction.reply({ content: [`🤍 **You and Airi** · bond level **${b.level}** of 10`,
        `-# ${b.points} points${b.next ? ` · ${b.next - b.points} to level ${b.level + 1}` : ' · best friends!'} · chatting with her, your daily visit and drinks she brews for you all count (up to ${bond.DAILY_CAP} a day)`,
        ...perks].join('\n'), flags: MessageFlags.Ephemeral });
    }
    if (sub === 'diary') {
      const diary = require('../../lib/diary');
      let d = await diary.recent(3);
      if (!d.length) { await diary.write(new Date()); d = await diary.recent(1); }
      return interaction.reply({ content: ['📔 **Airi\'s diary**', ...d.map((x) => `-# ${new Date(x.day).toISOString().slice(0, 10)}\n> ${x.text}`)].join('\n'), flags: MessageFlags.Ephemeral });
    }
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) return interaction.reply({ content: '☕ Chat settings are for server staff (Manage Server).', flags: MessageFlags.Ephemeral });
    await query('INSERT INTO cafes (guild_id) VALUES ($1) ON CONFLICT DO NOTHING', [gid]);
    const intent = process.env.MESSAGE_CONTENT_INTENT === 'true';
    const needIntent = '\n-# Heads up: to notice her name and greetings, Airi needs the **Message Content** permission (Developer Portal → Bot → Privileged Gateway Intents, then `MESSAGE_CONTENT_INTENT=true` in Render). Mentions work without it.';
    if (sub === 'mode') {
      const mode = interaction.options.getString('mode');
      await query('UPDATE cafes SET chat_mode = $2 WHERE guild_id = $1', [gid, mode]); chat.forget(gid);
      return interaction.reply({ content: `☕ Airi chat: **${mode}** · ${chat.MODES[mode]}.${(mode === 'normal' || mode === 'chatty') && !intent ? needIntent : ''}`, flags: MessageFlags.Ephemeral });
    }
    if (sub === 'channel') {
      const ch = interaction.options.getChannel('channel'); const rule = interaction.options.getString('rule');
      if (rule === 'auto') await query('DELETE FROM chat_channels WHERE guild_id = $1 AND channel_id = $2', [gid, ch.id]);
      else await query('INSERT INTO chat_channels (guild_id, channel_id, rule) VALUES ($1, $2, $3) ON CONFLICT (guild_id, channel_id) DO UPDATE SET rule = $3', [gid, ch.id, rule]);
      chat.forget(gid);
      const text = { block: `Airi stays out of <#${ch.id}>, even when mentioned.`, allow: `Airi may chat in <#${ch.id}>.`, auto: `Airi decides for <#${ch.id}> herself again.` }[rule];
      return interaction.reply({ content: `☕ ${text}`, flags: MessageFlags.Ephemeral });
    }
    const c = (await query('SELECT chat_mode FROM cafes WHERE guild_id = $1', [gid])).rows[0];
    const rules = (await query('SELECT channel_id, rule FROM chat_channels WHERE guild_id = $1', [gid])).rows;
    const { kind } = require('../../lib/chatchannels');
    const skipped = interaction.guild.channels.cache.filter((x) => (x.isTextBased?.() || x.type === ChannelType.GuildForum) && !x.isThread?.()
      && kind(x, null, new Map(rules.map((r) => [r.channel_id, r.rule]))) === 'closed').map((x) => `<#${x.id}>`);
    const u = await chat.usageToday(gid);
    return interaction.reply({
      content: [
        `☕ **Airi chat** · mode **${c.chat_mode}** (${chat.MODES[c.chat_mode]})`,
        `Chats in every channel except: ${skipped.length ? skipped.slice(0, 25).join(' ') + (skipped.length > 25 ? ` +${skipped.length - 25}` : '') : 'none'}`,
        ...(rules.some((r) => r.rule === 'allow') ? [`-# Opened by you: ${rules.filter((r) => r.rule === 'allow').map((r) => `<#${r.channel_id}>`).join(' ')}`] : []),
        '-# She only answers when asked in channels like art, counting, vent or bot commands. Change one with `/airi channel`.',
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
