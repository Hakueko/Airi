// "airi build showroom": builds Airi's test & support server in an (almost) empty server.
// Only the bot's owner can run it, by typing that line in the server. No slash command, so nobody else sees it.
// It creates the roles, categories, channels and permissions, sets up Airi's café there and posts the welcome, rules and news.
// Safe to run again: things that already exist (same name) are reused, not doubled.
const { ChannelType, PermissionFlagsBits: P } = require('discord.js');
const { query, setSettings } = require('../../db');
const style = require('../../lib/serverstyle');

const TRIGGER = /^airi,?\s+build\s+showroom(\s+force)?\s*$/i;

const ROLES = [
  { key: 'team', name: 'Airi Team', color: 0xE8BA54, hoist: true, permissions: [P.ManageMessages, P.ModerateMembers, P.ManageNicknames, P.KickMembers, P.MentionEveryone, P.ViewAuditLog, P.ManageThreads] },
  { key: 'barista', name: 'Barista', color: 0xC98B5A, hoist: true, mentionable: true },
  { key: 'legend', name: 'Café legend', color: 0xF0C88C, level: 30 },
  { key: 'favourite', name: 'Local favourite', color: 0xE8A0A8, level: 15 },
  { key: 'friend', name: 'Café friend', color: 0x96D296, level: 10 },
  { key: 'regular', name: 'Regular', color: 0x8CBEE6, level: 5 },
  { key: 'tester', name: 'Testing Airi', color: 0xBEC8BE, hoist: true },
  { key: 'ping', name: 'News ping', mentionable: true },
];

// ro = members can read and react but not write (Airi and the team can)
// team = only the team can see it
const LAYOUT = [
  { name: '📌 Start here', channels: [
    { key: 'welcome', name: '👋・welcome', ro: true, topic: 'Start here: how to try Airi and add her to your server.' },
    { key: 'rules', name: '📜・rules', ro: true, topic: 'Be kind, keep it cozy.' },
    { key: 'news', name: '📢・news', ro: true, topic: 'Airi updates and new features.' },
  ] },
  { name: '☕ The café', channels: [
    { key: 'cafe', name: '☕・café', topic: 'Order here! /order, /menu, /tray. Baristas brew in this channel.' },
    { key: 'cafenews', name: '🔔・café-news', ro: true, topic: 'Café news: level-ups, festivals, pets showing off.' },
    { key: 'baristanews', name: '📋・barista-news', ro: true, topic: 'What the baristas see: sold-out orders, the pantry and the morning report (private in a normal server).' },
    { key: 'chat', name: '💬・chat', topic: 'Chat with everyone. Say hi to Airi!' },
    { key: 'games', name: '🎲・games', topic: '/brewdle, /trivia, /guessflag, /tictactoe, /tord, /wyr, /nhie' },
    { key: 'favorites', name: '⭐・favorites', ro: true, topic: 'The café favourites wall.' },
    { key: 'table', name: '☕ Café table', voice: true },
    { key: 'study', name: '📚 Study corner', voice: true },
  ] },
  { name: '🌷 Community', channels: [
    { key: 'birthdays', name: '🎂・birthdays', ro: true, topic: 'Birthday cards from Airi. Set yours with /birthday set.' },
    { key: 'suggestions', name: '💡・suggestions', ro: true, topic: 'Ideas for Airi: use /suggest anywhere, they show up here.' },
  ] },
  { name: '🛠️ Help & feedback', channels: [
    { key: 'help', name: '🙋・help', topic: 'Questions about Airi? Ask here.' },
    { key: 'bugs', name: '🐞・bug-reports', topic: 'Something broken? What happened, which command, a screenshot.' },
    { key: 'feedback', name: '💌・feedback', ro: true, topic: 'Star ratings from /rate.' },
  ] },
  { name: '🔒 Team', team: true, channels: [
    { key: 'teamchat', name: 'team-chat', topic: 'Team only.' },
    { key: 'errors', name: 'airi-errors', topic: 'Errors from every server (put this channel\'s ID in ERROR_CHANNEL_ID on Render).' },
  ] },
];

async function ownerIds(client) {
  const app = await client.application.fetch();
  const o = app.owner;
  return o?.members ? [...o.members.keys()] : [o?.id].filter(Boolean);
}

async function build(guild, say) {
  const me = guild.members.me;
  if (!me.permissions.has(P.Administrator)) throw new Error('I need the **Administrator** permission in this server to build it.');
  await guild.roles.fetch(); await guild.channels.fetch();

  // roles (top to bottom: each new role lands at the bottom, so creating in order keeps this order)
  const role = {};
  for (const r of ROLES) {
    role[r.key] = guild.roles.cache.find((x) => x.name === r.name)
      ?? await guild.roles.create({ name: r.name, color: r.color ?? 0, hoist: !!r.hoist, mentionable: !!r.mentionable, permissions: r.permissions ?? [], reason: 'Airi showroom' });
  }
  await say('🧱 Roles ready, building channels…');

  const everyone = guild.roles.everyone;
  const ch = {};
  for (const cat of LAYOUT) {
    const catOverwrites = cat.team
      ? [{ id: everyone.id, deny: [P.ViewChannel] }, { id: role.team.id, allow: [P.ViewChannel] }, { id: me.id, allow: [P.ViewChannel] }]
      : [];
    const category = style.existingCat(guild, cat.name) ?? guild.channels.cache.find((c) => c.type === ChannelType.GuildCategory && c.name === cat.name)
      ?? await guild.channels.create({ name: cat.name, type: ChannelType.GuildCategory, permissionOverwrites: catOverwrites, reason: 'Airi showroom' });
    for (const c of cat.channels) {
      const ow = [...catOverwrites];
      if (c.ro) ow.push({ id: everyone.id, deny: [P.SendMessages, P.CreatePublicThreads, P.CreatePrivateThreads] },
        { id: role.team.id, allow: [P.SendMessages] }, { id: me.id, allow: [P.SendMessages, P.EmbedLinks, P.AttachFiles] });
      const type = c.voice ? ChannelType.GuildVoice : ChannelType.GuildText;
      ch[c.key] = style.existing(guild, c.key) ?? guild.channels.cache.find((x) => x.parentId === category.id && style.same(x.name, c.name))
        ?? await guild.channels.create({ name: c.name, type, parent: category.id, topic: c.voice ? undefined : c.topic, permissionOverwrites: ow, reason: 'Airi showroom' });
    }
  }
  await say('🪑 Channels ready, setting up the café…');

  // Airi's own setup here
  const gid = guild.id;
  await query(`INSERT INTO cafes (guild_id) VALUES ($1) ON CONFLICT DO NOTHING`, [gid]);
  await query(`UPDATE cafes SET name = $2, tagline = $3, channel_id = $4, barista_role = $5, log_channel_id = $6, is_open = true,
                 opened_at = COALESCE(opened_at, now()), chat_mode = 'chatty', staff_channel_id = $7 WHERE guild_id = $1`,
  [gid, 'Airi\'s Café', 'Try everything here before you add Airi ☕', ch.cafe.id, role.barista.id, ch.cafenews.id, ch.baristanews?.id ?? null]);
  await setSettings(gid, { welcomeCh: ch.welcome.id, suggestCh: ch.suggestions.id, favoritesCh: ch.favorites.id, birthdayCh: ch.birthdays.id });
  for (const r of ROLES.filter((x) => x.level)) {
    await query('INSERT INTO level_roles (guild_id, level, role_id) VALUES ($1, $2, $3) ON CONFLICT (guild_id, level) DO UPDATE SET role_id = $3', [gid, r.level, role[r.key].id]);
  }
  require('../../lib/airichat').forget(gid);

  // posts
  const help = require('../utility/help');
  const ids = await help.idsFor(guild);
  const m = (name, sub) => (ids.get(name) ? `</${name}${sub ? ` ${sub}` : ''}:${ids.get(name)}>` : `/${name}${sub ? ` ${sub}` : ''}`);
  const invite = `https://discord.com/oauth2/authorize?client_id=${guild.client.user.id}&permissions=${require('../../lib/register').INVITE_PERMISSIONS}&scope=bot+applications.commands`;
  const post = async (c, content, files = []) => {
    const last = await c.messages.fetch({ limit: 5 }).catch(() => null);
    if ([...(last?.values() ?? [])].some((x) => x.author?.id === me.id)) return; // already posted on an earlier run
    await c.send({ content, files, allowedMentions: { parse: [] } });
  };
  await post(ch.welcome, [
    '# ☕ Welcome to Airi\'s Café!',
    'This is the place to **try Airi before you add her** to your own server. Everything here is already set up, so just play.',
    '',
    '**Try it in 5 minutes**',
    `**1.** ${m('daily')} in ${ch.cafe} to grab your first credits`,
    `**2.** ${m('order')} a drink there and watch it get brewed`,
    `**3.** ${m('pet', 'adopt')} a café pet, then ${m('profile', 'view')} to see your card`,
    `**4.** Say hi to Airi in ${ch.chat}: she answers, remembers you and can even order for you`,
    `**5.** Join ${ch.table}, press the 🚀 Activities button and sit at a table in the café`,
    '',
    `Games are in ${ch.games}, and ${m('help')} shows every command.`,
    '',
    '**Like it? Add Airi to your server**',
    `[Add Airi](${invite}), then run ${m('start')} in your server. ${m('help')} → **Setup** walks you through the rest.`,
    '',
    `-# Questions in ${ch.help} · bugs in ${ch.bugs} · ideas with ${m('suggest')}`,
  ].join('\n'));
  await post(ch.rules, [
    '# 📜 Café rules',
    '**1.** Be kind. Everyone is welcome at the counter.',
    '**2.** Keep it cozy: no hate, harassment, NSFW or spam.',
    '**3.** No advertising or DMs to promote other things.',
    '**4.** Use the right channel: orders in the café, questions in help, bugs in bug reports.',
    '**5.** Follow Discord\'s Terms of Service and Community Guidelines.',
    '',
    '-# The Airi Team can remove anything that breaks the cozy vibe.',
  ].join('\n'));
  const card = await help.guideCardFor(guild.client).catch(() => null);
  await post(ch.news, newsText(m, ch), card ? [card] : []);
  return { role, ch };
}

function newsText(m, ch) {
  return [
    '# ☕ Airi just got a big café update!',
    'Airi has been rebuilt from the ground up. Your server can now run its own cozy café, and your members can join in.',
    '',
    '**What\'s new**',
    '- **Your own café:** members order drinks and sweets, baristas brew them, and the café levels up together.',
    '- **The café Activity:** sit at a table in a pixel-art café right inside a voice channel, on desktop and mobile.',
    '- **Café pets:** adopt, feed, dress up and teach tricks to your own pet.',
    '- **Profiles & levels:** profile cards, ranks, a leaderboard and role rewards.',
    '- **Games:** Brewdle, trivia, guess the flag, tic-tac-toe, truth or dare, would you rather…',
    '- **Friends:** hugs, pats and cheers with picture cards, plus besties and café weddings.',
    '- **Talk to Airi:** mention her and she answers. She remembers her regulars and can even place an order for you.',
    '- **Festivals:** seasonal drinks and a café goal for everyone. The Christmas festival is on right now 🎄',
    '',
    '**Open your café in 3 steps**',
    `**1.** ${m('start')}: name your café, pick its channel and (optionally) a barista role, then press **Open the café**.`,
    `**2.** ${m('settings')}: welcome cards, birthday wishes, suggestions and the favourites wall.`,
    `**3.** ${m('airi', 'mode')}: choose how chatty Airi is. She starts shy and only answers when mentioned.`,
    '',
    '**Then tell your members**',
    `Grab credits with ${m('daily')}, order a first drink with ${m('order')}, and find everything else in ${m('help')}.`,
    '',
    '-# Fresh start: everyone\'s café progress begins from zero with this update.',
    `-# Commands not showing? Press Ctrl+R to refresh Discord. Questions? Ask in ${ch.help}.`,
    '-# Thanks for keeping Airi around ☕',
  ].join('\n');
}

module.exports = {
  setup(client) {
    client.on('messageCreate', async (message) => {
      const t = message.content?.trim();
      if (!message.guild || message.author.bot || !t || !TRIGGER.test(t)) return;
      if (!(await ownerIds(client).catch(() => [])).includes(message.author.id)) return;
      const force = /force\s*$/i.test(t);
      const others = message.guild.channels.cache.filter((c) => !style.isStyled(c.name) && !LAYOUT.some((cat) => cat.name === c.name || cat.channels.some((x) => style.same(c.name, x.name))));
      if (others.size > 8 && !force) {
        return message.reply('🛑 This server already has lots of channels. I only build in a fresh server. (Type `airi build showroom force` if you\'re sure.)').catch(() => {});
      }
      const status = await message.reply('☕ Building the showroom…').catch(() => null);
      const say = (text) => status?.edit(text).catch(() => {});
      try {
        const { ch } = await build(message.guild, say);
        await say(`✅ Done! Start at ${ch.welcome}. Next: Server Settings → **Server Template** to make a template link.\n-# Airi's café here is open, chatty, with level roles at 5, 10, 15 and 30. Make yourself **Airi Team** in Server Settings → Roles.\n-# For error reports, put this ID in **ERROR_CHANNEL_ID** on Render: \`${ch.errors.id}\``);
      } catch (e) {
        console.error('[showroom]', e);
        await say(`⚠️ ${e.message}`);
      }
    });
  },
  LAYOUT, ROLES, newsText, ownerIds, build,
};
