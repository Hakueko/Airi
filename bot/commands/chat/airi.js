// /airi: how Airi chats in this server (off / shy / normal / chatty), channels she skips or may chat in, and today's usage.
// Also listens to messages and lets Airi answer (bot/lib/airichat.js).
const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags, ChannelType, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder } = require('discord.js');
const { query } = require('../../db');
const chat = require('../../lib/airichat');
const bond = require('../../lib/bond');
const eph = MessageFlags.Ephemeral;

// v1.3: your bond with Airi, as a picture: her in today's outfit (or the one you picked for her), your hearts,
// her story chapters as you unlock them, and the outfit vote for next season
async function bondView(user, note = '') {
  const b = await bond.get(user.id);
  const outfit = b.level >= 6 && b.outfit ? b.outfit : await bond.outfitNow();
  const pic = await require('../../lib/airicard').bondCard({ name: user.globalName ?? user.username, level: b.level, points: b.points, next: b.next, outfit, outfitName: bond.OUTFIT_NAME[outfit] });
  const perks = Object.entries(bond.PERKS).map(([lv, t]) => `-# ${b.level >= Number(lv) ? '✅' : '▫️'} level ${lv}: ${t}`);
  const chapters = Object.keys(bond.STORY).filter((lv) => b.level >= Number(lv));
  const btn = (id, label, emoji, dis = false) => new ButtonBuilder().setCustomId(id).setLabel(label).setEmoji(emoji).setStyle(ButtonStyle.Secondary).setDisabled(dis);
  return {
    content: [`🤍 **You and Airi** · bond level **${b.level}** of 10`,
      `-# chatting with her, your daily visit and drinks she brews for you all count (up to ${bond.DAILY_CAP} a day)`, ...perks, note ? `-# ${note}` : ''].filter(Boolean).join('\n'),
    files: pic ? [pic] : [], attachments: [],
    components: [new ActionRowBuilder().addComponents(
      btn('airib:story', chapters.length ? `Her story (${chapters.length}/4)` : 'Her story (level 2)', '📖', !chapters.length),
      btn('airib:vote', 'Outfit vote', '👗'),
      btn('airib:dress', b.level >= 6 ? 'Dress Airi for you' : 'Dress Airi (level 6)', '✨', b.level < 6))],
  };
}
async function onBond(interaction, [action, arg]) {
  const uid = interaction.user.id;
  const b = await bond.get(uid);
  if (action === 'story') {
    const lv = Number(arg ?? Object.keys(bond.STORY).filter((l) => b.level >= Number(l)).pop());
    if (!bond.STORY[lv] || b.level < lv) return interaction.reply({ content: '📖 That chapter unlocks as your bond grows.', flags: eph });
    const [title, text] = bond.STORY[lv];
    const opts = Object.entries(bond.STORY).filter(([l]) => b.level >= Number(l)).map(([l, [t]]) => ({ label: `Chapter ${Object.keys(bond.STORY).indexOf(l) + 1}: ${t}`, value: l, default: Number(l) === lv }));
    const payload = { content: [`📖 **Airi's story · ${title}**`, `> ${text}`].join('\n'), flags: eph,
      components: [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('airib:chapter').setPlaceholder('Another chapter…').addOptions(opts))] };
    return interaction.values ? interaction.update(payload) : interaction.reply(payload);
  }
  if (action === 'chapter') return onBond(interaction, ['story', interaction.values[0]]);
  if (action === 'vote' || action === 'voted') {
    const s = await require('../../lib/seasons').current();
    if (action === 'voted') await bond.voteOutfit(s.id + 1, uid, interaction.values[0]);
    const counts = Object.fromEntries((await bond.votes(s.id + 1)).map((v) => [v.outfit, v.n]));
    const pick = (await require('../../db').query('SELECT outfit FROM outfit_votes WHERE season = $1 AND user_id = $2', [s.id + 1, uid])).rows[0]?.outfit;
    const looks = bond.OUTFITS.filter((o) => !['christmas', 'valentine', 'halloween'].includes(o)); // holidays come by themselves
    const pic = await require('../../lib/airicard').wardrobe(looks, bond.OUTFIT_NAME, Object.fromEntries(looks.map((o) => [o, counts[o] ?? 0])));
    const payload = {
      content: [`👗 **What should Airi wear next season?**`, `-# the look with the most votes is hers for all of Season ${s.id + 1} (holidays bring their own) · one vote each, change it any time${pick ? ` · you voted **${bond.OUTFIT_NAME[pick]}**` : ''}`].join('\n'),
      files: pic ? [pic] : [], attachments: [], flags: eph,
      components: [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('airib:voted').setPlaceholder('Your vote…')
        .addOptions(looks.map((o) => ({ label: bond.OUTFIT_NAME[o], value: o, default: o === pick }))))],
    };
    return action === 'voted' ? interaction.update(payload) : interaction.reply(payload);
  }
  if (action === 'dress' || action === 'dressed') {
    if (b.level < 6) return interaction.reply({ content: '✨ Reach bond level 6 and Airi lets you pick what she wears for you.', flags: eph });
    if (action === 'dressed') { await bond.setOutfit(uid, interaction.values[0]); return interaction.update(await bondView(interaction.user, `Airi wears her ${bond.OUTFIT_NAME[interaction.values[0]].toLowerCase()} for you now`)); }
    return interaction.reply({ content: '✨ **What should Airi wear when she\'s with you?**', flags: eph,
      components: [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('airib:dressed').setPlaceholder('Pick a look…')
        .addOptions(bond.OUTFITS.map((o) => ({ label: bond.OUTFIT_NAME[o], value: o, default: o === b.outfit }))))] });
  }
  return null;
}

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
      await interaction.deferReply({ flags: eph });
      return interaction.editReply(await bondView(interaction.user));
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

  components: { airib: onBond, firstsip: require('../../lib/firstsip').components.firstsip, club: require('../../lib/club').components.club },

  setup(client) {
    client.on('messageCreate', (message) => { chat.onMessage(message).catch((e) => console.error('[airi chat]', e.message)); });
  },
};
