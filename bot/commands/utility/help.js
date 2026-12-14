// /help: a café guide card (chalkboard with every category) and a menu to open each page.
// Pages are built from the loaded commands, so new commands show up by themselves.
const { SlashCommandBuilder, ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const { boardCard, seasonal } = require('../../lib/boardcard');

// Pages, in order. `from` = command folders shown on that page.
const PAGES = [
  { id: 'cafe', name: 'Café', emoji: '☕', icon: 'cup', color: 'gold', from: ['cafe'], intro: 'Order drinks, earn credits, raise a pet and run your café together.' },
  { id: 'fun', name: 'Games', emoji: '🎲', icon: 'dice', color: 'blue', from: ['fun'], intro: 'Little games for the café tables. Wins give credits and XP (up to a daily cap).' },
  { id: 'interaction', name: 'Friends', emoji: '💕', icon: 'heart', color: 'pink', from: ['interaction'], intro: 'Hugs, pats and cheers with picture cards, plus besties and café weddings.' },
  { id: 'profile', name: 'Profile', emoji: '⭐', icon: 'star', color: 'green', from: ['profile'], intro: 'Your café card, levels and the regulars\' leaderboard.' },
  { id: 'chat', name: 'Talk to Airi', emoji: '💬', icon: 'chat', color: 'warm', from: ['chat'], intro: 'Mention Airi or say her name and she answers. She can even place orders for you: "airi, get Mochi a latte, it\'s on me".' },
  { id: 'utility', name: 'Tools', emoji: '🧰', icon: 'note', color: 'dim', from: ['utility'], intro: 'Handy extras: reminders, polls, birthdays, study timers and more.' },
];
// The admins' page: every command that needs a permission, with the first steps on top
const SETUP = { id: 'setup', name: 'Setup', emoji: '🛠️', icon: 'gear', color: 'gold', intro: 'For server admins (these commands are hidden for everyone else). Open your café and set Airi up your way.' };
const HIDDEN = new Set(['help']);
const isAdmin = (j) => j.default_member_permissions != null;

// Command ids, for clickable </name:id> mentions (refreshed every 10 minutes)
let ids = { at: 0, map: new Map(), guild: null };
async function commandIds(interaction) {
  const key = interaction.guildId;
  if (Date.now() - ids.at < 10 * 60e3 && ids.guild === key && ids.map.size) return ids.map;
  const map = new Map();
  const add = (list) => list?.forEach((c) => { if (!map.has(c.name)) map.set(c.name, c.id); });
  add(await interaction.client.application.commands.fetch().catch(() => null));
  add(await interaction.guild?.commands.fetch().catch(() => null)); // test server commands
  ids = { at: Date.now(), map, guild: key };
  return map;
}

function listFor(client, page) {
  return [...client.commands.values()]
    .filter((c) => (page.id === 'setup' ? c.category !== 'dev' : page.from.includes(c.category)) && !HIDDEN.has(c.data.name))
    .map((c) => c.data.toJSON())
    .filter((j) => (page.id === 'setup' ? isAdmin(j) : !isAdmin(j)))
    .sort((a, b) => a.name.localeCompare(b.name));
}

// "</pet play:123>" if we know the id, else "/pet play"
const mention = (map, name, sub) => (map.get(name) ? `</${name}${sub ? ` ${sub}` : ''}:${map.get(name)}>` : `**/${name}${sub ? ` ${sub}` : ''}**`);
const SUB = 1; const GROUP = 2;
// descriptions without their trailing emojis: a page full of them gets noisy
const plainDesc = (d) => String(d ?? '').replace(/(\s*(\p{Extended_Pictographic}|\p{Regional_Indicator})[\uFE0F\u200D\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}]*)+\s*$/u, '').trim();

const STEPS = (map) => [
  `**1.** ${mention(map, 'start')} · Open your Coffee Shop: press **Set up for me** and Airi makes the café channel, café news channel and Barista role (or pick your own), then press **Open the café**`,
  `**2.** ${mention(map, 'settings')} · Welcome cards, birthday wishes, suggestions and the café favourites wall`,
  `**3.** ${mention(map, 'airi', 'mode')} · How chatty Airi is (she starts shy: she answers when mentioned)`,
];
const FIRST = new Set(['start', 'settings']);

function pageText(page, cmds, map, compact = false) {
  const lines = [`## ${page.emoji} ${page.name}`, `-# ${page.intro}`];
  if (page.id === 'setup') { lines.push('**First steps**', ...STEPS(map), '', '**More for admins**'); cmds = cmds.filter((c) => !FIRST.has(c.name)); }
  for (const c of cmds) {
    const subs = (c.options ?? []).flatMap((o) => (o.type === SUB ? [o.name] : o.type === GROUP ? (o.options ?? []).map((s) => `${o.name} ${s.name}`) : []));
    if (!subs.length) { lines.push(`${mention(map, c.name)} · ${plainDesc(c.description)}`); continue; }
    if (compact) { lines.push(`${mention(map, c.name, subs[0])} · ${plainDesc(c.description)} -# (+${subs.length - 1} more)`); continue; }
    lines.push(`**/${c.name}** · ${plainDesc(c.description)}`);
    lines.push(`-# ${subs.map((s) => mention(map, c.name, s)).join(' ')}`);
  }
  if (page.id === 'chat') lines.push('-# She answers when mentioned or replied to; admins pick how chatty she is.');
  if (page.id !== 'setup') lines.push('', `-# 🛠️ Admin commands are on the **Setup** page.`);
  const text = lines.join('\n');
  return text.length > 1900 && !compact ? pageText(page, cmds, map, true) : text.slice(0, 1990);
}

// Add Airi + Vote links under every help page
function links(client) {
  return require('../../lib/invite').inviteRow(client, 'Add Airi').addComponents(new ButtonBuilder().setLabel('Vote').setEmoji('⭐').setStyle(ButtonStyle.Link).setURL(`https://top.gg/bot/${client.user.id}/vote`));
}

function menu(current) {
  return new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
    .setCustomId('help:page')
    .setPlaceholder('Open a page…')
    .addOptions([
      { label: 'Café guide', value: 'home', emoji: '📖', description: 'Back to the overview', default: current === 'home' },
      ...PAGES.map((p) => ({ label: p.name, value: p.id, emoji: p.emoji, default: current === p.id })),
      { label: 'Setup (admins)', value: 'setup', emoji: SETUP.emoji, description: 'Open the café, /settings and more', default: current === 'setup' },
    ]));
}

async function guideCard(client) {
  const counts = PAGES.map((p) => listFor(client, p).length);
  const total = counts.reduce((a, b) => a + b, 0) + listFor(client, SETUP).length;
  return boardCard(seasonal('cards', 'help.png'), (b) => {
    const { LEFT: L, C } = b;
    b.text(L, 31, 'Airi\'s café guide', 12, C.warm, 120);
    b.right(L + 156, 31, `${total} commands`, 7, C.dim);
    PAGES.forEach((p, i) => {
      const x = L + (i % 2) * 82; const y = 46 + Math.floor(i / 2) * 18;
      b.icon(x, y - 4, p.icon, C[p.color]);
      b.text(x + 12, y - 1, p.name, 9, C.chalk, 66);
      b.text(x + 12, y + 7, p.id === 'chat' ? 'just say hi' : `${counts[i]} commands`, 7, C.dim, 66);
    });
    b.dots(L, 96, 156);
    b.icon(L, 100, SETUP.icon, C.gold);
    b.text(L + 12, 103, 'Setup', 9, C.warm, 40);
    b.text(L + 44, 103, 'for admins: /start, /settings', 7, C.dim, 112);
  }, 'help.png');
}

async function home(interaction) {
  const counts = PAGES.map((p) => listFor(interaction.client, p).length);
  const pic = await guideCard(interaction.client);
  const map = await commandIds(interaction);
  const content = `-# New here? Start with ${mention(map, 'daily')}, then ${mention(map, 'order')} your first drink ☕`;
  if (pic) return { content, files: [pic], components: [menu('home'), links(interaction.client)] };
  // no picture: the same overview as text
  return { content: [`## 📖 Airi's café guide`, ...PAGES.map((p, i) => `${p.emoji} **${p.name}** · ${p.id === 'chat' ? 'just say hi' : `${counts[i]} commands`}`), content].join('\n'), components: [menu('home'), links(interaction.client)] };
}

async function page(interaction, id) {
  const p = id === 'setup' ? SETUP : PAGES.find((x) => x.id === id);
  if (!p) return home(interaction);
  return { content: pageText(p, listFor(interaction.client, p), await commandIds(interaction)), files: [], attachments: [], components: [menu(p.id), links(interaction.client)] };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('help')
    .setDescription('Airi\'s café guide: every command, page by page 📖')
    .addStringOption((o) => o.setName('page').setDescription('Open a page right away').addChoices(...PAGES.map((p) => ({ name: p.name, value: p.id })), { name: 'Setup (admins)', value: 'setup' })),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const id = interaction.options.getString('page');
    return interaction.editReply(id ? await page(interaction, id) : await home(interaction));
  },

  components: {
    async help(interaction) {
      const id = interaction.values?.[0] ?? 'home';
      await interaction.deferUpdate();
      const view = id === 'home' ? await home(interaction) : await page(interaction, id);
      return interaction.editReply({ attachments: [], files: [], ...view });
    },
  },

  // When Airi joins a server: a welcome DM to the owner (or the server's system channel if DMs are closed)
  setup(client) {
    client.on('guildCreate', (guild) => welcomeOwner(guild).catch((e) => console.warn('[welcome dm]', e.message)));
  },

  PAGES, SETUP, pageText, listFor, welcomeOwner, idsFor, guideCardFor: (client) => guideCard(client),
};

async function idsFor(guild) {
  const map = new Map();
  const add = (list) => list?.forEach((c) => { if (!map.has(c.name)) map.set(c.name, c.id); });
  add(await guild.client.application.commands.fetch().catch(() => null));
  add(await guild.commands.fetch().catch(() => null));
  return map;
}

function welcomeText(guild, owner, map) {
  return [
    `☕ Hi ${owner ? owner.displayName ?? owner.user?.username : 'there'}! Thanks for inviting me to **${guild.name}**.`,
    'I\'m Airi, a cozy café bot. Your members order drinks, earn credits, raise café pets, play little games and chat with me.',
    '',
    '**Open your café in 3 steps** (use these in your server)',
    ...STEPS(map),
    '',
    `Everything else is in ${mention(map, 'help')}, and the setup commands are on its **Setup** page.`,
    '-# Only admins can see and use the setup commands.',
  ].join('\n');
}

async function welcomeOwner(guild, to = null) {
  const owner = to ?? await guild.fetchOwner().catch(() => null);
  const map = await idsFor(guild);
  const pic = await guideCard(guild.client).catch(() => null);
  const msg = { content: welcomeText(guild, owner, map), files: pic ? [pic] : [], allowedMentions: { parse: [] } };
  if (owner && await owner.send(msg).then(() => true).catch(() => false)) return 'dm';
  // DMs closed: a short note in the server instead
  const me = guild.members.me;
  const ch = [guild.systemChannel, ...guild.channels.cache.filter((c) => c.isTextBased?.() && !c.isThread?.()).values()]
    .find((c) => c && c.permissionsFor?.(me)?.has?.(['ViewChannel', 'SendMessages']) && c.type !== 5);
  if (ch) { await ch.send(msg); return 'channel'; }
  return null;
}
