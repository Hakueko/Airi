// /menu (v1.1): the café menu as a book. Turn pages with the arrows, jump to a chapter, order from the page.
// Chapters: Cover · Coffee · Tea & more · Sweets · Festival · House drinks · Discovered (the last three only when they exist)
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, MessageFlags } = require('discord.js');
const { query } = require('../../db');
const { ITEMS, ITEM, getCafe, closedText, dailySpecial, priceFor } = require('../../lib/cafe');
const pantry = require('../../lib/pantry');
const stars = require('../../lib/stars');
const book = require('../../lib/menubook');

const COFFEE = ['Espresso', 'Americano', 'Cortado', 'FlatWhite', 'Cappuccino', 'CaramelMacchiato', 'HazelnutMocha', 'CafeMocha', 'RaspberryWhiteMocha', 'CoconutMilkLatte',
  'HoneyOatLatte', 'LavenderLatte', 'RoseLatte', 'SaltedCaramelLatte', 'PumpkinSpiceLatte', 'Affogato'];
const COLD = ['ColdBrewCoffee', 'CaramelColdFoam', 'IcedLatte', 'VietIcedCoffee', 'IcedMatchaLatte', 'VanillaBeanFrappuccino', 'StrawberryMilk', 'BlueLemonade'];
const TEA = ['ChaiTeaLatte', 'MatchaLatte', 'HojichaLatte', 'EarlGrey', 'GoldenMilk', 'SpicedHotChocolate'];

function chapters(gid) {
  const fest = require('../../lib/festival').current();
  const house = require('../../lib/housedrinks').listFor(gid);
  const lab = require('../../lib/lab').itemsFor(gid);
  const town = require('../../lib/town').itemsFor(gid); // v1.2: drinks from the town's buildings and the Café Road
  return [
    { key: 'coffee', name: 'Coffee', items: COFFEE.map((id) => ITEM[id]) },
    { key: 'cold', name: 'Cold drinks', items: COLD.map((id) => ITEM[id]) },
    { key: 'tea', name: 'Tea & more', items: TEA.map((id) => ITEM[id]) },
    { key: 'sweets', name: 'Sweets', items: ITEMS.filter((i) => i.type === 'sweet') },
    ...(fest?.items.length ? [{ key: 'festival', name: `${fest.name} festival`, items: fest.items }] : []),
    ...(house.length ? [{ key: 'house', name: 'House drinks', items: house }] : []),
    ...(town.length ? [{ key: 'town', name: 'From the town', items: town }] : []),
    { key: 'lab', name: 'Discovered', items: lab, empty: lab.length ? null : 'Secret drinks discovered in the /lab will appear here.' },
  ];
}

// Pages of two items; spread 0 is the cover, then two pages per spread
function layout(gid) {
  const pages = [];
  const index = [];
  for (const ch of chapters(gid)) {
    index.push({ key: ch.key, name: ch.name, page: pages.length + 1 });
    if (!ch.items.length) { pages.push({ title: ch.name, chapter: ch.key, items: [], empty: ch.empty }); continue; }
    for (let i = 0; i < ch.items.length; i += 2) pages.push({ title: ch.name, chapter: ch.key, items: ch.items.slice(i, i + 2) });
  }
  pages.forEach((p, i) => { p.num = i + 1; });
  const spreads = Math.ceil(pages.length / 2) + 1;
  return { pages, index, spreads, spreadOf: (page) => Math.floor((page - 1) / 2) + 1 };
}

async function entries(gid, items, guild = null) {
  const av = await pantry.availability(gid, items);
  const special = dailySpecial(gid);
  const { SEASON, season } = require('../../lib/cafe');
  const se = season();
  const nameOf = async (id) => (guild?.members ? (guild.members.cache.get(id) ?? await guild.members.fetch(id).catch(() => null))?.displayName ?? null : null);
  return Promise.all(items.map(async (it) => ({
    item: it, price: priceFor(it, gid), special: it.id === special,
    seasonal: SEASON[se].menu.includes(it.id) ? se : null, tags: (it.tags ?? []).filter((t) => !['discovered', 'festive', 'layered', 'foamy'].includes(t)).slice(0, 3),
    reviews: await stars.forItem(gid, it.id).then(async (r) => { if (r.quote) r.quote.by = await nameOf(r.quote.user_id); return r; }), dots: av[it.id]?.dots, soldOut: av[it.id] && !av[it.id].ok,
    sweet: av[it.id]?.sweet, counter: av[it.id]?.counter, auto: av[it.id]?.auto,
  })));
}

async function view(interaction, n = 0) {
  const gid = interaction.guildId;
  const cafe = await getCafe(gid);
  const L = layout(gid);
  const s = Math.max(0, Math.min(L.spreads - 1, n));
  const special = ITEM[dailySpecial(gid)];
  const usualId = (await query(`SELECT item, count(*)::int AS n FROM orders WHERE guild_id = $1 AND user_id = $2 AND status = 'served' GROUP BY item ORDER BY n DESC LIMIT 1`, [gid, interaction.user.id])).rows[0];
  const usual = usualId?.n >= 2 ? ITEM[usualId.item] : null;
  const rush = cafe.rush_until && new Date(cafe.rush_until) > new Date();
  const fest = require('../../lib/festival').current();
  const w = require('../../lib/weather').now(gid);
  let pic; let onPage = [];
  if (s === 0) {
    pic = await book.render(`${gid}:cover:${special?.id}:${usual?.id}:${rush}:${cafe.stars}:${w.key}:${cafe.level}:${L.index.length}`, {
      cover: { season: require('../../lib/cafe').season(), cafe: cafe.name ?? interaction.guild.name, level: cafe.level ?? 1, stars: cafe.stars, weather: w.line, special, usual, rush, festival: fest?.name, chapters: L.index },
    });
  } else {
    const left = L.pages[(s - 1) * 2]; const right = L.pages[(s - 1) * 2 + 1];
    onPage = [...(left?.items ?? []), ...(right?.items ?? [])];
    const all = await entries(gid, onPage, interaction.guild);
    const take = (p) => (p ? { title: p.title, num: p.num, empty: p.empty, items: all.splice(0, p.items.length) } : null);
    const spread = { left: take(left), right: take(right) };
    const sig = JSON.stringify([spread.left, spread.right].map((p) => p?.items.map((e) => [e.item.id, e.price, e.soldOut, Object.values(e.dots ?? {}).join(), e.counter, e.reviews?.n, e.reviews?.quote?.note, e.seasonal]))); // redraw when stock or reviews change
    pic = await book.render(`${gid}:${s}:${sig}`, spread);
  }
  const chapterName = s === 0 ? 'cover' : L.pages[(s - 1) * 2]?.title;
  const lines = [
    `📜 **${cafe.name ?? 'The café'} · menu** · ${chapterName}`,
    `-# ${s === 0 ? `✨ today's special: ${special?.name} · ${w.line}` : `page ${(s - 1) * 2 + 1}${L.pages[(s - 1) * 2 + 1] ? `–${(s - 1) * 2 + 2}` : ''} of ${L.pages.length}`}${rush ? ' · 🔥 rush hour' : ''}${usual && s === 0 ? ` · your usual: ${usual.name}` : ''}`,
  ];
  if (!pic && s > 0) {
    const all = await entries(gid, onPage);
    for (const e of all) lines.push(`${e.item.emoji} **${e.item.name}** · ${e.price} credits${e.soldOut ? ' · ~~sold out~~' : ''}${e.reviews?.n ? ` · ${e.reviews.avg.toFixed(1)}★` : ''}\n-# ${pantry.ingLine(pantry.recipeOf(e.item).batch ?? pantry.recipeOf(e.item).uses).join(' · ')}`);
  }
  const rows = [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`menu:go:${s - 1}`).setEmoji('◀️').setStyle(ButtonStyle.Secondary).setDisabled(s === 0),
      new ButtonBuilder().setCustomId('menu:noop').setLabel(s === 0 ? 'Cover' : `${s} / ${L.spreads - 1}`).setStyle(ButtonStyle.Secondary).setDisabled(true),
      new ButtonBuilder().setCustomId(`menu:go:${s + 1}`).setEmoji('▶️').setStyle(ButtonStyle.Secondary).setDisabled(s >= L.spreads - 1),
    ),
    new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('menu:ch').setPlaceholder('📑 Jump to a chapter…')
      .addOptions([{ label: 'Cover', value: '0', emoji: '📜' }, ...L.index.map((c, i) => ({ label: c.name, value: `${L.spreadOf(c.page)}:${i}`, description: `page ${c.page}` }))])),
  ];
  if (onPage.length) {
    const av = await pantry.availability(gid, onPage);
    rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('menu:order').setPlaceholder('☕ Order from this page…')
      .addOptions(onPage.map((it) => ({ label: `${it.name} · ${priceFor(it, gid)} credits${av[it.id] && !av[it.id].ok ? ' · sold out' : ''}`, value: it.id, emoji: it.emoji })))));
    // v1.3: make it at home
    const home = onPage.filter((it) => require('../../lib/athome').get(it.id));
    if (home.length && rows.length < 5) rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('menu:home').setPlaceholder('🏠 Make it at home…')
      .addOptions(home.map((it) => ({ label: it.name, value: it.id, emoji: it.emoji })))));
  } else if (special) {
    rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('menu:order').setPlaceholder('☕ Order…')
      .addOptions([special, usual].filter(Boolean).filter((it, i, a) => a.findIndex((x) => x.id === it.id) === i)
        .map((it) => ({ label: `${it.name} · ${priceFor(it, gid)} credits`, value: it.id, emoji: it.emoji, description: it.id === special.id ? "today's special" : 'your usual' })))));
  }
  return { content: lines.join('\n').slice(0, 1990), files: pic ? [pic] : [], attachments: [], components: rows, embeds: [] };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('menu')
    .setDescription('The café menu book: drinks, sweets, ingredients and reviews 📜')
    .setDMPermission(false),

  async execute(interaction) {
    const cafe = await getCafe(interaction.guildId);
    if (!cafe.is_open) return interaction.reply({ content: closedText, flags: MessageFlags.Ephemeral });
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    return interaction.editReply(await view(interaction, 0));
  },

  components: {
    menu: async (interaction, [action, n]) => {
      if (action === 'go') { await interaction.deferUpdate(); return interaction.editReply(await view(interaction, Number(n))); }
      if (action === 'ch') { await interaction.deferUpdate(); return interaction.editReply(await view(interaction, Number(interaction.values[0].split(':')[0]))); }
      if (action === 'home') {
        const it = ITEM[interaction.values[0]]; const r = require('../../lib/athome').get(it?.id);
        if (!r) return interaction.deferUpdate();
        return interaction.reply({ content: [`🏠 **${it.emoji} ${it.name} at home**`, ...r.map((x, i) => `-# ${i + 1}. ${x}`), '-# or let a barista make it for you with **/order** ☕'].join('\n'), flags: MessageFlags.Ephemeral });
      }
      if (action === 'order') {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        const r = await require('./order').place(interaction.client, interaction.guild, interaction.user.id, { item: interaction.values[0] });
        return interaction.editReply({ content: r.text, allowedMentions: { parse: [] } });
      }
      return interaction.deferUpdate();
    },
  },
};
