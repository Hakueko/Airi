// /market (v1.3): the world market. Players sell their collectibles to each other for credits.
// The item waits with Airi until it sells (or is taken back, or expires after 14 days); Airi keeps a 5% fee.
// Fair play: new players (first week, under level 5) can look but not trade; at most 10 things for sale at once;
// prices stay within sensible bounds for each rarity.
const { SlashCommandBuilder, ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const { query, tx } = require('../../db');
const C = require('../../lib/collect');
const P = require('../../lib/players');
const notes = require('../../lib/notes');
const { anywhere } = require('../../lib/install');

const eph = MessageFlags.Ephemeral;
const MAX_X = 25; // a piece can't be listed for more than 25× its rarity's guide price
const guide = (item) => C.RARITY[C.ITEMS[item].rarity].value;
const btn = (id, label, emoji, style = ButtonStyle.Secondary, disabled = false) => new ButtonBuilder().setCustomId(id).setLabel(label).setEmoji(emoji).setStyle(style).setDisabled(disabled);
const nav = (here) => new ActionRowBuilder().addComponents(
  btn('mkt:browse', 'Browse', '🧺', here === 'browse' ? ButtonStyle.Primary : ButtonStyle.Secondary),
  btn('mkt:mine', 'My stall', '🏷️', here === 'mine' ? ButtonStyle.Primary : ButtonStyle.Secondary));

// The market's picture: a stall with the cheapest things on its shelf
async function stallPicture(rows) {
  return require('../../lib/pixgrid').render(200, 80, (p) => {
    p.rect(0, 0, 200, 80, 'rgb(120, 170, 210)');
    for (let y = 0; y < 30; y += 1) p.rect(0, y, 200, 1, `rgb(${150 + y}, ${190 + y}, ${226})`);
    p.rect(0, 58, 200, 22, 'rgb(150, 120, 90)');
    // awning
    for (let x = 0; x < 200; x += 12) { p.rect(x, 4, 6, 10, 'rgb(220, 110, 100)'); p.rect(x + 6, 4, 6, 10, 'rgb(246, 236, 220)'); }
    for (let x = 0; x < 200; x += 6) p.rect(x, 14, 6, 2 + ((x / 6) % 2), x % 12 ? 'rgb(246, 236, 220)' : 'rgb(220, 110, 100)');
    p.rect(8, 16, 3, 50, 'rgb(110, 80, 60)'); p.rect(189, 16, 3, 50, 'rgb(110, 80, 60)');
    p.rect(6, 50, 188, 4, 'rgb(170, 120, 80)'); p.rect(6, 54, 188, 2, 'rgb(120, 84, 56)');
    rows.slice(0, 6).forEach((r, i) => {
      const x = 14 + i * 30;
      C.drawItem(p, C.ITEMS[r.item], x, 26);
      p.stroke = 'rgba(30, 22, 16, 0.55)';
      p.center(x + 12, 60, `${r.price}`, 6, 'rgb(250, 230, 160)', 28);
    });
    p.stroke = 'rgba(30, 22, 16, 0.55)';
    if (!rows.length) p.center(100, 36, 'the stalls are empty for now', 8, 'rgb(250, 246, 236)');
    p.text(10, 72, 'Airi World Market', 7, 'rgb(250, 240, 220)', 120);
  }, 'market.png');
}

async function expire() {
  const gone = (await query("UPDATE market SET state = 'back' WHERE state = 'open' AND expires_at < now() RETURNING *")).rows;
  for (const m of gone) {
    await C.give(m.seller, m.item, m.qty, 'market').catch(() => {});
    await notes.add(m.seller, `🏷️ Your ${C.ITEMS[m.item]?.name ?? m.item} didn't sell in 14 days, so it's back in your collection.`);
  }
}

async function browse(uid, family = null, note = '') {
  await expire();
  const rows = (await query(`SELECT DISTINCT ON (item) item, price, id, seller,
      (SELECT count(*) FROM market m2 WHERE m2.item = market.item AND m2.state = 'open')::int AS n
    FROM market WHERE state = 'open' ${family ? 'AND item LIKE $1' : ''} ORDER BY item, price, created_at`, family ? [`${family}_%`] : [])).rows
    .filter((r) => C.ITEMS[r.item]).sort((a, b) => C.ORDER.indexOf(C.ITEMS[b.item].rarity) - C.ORDER.indexOf(C.ITEMS[a.item].rarity) || a.price - b.price);
  const pic = await stallPicture(rows);
  const why = await P.canTrade(uid);
  const comps = [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('mkt:fam').setPlaceholder('Which shelf?')
    .addOptions([{ label: 'Everything', value: 'all', emoji: '🧺', default: !family }, ...Object.entries(C.FAMILY).map(([k, f]) => ({ label: f.name, value: k, emoji: f.emoji, default: family === k }))]))];
  if (rows.length && !why) {
    comps.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('mkt:pick').setPlaceholder('Buy one…')
      .addOptions(rows.slice(0, 25).map((r) => ({ label: `${C.ITEMS[r.item].name} · ${r.price} credits`.slice(0, 100), value: String(r.id), emoji: C.RARITY[C.ITEMS[r.item].rarity].emoji, description: `${C.RARITY[C.ITEMS[r.item].rarity].name}${r.n > 1 ? ` · ${r.n} for sale` : ''}${r.seller === uid ? ' · yours' : ''}` })))));
  }
  comps.push(nav('browse'));
  return {
    content: [`🧺 **The world market** · ${rows.length ? `${rows.length} kind${rows.length === 1 ? ' of thing' : 's of things'} for sale` : 'nothing for sale right now'}`,
      `-# cheapest of each shown · you have **${await P.credits(uid)}** credits · sell yours with **/market sell** (5% fee)`,
      why ? `-# 🌱 ${why}` : '', note ? `-# ${note}` : ''].filter(Boolean).join('\n'),
    files: pic ? [pic] : [], attachments: [], components: comps, allowedMentions: { parse: [] },
  };
}

async function mine(uid, note = '') {
  await expire();
  const open = (await query("SELECT * FROM market WHERE seller = $1 AND state = 'open' ORDER BY created_at", [uid])).rows;
  const sold = (await query("SELECT * FROM market WHERE seller = $1 AND state = 'sold' ORDER BY sold_at DESC LIMIT 5", [uid])).rows;
  const comps = [];
  if (open.length) {
    comps.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('mkt:back').setPlaceholder('Take one back…')
      .addOptions(open.slice(0, 25).map((m) => ({ label: `${C.ITEMS[m.item]?.name ?? m.item}${m.qty > 1 ? ` ×${m.qty}` : ''} · ${m.price}`.slice(0, 100), value: String(m.id) })))));
  }
  comps.push(nav('mine'));
  return {
    content: [`🏷️ **Your stall** · ${open.length} of ${P.LIMITS.listings} spots used`,
      ...open.map((m) => `-# ${C.RARITY[C.ITEMS[m.item]?.rarity ?? 'common'].emoji} ${C.ITEMS[m.item]?.name ?? m.item}${m.qty > 1 ? ` ×${m.qty}` : ''} · ${m.price} credits each · until <t:${Math.floor(new Date(m.expires_at).getTime() / 1000)}:R>`),
      sold.length ? `-# sold lately: ${sold.map((m) => `${C.ITEMS[m.item]?.name ?? m.item} (${m.price})`).join(' · ')}` : '',
      note ? `-# ${note}` : ''].filter(Boolean).join('\n'),
    files: [], attachments: [], components: comps,
  };
}

async function buy(client, uid, id) {
  const why = await P.canTrade(uid);
  if (why) return { error: why };
  try {
    const r = await tx(async (q) => {
      const m = (await q("SELECT * FROM market WHERE id = $1 AND state = 'open' FOR UPDATE", [id])).rows[0];
      if (!m) return { error: 'Someone else just bought it!' };
      if (m.seller === uid) return { error: 'That\'s yours! Take it back from **My stall**.' };
      const total = m.price; // one piece per purchase
      const paid = await q("UPDATE wallets SET credits = credits - $2 WHERE guild_id = '0' AND user_id = $1 AND credits >= $2 RETURNING credits", [uid, total]);
      if (!paid.rowCount) return { error: `You need **${total}** credits for that.` };
      const fee = Math.max(1, Math.round(total * P.LIMITS.marketFee));
      await q(`INSERT INTO wallets (guild_id, user_id, credits) VALUES ('0', $1, $2)
        ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $2`, [m.seller, total - fee]);
      if (m.qty > 1) {
        await q('UPDATE market SET qty = qty - 1 WHERE id = $1', [id]);
        await q("INSERT INTO market (seller, item, qty, price, state, buyer, sold_at, created_at, expires_at) VALUES ($1, $2, 1, $3, 'sold', $4, now(), $5, $6)", [m.seller, m.item, m.price, uid, m.created_at, m.expires_at]);
      } else {
        await q("UPDATE market SET state = 'sold', buyer = $2, sold_at = now() WHERE id = $1", [id, uid]);
      }
      return { m, total, fee, left: paid.rows[0].credits };
    });
    if (r.error) return r;
    const got = await C.give(uid, r.m.item, 1, 'market');
    await require('../../lib/audit').log('market.sale', { actor: uid, target: r.m.seller, data: { item: r.m.item, price: r.total, fee: r.fee } });
    await notes.add(r.m.seller, `🏷️ Your **${C.ITEMS[r.m.item].name}** sold for ${r.total} credits (+${r.total - r.fee} after the 5% fee).`);
    require('../../lib/achieve').bump(r.m.seller, 'sold', 1).catch(() => {});
    void client;
    return { ...r, got };
  } catch (e) {
    console.error('[market] buy', e.message);
    return { error: 'The market hiccupped. Nothing was charged, try again?' };
  }
}

module.exports = {
  data: anywhere(new SlashCommandBuilder()
    .setName('market')
    .setDescription('The world market: buy and sell collectibles with players everywhere 🧺')
    .addSubcommand((s) => s.setName('browse').setDescription('See what\'s for sale').addStringOption((o) => o.setName('shelf').setDescription('Only one kind').addChoices(...Object.entries(C.FAMILY).map(([k, f]) => ({ name: f.name, value: k })))))
    .addSubcommand((s) => s.setName('sell').setDescription('Put something from your collection up for sale')
      .addStringOption((o) => o.setName('item').setDescription('What to sell').setRequired(true).setAutocomplete(true))
      .addIntegerOption((o) => o.setName('price').setDescription('Credits for one').setRequired(true).setMinValue(1).setMaxValue(50000))
      .addIntegerOption((o) => o.setName('amount').setDescription('How many (default 1)').setMinValue(1).setMaxValue(20)))
    .addSubcommand((s) => s.setName('mine').setDescription('Your stall: what you\'re selling'))
    .addSubcommand((s) => s.setName('prices').setDescription('Price history: what something sold for lately')
      .addStringOption((o) => o.setName('item').setDescription('Which thing').setRequired(true).setAutocomplete(true)))),

  async autocomplete(interaction) {
    const typed = interaction.options.getFocused().toLowerCase();
    if (interaction.options.getSubcommand(false) === 'prices') { // any item, not only yours
      return interaction.respond(Object.values(C.ITEMS).filter((i) => !i.bound && i.name.toLowerCase().includes(typed)).slice(0, 25).map((i) => ({ name: i.name.slice(0, 100), value: i.id }))).catch(() => {});
    }
    const have = await C.owned(interaction.user.id);
    const list = [...have.entries()].map(([k, n]) => ({ it: C.ITEMS[k], n })).filter((x) => x.it && x.it.name.toLowerCase().includes(typed))
      .sort((a, b) => b.n - a.n).slice(0, 25);
    await interaction.respond(list.map((x) => ({ name: `${x.it.name} (you have ${x.n}) · guide ${guide(x.it.id)}`.slice(0, 100), value: x.it.id }))).catch(() => {});
  },

  async execute(interaction) {
    const sub = interaction.options.getSubcommand(false) ?? 'browse';
    const uid = interaction.user.id;
    if (sub === 'browse') { await interaction.deferReply({ flags: eph }); return interaction.editReply(await browse(uid, interaction.options.getString('shelf'))); }
    if (sub === 'mine') { await interaction.deferReply({ flags: eph }); return interaction.editReply(await mine(uid)); }
    if (sub === 'prices') { // v1.3 #36: the last sales, the average and the guide price
      const item = interaction.options.getString('item');
      if (!C.ITEMS[item]) return interaction.reply({ content: '📈 Pick something from the list that pops up.', flags: eph });
      const sales = (await query("SELECT price, qty, sold_at FROM market WHERE item = $1 AND state = 'sold' ORDER BY sold_at DESC LIMIT 10", [item])).rows;
      const open = (await query("SELECT min(price)::int AS lo, count(*)::int AS n FROM market WHERE item = $1 AND state = 'open'", [item])).rows[0];
      const avg = sales.length ? Math.round(sales.reduce((a, s) => a + s.price, 0) / sales.length) : null;
      const spark = sales.length > 1 ? (() => { const ps = sales.map((s) => s.price).reverse(); const lo = Math.min(...ps); const hi = Math.max(...ps); return ps.map((p) => '▁▂▃▄▅▆▇█'[hi === lo ? 3 : Math.round(((p - lo) / (hi - lo)) * 7)]).join(''); })() : '';
      return interaction.reply({ content: [`📈 **${C.ITEMS[item].name}** · ${C.RARITY[C.ITEMS[item].rarity].emoji} ${C.RARITY[C.ITEMS[item].rarity].name}`,
        `-# guide price ${guide(item)} credits${avg ? ` · last ${sales.length} sales average **${avg}**` : ' · no sales yet'}${open.n ? ` · ${open.n} for sale now, from ${open.lo}` : ''}`,
        spark ? `-# ${spark} (oldest → newest)` : '',
        ...sales.slice(0, 5).map((s) => `-# ${s.price} credits${s.qty > 1 ? ` (×${s.qty})` : ''} · <t:${Math.floor(new Date(s.sold_at).getTime() / 1000)}:R>`)].filter(Boolean).join('\n'), flags: eph });
    }
    // sell
    const why = await P.canTrade(uid);
    if (why) return interaction.reply({ content: `🌱 ${why}`, flags: eph });
    const item = interaction.options.getString('item'); const price = interaction.options.getInteger('price'); const qty = interaction.options.getInteger('amount') ?? 1;
    if (!C.ITEMS[item]) return interaction.reply({ content: '🏷️ Pick something from the list that pops up.', flags: eph });
    if (C.ITEMS[item].bound) return interaction.reply({ content: `🤍 **${C.ITEMS[item].name}** is a keepsake: it stays with you.`, flags: eph });
    const cap = guide(item) * MAX_X;
    if (price > cap) return interaction.reply({ content: `🏷️ That's a lot! A ${C.RARITY[C.ITEMS[item].rarity].name.toLowerCase()} thing can be listed for up to **${cap}** credits.`, flags: eph });
    const open = (await query("SELECT count(*)::int AS n FROM market WHERE seller = $1 AND state = 'open'", [uid])).rows[0].n;
    if (open >= P.LIMITS.listings) return interaction.reply({ content: `🏷️ Your stall is full (${P.LIMITS.listings} things) · take one back with **/market mine**.`, flags: eph });
    if (!(await C.take(uid, item, qty))) return interaction.reply({ content: `🏷️ You don't have ${qty > 1 ? `${qty} of those` : 'that'}.`, flags: eph });
    await query('INSERT INTO market (seller, item, qty, price) VALUES ($1, $2, $3, $4)', [uid, item, qty, price]);
    await require('../../lib/audit').log('market.list', { actor: uid, data: { item, qty, price } });
    const pic = await C.itemCard(item).catch(() => null);
    return interaction.reply({
      content: `🏷️ **${C.ITEMS[item].name}${qty > 1 ? ` ×${qty}` : ''} is for sale** · ${price} credits each\n-# you get ${price - Math.max(1, Math.round(price * P.LIMITS.marketFee))} after the 5% fee · it comes back to you if it doesn't sell in 14 days`,
      files: pic ? [pic] : [], flags: eph,
    });
  },

  components: {
    mkt: async (interaction, [action]) => {
      const uid = interaction.user.id;
      await interaction.deferUpdate();
      if (action === 'browse') return interaction.editReply(await browse(uid));
      if (action === 'mine') return interaction.editReply(await mine(uid));
      if (action === 'fam') return interaction.editReply(await browse(uid, interaction.values[0] === 'all' ? null : interaction.values[0]));
      if (action === 'pick') {
        const r = await buy(interaction.client, uid, Number(interaction.values[0]));
        if (r.error) return interaction.editReply(await browse(uid, null, `🧺 ${r.error.replace(/\*\*/g, '')}`));
        const v = await browse(uid, null);
        const pic = await C.itemCard(r.m.item, { qty: r.got.qty });
        return interaction.editReply({ ...v, files: pic ? [pic] : v.files,
          content: `🛍️ **You bought ${C.ITEMS[r.m.item].name}!** · ${r.total} credits · ${r.left} left${r.got.new ? '\n-# ✨ new in your collection' : ''}${r.got.sets.map((s) => `\n-# 🧩 set complete: **${s.name}** · +${s.reward} credits`).join('')}` });
      }
      if (action === 'back') {
        const m = (await query("UPDATE market SET state = 'back' WHERE id = $1 AND seller = $2 AND state = 'open' RETURNING *", [Number(interaction.values[0]), uid])).rows[0];
        if (m) await C.give(uid, m.item, m.qty, 'market');
        return interaction.editReply(await mine(uid, m ? `↩️ ${C.ITEMS[m.item].name} is back in your collection.` : 'That one already sold!'));
      }
      return null;
    },
  },

  _test: { buy, browse, mine, expire },
};
