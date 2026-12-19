// /collection (v1.3, replaces /mug): the collection book (150 pixel-art collectibles in six families), sets,
// crates, your showcase (three favourites on your profile) and your own mug (it sits on the counter in every
// picture of your orders).
const { SlashCommandBuilder, MessageFlags, ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { WORLD } = require('../../lib/world'); // v1.3: players, pets, badges… are global
const { query } = require('../../db');
const C = require('../../lib/collect');
const { MUG, itemPicture } = require('../../lib/decor');

async function served(guildId, userId) {
  return (await query("SELECT count(*)::int AS n FROM orders WHERE user_id = $1 AND status = 'served'", [userId])).rows[0].n;
}

async function view(guildId, userId, note = '') {
  const w = (await query('SELECT mug FROM wallets WHERE guild_id = $1 AND user_id = $2', [WORLD, userId])).rows[0];
  const mug = w?.mug ?? { color: 'cream', pattern: 'plain' };
  const usual = (await query(
    `SELECT item FROM orders WHERE guild_id = $1 AND user_id = $2 AND status = 'served' GROUP BY item ORDER BY count(*) DESC LIMIT 1`,
    [guildId, userId])).rows[0]?.item ?? 'ChaiTeaLatte';
  if (!w?.mug) await query('UPDATE wallets SET mug = $3 WHERE guild_id = $1 AND user_id = $2', [WORLD, userId, mug]);
  const pic = await itemPicture(guildId, usual, userId);
  const sel = (id, label, opts, cur) => new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`mug:${id}`).setPlaceholder(label)
    .addOptions(Object.entries(opts).map(([v, l]) => ({ label: l, value: v, default: v === cur }))));
  return {
    content: [`☕ **Your mug:** ${MUG.colors[mug.color]}, ${MUG.patterns[mug.pattern].toLowerCase()}`, '-# It sits on the counter in every picture of your orders (look by the window!)', note ? `-# ${note}` : ''].filter(Boolean).join('\n'),
    files: [pic], attachments: [],
    components: [sel('color', 'Colour…', MUG.colors, mug.color), sel('pattern', 'Pattern…', MUG.patterns, mug.pattern), navRow('mug')],
  };
}


const eph = MessageFlags.Ephemeral;
const FAM = Object.keys(C.FAMILY);
const btn = (id, label, emoji, style = ButtonStyle.Secondary, disabled = false) => new ButtonBuilder().setCustomId(id).setLabel(label).setEmoji(emoji).setStyle(style).setDisabled(disabled);
function navRow(here) {
  return new ActionRowBuilder().addComponents(
    btn('col:book:cup:0:nav', 'Book', '📖', here === 'book' ? ButtonStyle.Primary : ButtonStyle.Secondary), // own id: Discord refuses two buttons with one id (the ⬅️ on page 2 is col:book:cup:0)
    btn('col:sets', 'Sets', '🧩', here === 'sets' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    btn('col:crates', 'Crates', '📦', here === 'crates' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    btn('col:show', 'Showcase', '🖼️', here === 'show' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    btn('col:mugview', 'My mug', '☕', here === 'mug' ? ButtonStyle.Primary : ButtonStyle.Secondary));
}

async function bookView(uid, family = 'cup', page = 0, note = '') {
  const have = await C.owned(uid);
  const list = Object.values(C.ITEMS).filter((i) => i.family === family);
  const pages = Math.ceil(list.length / 10);
  page = Math.max(0, Math.min(pages - 1, page));
  const total = C.COUNT;
  const pic = await C.bookPage(family, page, have);
  const mine = list.slice(page * 10, page * 10 + 10).filter((i) => have.has(i.id));
  return {
    content: [`📖 **Your collection** · ${have.size} of ${total}`,
      `-# ${C.FAMILY[family].emoji} ${C.FAMILY[family].name}: ${list.filter((i) => have.has(i.id)).length} of ${list.length} · missing ones show as shadows · items come from crates, brewing, errands, the road, the market and friends`,
      note ? `-# ${note}` : ''].filter(Boolean).join('\n'),
    files: pic ? [pic] : [], attachments: [],
    components: [
      new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('col:fam').setPlaceholder('Shelf…')
        .addOptions(FAM.map((f) => ({ label: C.FAMILY[f].name, value: f, emoji: C.FAMILY[f].emoji, default: f === family })))),
      ...(mine.length ? [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('col:look').setPlaceholder('Look closer at one…')
        .addOptions(mine.slice(0, 25).map((i) => ({ label: i.name.slice(0, 100), value: i.id, emoji: C.RARITY[i.rarity].emoji, description: `${C.RARITY[i.rarity].name}${have.get(i.id) > 1 ? ` · ×${have.get(i.id)}` : ''}` }))))] : []),
      new ActionRowBuilder().addComponents(
        btn(`col:book:${family}:${page - 1}`, 'Back', '⬅️', ButtonStyle.Secondary, page === 0),
        btn(`col:book:${family}:${page + 1}`, `Page ${page + 2 > pages ? pages : page + 2}`, '➡️', ButtonStyle.Secondary, page >= pages - 1)),
      navRow('book'),
    ],
  };
}

async function setsView(uid) {
  const have = await C.owned(uid);
  const done = new Set((await query('SELECT set_key FROM sets_done WHERE user_id = $1', [uid])).rows.map((r) => r.set_key));
  const rows = Object.entries(C.SETS).map(([k, s]) => {
    const n = s.items.filter((i) => have.has(i)).length;
    return { k, s, n, done: done.has(k) };
  }).sort((a, b) => Number(a.done) - Number(b.done) || (b.n / b.s.items.length) - (a.n / a.s.items.length));
  return {
    content: ['🧩 **Collection sets** · finish one for credits', ...rows.slice(0, 16).map(({ s, n, done: d }) => `-# ${d ? '✅' : n ? '🔸' : '▫️'} **${s.name}** · ${n}/${s.items.length}${d ? ' · done' : ` · ${s.reward} credits`}${!d && s.items.length - n <= 2 && n ? ` · missing: ${s.items.filter((i) => !have.has(i)).map((i) => C.ITEMS[i].name).join(', ')}` : ''}`),
      rows.length > 16 ? `-# …and ${rows.length - 16} more` : ''].filter(Boolean).join('\n'),
    files: [], attachments: [], components: [navRow('sets')],
  };
}

async function cratesView(uid, note = '') {
  const mine = await C.cratesOf(uid);
  const w = (await query("SELECT credits FROM wallets WHERE guild_id = '0' AND user_id = $1", [uid])).rows[0]?.credits ?? 0;
  const buy = ['small', 'big', 'grand'];
  const rows = [new ActionRowBuilder().addComponents(...buy.map((k) => btn(`col:buy:${k}`, `${C.CRATES[k].name} · ${C.CRATES[k].price}`, C.CRATES[k].emoji, ButtonStyle.Secondary, w < C.CRATES[k].price)))];
  if (mine.length) rows.push(new ActionRowBuilder().addComponents(...mine.slice(0, 5).map((c) => btn(`col:open:${c.crate}`, `Open ${C.CRATES[c.crate].name} (${c.qty})`, C.CRATES[c.crate].emoji, ButtonStyle.Success))));
  rows.push(navRow('crates'));
  return {
    content: [note || '📦 **Crates**',
      `-# you have **${w}** credits · bought crates hold Common to Rare things (big and grand: Uncommon or better)`,
      '-# 💌 vote, 🌟 star and 🎐 season crates are earned by playing, and they can hold anything, up to 🌟 Golden',
      mine.length ? `-# waiting for you: ${mine.map((c) => `${C.CRATES[c.crate].emoji} ${c.qty} ${C.CRATES[c.crate].name}`).join(' · ')}` : ''].filter(Boolean).join('\n'),
    files: [], attachments: [], components: rows,
  };
}

async function opened(uid, got, crate) {
  const lines = got.map((g) => `-# ${C.RARITY[g.item.rarity].emoji} **${g.item.name}** · ${C.RARITY[g.item.rarity].name}${g.new ? ' · ✨ new!' : ` · now ×${g.qty}`}`);
  const sets = got.flatMap((g) => g.sets);
  const best = got.map((g) => g.item).sort((a, b) => C.ORDER.indexOf(b.rarity) - C.ORDER.indexOf(a.rarity))[0];
  const pic = await C.itemCard(best.id, { qty: got.find((g) => g.item.id === best.id).qty });
  const v = await cratesView(uid, `${C.CRATES[crate].emoji} **You opened a ${C.CRATES[crate].name}!**`);
  return { ...v, files: pic ? [pic] : [], content: [v.content.split('\n')[0], ...lines, ...sets.map((s) => `-# 🧩 set complete: **${s.name}** · +${s.reward} credits`)].join('\n') };
}

async function showView(uid, note = '') {
  const have = await C.owned(uid);
  const cur = (await query("SELECT showcase FROM wallets WHERE guild_id = '0' AND user_id = $1", [uid])).rows[0]?.showcase ?? [];
  const best = [...have.keys()].map((k) => C.ITEMS[k]).filter(Boolean).sort((a, b) => C.ORDER.indexOf(b.rarity) - C.ORDER.indexOf(a.rarity)).slice(0, 25);
  return {
    content: ['🖼️ **Your showcase** · three favourites on your profile card', `-# now: ${cur.length ? cur.map((k) => C.ITEMS[k]?.name).filter(Boolean).join(' · ') : 'empty'}`, note ? `-# ${note}` : ''].filter(Boolean).join('\n'),
    files: [], attachments: [],
    components: [
      ...(best.length ? [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('col:pick').setPlaceholder('Pick up to three…').setMinValues(0).setMaxValues(Math.min(3, best.length))
        .addOptions(best.map((i) => ({ label: i.name.slice(0, 100), value: i.id, emoji: C.RARITY[i.rarity].emoji, default: cur.includes(i.id) }))))] : []),
      navRow('show'),
    ],
  };
}

module.exports = {
  _bookView: bookView,
  data: require('../../lib/install').anywhere(new SlashCommandBuilder()
    .setName('collection')
    .setDescription('Your collection: 166 things to find, sets, crates and your own mug 📖')
    .addSubcommand((s) => s.setName('book').setDescription('The collection book').addUserOption((o) => o.setName('user').setDescription('Look at someone else\'s')))
    .addSubcommand((s) => s.setName('sets').setDescription('Collection sets and their rewards'))
    .addSubcommand((s) => s.setName('crates').setDescription('Open and buy crates'))
    .addSubcommand((s) => s.setName('showcase').setDescription('Pick three favourites for your profile'))
    .addSubcommand((s) => s.setName('mug').setDescription('Your own café mug (after 25 orders)'))),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand(false) ?? 'book';
    const uid = interaction.user.id;
    await interaction.deferReply({ flags: eph });
    if (sub === 'book') {
      const who = interaction.options.getUser('user');
      if (who && who.id !== uid) {
        const v = await bookView(who.id);
        return interaction.editReply({ ...v, content: v.content.replace('Your collection', `${who.globalName ?? who.username}'s collection`), components: v.components.slice(0, 1) });
      }
      return interaction.editReply(await bookView(uid));
    }
    if (sub === 'sets') return interaction.editReply(await setsView(uid));
    if (sub === 'crates') return interaction.editReply(await cratesView(uid));
    if (sub === 'showcase') return interaction.editReply(await showView(uid));
    const n = await served(null, uid);
    if (n < MUG.unlock) return interaction.editReply({ content: `☕ **Your own mug** waits for you after **${MUG.unlock}** orders · you're at **${n}**, keep coming back!`, components: [navRow('mug')] });
    return interaction.editReply(await view(interaction.guildId, uid));
  },

  components: {
    col: async (interaction, [action, a, b]) => {
      const uid = interaction.user.id;
      // someone else's book: only the shelf picker works, and it's read-only
      if (action === 'fam') { await interaction.deferUpdate(); return interaction.editReply(await bookView(uid, interaction.values[0], 0)); }
      if (action === 'book') { await interaction.deferUpdate(); return interaction.editReply(await bookView(uid, a, Number(b) || 0)); }
      if (action === 'look') {
        await interaction.deferUpdate();
        const id = interaction.values[0]; const have = await C.owned(uid);
        if (!have.has(id)) return interaction.editReply(await bookView(uid));
        const it = C.ITEMS[id]; const pic = await C.itemCard(id, { qty: have.get(id) });
        const v = await bookView(uid, it.family, Math.floor(Object.values(C.ITEMS).filter((i) => i.family === it.family).findIndex((i) => i.id === id) / 10));
        return interaction.editReply({ ...v, files: pic ? [pic] : v.files, content: `${C.RARITY[it.rarity].emoji} **${it.name}** · ${C.RARITY[it.rarity].name}\n-# you have ${have.get(id)} · sell or swap extras with **/market** and **/trade**` });
      }
      if (action === 'sets') { await interaction.deferUpdate(); return interaction.editReply(await setsView(uid)); }
      if (action === 'crates') { await interaction.deferUpdate(); return interaction.editReply(await cratesView(uid)); }
      if (action === 'show') { await interaction.deferUpdate(); return interaction.editReply(await showView(uid)); }
      if (action === 'pick') {
        await interaction.deferUpdate();
        const have = await C.owned(uid);
        const pick = interaction.values.filter((v) => have.has(v)).slice(0, 3);
        await query("UPDATE wallets SET showcase = $2 WHERE guild_id = '0' AND user_id = $1", [uid, pick]);
        return interaction.editReply(await showView(uid, '✅ Saved · it shows on **/profile**'));
      }
      if (action === 'buy') {
        await interaction.deferUpdate();
        const c = C.CRATES[a];
        if (!c?.price) return interaction.editReply(await cratesView(uid));
        const paid = await query("UPDATE wallets SET credits = credits - $2 WHERE guild_id = '0' AND user_id = $1 AND credits >= $2 RETURNING 1", [uid, c.price]);
        if (!paid.rowCount) return interaction.editReply(await cratesView(uid, `📦 You need **${c.price}** credits for a ${c.name}.`));
        return interaction.editReply(await opened(uid, await C.openCrate(uid, a, 'bought'), a));
      }
      if (action === 'open') {
        await interaction.deferUpdate();
        if (!C.CRATES[a] || !(await C.useCrate(uid, a))) return interaction.editReply(await cratesView(uid, '📦 That crate is already open.'));
        return interaction.editReply(await opened(uid, await C.openCrate(uid, a, a), a));
      }
      if (action === 'mugview') {
        await interaction.deferUpdate();
        const n = await served(null, uid);
        if (n < MUG.unlock) return interaction.editReply({ content: `☕ **Your own mug** waits for you after **${MUG.unlock}** orders · you're at **${n}**`, files: [], attachments: [], components: [navRow('mug')] });
        return interaction.editReply(await view(interaction.guildId, uid));
      }
      if (action === 'mug') {
        const field = a;
        if ((await served(null, uid)) < MUG.unlock) return interaction.deferUpdate();
        const v = interaction.values[0];
        const ok = field === 'color' ? MUG.colors[v] : MUG.patterns[v];
        if (!ok) return interaction.deferUpdate();
        await interaction.deferUpdate();
        await query(
          `UPDATE wallets SET mug = jsonb_set(COALESCE(mug, '{"color":"cream","pattern":"plain"}'::jsonb), $3, to_jsonb($4::text)) WHERE guild_id = $1 AND user_id = $2`,
          [WORLD, uid, `{${field}}`, v]);
        return interaction.editReply(await view(interaction.guildId, uid, '✅ Saved'));
      }
      return interaction.deferUpdate();
    },
  },
};
