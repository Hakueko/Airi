// /help: a café guide card (chalkboard with every category) and a menu to open each page.
// Pages are built from the loaded commands, so new commands show up by themselves.
const { SlashCommandBuilder, ActionRowBuilder, StringSelectMenuBuilder, MessageFlags } = require('discord.js');
const { boardCard, seasonal } = require('../../lib/boardcard');

// Pages, in order. `from` = command folders shown on that page.
const PAGES = [
  { id: 'cafe', name: 'Café', emoji: '☕', icon: 'cup', color: 'gold', from: ['cafe'], intro: 'Order drinks, earn credits, raise a pet and run your café together.' },
  { id: 'fun', name: 'Games', emoji: '🎲', icon: 'dice', color: 'blue', from: ['fun'], intro: 'Little games for the café tables. Wins give credits and XP (up to a daily cap).' },
  { id: 'interaction', name: 'Friends', emoji: '💕', icon: 'heart', color: 'pink', from: ['interaction'], intro: 'Hugs, pats and cheers with picture cards, plus besties and café weddings.' },
  { id: 'profile', name: 'Profile', emoji: '⭐', icon: 'star', color: 'green', from: ['profile'], intro: 'Your café card, levels and the regulars\' leaderboard.' },
  { id: 'chat', name: 'Talk to Airi', emoji: '💬', icon: 'chat', color: 'warm', from: ['chat'], intro: 'Mention Airi or say her name and she answers. She can even place orders for you: "airi, get Mochi a latte, it\'s on me".' },
  { id: 'utility', name: 'Tools', emoji: '⚙️', icon: 'gear', color: 'dim', from: ['utility'], intro: 'Handy extras: reminders, polls, birthdays, study timers and more.' },
];
const HIDDEN = new Set(['help']);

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
    .filter((c) => page.from.includes(c.category) && !HIDDEN.has(c.data.name))
    .map((c) => c.data.toJSON())
    .sort((a, b) => a.name.localeCompare(b.name));
}

// "</pet play:123>" if we know the id, else "/pet play"
const mention = (map, name, sub) => (map.get(name) ? `</${name}${sub ? ` ${sub}` : ''}:${map.get(name)}>` : `**/${name}${sub ? ` ${sub}` : ''}**`);
const SUB = 1; const GROUP = 2;
// descriptions without their trailing emojis: a page full of them gets noisy
const plainDesc = (d) => String(d ?? '').replace(/(\s*(\p{Extended_Pictographic}|\p{Regional_Indicator})[\uFE0F\u200D\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}]*)+\s*$/u, '').trim();

function pageText(page, cmds, map, compact = false) {
  const lines = [`## ${page.emoji} ${page.name}`, `-# ${page.intro}`];
  const admin = [];
  for (const c of cmds) {
    if (c.default_member_permissions != null && c.default_member_permissions !== undefined) { admin.push(c); continue; }
    const subs = (c.options ?? []).flatMap((o) => (o.type === SUB ? [o.name] : o.type === GROUP ? (o.options ?? []).map((s) => `${o.name} ${s.name}`) : []));
    if (!subs.length) { lines.push(`${mention(map, c.name)} · ${plainDesc(c.description)}`); continue; }
    if (compact) { lines.push(`${mention(map, c.name, subs[0])} · ${plainDesc(c.description)} -# (+${subs.length - 1} more)`); continue; }
    lines.push(`**/${c.name}** · ${plainDesc(c.description)}`);
    lines.push(`-# ${subs.map((s) => mention(map, c.name, s)).join(' ')}`);
  }
  if (page.id === 'chat') lines.push('-# She answers when mentioned or replied to; admins pick how chatty she is.');
  if (admin.length) lines.push('', `-# 🔒 For admins: ${admin.map((c) => {
    const sub = (c.options ?? []).find((o) => o.type === SUB || o.type === GROUP);
    return mention(map, c.name, sub ? (sub.type === GROUP ? `${sub.name} ${sub.options?.[0]?.name}` : sub.name) : null);
  }).join(' ')}`);
  const text = lines.join('\n');
  return text.length > 1900 && !compact ? pageText(page, cmds, map, true) : text.slice(0, 1990);
}

function menu(current) {
  return new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
    .setCustomId('help:page')
    .setPlaceholder('Open a page…')
    .addOptions([
      { label: 'Café guide', value: 'home', emoji: '📖', description: 'Back to the overview', default: current === 'home' },
      ...PAGES.map((p) => ({ label: p.name, value: p.id, emoji: p.emoji, default: current === p.id })),
    ]));
}

async function home(interaction) {
  const counts = PAGES.map((p) => listFor(interaction.client, p).length);
  const total = counts.reduce((a, b) => a + b, 0);
  const pic = await boardCard(seasonal('cards', 'help.png'), (b) => {
    const { LEFT: L, C } = b;
    b.text(L, 31, 'Airi\'s café guide', 12, C.warm, 120);
    b.right(L + 156, 31, `${total} commands`, 7, C.dim);
    PAGES.forEach((p, i) => {
      const x = L + (i % 2) * 82; const y = 48 + Math.floor(i / 2) * 20;
      b.icon(x, y - 4, p.icon, C[p.color]);
      b.text(x + 12, y - 1, p.name, 9, C.chalk, 66);
      b.text(x + 12, y + 8, p.id === 'chat' ? 'just say hi' : `${counts[i]} commands`, 7, C.dim, 66);
    });
    b.text(L, 108, 'Pick a page in the menu below', 7, C.dim, 150);
  }, 'help.png');
  const map = await commandIds(interaction);
  const content = `-# New here? Start with ${mention(map, 'daily')}, then ${mention(map, 'order')} your first drink ☕`;
  if (pic) return { content, files: [pic], components: [menu('home')] };
  // no picture: the same overview as text
  return { content: [`## 📖 Airi's café guide`, ...PAGES.map((p, i) => `${p.emoji} **${p.name}** · ${p.id === 'chat' ? 'just say hi' : `${counts[i]} commands`}`), content].join('\n'), components: [menu('home')] };
}

async function page(interaction, id) {
  const p = PAGES.find((x) => x.id === id);
  if (!p) return home(interaction);
  return { content: pageText(p, listFor(interaction.client, p), await commandIds(interaction)), files: [], attachments: [], components: [menu(p.id)] };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('help')
    .setDescription('Airi\'s café guide: every command, page by page 📖')
    .addStringOption((o) => o.setName('page').setDescription('Open a page right away').addChoices(...PAGES.map((p) => ({ name: p.name, value: p.id })))),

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

  PAGES, pageText, listFor,
};
