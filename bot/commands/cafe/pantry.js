// /pantry (v1.1): what's in stock and when it expires, buy from the supplier, bake sweets, throw things away.
// Baristas (the barista role) and staff (Manage Server) can change things; everyone can look.
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, MessageFlags, PermissionFlagsBits: P } = require('discord.js');
const { query } = require('../../db');
const { ITEMS, ITEM, getCafe, closedText } = require('../../lib/cafe');
const pantry = require('../../lib/pantry');
const scheduler = require('../../lib/scheduler');
const { ING } = pantry;

const DRINK_ING = ['beans', 'milk', 'oatmilk', 'coconut', 'cream', 'caramel', 'vanilla', 'hazelnut', 'floral', 'berries', 'fruit', 'whitechoc', 'cocoa', 'chai', 'matcha', 'tea', 'spice', 'mint', 'ice'];
const BAKE_ING = ['flour', 'butter', 'eggs', 'sugar', 'blueberries', 'apples', 'creamcheese', 'almonds', 'lemons', 'chocchips'];
const SWEETS = ITEMS.filter((i) => i.type === 'sweet');

// Baking: a short step game like brewing. Clean and quick = a bonus sweet, a messy one burns a couple.
const BAKE_STEPS = [
  { id: 'mix', label: 'Mix the dough', emoji: '🥣' }, { id: 'shape', label: 'Shape it', emoji: '✋' },
  { id: 'oven', label: 'Into the oven', emoji: '🔥' }, { id: 'check', label: 'Check the colour', emoji: '👀' }, { id: 'cool', label: 'Cool on the rack', emoji: '🧊' },
];
const baking = new Map(); // `${guild}:${user}` -> { item, idx, mistakes, started }
const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
function bakeView(g, note = '') {
  const it = ITEM[g.item];
  const done = BAKE_STEPS.slice(0, g.idx).map((x) => `~~${x.label}~~`);
  const next = BAKE_STEPS[g.idx];
  return {
    content: [
      `🔥 **Baking ${it.emoji} ${it.name}** · a batch of ${require('../../lib/town').EFFECTS.batch(g.gid) ?? pantry.BATCH}`,
      '-# press the steps in order · clean and within 20s bakes one extra · three mistakes burn a couple',
      `${done.length ? `${done.join(' → ')} → ` : ''}**${next.emoji} ${next.label}**${g.mistakes ? ` · ❌ ${g.mistakes}` : ''}`,
      note,
    ].filter(Boolean).join('\n'),
    components: [new ActionRowBuilder().addComponents(shuffle(BAKE_STEPS).map((x) => new ButtonBuilder().setCustomId(`pantry:bstep:${x.id}`)
      .setLabel(x.label).setEmoji(x.emoji).setStyle(ButtonStyle.Secondary).setDisabled(BAKE_STEPS.indexOf(x) < g.idx)))],
  };
}

const isStaff = (member, cafe) => Boolean(member?.permissions?.has(P.ManageGuild) || (cafe.barista_role && member?.roles?.cache?.has(cafe.barista_role)));
const left = (d) => {
  const h = (new Date(d) - Date.now()) / 3600e3;
  return h < 24 ? `${Math.max(1, Math.round(h))}h` : `${Math.round(h / 24)}d`;
};
const dot = (n, soon) => (n <= 0 ? '🔴' : n <= pantry.LOW || soon < 24 ? '🟡' : '🟢');

async function view(guild, cafe, member, note = '') {
  const gid = guild.id;
  await pantry.ensure(gid);
  const [b, lots, counter] = await Promise.all([
    pantry.budget(gid), pantry.lots(gid),
    query('SELECT item, sum(qty)::int AS n, min(expires_at) AS soonest FROM counter WHERE guild_id = $1 AND qty > 0 AND expires_at > now() GROUP BY item', [gid]).then((r) => r.rows),
  ]);
  const per = {};
  for (const l of lots) { per[l.ing] ??= { n: 0, soonest: l.expires_at }; per[l.ing].n += l.qty; }
  const shelf = (keys) => {
    const parts = keys.map((k) => {
      const p = per[k]; const h = p ? (new Date(p.soonest) - Date.now()) / 3600e3 : 0;
      return `${dot(p?.n ?? 0, h)} ${ING[k].emoji} ${ING[k].name} **${p?.n ?? 0}**${p ? ` · ${left(p.soonest)}` : ''}`;
    });
    const out = [];
    for (let i = 0; i < parts.length; i += 3) out.push(`-# ${parts.slice(i, i + 3).join('   ')}`);
    return out;
  };
  const sweets = counter.length
    ? counter.map((c) => `${ITEM[c.item]?.emoji ?? '🍰'} ${ITEM[c.item]?.name ?? c.item} **${c.n}** · ${left(c.soonest)}`).join('   ')
    : 'nothing baked yet';
  const staff = isStaff(member, cafe);
  const festive = Object.keys(ING).filter((k) => ING[k].festival && (pantry.onSale(k) || per[k]));
  const lines = [
    note,
    `🧺 **The pantry** · ${cafe.name ?? guild.name}`,
    `-# 💰 ${b.left}/${b.total} budget left today · till ${b.till}${b.locked ? ' 🔒' : ''} · ${b.mode === 'auto' ? '🤖 Airi restocks every morning' : '🧑‍🍳 the baristas manage it'}`,
    '**☕ Drinks shelf**', ...shelf(DRINK_ING),
    ...(festive.length ? ['**🎄 Festival shelf**', ...shelf(festive)] : []),
    '**🧁 Baking shelf**', ...shelf(BAKE_ING),
    `**🍰 On the counter**`, `-# ${sweets}`,
    `-# 🟢 plenty · 🟡 low or expiring within a day · 🔴 out · times show when the oldest batch expires${staff ? '' : ' · only baristas can buy and bake'}`,
  ].filter(Boolean);
  const rows = [];
  if (staff) {
    const buyMenu = (id, keys, ph) => new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(id).setPlaceholder(ph)
      .addOptions(keys.map((k) => ({ label: `${ING[k].name} · ${ING[k].small[1]} or ${ING[k].large[1]} credits`, value: k, emoji: ING[k].emoji, description: `${ING[k].small[0]} or ${ING[k].large[0]} portions · keeps ${ING[k].days} days` }))));
    rows.push(buyMenu('pantry:pick', [...DRINK_ING, ...festive.filter(pantry.onSale)], '🛒 Buy for drinks…'));
    rows.push(buyMenu('pantry:pick2', BAKE_ING, '🛒 Buy for baking…'));
    const have = Object.fromEntries(counter.map((c) => [c.item, c.n]));
    rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('pantry:bake').setPlaceholder('🔥 Bake a batch of 6…')
      .addOptions(SWEETS.map((s) => ({ label: `${s.name}${have[s.id] ? ` · ${have[s.id]} on the counter` : ''}`, value: s.id, emoji: s.emoji, description: pantry.ingLine(pantry.recipeOf(s).batch).join(', ').slice(0, 100) })))));
    const btns = [new ButtonBuilder().setCustomId('pantry:batches:0').setLabel('Every batch').setEmoji('📦').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('pantry:tosslist').setLabel('Throw away…').setEmoji('🗑️').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('pantry:refresh').setLabel('Refresh').setEmoji('🔄').setStyle(ButtonStyle.Secondary)];
    if (member.permissions.has(P.ManageGuild)) {
      btns.push(new ButtonBuilder().setCustomId('pantry:mode').setLabel(b.mode === 'auto' ? 'Let baristas manage' : 'Let Airi restock').setEmoji(b.mode === 'auto' ? '🧑‍🍳' : '🤖').setStyle(ButtonStyle.Primary));
      btns.push(new ButtonBuilder().setCustomId('pantry:lock').setLabel(b.locked ? 'Unlock the till' : 'Lock the till').setEmoji(b.locked ? '🔓' : '🔒').setStyle(ButtonStyle.Secondary));
    }
    rows.push(new ActionRowBuilder().addComponents(btns));
  }
  if (!staff) rows.push(new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('pantry:batches:0').setLabel('Every batch').setEmoji('📦').setStyle(ButtonStyle.Secondary)));
  return { content: lines.join('\n').slice(0, 1990), components: rows, allowedMentions: { parse: [] } };
}

// Every batch on its own line (nothing stacks), oldest first per ingredient, 20 per page
async function batchesView(gid, page = 0) {
  const lots = await pantry.lots(gid);
  const per = 20; const pages = Math.max(1, Math.ceil(lots.length / per));
  const p = Math.max(0, Math.min(pages - 1, page));
  const who = (src) => (src === 'airi' ? 'Airi' : src === 'merchant' ? 'the merchant' : src === 'pet' ? 'a pet' : src === 'gift' ? 'a free crate' : src === 'returned' ? 'returned' : src ? `<@${src}>` : '');
  const lines = [
    `📦 **Every batch in the pantry** · ${lots.length} batch${lots.length === 1 ? '' : 'es'}`,
    '-# every purchase is its own batch with its own date · the oldest one is used first',
    ...lots.slice(p * per, p * per + per).map((l) => `-# ${ING[l.ing]?.emoji ?? '•'} ${ING[l.ing]?.name ?? l.ing} · ${l.qty} left · expires in ${left(l.expires_at)}${who(l.source) ? ` · from ${who(l.source)}` : ''}`),
  ];
  return {
    content: lines.join('\n').slice(0, 1990), allowedMentions: { parse: [] },
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`pantry:batches:${p - 1}`).setEmoji('◀️').setStyle(ButtonStyle.Secondary).setDisabled(p === 0),
      new ButtonBuilder().setCustomId('pantry:noop').setLabel(`${p + 1} / ${pages}`).setStyle(ButtonStyle.Secondary).setDisabled(true),
      new ButtonBuilder().setCustomId(`pantry:batches:${p + 1}`).setEmoji('▶️').setStyle(ButtonStyle.Secondary).setDisabled(p >= pages - 1))],
  };
}

module.exports = {
  isStaff,
  data: new SlashCommandBuilder()
    .setName('pantry')
    .setDescription('The café pantry: stock, expiry dates, buying ingredients and baking sweets 🧺')
    .setDMPermission(false),

  async execute(interaction) {
    const cafe = await getCafe(interaction.guildId);
    if (!cafe.is_open) return interaction.reply({ content: closedText, flags: MessageFlags.Ephemeral });
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    return interaction.editReply(await view(interaction.guild, cafe, interaction.member));
  },

  components: {
    pantry: async (interaction, [action, a, b]) => {
      const gid = interaction.guildId;
      const cafe = await getCafe(gid);
      if (action === 'batches') { // anyone can look
        const v = await batchesView(gid, Number(a) || 0);
        return interaction.message?.content?.startsWith('📦') ? interaction.update(v) : interaction.reply({ ...v, flags: MessageFlags.Ephemeral });
      }
      if (!isStaff(interaction.member, cafe)) return interaction.reply({ content: '🧺 Only baristas and staff can do that.', flags: MessageFlags.Ephemeral });
      const fromNews = interaction.message?.flags?.has?.('Ephemeral') === false; // buttons in the barista news
      const back = async (note) => (fromNews
        ? interaction.reply({ content: note, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } })
        : interaction.update(await view(interaction.guild, cafe, interaction.member, note)));

      if (action === 'pick' || action === 'pick2') {
        const k = interaction.values[0];
        const g = ING[k];
        return interaction.reply({
          content: `${g.emoji} **${g.name}** · keeps ${g.days} days\n-# small pack: ${g.small[0]} portions for ${g.small[1]} · large pack: ${g.large[0]} for ${g.large[1]} (cheaper, but more might go off)`,
          components: [new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId(`pantry:buy:${k}:small`).setLabel(`Small · ${g.small[1]}`).setStyle(ButtonStyle.Success),
            new ButtonBuilder().setCustomId(`pantry:buy:${k}:large`).setLabel(`Large · ${g.large[1]}`).setStyle(ButtonStyle.Primary))],
          flags: MessageFlags.Ephemeral,
        });
      }
      if (action === 'buy') {
        if (!ING[a]) return back('That ingredient isn\'t sold here.');
        const r = await pantry.buy(gid, a, b === 'large' ? 'large' : 'small', interaction.user.id);
        const msg = r.ok ? `🛒 Bought ${r.text}` : `🛒 ${r.text}`;
        if (action === 'buy' && !fromNews && interaction.message?.content?.startsWith(ING[a].emoji)) return interaction.update({ content: msg, components: [] });
        return back(msg);
      }
      if (action === 'bake') { // check the ingredients, then the baking game
        const it = ITEM[interaction.values[0]];
        const missing = await pantry.canBake(gid, it);
        if (missing.length) return back(`🔥 Can't bake ${it.name}: missing ${missing.map((k) => `${ING[k]?.emoji ?? ''} ${ING[k]?.name.toLowerCase() ?? k}`).join(', ')}.`);
        const g = { item: it.id, gid, idx: 0, mistakes: 0, started: Date.now() };
        baking.set(`${gid}:${interaction.user.id}`, g);
        return interaction.reply({ ...bakeView(g), flags: MessageFlags.Ephemeral });
      }
      if (action === 'bstep') {
        const g = baking.get(`${gid}:${interaction.user.id}`);
        if (!g) return interaction.update({ content: '🔥 This batch is gone. Bake again from **/pantry**.', components: [] });
        if (BAKE_STEPS[g.idx].id !== a) { g.mistakes += 1; return interaction.update(bakeView(g, `-# ❌ not that one! next is ${BAKE_STEPS[g.idx].label}`)); }
        g.idx += 1;
        if (g.idx < BAKE_STEPS.length) return interaction.update(bakeView(g));
        baking.delete(`${gid}:${interaction.user.id}`);
        const secs = (Date.now() - g.started) / 1000;
        const B = require('../../lib/town').EFFECTS.batch(gid) ?? pantry.BATCH; // v1.2: the town's bakery
        const qty = g.mistakes === 0 && secs <= 20 ? B + 1 : g.mistakes >= 3 ? B - 2 : B;
        const it = ITEM[g.item];
        const r = await pantry.bake(gid, it, interaction.user.id, qty);
        if (r.ok) require('../../lib/goals').bump(gid, interaction.user.id, 'bake').catch(() => {});
        const how = qty > B ? '⭐ perfect bake, one extra!' : qty < B ? '😬 a couple got a little burnt' : '👍 nicely baked';
        return interaction.update({ content: r.ok ? `🔥 ${r.text}\n-# ${how} · ${secs.toFixed(1)}s · ${g.mistakes} mistake${g.mistakes === 1 ? '' : 's'}` : `🔥 Can't bake ${it.name}: ${r.text}`, components: [] });
      }
      if (action === 'tosslist') {
        const lots = (await pantry.lots(gid)).sort((x, y) => new Date(x.expires_at) - new Date(y.expires_at)).slice(0, 25);
        if (!lots.length) return back('🗑️ Nothing to throw away.');
        return interaction.reply({
          content: '🗑️ **Throw away a batch**\n-# the ones expiring first are at the top',
          components: [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('pantry:toss').setPlaceholder('Pick a batch…')
            .addOptions(lots.map((l) => ({ label: `${ING[l.ing].name} ×${l.qty} · expires in ${left(l.expires_at)}`, value: String(l.id), emoji: ING[l.ing].emoji }))))],
          flags: MessageFlags.Ephemeral,
        });
      }
      if (action === 'toss') {
        const l = await pantry.toss(gid, Number(interaction.values[0]));
        return interaction.update({ content: l ? `🗑️ Threw away ${ING[l.ing].emoji} ${ING[l.ing].name} ×${l.qty}.` : 'That batch is already gone.', components: [] });
      }
      if (action === 'mode' || action === 'lock') {
        if (!interaction.member.permissions.has(P.ManageGuild)) return back('Only staff with **Manage Server** can change that.');
        if (action === 'mode') await query("UPDATE cafes SET pantry_mode = CASE WHEN pantry_mode = 'auto' THEN 'managed' ELSE 'auto' END WHERE guild_id = $1", [gid]);
        else await query('UPDATE cafes SET till_locked = NOT till_locked WHERE guild_id = $1', [gid]);
        const now = await pantry.budget(gid);
        return back(action === 'mode'
          ? (now.mode === 'managed' ? '🧑‍🍳 The baristas manage the pantry now. Sold-out items and the morning report go to the barista news.' : '🤖 Airi restocks the basics every morning again.')
          : (now.locked ? '🔒 The till is locked: only the daily budget can buy ingredients.' : '🔓 The till can pay for ingredients again.'));
      }
      return back('');
    },
  },

  async setup(client) {
    client.once('ready', () => { pantry.loadSpecials().catch(() => {}); require('../../lib/lab').loadAll().catch(() => {}); });
    const next = () => { const d = new Date(); d.setUTCHours(d.getUTCHours() < 6 ? 6 : 30, 0, 0, 0); return d; }; // 06:00 UTC
    scheduler.on('pantry.morning', async (c) => {
      try { await pantry.morning(c); } finally { await scheduler.schedule('pantry.morning', next()); }
    });
    const has = await query("SELECT 1 FROM jobs WHERE kind = 'pantry.morning' AND NOT done LIMIT 1").catch(() => null);
    if (has && !has.rowCount) await scheduler.schedule('pantry.morning', next());
  },
};
