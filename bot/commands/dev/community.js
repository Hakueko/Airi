// "airi build community": turns Airi's showroom into her community & support server.
// Owner only, typed as a normal message in that server. It first runs the showroom build (reused, never doubled),
// then adds the staff and self roles, the extra channels, a support forum, private tickets and detailed rules and info.
// Safe to run again: roles and channels with the same name are reused, and Airi's own info posts are edited in place.
const {
  ChannelType, PermissionFlagsBits: P, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  StringSelectMenuBuilder, MessageFlags,
} = require('discord.js');
const { query } = require('../../db');
const showroom = require('./showroom');
const style = require('../../lib/serverstyle');

const TRIGGER = /^airi,?\s+build\s+community(\s+force)?\s*$/i;
const STYLE_LINE = /^airi,?\s+style\s+server(\s+plain)?\s*$/i;
const MOD = [P.ManageMessages, P.ModerateMembers, P.ManageNicknames, P.KickMembers, P.ViewAuditLog, P.ManageThreads];

// Top to bottom. Roles already made by the showroom (Airi Team, Barista, level roles, Testing Airi, News ping) are reused.
const STAFF = [
  { name: 'Airi Team', color: 0xE8BA54, hoist: true },
  { name: 'Moderator', color: 0xD9776B, hoist: true, permissions: MOD },
  { name: 'Support', color: 0x7FB3D5, hoist: true, mentionable: true, permissions: [P.ManageThreads, P.ManageMessages] },
  { name: 'Helper', color: 0x9FD3B0, hoist: true },
];
const SPECIAL = [
  { name: 'Partner', color: 0xB79CED, hoist: true },
  { name: 'Contributor', color: 0xF2A65A },
  { name: 'Translator', color: 0x6FC2C0 },
  { name: 'Bug Hunter', color: 0x8DBF5A },
  { name: 'Event Winner', color: 0xF7D774 },
  { name: 'Supporter', color: 0xF4A6C0 },
  { name: 'Café Owner', color: 0xC9A27E, hoist: true }, // owns a server with Airi in it (checked by the button)
];
const LEVELS = [
  { name: 'Café royalty', color: 0xE6B3F0, level: 50 },
  { name: 'Café legend', color: 0xF0C88C, level: 30 },
  { name: 'Coffee connoisseur', color: 0xD4A373, level: 20 },
  { name: 'Local favourite', color: 0xE8A0A8, level: 15 },
  { name: 'Café friend', color: 0x96D296, level: 10 },
  { name: 'Regular', color: 0x8CBEE6, level: 5 },
];
// Self roles, picked in #roles
const PINGS = [
  { name: 'News ping', emoji: '📢', desc: 'New updates and features' },
  { name: 'Status ping', emoji: '🟢', desc: 'When Airi is down or back up' },
  { name: 'Event ping', emoji: '🎉', desc: 'Community events and contests' },
  { name: 'Giveaway ping', emoji: '🎁', desc: 'Giveaways' },
  { name: 'Poll ping', emoji: '📊', desc: 'Polls about Airi\'s future' },
  { name: 'Tester ping', emoji: '🧪', desc: 'Help test new features early', role: 'Testing Airi' },
];
const PRONOUNS = [
  { name: 'she/her', emoji: '🌸' }, { name: 'he/him', emoji: '🍃' },
  { name: 'they/them', emoji: '⭐' }, { name: 'any pronouns', emoji: '🌈' }, { name: 'ask my pronouns', emoji: '💬' },
];
const REGIONS = [
  { name: 'Europe', emoji: '🌍' }, { name: 'North America', emoji: '🌎' }, { name: 'South America', emoji: '🌎' },
  { name: 'Asia', emoji: '🌏' }, { name: 'Oceania', emoji: '🌏' }, { name: 'Africa', emoji: '🌍' },
];
const roleName = (x) => x.role ?? x.name;
const SELF = { pings: PINGS, pronouns: PRONOUNS, region: REGIONS };

// ro = read-only for members; team = staff only; owners = Café Owner role + staff; forum = a forum channel
const LAYOUT = [
  { name: '📌 Start here', channels: [
    { key: 'info', name: '📖・info', ro: true, topic: 'What Airi is, links and the FAQ.' },
    { key: 'roles', name: '🎭・roles', ro: true, topic: 'Pick your pings, pronouns and region.' },
    { key: 'status', name: '🟢・status', ro: true, topic: 'Is Airi down? Outages and fixes are posted here.' },
  ] },
  { name: '🌷 Community', channels: [
    { key: 'intros', name: '👋・introductions', topic: 'New here? Tell us about you and your café!' },
    { key: 'showcase', name: '🖼️・showcase', topic: 'Show off your café, profile cards, latte art and pets.' },
    { key: 'pets', name: '🐾・pet-corner', topic: 'Everything café pets: tricks, outfits, expeditions.' },
    { key: 'intl', name: '🌍・international', topic: 'Chat in any language.' },
    { key: 'events', name: '🎉・events', ro: true, topic: 'Community events, contests and their winners.' },
    { key: 'giveaways', name: '🎁・giveaways', ro: true, topic: 'Giveaways from the Airi Team.' },
    { key: 'partners', name: '🤝・partners', ro: true, topic: 'Servers we partner with.' },
    { key: 'lounge', name: '🛋️ Lounge', voice: true },
  ] },
  { name: '🛠️ Help & feedback', channels: [
    { key: 'faq', name: '❓・faq', ro: true, topic: 'The most asked questions, answered.' },
    { key: 'support', name: '🆘・support', forum: true, topic: 'One post per question. Tell us your server, the command and what happened.' },
    { key: 'tickets', name: '🎫・tickets', ro: true, topic: 'Private help with the Airi Team: press the button.' },
  ] },
  { name: '🏪 Café owners', owners: true, channels: [
    { key: 'ownerchat', name: '🏪・owners-lounge', topic: 'For people running Airi in their own server. Share tips!' },
    { key: 'ownerhelp', name: '🧭・setup-help', topic: 'Help setting up Airi: channels, roles, the pantry, regulars.' },
    { key: 'ownernews', name: '📣・owner-news', ro: true, topic: 'Changes that matter to café owners, before everyone else.' },
  ] },
  { name: '🔒 Team', team: true, channels: [
    { key: 'teamnews', name: 'staff-announcements', topic: 'Team only.' },
    { key: 'modlog', name: 'mod-log', topic: 'Warnings, timeouts and bans, one line each.' },
    { key: 'ticketlog', name: 'ticket-log', topic: 'Tickets opened and closed (Airi posts here).' },
  ] },
];
const FORUM_TAGS = [
  { name: 'Setup', emoji: '🧭' }, { name: 'Commands', emoji: '⌨️' }, { name: 'Café & pantry', emoji: '☕' },
  { name: 'Pets', emoji: '🐾' }, { name: 'Activity', emoji: '🚀' }, { name: 'Bug', emoji: '🐞' },
  { name: 'Idea', emoji: '💡' }, { name: 'Solved', emoji: '✅' },
];

const allRoles = () => [...STAFF, ...SPECIAL, ...LEVELS, ...PINGS.map((p) => ({ name: roleName(p), mentionable: true })),
  ...PRONOUNS.map((p) => ({ name: p.name })), ...REGIONS.map((r) => ({ name: r.name }))];

async function ensureRoles(guild) {
  const role = {};
  for (const r of allRoles()) {
    if (role[r.name]) continue;
    role[r.name] = style.findRole(guild, r.name)
      ?? await guild.roles.create({ name: r.name, color: r.color ?? 0, hoist: !!r.hoist, mentionable: !!r.mentionable, permissions: r.permissions ?? [], reason: 'Airi community' });
    if (r.permissions?.length && !role[r.name].permissions.has(r.permissions)) await role[r.name].setPermissions(role[r.name].permissions.add(r.permissions)).catch(() => {});
  }
  // Put the Airi roles in this order, using only the slots they already hold (other roles are not moved)
  const order = [...allRoles().map((r) => r.name).filter((n, i, a) => a.indexOf(n) === i)];
  const barista = style.findRole(guild, 'Barista');
  if (barista) order.splice(order.indexOf('Partner'), 0, 'Barista');
  const mine = order.map((n) => role[n] ?? style.findRole(guild, n)).filter((r) => r && r.editable);
  const slots = mine.map((r) => r.position).sort((a, b) => b - a);
  const moves = mine.map((r, i) => ({ role: r.id, position: slots[i] })).filter((m, i) => mine[i].position !== m.position);
  if (moves.length) await guild.roles.setPositions(moves).catch((e) => console.error('[community] role order', e.message));
  return role;
}

// One entry per role or member: Discord refuses the same id twice
function merge(list) {
  const by = new Map();
  for (const o of list) {
    const e = by.get(o.id) ?? { id: o.id, allow: [], deny: [] };
    e.allow.push(...(o.allow ?? [])); e.deny.push(...(o.deny ?? []));
    by.set(o.id, e);
  }
  return [...by.values()].map((e) => ({ id: e.id, allow: [...new Set(e.allow)], deny: [...new Set(e.deny)].filter((d) => !e.allow.includes(d)) }));
}

async function ensureChannels(guild, role) {
  const me = guild.members.me;
  const everyone = guild.roles.everyone;
  const staff = ['Airi Team', 'Moderator', 'Support', 'Helper'].map((n) => role[n]).filter(Boolean);
  const ch = {};
  for (const cat of LAYOUT) {
    let catOw = [];
    if (cat.team) catOw = [{ id: everyone.id, deny: [P.ViewChannel] }, { id: me.id, allow: [P.ViewChannel] }, ...staff.map((r) => ({ id: r.id, allow: [P.ViewChannel] }))];
    if (cat.owners) catOw = [{ id: everyone.id, deny: [P.ViewChannel] }, { id: me.id, allow: [P.ViewChannel] }, { id: role['Café Owner'].id, allow: [P.ViewChannel] }, ...staff.map((r) => ({ id: r.id, allow: [P.ViewChannel] }))];
    const category = style.existingCat(guild, cat.name) ?? guild.channels.cache.find((c) => c.type === ChannelType.GuildCategory && c.name === cat.name)
      ?? await guild.channels.create({ name: cat.name, type: ChannelType.GuildCategory, permissionOverwrites: merge(catOw), reason: 'Airi community' });
    for (const c of cat.channels) {
      const ow = [...catOw];
      if (c.ro) {
        ow.push({ id: everyone.id, deny: [P.SendMessages, P.CreatePublicThreads, P.CreatePrivateThreads] },
          { id: me.id, allow: [P.ViewChannel, P.SendMessages, P.EmbedLinks, P.AttachFiles, P.CreatePrivateThreads, P.SendMessagesInThreads, P.ManageThreads] },
          ...staff.slice(0, 2).map((r) => ({ id: r.id, allow: [P.SendMessages] })));
      }
      const type = c.forum ? ChannelType.GuildForum : c.voice ? ChannelType.GuildVoice : ChannelType.GuildText;
      const slug = c.voice ? c.name : c.name.toLowerCase().replace(/\s+/g, '-');
      ch[c.key] = style.existing(guild, c.key) ?? guild.channels.cache.find((x) => x.parentId === category.id && style.same(x.name, c.name))
        ?? await guild.channels.create({
          name: c.name, type, parent: category.id, topic: c.voice ? undefined : c.topic, permissionOverwrites: merge(ow), reason: 'Airi community',
          ...(c.forum ? { availableTags: FORUM_TAGS.map((t) => ({ name: t.name, emoji: { name: t.emoji }, moderated: t.name === 'Solved' })) } : {}),
        });
    }
  }
  return ch;
}

// Posts Airi's message, or edits hers that starts with the same heading (its first 4 characters, e.g. "# 📜")
async function upsert(channel, payload) {
  const head = payload.content.slice(0, 4);
  const last = await channel.messages.fetch({ limit: 30 }).catch(() => null);
  const mine = [...(last?.values() ?? [])].find((x) => x.author?.id === channel.client.user.id && (x.content ?? '').slice(0, 4) === head);
  const body = { allowedMentions: { parse: [] }, ...payload };
  return mine ? mine.edit(body) : channel.send(body);
}

// ---------- texts ----------
function texts({ guild, ch, role, m, links }) {
  const welcome = [
    '# ☕ Welcome to Airi\'s Café!',
    'This is Airi\'s home: the place to **try her out**, **get help** and hang out with other café lovers.',
    '',
    '**New here? Start with these**',
    `**1.** Read the ${ch.rules} — it's short and cozy`,
    `**2.** Pick your pings and pronouns in ${ch.roles}`,
    `**3.** Say hi in ${ch.intros}`,
    `**4.** Try Airi in ${ch.cafe}: ${m('daily')}, then ${m('order')} a drink`,
    '',
    '**Need help?**',
    `Quick question → ${ch.support} · private problem → ${ch.tickets} · answers first → ${ch.faq}`,
    '',
    '**Run Airi in your own server?**',
    `[Add Airi](${links.invite}), run ${m('start')} and press **Set up for me**. Then grab the **Café Owner** role in ${ch.roles} for the owners' lounge.`,
    '',
    `-# Everything about Airi in ${ch.info} · updates in ${ch.news}`,
  ].join('\n');

  const rules1 = [
    '# 📜 Server rules',
    'Airi\'s Café is a cozy place. These rules keep it that way for everyone.',
    '',
    '**1. Be kind and respectful.** No harassment, insults, bullying, hate speech or discrimination of any kind. Disagree politely.',
    '**2. Keep it safe for everyone.** No NSFW, gore, or disturbing content, in messages, names, avatars or statuses.',
    '**3. No spam.** No message floods, walls of emojis, mass mentions, or repeating the same thing across channels.',
    '**4. No advertising.** No server invites, self-promotion or links to sell things, here or in DMs to members. Partnerships go through a ticket.',
    '**5. Use the right channel.** Orders in the café, questions in support, bugs as a support post tagged **Bug**, off-topic in chat.',
    '**6. Don\'t ping the team.** No pinging or DMing the Airi Team, Moderators or Support for help. Post in support or open a ticket: someone will answer.',
    '**7. Keep it in English in the main channels** so everyone can follow.',
    '**8. No abusing Airi.** Don\'t spam her commands, farm with alt accounts, or use bugs on purpose. Found an exploit? Report it in a ticket and you may earn **Bug Hunter**.',
    '**9. Protect privacy.** Never share someone else\'s personal info, and never share your bot tokens or passwords — the team will never ask for them.',
    '**10. No impersonation.** Don\'t pretend to be staff, Airi, or another member.',
    '**11. Follow Discord\'s rules.** The Terms of Service and Community Guidelines apply here: discord.com/terms · discord.com/guidelines',
    '**12. Staff have the final word.** If a moderator asks you to stop, please stop. If you disagree, open a ticket calmly.',
  ].join('\n');

  const rules2 = [
    '# ⚖️ How we moderate',
    'Most things are solved with a friendly word. When they aren\'t, it usually goes like this:',
    '',
    '**1.** A warning',
    '**2.** A timeout (1 hour to 1 day)',
    '**3.** A kick',
    '**4.** A ban',
    '',
    'Serious things (hate, NSFW, scams, raids, threats, doxxing) can skip straight to a ban.',
    '',
    '**See something wrong?** Open a ticket in ' + `${ch.tickets}` + ' with a screenshot or message link. Don\'t argue it out in chat.',
    '**Got punished and think it was a mistake?** Open a ticket and explain calmly. Banned users can appeal by DMing the server owner once.',
    '',
    '-# By staying here you agree to these rules. They may change; big changes are announced in ' + `${ch.news}` + '.',
  ].join('\n');

  const info = [
    '# 📖 About Airi',
    'Airi is a cozy café bot. She turns your Discord server into a little café your members run together.',
    '',
    '**What she does**',
    '- ☕ **A café that runs itself:** members order, baristas brew, the pantry fills up and the café levels up together',
    '- 🪑 **Regulars:** ten characters with their own stories visit, order, tip and sign the guest book',
    '- 🐾 **Café pets:** adopt, dress up, teach tricks and send them on expeditions',
    '- 🎲 **Games:** Brewdle, trivia, guess the flag, tic-tac-toe, truth or dare and more',
    '- 💬 **Talk to her:** mention Airi and she answers, remembers you and can order for you',
    '- 🚀 **The café Activity:** sit at a table in a pixel-art café inside a voice channel',
    '',
    '**Links**',
    `- [Add Airi to your server](${links.invite})`,
    `- [Vote for Airi on top.gg](${links.vote}) (you get credits for it!)`,
    links.server ? `- Invite friends here: ${links.server}` : null,
    '',
    '**Where to go**',
    `${ch.news} updates · ${ch.status} outages · ${ch.faq} answers · ${ch.support} help · ${ch.cafe} play`,
    '',
    `-# ${m('help')} shows every command · ${m('about')} shows Airi's version`,
  ].filter((x) => x !== null).join('\n');

  const faq = [
    '# ❓ Frequently asked questions',
    '',
    '**Airi\'s commands don\'t show up**',
    '-# Press **Ctrl+R** (Cmd+R on Mac) to refresh Discord, or fully close the app on mobile. Still nothing? Check Airi has the **Use Application Commands** permission in that channel.',
    '',
    `**How do I set Airi up?**`,
    `-# Run ${m('start')} and press **Set up for me**: Airi makes the café, café news and barista channels and the Barista role herself. You can also pick your own channels there.`,
    '',
    '**"I need permission to…"**',
    '-# Airi needs **Manage Channels** and **Manage Roles** to set herself up, and **Manage Roles** for level rewards. Her role must be **above** the roles she gives out (Server Settings → Roles).',
    '',
    '**Airi doesn\'t answer when I talk to her**',
    `-# She starts shy and only answers when mentioned. An admin can change it with ${m('airi', 'mode')}.`,
    '',
    '**Orders say "sold out"**',
    `-# The café uses a pantry. Baristas restock with ${m('pantry')}, or switch the pantry to **auto** in ${m('settings')} and Airi buys and bakes what's missing.`,
    '',
    '**How do I become a barista?**',
    '-# Your server\'s admins choose the Barista role in /cafe open. Baristas brew orders and earn credits and XP for it.',
    '',
    '**Can I move my café or progress to another server?**',
    '-# Credits and your profile follow you everywhere. The café itself (level, pantry, menu) belongs to each server.',
    '',
    '**Found a bug?**',
    `-# Make a post in ${ch.support} with the **Bug** tag: what you did, which command, and a screenshot. Exploits go in a private ticket.`,
    '',
    '**Something else?**',
    `-# Ask in ${ch.support}, or open a private ticket in ${ch.tickets}.`,
  ].join('\n');

  const rolesMsg = [
    '# 🎭 Pick your roles',
    '-# Choose from the menus below. Pick again any time to change them · unselect to remove.',
  ].join('\n');

  const tickets = [
    '# 🎫 Private help',
    'Need to share something private, report a member, ask about a partnership or appeal a warning?',
    'Press the button: Airi opens a private thread only you and the team can see.',
    '',
    `-# For normal questions, ${ch.support} is faster · one open ticket at a time`,
  ].join('\n');

  const status = [
    '# 🟢 Airi status',
    'If Airi is down or slow, it\'s posted here first, with updates until it\'s fixed.',
    '',
    '**Airi not answering?**',
    '-# Wait a minute and try again: she restarts for a few seconds when she gets an update.',
    '-# Still nothing after 5 minutes? Check this channel, then post in support.',
    '',
    `-# Want a ping when something happens? Pick **Status ping** in ${ch.roles}.`,
  ].join('\n');

  const support = [
    '# 🆘 How to get help here',
    '**1.** Search first: your question may already be answered (or check the FAQ).',
    '**2.** One post per problem, with a clear title like "Orders say sold out".',
    '**3.** Add the right tag, your server name, the command you used and a screenshot.',
    '**4.** When it\'s solved, add the **Solved** tag so others can find the answer.',
    '',
    '-# Please don\'t ping or DM the team: Support and Helpers watch this forum.',
  ].join('\n');

  const owners = [
    '# 🏪 Welcome, café owners!',
    'This corner is for people who run Airi in their own servers.',
    '',
    '- Share how you set up your café, your house drinks and your barista teams',
    `- Ask setup questions in ${ch.ownerhelp}`,
    `- Changes that matter to you are posted early in ${ch.ownernews}`,
    '',
    '-# Your ideas shape Airi: use /suggest any time.',
  ].join('\n');

  return { welcome, rules1, rules2, info, faq, rolesMsg, tickets, status, support, owners };
}

function rolesComponents() {
  const menu = (key, list, placeholder, max) => new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
    .setCustomId(`cr:pick:${key}`).setPlaceholder(placeholder).setMinValues(0).setMaxValues(max)
    .addOptions(list.map((x, i) => ({ label: x.name, value: String(i), emoji: x.emoji, ...(x.desc ? { description: x.desc } : {}) }))));
  return [
    menu('pings', PINGS, '🔔 Pings: what should Airi ping you for?', PINGS.length),
    menu('pronouns', PRONOUNS, '🌸 Pronouns', PRONOUNS.length),
    menu('region', REGIONS, '🌍 Where are you?', 1),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('cr:owner').setLabel('I run Airi in my server').setEmoji('🏪').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('cr:mine').setLabel('My roles').setEmoji('🎭').setStyle(ButtonStyle.Secondary),
    ),
  ];
}
const ticketButton = () => [new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId('cs:open').setLabel('Open a private ticket').setEmoji('🎫').setStyle(ButtonStyle.Primary))];

async function build(guild, say) {
  await showroom.build(guild, say); // the base: café, roles, channels (reused if already there)
  await guild.roles.fetch(); await guild.channels.fetch();
  await say('🎭 Adding the community roles…');
  const role = await ensureRoles(guild);
  await say('🪑 Adding the community channels…');
  const ch = await ensureChannels(guild, role);
  for (const cat of showroom.LAYOUT) for (const x of cat.channels) ch[x.key] ??= style.existing(guild, x.key) ?? undefined;
  for (const c of guild.channels.cache.values()) { // the showroom's channels too
    for (const cat of showroom.LAYOUT) for (const x of cat.channels) if (!ch[x.key] && style.same(c.name, x.name)) ch[x.key] = c;
  }
  // the old help channel's job moves to the support forum
  if (ch.help && ch.help.topic !== `Quick questions. Longer problems → the support forum.`) await ch.help.setTopic('Quick questions. Longer problems → the support forum.').catch(() => {});

  // extra level roles
  for (const r of LEVELS) await query('INSERT INTO level_roles (guild_id, level, role_id) VALUES ($1, $2, $3) ON CONFLICT (guild_id, level) DO UPDATE SET role_id = $3', [guild.id, r.level, role[r.name].id]);
  await query('UPDATE cafes SET tagline = $2 WHERE guild_id = $1', [guild.id, 'Airi\'s home: community, help & coffee ☕']);

  await say('📝 Writing the rules, info and FAQ…');
  const help = require('../utility/help');
  const ids = await help.idsFor(guild);
  const m = (name, sub) => (ids.get(name) ? `</${name}${sub ? ` ${sub}` : ''}:${ids.get(name)}>` : `/${name}${sub ? ` ${sub}` : ''}`);
  const links = {
    invite: `https://discord.com/oauth2/authorize?client_id=${guild.client.user.id}&permissions=${require('../../lib/register').INVITE_PERMISSIONS}&scope=bot+applications.commands`,
    vote: `https://top.gg/bot/${guild.client.user.id}/vote`,
    server: null,
  };
  // Airi's home always uses the one official invite (config.supportUrl); other servers get a never-expiring invite
  const config = require('../../config');
  if (require('../../lib/airihome').isHome(guild.id) && config.supportUrl) links.server = config.supportUrl;
  if (!links.server && ch.welcome) {
    const invites = await guild.invites.fetch().catch(() => null);
    const inv = invites?.find((i) => i.inviter?.id === guild.client.user.id && !i.maxAge && i.channelId === ch.welcome.id)
      ?? await ch.welcome.createInvite({ maxAge: 0, maxUses: 0, unique: false, reason: 'Airi community invite' }).catch(() => null);
    if (inv) links.server = `https://discord.gg/${inv.code}`;
  }

  const t = texts({ guild, ch, role, m, links });
  await upsert(ch.welcome, { content: t.welcome });
  await upsert(ch.rules, { content: t.rules1 });
  await upsert(ch.rules, { content: t.rules2 });
  await upsert(ch.info, { content: t.info });
  await upsert(ch.faq, { content: t.faq });
  await upsert(ch.roles, { content: t.rolesMsg, components: rolesComponents() });
  await upsert(ch.tickets, { content: t.tickets, components: ticketButton() });
  await upsert(ch.status, { content: t.status });
  await upsert(ch.ownerchat, { content: t.owners });
  if (ch.support?.threads) {
    const active = await ch.support.threads.fetchActive().catch(() => null);
    const archived = await ch.support.threads.fetchArchived().catch(() => null);
    const posts = [...(active?.threads.values() ?? []), ...(archived?.threads.values() ?? [])];
    if (!posts.some((th) => th.parentId === ch.support.id && th.ownerId === guild.client.user.id)) {
      const post = await ch.support.threads.create({ name: '📌 How to get help here', message: { content: t.support, allowedMentions: { parse: [] } } }).catch((e) => console.error('[community] forum post', e.message));
      await post?.pin?.().catch(() => {});
    }
  }
  return { ch, role, links };
}

// ---------- roles menu ----------
async function pick(interaction, [, key]) {
  const list = SELF[key];
  if (!list) return;
  const names = list.map(roleName);
  const want = new Set(interaction.values.map((v) => roleName(list[Number(v)])).filter(Boolean));
  const member = interaction.member;
  const roles = names.map((n) => style.findRole(interaction.guild, n)).filter(Boolean);
  const wanted = (r) => want.has(style.plainOf(r.name));
  const add = roles.filter((r) => wanted(r) && !member.roles.cache.has(r.id));
  const remove = roles.filter((r) => !wanted(r) && member.roles.cache.has(r.id));
  try {
    if (add.length) await member.roles.add(add, 'Self roles');
    if (remove.length) await member.roles.remove(remove, 'Self roles');
  } catch {
    return interaction.reply({ content: '🛑 **I can\'t change those roles**\n-# My role needs to be above them in Server Settings → Roles. The team has been told.', flags: MessageFlags.Ephemeral });
  }
  const now = roles.filter(wanted).map((r) => r.name);
  return interaction.reply({ content: `🎭 **Roles updated**\n-# ${now.length ? now.join(' · ') : `no ${key} roles`}`, flags: MessageFlags.Ephemeral });
}

async function ownerRole(interaction) {
  const r = style.findRole(interaction.guild, 'Café Owner');
  if (!r) return interaction.reply({ content: '🛑 **No Café Owner role here yet**', flags: MessageFlags.Ephemeral });
  if (interaction.member.roles.cache.has(r.id)) return interaction.reply({ content: '🏪 **You\'re already a Café Owner**\n-# The owners\' lounge is in the sidebar.', flags: MessageFlags.Ephemeral });
  const uid = interaction.user.id;
  const owned = interaction.client.guilds.cache.filter((g) => g.ownerId === uid && g.id !== interaction.guildId);
  if (!owned.size) {
    return interaction.reply({ content: '🏪 **I couldn\'t find your café**\n-# This role is for owners of a server Airi is in. Add her with the link in the info channel, then press this again.\n-# Admin but not the owner? Open a ticket and the team will add it for you.', flags: MessageFlags.Ephemeral });
  }
  await interaction.member.roles.add(r, 'Owns a server with Airi');
  return interaction.reply({ content: `🏪 **Welcome, Café Owner!**\n-# ${[...owned.values()].slice(0, 3).map((g) => g.name).join(' · ')} · the owners' lounge is now open for you`, flags: MessageFlags.Ephemeral });
}

async function myRoles(interaction) {
  const names = new Set([...PINGS.map(roleName), ...PRONOUNS.map((x) => x.name), ...REGIONS.map((x) => x.name), 'Café Owner']);
  const mine = interaction.member.roles.cache.filter((r) => names.has(style.plainOf(r.name))).map((r) => r.name);
  return interaction.reply({ content: `🎭 **Your roles**\n-# ${mine.length ? mine.join(' · ') : 'none yet: pick some from the menus'}`, flags: MessageFlags.Ephemeral });
}

// ---------- tickets ----------
const isStaff = (member) => member.permissions.has(P.ManageThreads) || member.roles.cache.some((r) => ['Airi Team', 'Moderator', 'Support'].includes(style.plainOf(r.name)));
const ticketName = (user) => `🎫 ${user.username}`.slice(0, 90);
const findLog = (guild) => guild.channels.cache.find((c) => c.name === 'ticket-log' || style.styledKey(c.name) === 'ticketlog');

async function openTicket(interaction) {
  const channel = interaction.channel;
  if (!channel?.threads) return;
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const active = await channel.threads.fetchActive().catch(() => null);
  const open = [...(active?.threads.values() ?? [])].find((th) => th.name === ticketName(interaction.user) && !th.locked);
  if (open) return interaction.editReply(`🎫 **You already have a ticket open**\n-# ${open}`);
  const thread = await channel.threads.create({
    name: ticketName(interaction.user), type: ChannelType.PrivateThread, invitable: false,
    autoArchiveDuration: 10080, reason: `Ticket for ${interaction.user.tag ?? interaction.user.username}`,
  });
  await thread.members.add(interaction.user.id);
  const staff = ['Support', 'Airi Team'].map((n) => style.findRole(interaction.guild, n)).filter(Boolean);
  await thread.send({
    content: [`🎫 **Hi ${interaction.user}, thanks for reaching out!**`,
      '-# Tell us what\'s going on: your server, the command, and a screenshot or message link if you have one.',
      `-# ${staff.map(String).join(' ')} will be with you soon · press **Close** when you're done`].join('\n'),
    components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('cs:close').setLabel('Close').setEmoji('🔒').setStyle(ButtonStyle.Secondary))],
    allowedMentions: { users: [interaction.user.id], roles: staff.map((r) => r.id) },
  });
  await findLog(interaction.guild)?.send({ content: `🎫 **Ticket opened** by ${interaction.user}\n-# ${thread}`, allowedMentions: { parse: [] } }).catch(() => {});
  return interaction.editReply(`🎫 **Ticket open**\n-# ${thread}`);
}

async function closeTicket(interaction) {
  const thread = interaction.channel;
  if (!thread?.isThread?.()) return;
  const ownerName = thread.name;
  if (!isStaff(interaction.member) && ownerName !== ticketName(interaction.user)) {
    return interaction.reply({ content: '🔒 **Only the team or the person who opened it can close this**', flags: MessageFlags.Ephemeral });
  }
  await interaction.reply({ content: `🔒 **Ticket closed by ${interaction.user}**\n-# Need more help? Open a new one any time.`, allowedMentions: { parse: [] } });
  await findLog(interaction.guild)?.send({ content: `🔒 **Ticket closed** by ${interaction.user}\n-# ${thread} · ${ownerName}`, allowedMentions: { parse: [] } }).catch(() => {});
  await thread.setLocked(true).catch(() => {});
  await thread.setArchived(true).catch(() => {});
}

module.exports = {
  texts, upsert, ticketButton,
  components: {
    cr: async (interaction, args) => {
      if (args[0] === 'pick') return pick(interaction, args);
      if (args[0] === 'owner') return ownerRole(interaction);
      if (args[0] === 'mine') return myRoles(interaction);
    },
    cs: async (interaction, args) => {
      if (args[0] === 'open') return openTicket(interaction);
      if (args[0] === 'close') return closeTicket(interaction);
    },
  },
  setup(client) {
    client.on('messageCreate', async (message) => {
      const t = message.content?.trim();
      if (!message.guild || message.author.bot || !t || !STYLE_LINE.test(t)) return;
      if (!(await showroom.ownerIds(client).catch(() => [])).includes(message.author.id)) return;
      const plain = /plain\s*$/i.test(t);
      const status = await message.reply(plain ? '☕ Putting the plain names back…' : '🎀 Making the server cozy…').catch(() => null);
      const say = (text) => status?.edit(text).catch(() => {});
      try {
        const { renamed, missing, roles } = await style.apply(message.guild, { plain, say });
        await say([
          plain ? `✅ **Plain names are back** · ${renamed} channels and ${roles} roles renamed` : `✅ **The café is all cozy now** · ${renamed} channels and ${roles} roles renamed`,
          missing ? `-# ${missing} channels from the layout aren't in this server, so I skipped them (run \`airi build community\` to add them)` : null,
          plain ? '-# `airi style server` makes it cozy again' : '-# Don\'t like it? `airi style server plain` puts the old names back · Discord allows 2 renames per channel every 10 minutes',
        ].filter(Boolean).join('\n'));
      } catch (e) {
        console.error('[style]', e);
        await say(`⚠️ ${e.message}`);
      }
    });
    client.on('messageCreate', async (message) => {
      const t = message.content?.trim();
      if (!message.guild || message.author.bot || !t || !TRIGGER.test(t)) return;
      if (!(await showroom.ownerIds(client).catch(() => [])).includes(message.author.id)) return;
      const force = /force\s*$/i.test(t);
      const known = (name) => style.isStyled(name) || [...showroom.LAYOUT, ...LAYOUT].some((cat) => cat.name === name || cat.channels.some((x) => style.same(name, x.name)));
      const others = message.guild.channels.cache.filter((c) => !known(c.name) && !c.isThread?.());
      if (others.size > 8 && !force) {
        return message.reply('🛑 **This server has lots of channels I didn\'t make**\n-# I only build in Airi\'s own server. Type `airi build community force` if you\'re sure.').catch(() => {});
      }
      const status = await message.reply('☕ Building the community server…').catch(() => null);
      const say = (text) => status?.edit(text).catch(() => {});
      try {
        const { ch, links } = await build(message.guild, say);
        await say([
          `✅ **Community server ready!** Start at ${ch.welcome}`,
          `-# New: staff roles, self roles in ${ch.roles}, a support forum, private tickets, the owners' lounge and level roles at 20 and 50`,
          '-# Give yourself **Airi Team**, and your helpers **Moderator**, **Support** or **Helper**, in Server Settings → Roles',
          links.server ? `-# Server invite for top.gg and your bio: ${links.server}` : '-# I couldn\'t make an invite link: make one from the welcome channel',
          '-# Tip: Server Settings → Enable Community, then pick the rules channel and turn on Onboarding',
        ].join('\n'));
      } catch (e) {
        console.error('[community]', e);
        await say(`⚠️ ${e.message}`);
      }
    });
  },
  LAYOUT, TRIGGER, texts,
};
