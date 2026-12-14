const {
  SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags,
} = require('discord.js');
const { query } = require('../../db');
const { card } = require('../../lib/ui');
const { file } = require('../../lib/assets');

const itemImg = (id) => `attachment://${id}.png`;
const { stamp } = require('../../lib/time');
const scheduler = require('../../lib/scheduler');
const { colors, emoji } = require('../../config');
const {
  ITEMS, ITEM, FRESH_HOURS, TRAY_MAX, SPLIT, RECIPES, stepsFor, getCafe, closedText, dailySpecial, priceFor,
} = require('../../lib/cafe');
const badges = require('../../lib/badges');
const levels = require('../../lib/cafelevel');
const barista = require('../../lib/barista');

const RUSH = { chance: 0.06, minutes: 15, cooldownHours: 20, wageX: 2 };
const STAMPS = 10; // a full loyalty card = one free drink
const pick = (a) => a[Math.floor(Math.random() * a.length)];
// Now and then a food critic is watching an order; the review depends on the brew
const CRITIC_CHANCE = 0.04;
const CRITIC = {
  perfect: { stars: 5, xp: 100, quotes: ['The {item} was flawless. I will be back, and I will bring friends.', 'Silky, warm and made with love. A hidden gem.', 'I came to judge and stayed for a second {item}.'] },
  good: { stars: 4, xp: 40, quotes: ['A lovely {item} in a lovely room. Nearly perfect.', 'Cozy, friendly, and a very good {item}.'] },
  okay: { stars: 3, xp: 15, quotes: ['The {item} was fine. The atmosphere carried it.', 'A little rushed, but the welcome was warm.'] },
  airi: { stars: 4, xp: 30, quotes: ['The owner made my {item} herself. Charming!', 'Airi herself served me. A very sweet place.'] },
};
const TIPS = [2, 5, 10];

// The item someone orders most here (at least 2 times)
async function usualOf(guildId, userId) {
  const r = await query(
    `SELECT item, count(*)::int AS n FROM orders WHERE guild_id = $1 AND user_id = $2 AND status = 'served'
     GROUP BY item ORDER BY n DESC LIMIT 1`, [guildId, userId]);
  return r.rows[0]?.n >= 2 ? r.rows[0].item : null;
}
async function servedCount(guildId, userId) {
  return (await query("SELECT count(*)::int AS n FROM orders WHERE guild_id = $1 AND user_id = $2 AND status = 'served'", [guildId, userId])).rows[0].n;
}

// Sometimes an order kicks off a surprise rush hour
async function maybeRush(guildId, channel) {
  if (Math.random() > RUSH.chance) return;
  return startRush(guildId, channel, false);
}

// Starts a rush hour (randomly, or as a café party paid from the till). Returns false if one is already on.
async function startRush(guildId, channel, party) {
  const minutes = levels.perks((await getCafe(guildId)).level).rushMinutes;
  const r = await query(
    `UPDATE cafes SET rush_until = now() + make_interval(mins => $2), last_rush = now()
     WHERE guild_id = $1 AND (rush_until IS NULL OR rush_until < now())
       AND ($4 OR last_rush IS NULL OR last_rush < now() - make_interval(hours => $3)) RETURNING rush_until`,
    [guildId, minutes, RUSH.cooldownHours, party]);
  if (!r.rowCount) return false;
  const intro = party ? '🎉 **Café party!** The staff opened the till and the whole café is buzzing.' : '🔥 **Rush hour!** The café is suddenly packed.';
  await channel.send({ content: `${intro} For the next ${minutes} minutes baristas earn **double** on every order! Ends ${stamp(r.rows[0].rush_until)}` }).catch(() => {});
  await scheduler.schedule('rush.end', r.rows[0].rush_until, { guildId, channelId: channel.id });
  await require('../../lib/events').planDrop(guildId, channel.id, r.rows[0].rush_until).catch(() => {}); // a bean drop somewhere in the rush
  return true;
}

const AUTO_MS = 3 * 60_000; // Airi brews it herself if no barista claims it
const AUTO_NO_ROLE_MS = 45_000; // faster when the café has no baristas at all
const BREW_LIMIT_MS = 90_000; // a barista has this long to finish

const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
const QUALITY = {
  perfect: '⭐ Perfect brew', good: '👍 Nicely made', okay: '🙂 A little rushed', airi: '🤖 Made by Airi',
};

// The picture is uploaded once with the ticket; edits keep pointing at that same attachment
function ticket(o, cafe, status, image = itemImg(o.item)) {
  const it = ITEM[o.item];
  const lines = [
    o.for_user
      ? `${it.emoji} **${it.name}** for <@${o.for_user}> · 🎀 a treat from <@${o.user_id}>`
      : `${it.emoji} **${it.name}** for <@${o.user_id}>${o.regular ? ' · 🪑 regular' : ''}`,
    `${emoji.coins} ${o.free ? '🎟️ free with a loyalty card' : `\`${o.price}\` credits`}${o.special ? " · ✨ today's special" : ''}${o.rush ? ' · 🔥 rush hour' : ''}`,
  ];
  if (o.critic) lines.push('🧐 **A food critic is watching this order…** brew it perfectly!');
  if (o.tip) lines.push(`💝 Tipped **${o.tip}** credits`);
  if (o.note) lines.push(`📝 *"${o.note}"*`);
  lines.push('', status);
  return card(o.status === 'served' ? colors.truth : o.status === 'cancelled' ? colors.dark : colors.main)
    .setAuthor({ name: `${cafe.name ?? 'Café'} · order board` })
    .setTitle(`🔔 Order #${o.id}`)
    .setDescription(lines.join('\n'))
    .setImage(image)
    .setTimestamp(new Date(o.created_at));
}

const ticketButtons = (o) => [new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId(`order:claim:${o.id}`).setLabel('Claim & brew').setEmoji('🫖').setStyle(ButtonStyle.Success),
  new ButtonBuilder().setCustomId(`order:cancel:${o.id}`).setLabel('Cancel').setEmoji('✖️').setStyle(ButtonStyle.Secondary),
)];

const tipRow = (o) => new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId(`order:tip:${o.id}`).setLabel(o.tip ? 'Tipped, thank you!' : 'Tip the barista')
    .setEmoji('💝').setStyle(ButtonStyle.Secondary).setDisabled(Boolean(o.tip)),
);

async function editTicket(client, o, status, components = []) {
  const cafe = await getCafe(o.guild_id);
  const ch = await client.channels.fetch(o.channel_id).catch(() => null);
  const msg = await ch?.messages.fetch(o.message_id).catch(() => null);
  await msg?.edit({ embeds: [ticket(o, cafe, status)], components, allowedMentions: { parse: [] } }).catch(() => {});
  return ch;
}

// Hands the finished order to the guest and pays everyone. Runs once per order.
async function serve(client, orderId, quality, baristaId = null) {
  const from = baristaId ? 'brewing' : null;
  const r = await query(
    `UPDATE orders SET status = 'served', quality = $2, served_at = now(), barista_id = COALESCE($3, barista_id)
     WHERE id = $1 AND (status = 'waiting' OR ($4::text IS NOT NULL AND status = $4) OR ($3::text IS NULL AND status = 'brewing'))
     RETURNING *`,
    [orderId, quality, baristaId, from],
  );
  const o = r.rows[0];
  if (!o) return null;
  const it = ITEM[o.item];
  const cafeNow = await getCafe(o.guild_id);
  const expires = new Date(Date.now() + levels.freshMs(cafeNow, it.type));
  const trayRow = (await query(
    'INSERT INTO tray (guild_id, user_id, item, perfect, made_by, expires_at) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
    [o.guild_id, o.for_user ?? o.user_id, o.item, quality === 'perfect', baristaId ?? 'airi', expires],
  )).rows[0];
  const guestId = o.for_user ?? o.user_id;
  // Maybe a pet will pay this tray a visit later 🐾
  require('./mischief').maybePlan(trayRow).catch((e) => console.error('[mischief]', e.message));
  require('../../lib/petshop').maybeShow(client, trayRow.guild_id).catch((e) => console.error('[tricks]', e.message));

  let wage = 0;
  let before = 0;
  let shift = null;
  if (baristaId) {
    const worth = o.free ? it.price : o.price; // free drinks: Airi pays the barista as usual
    before = (await barista.brews(o.guild_id, baristaId)) - 1; // this order already counts as served
    shift = await barista.openShift(o.guild_id, baristaId);
    const rank = barista.rankFor(before);
    wage = Math.round((Math.round(worth * SPLIT.barista) + (quality === 'perfect' ? SPLIT.perfectBonus : 0)) * (o.rush ? RUSH.wageX : 1) * (1 + rank.bonus))
      + (shift ? barista.SHIFT.brewBonus : 0);
    if (shift) await query('UPDATE shifts SET served = served + 1, earned = earned + $2 WHERE id = $1', [shift.id, wage]);
    await query(
      `INSERT INTO wallets (guild_id, user_id, credits, sold) VALUES ($1, $2, $3, 1)
       ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $3, sold = wallets.sold + 1`,
      [o.guild_id, baristaId, wage],
    );
  }
  const toTill = o.free ? 0 : baristaId ? o.price - Math.round(o.price * SPLIT.barista) : o.price;
  await query('UPDATE cafes SET till = till + $2, total_sales = total_sales + $3 WHERE guild_id = $1', [o.guild_id, toTill, o.price]);
  const critic = o.critic ? CRITIC[quality] ?? CRITIC.okay : null;
  const grew = await levels.gain(o.guild_id, (o.free ? it.price : o.price) + (quality === 'perfect' ? levels.XP.perfectBonus : 0) + (critic?.xp ?? 0));
  levels.announce(client, cafeNow, grew.up).catch(() => {});

  const by = baristaId ? `<@${baristaId}>` : 'Airi';
  o.regular = (await servedCount(o.guild_id, o.user_id)) >= 5;
  const ch = await editTicket(client, o, `✅ **Served** by ${by} · ${QUALITY[quality]}\n-# Stays fresh ${stamp(expires)}`,
    baristaId ? [tipRow(o)] : []);

  // Badges
  if (baristaId) {
    await badges.announce(ch, baristaId, await badges.award(o.guild_id, baristaId, 'first_brew'));
    const b = (await query(
      `SELECT count(*)::int AS n, count(*) FILTER (WHERE quality = 'perfect')::int AS p FROM orders
       WHERE guild_id = $1 AND barista_id = $2 AND status = 'served'`, [o.guild_id, baristaId])).rows[0];
    if (b.p >= 10) await badges.announce(ch, baristaId, await badges.award(o.guild_id, baristaId, 'perfect_10'));
    if (b.n >= 100) await badges.announce(ch, baristaId, await badges.award(o.guild_id, baristaId, 'brews_100'));
    if (o.rush) await badges.announce(ch, baristaId, await badges.award(o.guild_id, baristaId, 'rush'));
    const logCh = (await require('../../lib/cafelog').logChannel(client, o.guild_id)) ?? ch;
    const was = barista.rankFor(before);
    const now = barista.rankFor(before + 1);
    if (now !== was) {
      await logCh?.send({ content: `${now.emoji} <@${baristaId}> is now a **${now.name}**! ${now.bonus ? `They earn **+${Math.round(now.bonus * 100)}%** on every brew.` : ''}`, allowedMentions: { parse: [] } }).catch(() => {});
    }
    if (shift && shift.served + 1 >= 10) await badges.announce(ch, baristaId, await badges.award(o.guild_id, baristaId, 'shift'));
  }
  if ((await servedCount(o.guild_id, o.user_id)) >= 10) await badges.announce(ch, o.user_id, await badges.award(o.guild_id, o.user_id, 'regular'));

  // Loyalty card: a stamp for every paid order (to whoever paid)
  if (!o.free) {
    const st = (await query(
      `UPDATE wallets SET stamps = CASE WHEN stamps + 1 >= $3 THEN 0 ELSE stamps + 1 END,
         free_drinks = free_drinks + CASE WHEN stamps + 1 >= $3 THEN 1 ELSE 0 END,
         cards_filled = cards_filled + CASE WHEN stamps + 1 >= $3 THEN 1 ELSE 0 END
       WHERE guild_id = $1 AND user_id = $2 RETURNING stamps, free_drinks`, [o.guild_id, o.user_id, STAMPS])).rows[0];
    if (st && st.stamps === 0) {
      await ((await require('../../lib/cafelog').logChannel(client, o.guild_id)) ?? ch)?.send({ content: `-# 🎟️ <@${o.user_id}> filled their loyalty card! Their next drink is on the house: **/order** with **free: True**`, allowedMentions: { parse: [] } }).catch(() => {});
      await badges.announce(ch, o.user_id, await badges.award(o.guild_id, o.user_id, 'loyal'));
    }
  }

  // The food critic's verdict
  if (critic) {
    await ((await require('../../lib/cafelog').logChannel(client, o.guild_id)) ?? ch)?.send({
      content: `🧐 **The food critic's review** of ${cafeNow.name}: ${'⭐'.repeat(critic.stars)}${'☆'.repeat(5 - critic.stars)}\n> *"${pick(critic.quotes).replace('{item}', it.name)}"*\n-# The café earned **${critic.xp}** extra XP`,
      allowedMentions: { parse: [] },
    }).catch(() => {});
    if (critic.stars === 5 && baristaId) await badges.announce(ch, baristaId, await badges.award(o.guild_id, baristaId, 'critic'));
  }

  // The weekly goal
  require('../../lib/weekly').onServe(o.guild_id, ch).catch((e) => console.error('[weekly]', e.message));

  // 1) A ping in the café channel, as a reply to the ticket
  await ch?.send({
    content: `☕ <@${guestId}>, your **${it.name}** is ready!${o.for_user ? ` 🎀 A treat from <@${o.user_id}>.` : ''} ${QUALITY[quality]}${baristaId ? ` by <@${baristaId}>` : ''}.\n-# Find it in **/tray** · fresh ${stamp(expires)}`,
    reply: o.message_id ? { messageReference: o.message_id, failIfNotExists: false } : undefined,
    allowedMentions: { users: [guestId], repliedUser: false },
  }).catch(() => {});

  // 2) A private note, so they see it even if the café channel is busy
  const cafe = await getCafe(o.guild_id);
  const guest = await client.users.fetch(guestId).catch(() => null);
  await guest?.send({
    embeds: [card(colors.truth)
      .setAuthor({ name: cafe.name ?? 'Café' })
      .setTitle(`${it.emoji} Your ${it.name} is ready!`)
      .setDescription([
        o.for_user ? `🎀 <@${o.user_id}> treated you to this!` : '',
        `${QUALITY[quality]}${baristaId ? ` by <@${baristaId}>` : ''}.`,
        `It stays fresh ${stamp(expires)}. Find it in **/tray**.`,
        ch && o.message_id ? `\n-# https://discord.com/channels/${o.guild_id}/${o.channel_id}/${o.message_id}` : '',
      ].join('\n'))
      .setImage(itemImg(o.item))],
    files: [await require('../../lib/decor').itemPicture(o.guild_id, o.item, guestId)],
  }).catch(() => {}); // DMs closed: the channel ping is enough
  return { o, wage };
}

// The mini-game panel the barista sees (only them)
// g = { item, steps, idx, mistakes, started }
function gameView(orderId, g, note = '') {
  const it = ITEM[g.item];
  const done = g.steps.slice(0, g.idx).map((s) => `${s.emoji} ~~${s.label}~~ ✅`);
  const left = g.steps.slice(g.idx).map((s, i) => (i === 0 ? `${s.emoji} **${s.label}** ← next` : `${s.emoji} ${s.label}`));
  const buttons = shuffle(g.steps.map((s) => s)).map((s) => new ButtonBuilder()
    .setCustomId(`order:step:${orderId}:${s.id}`).setLabel(s.label).setEmoji(s.emoji).setStyle(ButtonStyle.Secondary)
    .setDisabled(g.steps.indexOf(s) < g.idx));
  return {
    content: '',
    embeds: [card(colors.dark).setTitle(`🫖 Brewing ${it.emoji} ${it.name}`)
      .setDescription([
        'Press the steps **in order**. Quick and clean makes a ⭐ perfect brew!',
        '',
        ...done, ...left,
        '',
        `Mistakes: **${g.mistakes}** · finish ${stamp(g.started + BREW_LIMIT_MS)}`,
        note,
      ].join('\n'))],
    components: [new ActionRowBuilder().addComponents(buttons)],
  };
}

// Places an order (used by /order and by the café Activity). opts: { item, note, forUser, useFree }.
// Returns { ok, order, text } or { text } when it couldn't.
async function place(client, guild, uid, opts = {}) {
  const fail = (text) => ({ text });
  const gid = guild.id;
  const cafe = await getCafe(gid);
  if (!cafe.is_open) return { text: closedText };
  let chosen = opts.item;
  if (!chosen) {
    chosen = await usualOf(gid, uid);
    if (!chosen) return fail("☕ You don't have a usual yet! Pick something with the **item** option (after a couple of the same orders, it becomes your usual).");
  }
  // Typed a name instead of picking? Find it by name too
  const mine = [...require('../../lib/housedrinks').listFor(gid), ...(require('../../lib/festival').current()?.items ?? [])];
  const found = ITEMS.find((i) => i.id === chosen) ?? mine.find((i) => i.id === chosen)
    ?? [...ITEMS, ...mine].find((i) => i.name.toLowerCase() === chosen.toLowerCase());
  if (!found) return fail("☕ That's not on this café's menu. Pick something from the list (or see **/menu**).");
  const it = found;
  chosen = it.id;
  const friend = opts.forUser ?? null;
  const forUser = friend && friend.id !== uid ? friend : null;
  if (forUser?.bot) return fail('🤖 Bots don\'t drink coffee (sadly). Pick a friend!');
  const useFree = opts.useFree === true;
  if (useFree && it.type !== 'drink') return fail('🎟️ Loyalty cards are for drinks. Pick a drink to use it!');
  const price = useFree ? 0 : priceFor(it, gid);

  const open = await query("SELECT id FROM orders WHERE guild_id = $1 AND user_id = $2 AND status IN ('waiting', 'brewing')", [gid, uid]);
  if (open.rowCount) return fail('🔔 You already have an order on the board. Let the barista finish that one first!');
  const held = await query('SELECT count(*)::int AS n FROM tray WHERE guild_id = $1 AND user_id = $2 AND expires_at > now()', [gid, forUser?.id ?? uid]);
  const trayMax = levels.perks(cafe.level).trayMax;
  if (held.rows[0].n >= trayMax) {
    return fail(forUser ? `🍽️ ${forUser}'s tray is full right now. Try again later!` : `🍽️ Your tray is full (${trayMax} items). Enjoy or gift something first with **/tray**.`);
  }

  const paid = useFree
    ? await query('UPDATE wallets SET free_drinks = free_drinks - 1 WHERE guild_id = $1 AND user_id = $2 AND free_drinks > 0 RETURNING credits', [gid, uid])
    : await query('UPDATE wallets SET credits = credits - $3 WHERE guild_id = $1 AND user_id = $2 AND credits >= $3 RETURNING credits', [gid, uid, price]);
  if (!paid.rowCount) {
    return fail(useFree
      ? `🎟️ You don't have a free drink yet. Every order adds a stamp to your card; **${STAMPS}** stamps = one free drink (see **/loyalty**).`
      : `${emoji.coins} You need **${price}** credits for a ${it.name}. Try **/daily**, or chat and hang out in voice to earn more!`);
  }
  const refund = () => query(useFree ? 'UPDATE wallets SET free_drinks = free_drinks + 1 WHERE guild_id = $1 AND user_id = $2'
    : 'UPDATE wallets SET credits = credits + $3 WHERE guild_id = $1 AND user_id = $2', useFree ? [gid, uid] : [gid, uid, price]);

  const ch = await guild.channels.fetch(cafe.channel_id).catch(() => null);
  if (!ch) {
    await refund();
    return fail('☕ I can\'t find the café channel. Please tell an admin to check **/start**. (You were not charged.)');
  }
  const rushOn = cafe.rush_until && new Date(cafe.rush_until) > new Date();
  const r = await query(
    `INSERT INTO orders (guild_id, user_id, item, price, note, channel_id, special, rush, for_user, free, critic)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
    [gid, uid, it.id, price, opts.note ?? null, ch.id, !useFree && it.id === dailySpecial(gid), Boolean(rushOn),
      forUser?.id ?? null, useFree, Math.random() < CRITIC_CHANCE || require('../../lib/devflags').critic.delete(`${gid}:${uid}`)],
  );
  const o = r.rows[0];
  o.regular = (await servedCount(gid, uid)) >= 5;
  const wait = cafe.barista_role ? AUTO_MS : AUTO_NO_ROLE_MS;
  const status = cafe.barista_role
    ? `⏳ Waiting for a barista… if nobody's free, Airi takes it ${stamp(Date.now() + wait)}`
    : `⏳ Airi will brew this ${stamp(Date.now() + wait)}`;
  const duty = cafe.barista_role ? await barista.onDuty(gid) : [];
  const msg = await ch.send({
    content: duty.length ? `☕ New order! ${duty.map((u) => `<@${u}>`).join(' ')}` : cafe.barista_role ? `<@&${cafe.barista_role}> new order!` : undefined,
    embeds: [ticket(o, cafe, status)],
    files: [await require('../../lib/decor').itemPicture(gid, o.item, o.for_user ?? uid)],
    components: ticketButtons(o),
    allowedMentions: duty.length ? { users: duty } : { roles: cafe.barista_role ? [cafe.barista_role] : [] },
  });
  await query('UPDATE orders SET message_id = $1 WHERE id = $2', [msg.id, o.id]);
  await scheduler.schedule('order.auto', new Date(Date.now() + wait), { id: o.id });
  await badges.announce(ch, uid, await badges.award(gid, uid, 'first_order'));
  if (!rushOn) maybeRush(gid, ch).catch(() => {});
  if (forUser) {
    await query(
      `INSERT INTO wallets (guild_id, user_id, treats) VALUES ($1, $2, 1)
       ON CONFLICT (guild_id, user_id) DO UPDATE SET treats = wallets.treats + 1`, [gid, uid]);
    await badges.announce(ch, uid, await badges.award(gid, uid, 'treat'));
  }
  // passport stamp and festival progress
  const extra = [];
  const pp = await require('../../lib/passport').stamp(gid, uid, cafe.name ?? guild.name).catch(() => ({}));
  if (pp.fresh) {
    extra.push(`🛂 New passport stamp: **${cafe.name ?? guild.name}** (${pp.count} café${pp.count === 1 ? '' : 's'})${pp.reward ? ` · +${pp.reward.credits} credits!` : ''}`);
    if (pp.reward?.badge) await badges.announce(ch, uid, await badges.award(gid, uid, pp.reward.badge));
  }
  extra.push(...await require('../../lib/festival').counted(client, gid, uid, it.id).catch(() => []));
  return { ok: true, order: o, url: msg.url, credits: paid.rows[0].credits, extra, text: `🔔 Order **#${o.id}** placed: ${it.emoji} **${it.name}**${forUser ? ` for ${forUser}` : ''} (${useFree ? '🎟️ free' : `${price} credits`}${o.special ? ", today's special ✨" : ''}). Watch it here: ${msg.url}${extra.length ? `\n${extra.join('\n')}` : ''}\n-# You have ${paid.rows[0].credits} credits left.` };
}

module.exports = {
  startRush,
  place,
  usualOf,
  data: new SlashCommandBuilder()
    .setName('order')
    .setDescription('Order something from the café; a barista will brew it for you ☕')
    .setDMPermission(false)
    .addStringOption((o) => o.setName('item').setDescription('What would you like? (empty = your usual)').setAutocomplete(true))
    .addStringOption((o) => o.setName('note').setDescription('A note for the barista (optional)').setMaxLength(100))
    .addUserOption((o) => o.setName('for').setDescription('Treat a friend: it goes to their tray (you pay)'))
    .addBooleanOption((o) => o.setName('free').setDescription('Use a free drink from your loyalty card')),

  // The menu plus this café's house drinks, filtered by what's typed
  async autocomplete(interaction) {
    const typed = interaction.options.getFocused().toLowerCase();
    const gid = interaction.guildId;
    const all = [...(require('../../lib/festival').current()?.items ?? []), ...require('../../lib/housedrinks').listFor(gid), ...ITEMS];
    const hits = all.filter((i) => !typed || i.name.toLowerCase().includes(typed)).slice(0, 25);
    await interaction.respond(hits.map((i) => ({
      name: `${i.festival ? `${require('../../lib/festival').FESTIVALS[i.festival].emoji} ` : i.custom ? '🎨 ' : ''}${i.name} · ${priceFor(i, gid)} credits${i.id === dailySpecial(gid) ? ' ✨ special' : ''}`, value: i.id,
    }))).catch(() => {});
  },

  async execute(interaction) {
    const cafe = await getCafe(interaction.guildId);
    if (!cafe.is_open) return interaction.reply({ content: closedText, flags: MessageFlags.Ephemeral });
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const r = await place(interaction.client, interaction.guild, interaction.user.id, {
      item: interaction.options.getString('item'), note: interaction.options.getString('note'),
      forUser: interaction.options.getUser('for'), useFree: interaction.options.getBoolean('free') === true,
    });
    return interaction.editReply(r.text);
  },

  components: {
    order: async (interaction, [action, id, step]) => {
      const orderId = Number(id);
      const o = (await query('SELECT * FROM orders WHERE id = $1', [orderId])).rows[0];
      const say = (content) => (interaction.deferred || interaction.replied
        ? interaction.followUp({ content, flags: MessageFlags.Ephemeral })
        : interaction.reply({ content, flags: MessageFlags.Ephemeral }));
      if (!o) return say('This order is gone.');
      const cafe = await getCafe(o.guild_id);

      if (action === 'tip') {
        if (interaction.user.id !== o.user_id) return say('💝 Only the guest who ordered can tip for this one.');
        if (o.tip || !o.barista_id) return say('💝 This order was already tipped. Thank you!');
        return interaction.reply({
          content: `💝 How much would you like to tip <@${o.barista_id}>?`,
          components: [new ActionRowBuilder().addComponents(TIPS.map((n) => new ButtonBuilder()
            .setCustomId(`order:tipamt:${o.id}:${n}`).setLabel(`${n} credits`).setEmoji('💝').setStyle(ButtonStyle.Success)))],
          flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] },
        });
      }
      if (action === 'tipamt') {
        await interaction.deferUpdate();
        const n = Number(step);
        if (!TIPS.includes(n) || interaction.user.id !== o.user_id) return interaction.editReply({ content: 'Hmm, that didn\'t work.', components: [] });
        const paid = await query('UPDATE wallets SET credits = credits - $3 WHERE guild_id = $1 AND user_id = $2 AND credits >= $3 RETURNING 1', [o.guild_id, o.user_id, n]);
        if (!paid.rowCount) return interaction.editReply({ content: `${emoji.coins} You don't have ${n} credits right now.`, components: [] });
        const ok = await query('UPDATE orders SET tip = $2 WHERE id = $1 AND tip = 0 RETURNING *', [o.id, n]);
        if (!ok.rowCount) {
          await query('UPDATE wallets SET credits = credits + $3 WHERE guild_id = $1 AND user_id = $2', [o.guild_id, o.user_id, n]);
          return interaction.editReply({ content: '💝 Already tipped. Thank you!', components: [] });
        }
        await query(
          `INSERT INTO wallets (guild_id, user_id, credits) VALUES ($1, $2, $3)
           ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $3`, [o.guild_id, o.barista_id, n]);
        const t = ok.rows[0];
        t.regular = (await servedCount(t.guild_id, t.user_id)) >= 5;
        const ch = await editTicket(interaction.client, t, `✅ **Served** by <@${t.barista_id}> · ${QUALITY[t.quality]}`, [tipRow(t)]);
        await require('../../lib/cafelog').log(interaction.client, t.guild_id, { content: `-# 💝 <@${t.user_id}> tipped <@${t.barista_id}> **${n}** credits. So sweet!`, allowedMentions: { users: [t.barista_id] } }).catch(() => {});
        await badges.announce(ch, t.user_id, await badges.award(t.guild_id, t.user_id, 'tipper'));
        return interaction.editReply({ content: `💝 You tipped **${n}** credits. Thank you!`, components: [] });
      }

      if (action === 'cancel') {
        if (interaction.user.id !== o.user_id) return say('✋ Only the guest who ordered can cancel it.');
        const r = await query("UPDATE orders SET status = 'cancelled' WHERE id = $1 AND status = 'waiting' RETURNING *", [orderId]);
        if (!r.rowCount) return say('🫖 Too late, someone is already brewing it!');
        await query('UPDATE wallets SET credits = credits + $3 WHERE guild_id = $1 AND user_id = $2', [o.guild_id, o.user_id, o.price]);
        await interaction.update({ embeds: [ticket(r.rows[0], cafe, `✖️ Cancelled · ${o.price} credits refunded`)], components: [], content: '' });
        return;
      }

      if (action === 'claim') {
        if (!cafe.barista_role) return say('🤖 This café has no barista role, so Airi brews every order herself.');
        if (!interaction.member.roles.cache.has(cafe.barista_role)) return say(`🫖 Only <@&${cafe.barista_role}> can brew orders.`);
        if (interaction.user.id === o.user_id) return say("😄 You can't brew your own order. Let a fellow barista do it!");
        const r = await query(
          "UPDATE orders SET status = 'brewing', barista_id = $2, claimed_at = now() WHERE id = $1 AND status = 'waiting' RETURNING *",
          [orderId, interaction.user.id],
        );
        if (!r.rowCount) {
          const now = (await query('SELECT status, barista_id FROM orders WHERE id = $1', [orderId])).rows[0];
          console.warn(`[order] claim #${orderId} by ${interaction.user.id} refused: status=${now?.status} barista=${now?.barista_id} (copy ${process.env.RENDER_INSTANCE_ID ?? 'local'})`);
          return say('🫖 Someone else is already on it!');
        }
        const g = { item: o.item, steps: stepsFor(ITEM[o.item]), idx: 0, mistakes: 0, started: Date.now() };
        await scheduler.schedule('order.abandon', new Date(Date.now() + BREW_LIMIT_MS + 5000), { id: orderId });
        await interaction.update({
          embeds: [ticket(r.rows[0], cafe, `🫖 <@${interaction.user.id}> (${(({ emoji: e, name }) => `${e} ${name}`)(barista.rankFor(await barista.brews(o.guild_id, interaction.user.id)))}) is brewing it now…`)],
          components: [], allowedMentions: { parse: [] },
        });
        return interaction.followUp({ ...gameView(orderId, g), flags: MessageFlags.Ephemeral });
      }

      if (action === 'step') {
        const g = {
          item: o.item, steps: stepsFor(ITEM[o.item]), idx: o.brew_step, mistakes: o.brew_mistakes,
          started: new Date(o.claimed_at ?? Date.now()).getTime(),
        };
        if (o.status !== 'brewing' || o.barista_id !== interaction.user.id) {
          return interaction.update({ content: '⌛ This order was already served.', embeds: [], components: [] });
        }
        if (Date.now() - g.started > BREW_LIMIT_MS) {
          return interaction.update({ content: '⌛ Too slow! Airi stepped in and finished it.', embeds: [], components: [] });
        }
        if (g.steps[g.idx]?.id !== step) {
          g.mistakes += 1;
          await query('UPDATE orders SET brew_mistakes = $2 WHERE id = $1', [orderId, g.mistakes]);
          return interaction.update(gameView(orderId, g, `\n❌ Oops, not that one! Next is **${g.steps[g.idx].label}**.`));
        }
        g.idx += 1;
        // Only move forward if nobody else moved it in the meantime (double clicks)
        const moved = await query(
          "UPDATE orders SET brew_step = $2 WHERE id = $1 AND brew_step = $3 AND status = 'brewing' RETURNING 1",
          [orderId, g.idx, g.idx - 1],
        );
        if (!moved.rowCount) return interaction.deferUpdate();
        if (g.idx < g.steps.length) return interaction.update(gameView(orderId, g));

        const secs = (Date.now() - g.started) / 1000;
        const quality = g.mistakes === 0 && secs <= 20 ? 'perfect' : g.mistakes <= 1 ? 'good' : 'okay';
        await interaction.deferUpdate();
        const res = await serve(interaction.client, orderId, quality, interaction.user.id);
        return interaction.editReply({
          content: '',
          components: [],
          embeds: [card(colors.truth).setTitle(`${QUALITY[quality]}!`).setDescription(res
            ? `Served in **${secs.toFixed(1)}s** with **${g.mistakes}** mistake${g.mistakes === 1 ? '' : 's'}.\n${emoji.coins} You earned **${res.wage}** credits${quality === 'perfect' ? ' (with the perfect bonus!)' : ''}.`
            : 'Airi already served this one.')],
        });
      }
    },
  },

  async setup() {
    scheduler.on('rush.end', async (client, { guildId, channelId }) => {
      const n = (await query(
        "SELECT count(*)::int AS n FROM orders WHERE guild_id = $1 AND rush AND status = 'served' AND served_at > now() - interval '30 minutes'",
        [guildId])).rows[0].n;
      void channelId;
      await require('../../lib/cafelog').log(client, guildId, { content: `-# 🔥 Rush hour is over! **${n}** order${n === 1 ? '' : 's'} served. Great teamwork, baristas ☕` }).catch(() => {});
    });

    // Every Monday: barista of the week in each café
    const nextMonday = () => {
      const d = new Date(); d.setUTCHours(10, 0, 0, 0);
      d.setUTCDate(d.getUTCDate() + ((8 - d.getUTCDay()) % 7 || 7));
      return d;
    };
    scheduler.on('barista.week', async (client) => {
      try {
        const r = await query(
          `SELECT DISTINCT ON (o.guild_id) o.guild_id, o.barista_id, count(*)::int AS n, c.channel_id
           FROM orders o JOIN cafes c ON c.guild_id = o.guild_id AND c.is_open
           WHERE o.status = 'served' AND o.barista_id IS NOT NULL AND o.served_at > now() - interval '7 days'
           GROUP BY o.guild_id, o.barista_id, c.channel_id ORDER BY o.guild_id, n DESC`);
        for (const row of r.rows) {
          await badges.award(row.guild_id, row.barista_id, 'barista_week');
          await require('../../lib/cafelog').log(client, row.guild_id, { content: `👑 **Barista of the week:** <@${row.barista_id}> with **${row.n}** orders brewed! Thank you for keeping the café running ☕` }).catch(() => {});
        }
      } finally {
        await scheduler.schedule('barista.week', nextMonday());
      }
    });
    const has = await query("SELECT 1 FROM jobs WHERE kind = 'barista.week' AND NOT done LIMIT 1").catch(() => null);
    if (has && !has.rowCount) await scheduler.schedule('barista.week', nextMonday());

    // Nobody claimed it in time: Airi brews it
    scheduler.on('order.auto', async (client, { id }) => {
      const o = (await query('SELECT status FROM orders WHERE id = $1', [id])).rows[0];
      if (o?.status === 'waiting') await serve(client, id, 'airi');
    });
    // A barista claimed it but never finished: Airi finishes it
    scheduler.on('order.abandon', async (client, { id }) => {
      const o = (await query('SELECT status FROM orders WHERE id = $1', [id])).rows[0];
      if (o?.status === 'brewing') {
        await query("UPDATE orders SET barista_id = NULL WHERE id = $1 AND status = 'brewing'", [id]);
        await serve(client, id, 'airi');
      }
    });
  },
};
