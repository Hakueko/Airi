const {
  SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags,
} = require('discord.js');
const { WORLD } = require('../../lib/world'); // v1.3: players, pets, badges… are global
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
const LIMITS = { sameGuestPerDay: 10, tipsPerPair: 3, brewsPerDay: 30 }; // v1.3 fair play
const REGULAR_GLOBAL_MS = 120_000; // v1.3 #27
const GLOBAL_AUTO_MS = 90_000; // on the global board with licensed baristas on shift: a bit longer for them to claim it
const BREW_LIMIT_MS = 90_000; // a barista has this long to finish

const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
const QUALITY = {
  perfect: '⭐ Perfect brew', good: '👍 Nicely made', okay: '🙂 A little rushed', airi: '🤖 Made by Airi',
};

// The ticket: two or three plain lines above the picture (v1.1 style). The picture is uploaded once; edits keep it.
const PATTERNS = { heart: '🤍', leaf: '🌿', swan: '🦢', tulip: '🌷', bear: '🐻' };
// v1.2: patterns unlocked on the Café Road
const EXTRA_PATTERNS = { star: '🌟', rosetta: '🌹', cat: '🐱', wave: '🌊', maple: '🍁', snowflake: '❄️', moon: '🌙', train: '🚂', crown: '👑', cloud: '☁️' };
// v1.3: ten more patterns: a barista who owns that latte art card (from /collection) can pour it in any café
const WORLD_PATTERNS = { bunny: '🐰', sun: '☀️', flower: '🌼', paw: '🐾', note: '🎵', butterfly: '🦋', fish: '🐟', owl: '🦉', ghost: '👻', tree: '🌲' };
const ALL_PATTERNS = { ...PATTERNS, ...EXTRA_PATTERNS, ...WORLD_PATTERNS };
const patternsFor = (gid, uid = null) => {
  const road = require('../../lib/road');
  const mine = uid ? require('../../lib/collect').artsOf(uid) : null;
  const card = (k) => Boolean(mine?.has(`art_${k}`));
  const base = !gid || !require('../../lib/release').isOnSync(gid) ? PATTERNS
    : { ...PATTERNS, ...Object.fromEntries(Object.entries(EXTRA_PATTERNS).filter(([k]) => road.unlocked(gid, `pattern:${k}`) || card(k))) };
  const tierPat = uid ? tierPatterns.get(uid) ?? [] : []; // #10: Senior Baristas and up pour a few more everywhere
  return { ...base, ...Object.fromEntries(Object.entries(WORLD_PATTERNS).filter(([k]) => card(k))), ...Object.fromEntries(tierPat.filter((k) => ALL_PATTERNS[k]).map((k) => [k, ALL_PATTERNS[k]])) };
};
const tierPatterns = new Map(); // uid -> patterns from their licence tier (kept fresh when they claim)
async function warmTier(uid) { const L = require('../../lib/licence'); tierPatterns.set(uid, L.perksOf(await L.tierOf(uid).catch(() => null)).patterns ?? []); }
function ticket(o, cafe, status) {
  const it = ITEM[o.item];
  const npc = o.npc ? require('../../lib/npcs').NPC[o.npc] : null;
  const mark = { served: '✅', cancelled: '✖️', brewing: '🫖' }[o.status] ?? '🔔';
  const who = npc ? `**${npc.name}** ${npc.emoji}` : `<@${o.for_user ?? o.user_id}>`;
  const details = [
    o.ping, npc ? `a regular · ${npc.title}` : o.regular ? 'regular' : '',
    o.free ? '🎟️ free with a loyalty card' : `${o.price} credits`, o.special ? "✨ today's special" : '', o.rush ? '🔥 rush hour' : '',
    o.critic ? '🧐 a food critic is watching' : '', o.art ? `${ALL_PATTERNS[o.art] ?? '🎨'} ${o.art} latte art` : '',
    o.tip ? `💝 tipped ${o.tip}` : '', o.note ? `📝 "${o.note}"` : '',
  ].filter(Boolean);
  return [
    `${mark} **Order #${o.id}** · ${it.emoji} **${it.name}** for ${who}${o.for_user ? ` · 🎀 a treat from <@${o.user_id}>` : ''}`,
    `-# ${details.join(' · ')}`,
    status ? `-# ${status}` : '',
  ].filter(Boolean).join('\n');
}

const ticketButtons = (o) => [new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId(`order:claim:${o.id}`).setLabel('Claim & brew').setEmoji('🫖').setStyle(ButtonStyle.Success),
  new ButtonBuilder().setCustomId(`order:cancel:${o.id}`).setLabel('Cancel').setEmoji('✖️').setStyle(ButtonStyle.Secondary),
)];

// Under a served ticket: tip the barista (if a person brewed it) and rate the drink
const tipRow = (o) => {
  const row = new ActionRowBuilder();
  if (o.barista_id && !o.npc && o.barista_id !== o.user_id) row.addComponents(new ButtonBuilder().setCustomId(`order:tip:${o.id}`).setLabel(o.tip ? 'Tipped, thank you!' : 'Tip the barista')
    .setEmoji('💝').setStyle(ButtonStyle.Secondary).setDisabled(Boolean(o.tip)));
  if (!o.npc) row.addComponents(new ButtonBuilder().setCustomId(`order:rate:${o.id}`).setLabel('Rate it').setEmoji('⭐').setStyle(ButtonStyle.Secondary));
  return row;
};

async function editTicket(client, o, status, components = []) {
  const cafe = await getCafe(o.guild_id);
  const ch = await client.channels.fetch(o.channel_id).catch(() => null);
  const msg = await ch?.messages.fetch(o.message_id).catch(() => null);
  await msg?.edit({ content: ticket(o, cafe, status), embeds: [], components: components.filter((r) => r.components.length), allowedMentions: { parse: [] } }).catch(() => {});
  return ch;
}

// A licensed barista just became a Senior Barista: tell them, and the HQ where they trained
async function announcePromotion(client, uid, tier) {
  const L = require('../../lib/licence');
  const l = await L.get(uid);
  const text = `⭐ **<@${uid}> is now a ${L.TIERS[tier].name}!**\n-# ${l.brews} brews from the global board · ${Math.round(l.shift_min / 60)} hours on shift · no strikes`;
  const h = await require('../../lib/hq').get(l.hq_guild);
  const ch = h?.channels?.events ? await client.channels.fetch(h.channels.events).catch(() => null) : null;
  await ch?.send({ content: text, allowedMentions: { users: [uid] } }).catch(() => {});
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
  if (o.global_at) {
    require('../../lib/board').update(client, o.id, o.barista_id && o.barista_id !== o.user_id
      ? `✅ served by <@${o.barista_id}> · ${QUALITY[quality]}` : `✅ ${QUALITY[quality]}`, { done: true }).catch(() => {});
    if (baristaId && !String(baristaId).startsWith('npc:') && baristaId !== o.user_id) {
      require('../../lib/licence').brewed(client, baristaId).then((up) => up && announcePromotion(client, baristaId, up)).catch(() => {});
    }
  }
  const ach = require('../../lib/achieve');
  if (baristaId && baristaId !== o.user_id && !String(baristaId).startsWith('npc:')) {
    ach.bump(baristaId, 'brews', 1).catch(() => {});
    if (quality === 'perfect') ach.bump(baristaId, 'perfect', 1).catch(() => {});
    if (o.global_at) ach.bump(baristaId, 'global', 1).catch(() => {});
    require('../../lib/collect').maybeDrop(baristaId, quality === 'perfect' ? 0.05 : 0.03).catch(() => {});
  }
  if (!o.npc) ach.bump(o.user_id, 'orders', 1).catch(() => {});
  if (!o.npc && quality === 'airi') {
    require('../../lib/bond').add(o.user_id, 1).then(async (b) => {
      if (b?.level >= 5 && o.price) await query('UPDATE wallets SET credits = credits + 2 WHERE guild_id = $1 AND user_id = $2', [WORLD, o.user_id]);
    }).catch(() => {});
  }
  const it = ITEM[o.item];
  const cafeNow = await getCafe(o.guild_id);
  const expires = new Date(Date.now() + levels.freshMs(cafeNow, it.type));
  if (o.npc) return serveRegular(client, o, quality, baristaId, cafeNow);
  // A barista brewing their own order: allowed, but it pays nothing and doesn't count for ranks, goals or badges
  const selfBrew = Boolean(baristaId && baristaId === o.user_id);
  require('../../lib/goals').bump(o.guild_id, o.user_id, 'order').catch(() => {});
  if (baristaId && !selfBrew) require('../../lib/goals').bump(o.guild_id, baristaId, quality === 'perfect' ? 'perfect' : 'brew').catch(() => {});
  if (baristaId && !selfBrew && o.art) require('../../lib/road').track(o.guild_id, baristaId, 'art', 1).catch(() => {});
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
  if (baristaId && !selfBrew) {
    const worth = o.free ? it.price : o.price; // free drinks: Airi pays the barista as usual
    before = (await barista.brews(o.guild_id, baristaId)) - 1; // this order already counts as served
    shift = await barista.openShift(o.guild_id, baristaId);
    const candle = (await require('../../lib/living').surpriseNow(o.guild_id)) === 'powercut' ? 5 : 0; // brewing by candlelight
    const rank = barista.rankFor(before);
    wage = Math.round((Math.round(worth * SPLIT.barista) + (quality === 'perfect' ? SPLIT.perfectBonus : 0)) * (o.rush ? RUSH.wageX : 1) * (1 + rank.bonus))
      + (shift ? barista.SHIFT.brewBonus : 0) + candle;
    // v1.3 fair play: brewing for the same guest more than 10 times a day pays half (no farming with friends or alts)
    const same = (await query(`SELECT count(*)::int AS n FROM orders WHERE barista_id = $1 AND COALESCE(for_user, user_id) = $2
      AND status = 'served' AND served_at > now() - interval '1 day'`, [baristaId, o.for_user ?? o.user_id])).rows[0].n;
    if (same > LIMITS.sameGuestPerDay) wage = Math.max(1, Math.floor(wage / 2));
    // and after 30 brews in a day, the rest of the day pays half (keeps the economy fair for everyone)
    const today = (await query(`SELECT count(*)::int AS n FROM orders WHERE barista_id = $1 AND status = 'served' AND served_at > now() - interval '1 day'`, [baristaId])).rows[0].n;
    if (today > LIMITS.brewsPerDay) wage = Math.max(1, Math.floor(wage / 2));
    // v1.3 (#24): the global board pays a rush bonus when it's crowded, and a little extra in the quiet night hours
    if (o.global_at) {
      const waiting = (await query("SELECT count(*)::int AS n FROM orders WHERE global_at IS NOT NULL AND status = 'waiting'")).rows[0].n;
      const h = new Date().getUTCHours();
      if (waiting >= 5) { wage += 3; o.bonus = '🔥 board rush +3'; } else if (h >= 2 && h < 8) { wage += 2; o.bonus = '🌙 quiet hours +2'; }
    }
    // v1.3 (#90): small groups that keep serving each other (most of a barista's week for the same 1–2 guests) earn half
    if (today >= 15) {
      const ring = (await query(`SELECT count(*) FILTER (WHERE COALESCE(for_user, user_id) IN (SELECT COALESCE(for_user, user_id) FROM orders WHERE barista_id = $1 AND status = 'served'
          AND served_at > now() - interval '7 days' AND npc IS NULL GROUP BY 1 ORDER BY count(*) DESC LIMIT 2))::float / GREATEST(count(*), 1) AS share
        FROM orders WHERE barista_id = $1 AND status = 'served' AND served_at > now() - interval '7 days' AND npc IS NULL`, [baristaId])).rows[0]?.share ?? 0;
      if (ring > 0.7) {
        wage = Math.max(1, Math.floor(wage / 2));
        if (Math.random() < 0.05) require('../../lib/audit').log('ring', { actor: baristaId, guildId: o.guild_id, data: { share: Math.round(ring * 100) } }).catch(() => {});
      }
    }
    if (shift) await query('UPDATE shifts SET served = served + 1, earned = earned + $2 WHERE id = $1', [shift.id, wage]);
    await query(
      `INSERT INTO wallets (guild_id, user_id, credits, sold) VALUES ($1, $2, $3, 1)
       ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $3, sold = wallets.sold + 1`,
      [WORLD, baristaId, wage],
    );
  }
  const toTill = o.free ? 0 : baristaId && !selfBrew ? o.price - Math.round(o.price * SPLIT.barista) : o.price;
  await query('UPDATE cafes SET till = till + $2, total_sales = total_sales + $3 WHERE guild_id = $1', [o.guild_id, toTill, o.price]);
  const critic = o.critic ? CRITIC[quality] ?? CRITIC.okay : null;
  const grew = await levels.gain(o.guild_id, (o.free ? it.price : o.price) + (quality === 'perfect' ? levels.XP.perfectBonus : 0) + (critic?.xp ?? 0));
  levels.announce(client, cafeNow, grew.up).catch(() => {});

  const by = baristaId ? `<@${baristaId}>` : 'Airi';
  o.regular = (await servedCount(o.guild_id, o.user_id)) >= 5;
  // v1.3 (#22): a global order shows who brewed it (their licence) and invites the guest to become a barista too
  let lic = '';
  if (o.global_at && baristaId && !selfBrew) { const L = require('../../lib/licence'); const l = await L.get(baristaId).catch(() => null); if (l) lic = ` (${L.label(l)})`; }
  const rows = [tipRow(o)];
  if (o.global_at && baristaId && !selfBrew) {
    rows.push(new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('order:becomebarista').setLabel('Become a barista').setEmoji('🎓').setStyle(ButtonStyle.Secondary),
      require('../../lib/invite').inviteButton(client, 'Add Airi'))); // #86
  }
  const ch = await editTicket(client, o, `${selfBrew ? `brewed by ${by} themselves` : `served by ${by}${lic}`} · ${QUALITY[quality]} · fresh ${stamp(expires)}${o.bonus ? ` · ${o.bonus}` : ''}`, rows);

  // v1.3 (#3): a pop-up café nudges its admins at 25, 100 and 250 drinks: everything they'd unlock by opening it
  if (cafeNow.popup && !cafeNow.virtual) {
    const n = (await query("SELECT count(*)::int AS n FROM orders WHERE guild_id = $1 AND status = 'served'", [o.guild_id])).rows[0].n;
    const step = [250, 100, 25].find((x) => n >= x);
    if (step && (cafeNow.nudged ?? 0) < step) {
      await query('UPDATE cafes SET nudged = $2 WHERE guild_id = $1', [o.guild_id, step]);
      await ch?.send({ content: [`☕ **Your members already served ${n} drinks in this pop-up café!**`,
        '-# an admin can open the real café with **/cafe open**: its own name and look, café news, the town, role rewards, events and the whole Café Road · everything so far is kept'].join('\n'), allowedMentions: { parse: [] } }).catch(() => {});
    }
  }

  // Badges
  if (baristaId && !selfBrew) {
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
       WHERE guild_id = $1 AND user_id = $2 RETURNING stamps, free_drinks`, [WORLD, o.user_id, STAMPS])).rows[0];
    if (st && st.stamps === 0) {
      await ((await require('../../lib/cafelog').logChannel(client, o.guild_id)) ?? ch)?.send({ content: `-# 🎟️ <@${o.user_id}> filled their loyalty card! Their next drink is on the house: **/order** with **free: True**`, allowedMentions: { parse: [] } }).catch(() => {});
      await badges.announce(ch, o.user_id, await badges.award(o.guild_id, o.user_id, 'loyal'));
    }
  }

  // The food critic's verdict
  if (critic) {
    await query('INSERT INTO reviews (guild_id, user_id, item, stars, note) VALUES ($1, $2, $3, $4, $5)', [o.guild_id, 'critic', o.item, critic.stars, 'the food critic']).catch(() => {});
    require('../../lib/stars').recompute(o.guild_id).catch(() => {});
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
    content: `☕ <@${guestId}>, your **${it.name}** is ready!${o.for_user ? ` 🎀 A treat from <@${o.user_id}>.` : ''}\n-# ${QUALITY[quality]}${baristaId ? ` by <@${baristaId}>` : ''} · in your /tray · fresh ${stamp(expires)}`,
    reply: o.message_id ? { messageReference: o.message_id, failIfNotExists: false } : undefined,
    allowedMentions: { users: [guestId], repliedUser: false },
  }).catch(() => {});

  // 2) A private note, so they see it even if the café channel is busy
  const cafe = await getCafe(o.guild_id);
  const guest = await client.users.fetch(guestId).catch(() => null);
  await guest?.send({
    content: [
      `${it.emoji} **Your ${it.name} is ready!**${o.for_user ? ` 🎀 A treat from <@${o.user_id}>.` : ''}`,
      `-# ${cafe.name ?? 'Café'} · ${QUALITY[quality]}${baristaId ? ` by <@${baristaId}>` : ''} · in your /tray · fresh ${stamp(expires)}`,
      ch && o.message_id ? `-# https://discord.com/channels/${o.guild_id}/${o.channel_id}/${o.message_id}` : '',
    ].filter(Boolean).join('\n'),
    allowedMentions: { parse: [] },
    files: [await require('../../lib/decor').itemPicture(o.guild_id, o.item, guestId)],
  }).catch(() => {}); // DMs closed: the channel ping is enough
  return { o, wage, selfBrew };
}

// The mini-game panel the barista sees (only them)
// g = { item, steps, idx, mistakes, started }
function gameView(orderId, g, note = '') {
  const it = ITEM[g.item];
  const done = g.steps.slice(0, g.idx).map((st) => `~~${st.label}~~`);
  const next = g.steps[g.idx];
  const art = next?.id === 'art';
  const buttons = shuffle(g.steps.map((st) => st)).filter((st) => !(art && st.id === 'art')).map((st) => new ButtonBuilder()
    .setCustomId(`order:step:${orderId}:${st.id}`).setLabel(st.label).setEmoji(st.emoji).setStyle(ButtonStyle.Secondary)
    .setDisabled(g.steps.indexOf(st) < g.idx));
  const rows = [new ActionRowBuilder().addComponents(buttons)];
  if (art) {
    const pats = Object.entries(patternsFor(g.gid, g.uid));
    for (let i = 0; i < pats.length && rows.length < 5; i += 5) {
      rows.push(new ActionRowBuilder().addComponents(pats.slice(i, i + 5).map(([k, e]) => new ButtonBuilder()
        .setCustomId(`order:art:${orderId}:${k}`).setLabel(k).setEmoji(e).setStyle(ButtonStyle.Primary))));
    }
  }
  return {
    content: [
      `🫖 **Brewing ${it.emoji} ${it.name}**`,
      `-# press the steps in order · quick and clean makes a ⭐ perfect brew · finish ${stamp(g.started + BREW_LIMIT_MS)}`,
      `${done.length ? `${done.join(' → ')} → ` : ''}${next ? `**${next.emoji} ${next.label}**${art ? ' (pick a pattern below)' : ''}` : ''}`,
      `-# mistakes: ${g.mistakes}${note ? ` · ${note}` : ''}`,
    ].join('\n'),
    embeds: [],
    components: rows,
  };
}

// A regular walks in and orders (lib/npcs.js picked who and what, and took the ingredients)
async function placeRegular(client, guild, ch, cafe, npcKey, it, w) {
  const gid = guild.id;
  const r = await query(
    `INSERT INTO orders (guild_id, user_id, item, price, channel_id, special, rush, npc)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
    [gid, `npc:${npcKey}`, it.id, it.price, ch.id, false, Boolean(cafe.rush_until && new Date(cafe.rush_until) > new Date()), npcKey],
  );
  const o = r.rows[0];
  const npcs = require('../../lib/npcs');
  const wait = npcs.RULES.waitMin * 60e3;
  const anyone = !cafe.barista_role;
  o.ping = cafe.barista_role ? `<@&${cafe.barista_role}>` : '';
  const say = `${npcs.NPC[npcKey].emoji} *${w.line}* · ${anyone ? 'anyone can brew it' : 'for the baristas'} · Airi takes it ${stamp(Date.now() + wait)}`;
  const msg = await ch.send({
    content: ticket(o, cafe, say),
    files: [await require('../../lib/decor').itemPicture(gid, o.item, null)],
    components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`order:claim:${o.id}`).setLabel('Claim & brew').setEmoji('🫖').setStyle(ButtonStyle.Success))],
    allowedMentions: { roles: cafe.barista_role ? [cafe.barista_role] : [] },
  });
  await query('UPDATE orders SET message_id = $1 WHERE id = $2', [msg.id, o.id]);
  await scheduler.schedule('order.auto', new Date(Date.now() + wait), { id: o.id });
  // v1.3 #27: regulars' orders go on the global board too, if nobody here took them after 2 minutes (not in "local only" cafés)
  if ((cafe.order_mode ?? 'overflow') !== 'local') await scheduler.schedule('order.global', new Date(Date.now() + REGULAR_GLOBAL_MS), { id: o.id });
  return { npc: npcKey, order: o };
}

// A regular's order is done: pay the barista (wage + the regular's tip), hearts, the till, the café XP
async function serveRegular(client, o, quality, baristaId, cafeNow) {
  const it = ITEM[o.item];
  const npcs = require('../../lib/npcs');
  let wage = 0; let tip = 0;
  if (baristaId) {
    const before = (await barista.brews(o.guild_id, baristaId)) - 1;
    const rank = barista.rankFor(before);
    const skills = await require('../../lib/skills').of(o.guild_id, baristaId);
    wage = Math.round((Math.round(o.price * SPLIT.barista) + (quality === 'perfect' ? SPLIT.perfectBonus : 0)) * (o.rush ? RUSH.wageX : 1) * (1 + rank.bonus));
    tip = npcs.tipFor(o, quality, skills);
    if (await require('../../lib/petlife').hasJob(o.guild_id, 'greeter', baristaId)) tip += 2; // your pet greeted them at the door
    const surprise = await require('../../lib/living').surpriseNow(o.guild_id);
    if (surprise === 'busker') tip *= 2;      // a busker outside: everyone's in a good mood
    if (surprise === 'powercut') wage += 5;   // brewing by candlelight
    await query('UPDATE orders SET tip = $2 WHERE id = $1', [o.id, tip]);
    o.tip = tip;
    await query(`INSERT INTO wallets (guild_id, user_id, credits, sold) VALUES ($1, $2, $3, 1)
      ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $3, sold = wallets.sold + 1`, [WORLD, baristaId, wage + tip]);
    require('../../lib/goals').bump(o.guild_id, baristaId, quality === 'perfect' ? 'perfect' : 'brew').catch(() => {});
    if (o.art) require('../../lib/road').track(o.guild_id, baristaId, 'art', 1).catch(() => {});
    const now = barista.rankFor(before + 1);
    if (now !== rank) {
      await require('../../lib/cafelog').log(client, o.guild_id, { content: `${now.emoji} <@${baristaId}> is now a **${now.name}**!${now.bonus ? ` They earn **+${Math.round(now.bonus * 100)}%** on every brew.` : ''}\n-# a new skill point is waiting in **/academy skills**`, allowedMentions: { parse: [] } }).catch(() => {});
    }
  }
  const toTill = baristaId ? o.price - Math.round(o.price * SPLIT.barista) : o.price;
  await query('UPDATE cafes SET till = till + $2, total_sales = total_sales + $3 WHERE guild_id = $1', [o.guild_id, toTill, o.price]);
  const grew = await levels.gain(o.guild_id, o.price + (quality === 'perfect' ? levels.XP.perfectBonus : 0));
  levels.announce(client, cafeNow, grew.up).catch(() => {});
  const by = baristaId ? `<@${baristaId}>` : 'Airi';
  const ch = await editTicket(client, o, `served by ${by} · ${QUALITY[quality]}`, []);
  const h = await npcs.afterServe(client, ch, o, quality, baristaId);
  require('../../lib/mystery').served(client, o, baristaId).catch((e) => console.warn('[mystery]', e.message)); // v1.3 #113
  require('../../lib/weekly').onServe(o.guild_id, ch).catch((e) => console.error('[weekly]', e.message));
  return { o, wage: wage + tip, extra: tip ? `💝 ${tip} tip from ${npcs.NPC[o.npc].name}${h ? ` · ❤️ ${h.hearts}/${npcs.MAX_HEARTS}` : ''}` : '' };
}

// "Sold out" with the reason and something similar that IS in stock
async function soldOut(gid, it, missing) {
  const pantry = require('../../lib/pantry');
  const why = missing.includes('counter') ? 'nobody has baked any yet' : missing.length ? `we're out of ${missing.map((k) => pantry.ING[k]?.name.toLowerCase() ?? k).join(' and ')}` : 'we ran out';
  const same = ITEMS.filter((x) => x.type === it.type && x.id !== it.id);
  const av = await pantry.availability(gid, same).catch(() => ({}));
  const alt = same.filter((x) => av[x.id]?.ok);
  const sug = alt.length ? alt[Math.floor(Math.random() * alt.length)] : null;
  return `😔 **${it.name}** is sold out right now: ${why}.\n-# ${sug ? `how about a ${sug.emoji} ${sug.name}? · ` : ''}the baristas have been told`;
}

// Places an order (used by /order and by the café Activity). opts: { item, note, forUser, useFree }.
// Returns { ok, order, text } or { text } when it couldn't.
// Orders whose ticket never got posted (Airi restarted mid-order, Discord failed): after 2 minutes they're cancelled
// and refunded, so they don't sit on the board forever and block the next order
async function unstick(gid, uid) {
  const stuck = (await query(`UPDATE orders SET status = 'cancelled' WHERE guild_id = $1 AND user_id = $2 AND status = 'waiting'
    AND message_id IS NULL AND created_at < now() - interval '2 minutes' RETURNING *`, [gid, uid])).rows;
  for (const o of stuck) {
    await query(o.free ? 'UPDATE wallets SET free_drinks = free_drinks + 1 WHERE guild_id = $1 AND user_id = $2'
      : 'UPDATE wallets SET credits = credits + $3 WHERE guild_id = $1 AND user_id = $2', o.free ? [WORLD, o.user_id] : [WORLD, o.user_id, o.price]);
    const it = ITEM[o.item]; if (it) await require('../../lib/pantry').putBack(gid, it).catch(() => {});
  }
  return stuck.length;
}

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
  const mine = [...require('../../lib/housedrinks').listFor(gid), ...(require('../../lib/festival').current()?.items ?? []), ...require('../../lib/town').itemsFor(gid)];
  await require('../../lib/worldroad').unlocks(); mine.push(...require('../../lib/worldroad').recipesNow(), ...require('../../lib/club').menuIdeas()); // v1.3: World Road recipes, community recipes
  if (chosen === 'airi_blend' || /airi'?s blend/i.test(chosen)) { // v1.3: only for Airi's close friends
    if ((await require('../../lib/bond').get(uid)).level < 8) return fail('🤍 **Airi\'s Blend** is the drink she only makes for close friends. Reach bond level 8 with her (see **/airi bond**).');
    mine.push(ITEM.airi_blend);
  }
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

  await unstick(gid, uid).catch((e) => console.warn('[order] unstick', e.message)); // an order whose ticket never got posted doesn't block a new one
  const open = await query("SELECT id FROM orders WHERE guild_id = $1 AND user_id = $2 AND status IN ('waiting', 'brewing')", [gid, uid]);
  if (open.rowCount) return fail('🔔 You already have an order on the board. Let the barista finish that one first!');
  const held = await query('SELECT count(*)::int AS n FROM tray WHERE guild_id = $1 AND user_id = $2 AND expires_at > now()', [gid, forUser?.id ?? uid]);
  const trayMax = levels.perks(cafe.level).trayMax;
  if (held.rows[0].n >= trayMax) {
    return fail(forUser ? `🍽️ ${forUser}'s tray is full right now. Try again later!` : `🍽️ Your tray is full (${trayMax} items). Enjoy or gift something first with **/tray**.`);
  }

  // The pantry: take the ingredients (or a sweet from the counter). Sold out → tell them, and tell the baristas.
  const pantry = require('../../lib/pantry');
  const got = await pantry.take(gid, it);
  if (!got.ok) {
    pantry.missed(client, gid, it, got.missing ?? [], uid).catch((e) => console.warn('[pantry] missed', e.message));
    return fail(await soldOut(gid, it, got.missing ?? []));
  }
  const paid = useFree
    ? await query('UPDATE wallets SET free_drinks = free_drinks - 1 WHERE guild_id = $1 AND user_id = $2 AND free_drinks > 0 RETURNING credits', [WORLD, uid])
    : await query('UPDATE wallets SET credits = credits - $3 WHERE guild_id = $1 AND user_id = $2 AND credits >= $3 RETURNING credits', [WORLD, uid, price]);
  if (!paid.rowCount) {
    await pantry.putBack(gid, it).catch(() => {});
    return fail(useFree
      ? `🎟️ You don't have a free drink yet. Every order adds a stamp to your card; **${STAMPS}** stamps = one free drink (see **/profile loyalty**).`
      : `${emoji.coins} You need **${price}** credits for a ${it.name}. Try **/daily**, or chat and hang out in voice to earn more!`);
  }
  const refund = () => query(useFree ? 'UPDATE wallets SET free_drinks = free_drinks + 1 WHERE guild_id = $1 AND user_id = $2'
    : 'UPDATE wallets SET credits = credits + $3 WHERE guild_id = $1 AND user_id = $2', useFree ? [WORLD, uid] : [WORLD, uid, price]);

  // the café's channel, or (a pop-up café, v1.3) right where the order was made
  const ch = await guild.channels.fetch(cafe.channel_id ?? opts.channelId ?? '0').catch(() => null);
  if (!ch) {
    await refund();
    await pantry.putBack(gid, it).catch(() => {});
    return fail('☕ I can\'t post the ticket here. Try ordering in another channel. (You were not charged.)');
  }
  const rushOn = cafe.rush_until && new Date(cafe.rush_until) > new Date();
  const r = await query(
    `INSERT INTO orders (guild_id, user_id, item, price, note, channel_id, special, rush, for_user, free, critic)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
    [gid, uid, it.id, price, (cafe.notes_off ? null : opts.note ?? null), ch.id, !useFree && it.id === dailySpecial(gid), Boolean(rushOn),
      forUser?.id ?? null, useFree, Math.random() < await require('../../lib/critictour').chance(CRITIC_CHANCE) || require('../../lib/devflags').critic.delete(`${gid}:${uid}`)],
  );
  const o = r.rows[0];
  o.regular = (await servedCount(gid, uid)) >= 5;
  // v1.3: no barista role (or "global" mode) → the global order board right away, with a little longer before
  // Airi steps in when licensed baristas are on shift somewhere; "overflow" → the board after a minute
  const board = require('../../lib/board');
  const mode = cafe.order_mode ?? 'overflow';
  const globalNow = !cafe.barista_role ? mode !== 'local' : mode === 'global';
  const someone = globalNow ? (await board.onShift()).length > 0 : false;
  const wait = cafe.barista_role ? AUTO_MS : someone ? GLOBAL_AUTO_MS : AUTO_NO_ROLE_MS;
  const status = globalNow
    ? `⏳ on the global order board${someone ? ' · licensed baristas are on shift' : ''} · if nobody's free, Airi takes it ${stamp(Date.now() + wait)}`
    : cafe.barista_role
      ? `⏳ waiting for a barista · if nobody's free, Airi takes it ${stamp(Date.now() + wait)}`
      : `⏳ Airi brews it ${stamp(Date.now() + wait)}`;
  const duty = cafe.barista_role ? await barista.onDuty(gid) : [];
  o.ping = duty.length ? duty.map((u) => `<@${u}>`).join(' ') : cafe.barista_role ? `<@&${cafe.barista_role}>` : '';
  // the ticket: if it can't be posted, the order is undone right away (refund, ingredients back) instead of
  // staying "waiting" with no ticket, where nobody could brew it and it would block the next order
  let msg;
  try {
    msg = await Promise.race([
      (async () => ch.send({
        content: ticket(o, cafe, status),
        files: [await require('../../lib/decor').itemPicture(gid, o.item, o.for_user ?? uid)],
        components: ticketButtons(o),
        allowedMentions: duty.length ? { users: duty } : { roles: cafe.barista_role ? [cafe.barista_role] : [] },
      }))(),
      new Promise((_, no) => { setTimeout(() => no(new Error('the ticket took too long to post')), 25e3).unref?.(); }),
    ]);
  } catch (e) {
    console.warn('[order] ticket', e.code ?? '', e.message);
    await query("UPDATE orders SET status = 'cancelled' WHERE id = $1", [o.id]);
    await refund().catch(() => {});
    await pantry.putBack(gid, it).catch(() => {});
    const perms = e.code === 50013 || e.code === 50001;
    return fail(perms
      ? `☕ I can't post the ticket in ${ch}: I need **Send Messages**, **Attach Files** and **Embed Links** there. Ask an admin to check my permissions. (You were not charged.)`
      : '☕ Something went wrong posting your ticket, so I cancelled it. Try again in a moment! (You were not charged.)');
  }
  await query('UPDATE orders SET message_id = $1 WHERE id = $2', [msg.id, o.id]);
  await scheduler.schedule('order.auto', new Date(Date.now() + wait), { id: o.id });
  if (globalNow) await board.publish(client, o.id).catch((e) => console.warn('[board] publish', e.message));
  else if (mode === 'overflow' && cafe.barista_role) await scheduler.schedule('order.global', new Date(Date.now() + board.OVERFLOW_MS), { id: o.id });
  await badges.announce(ch, uid, await badges.award(gid, uid, 'first_order'));
  if (!rushOn) maybeRush(gid, ch).catch(() => {});
  if (forUser) {
    await query(
      `INSERT INTO wallets (guild_id, user_id, treats) VALUES ($1, $2, 1)
       ON CONFLICT (guild_id, user_id) DO UPDATE SET treats = wallets.treats + 1`, [WORLD, uid]);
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
  // v1.3: Airi greets the people she knows
  const u = await client.users.fetch(uid).catch(() => null);
  const hi = await require('../../lib/bond').greet(uid, u?.globalName ?? u?.username, gid).catch(() => null);
  if (hi) extra.unshift(hi);
  return { ok: true, order: o, url: msg.url, credits: paid.rows[0].credits, extra, text: [`🔔 **Order #${o.id} placed** · ${it.emoji} ${it.name}${forUser ? ` for ${forUser}` : ''}`,
    `-# ${useFree ? '🎟️ free' : `${price} credits`}${o.special ? " · ✨ today's special" : ''} · ${paid.rows[0].credits} credits left · [watch it](${msg.url})`,
    ...extra.map((x) => `-# ${x}`)].join('\n') };
}

// ---------- v1.2: brewing from behind the counter in the café Activity (same rules, pay and progress as the buttons) ----------
// The board: orders waiting or being brewed, newest last
async function counterBoard(gid) {
  const r = await query(`SELECT id, user_id, for_user, item, npc, status, barista_id, brew_step, art, claimed_at FROM orders
    WHERE guild_id = $1 AND status IN ('waiting', 'brewing') ORDER BY id LIMIT 12`, [gid]);
  return r.rows.map((o) => ({ ...o, steps: stepsFor(ITEM[o.item]).map((x) => ({ id: x.id, label: x.label, emoji: x.emoji })) }));
}
// Same checks and the same claim as "Claim & brew" (first click wins)
async function apiClaim(client, guild, member, orderId) {
  const o = (await query('SELECT * FROM orders WHERE id = $1 AND (guild_id = $2 OR global_at IS NOT NULL)', [orderId, guild.id])).rows[0];
  if (!o) return { error: 'This order is gone.' };
  const cafe = await getCafe(o.guild_id);
  const local = o.guild_id === guild.id && cafe.barista_role && member.roles.cache.has(cafe.barista_role);
  if (!local && o.global_at) {
    const st = await require('../../lib/licence').state(client, member.id);
    if (!st.ok) return { error: require('../../lib/licence').WHY[st.why].replace(/\*\*/g, '') };
    const can = require('../../lib/licence').perksOf(st.licence.tier).orders; await warmTier(member.id);
    const busy = (await query("SELECT count(*)::int AS n FROM orders WHERE barista_id = $1 AND status = 'brewing' AND global_at IS NOT NULL", [member.id])).rows[0].n;
    if (busy >= can) return { error: 'Finish the order you\'re brewing first.' };
  } else {
    if (!cafe.barista_role && !o.npc) return { error: 'This café has no barista role, so Airi brews every order herself.' };
    if (cafe.barista_role && !local) return { error: 'Only baristas can brew orders.' };
  }
  const r = await query("UPDATE orders SET status = 'brewing', barista_id = $2, claimed_at = now() WHERE id = $1 AND status = 'waiting' RETURNING *", [orderId, member.id]);
  if (!r.rowCount) return { error: 'Someone else is already on it!' };
  await scheduler.schedule('order.abandon', new Date(Date.now() + BREW_LIMIT_MS + 5000), { id: orderId });
  await editTicket(client, r.rows[0], `<@${member.id}> is brewing it behind the counter…`, []);
  if (o.global_at) {
    await query('UPDATE orders SET barista_guild = $2 WHERE id = $1', [orderId, guild.id]);
    require('../../lib/board').update(client, orderId, `🫖 being brewed by <@${member.id}>`).catch(() => {});
  }
  await require('../../lib/collect').warmArts(member.id);
  return { ok: true, order: r.rows[0], steps: stepsFor(ITEM[o.item]).map((x) => ({ id: x.id, label: x.label, emoji: x.emoji })), patterns: patternsFor(o.guild_id, member.id), limit: BREW_LIMIT_MS };
}
// One station clicked. art: the pattern for the latte art step
async function apiStep(client, guild, uid, orderId, step, art = null) {
  const o = (await query('SELECT * FROM orders WHERE id = $1 AND (guild_id = $2 OR global_at IS NOT NULL)', [orderId, guild.id])).rows[0];
  if (!o || o.status !== 'brewing' || o.barista_id !== uid) return { error: 'This order was already served.' };
  const steps = stepsFor(ITEM[o.item]);
  const started = new Date(o.claimed_at ?? Date.now()).getTime();
  if (Date.now() - started > BREW_LIMIT_MS) return { error: 'Too slow! Airi stepped in and finished it.' };
  if (step === 'art' && art && patternsFor(o.guild_id, uid)[art]) await query('UPDATE orders SET art = $2 WHERE id = $1', [orderId, art]);
  if (steps[o.brew_step]?.id !== step) {
    await query('UPDATE orders SET brew_mistakes = brew_mistakes + 1 WHERE id = $1', [orderId]);
    return { ok: false, wrong: true, next: steps[o.brew_step]?.label, idx: o.brew_step };
  }
  const moved = await query("UPDATE orders SET brew_step = $2 WHERE id = $1 AND brew_step = $3 AND status = 'brewing' RETURNING brew_mistakes", [orderId, o.brew_step + 1, o.brew_step]);
  if (!moved.rowCount) return { ok: true, idx: o.brew_step };
  const idx = o.brew_step + 1;
  if (idx < steps.length) return { ok: true, idx };
  const secs = (Date.now() - started) / 1000;
  const mistakes = moved.rows[0].brew_mistakes;
  const sk = await require('../../lib/skills').of(guild.id, uid);
  const quality = mistakes === 0 && secs <= require('../../lib/skills').perfectWindow(sk) ? 'perfect' : mistakes <= 1 ? 'good' : 'okay';
  const res = await serve(client, orderId, quality, uid);
  return { ok: true, done: true, quality, label: QUALITY[quality], secs: Math.round(secs * 10) / 10, mistakes, wage: res?.wage ?? 0, extra: res?.extra ?? '', selfBrew: Boolean(res?.selfBrew) };
}

module.exports = {
  counterBoard,
  apiClaim,
  apiStep,
  patternsFor,
  QUALITY,
  startRush,
  place,
  placeRegular,
  ticket,
  __serve: serve,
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
    const all = [...(require('../../lib/festival').current()?.items ?? []), ...require('../../lib/housedrinks').listFor(gid), ...require('../../lib/town').itemsFor(gid), ...require('../../lib/worldroad').recipesNow(), ...require('../../lib/club').menuIdeas(), ...ITEMS];
    if ('airi\'s blend'.includes(typed) && typed.length >= 3) all.push(ITEM.airi_blend); // (still checked on order)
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
      channelId: interaction.channelId,
    });
    return interaction.editReply(r.text);
  },

  components: {
    order: async (interaction, [act, id, stp]) => {
      if (act === 'becomebarista') { // v1.3 #22
        return interaction.reply({ content: ['🎓 **Become a licensed barista!**', '-# train with Airi in the Barista Academy (**/academy start**): five lessons, practice brews, a quiz and a final exam', '-# with a licence you brew orders from cafés all over the Airi world, earn tips and hearts, and climb from ☕ Barista to ⭐ Senior, 🧑‍🏫 Mentor and 👑 Head Barista'].join('\n'), flags: MessageFlags.Ephemeral });
      }
      let action = act; let step = stp;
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
        const pair = (await query(`SELECT count(*)::int AS n FROM orders WHERE user_id = $1 AND barista_id = $2 AND tip > 0
          AND served_at > now() - interval '1 day'`, [o.user_id, o.barista_id])).rows[0].n;
        if (pair >= LIMITS.tipsPerPair) return interaction.editReply({ content: `💝 You already tipped <@${o.barista_id}> ${LIMITS.tipsPerPair} times today · a lovely rating says thank you too!`, components: [], allowedMentions: { parse: [] } });
        const paid = await query('UPDATE wallets SET credits = credits - $3 WHERE guild_id = $1 AND user_id = $2 AND credits >= $3 RETURNING 1', [WORLD, o.user_id, n]);
        if (!paid.rowCount) return interaction.editReply({ content: `${emoji.coins} You don't have ${n} credits right now.`, components: [] });
        const ok = await query('UPDATE orders SET tip = $2 WHERE id = $1 AND tip = 0 RETURNING *', [o.id, n]);
        if (!ok.rowCount) {
          await query('UPDATE wallets SET credits = credits + $3 WHERE guild_id = $1 AND user_id = $2', [WORLD, o.user_id, n]);
          return interaction.editReply({ content: '💝 Already tipped. Thank you!', components: [] });
        }
        await query(
          `INSERT INTO wallets (guild_id, user_id, credits) VALUES ($1, $2, $3)
           ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $3`, [WORLD, o.barista_id, n]);
        const t = ok.rows[0];
        t.regular = (await servedCount(t.guild_id, t.user_id)) >= 5;
        const ch = await editTicket(interaction.client, t, `served by <@${t.barista_id}> · ${QUALITY[t.quality]}`, [tipRow(t)]);
        await require('../../lib/cafelog').log(interaction.client, t.guild_id, { content: `-# 💝 <@${t.user_id}> tipped <@${t.barista_id}> **${n}** credits. So sweet!`, allowedMentions: { users: [t.barista_id] } }).catch(() => {});
        await badges.announce(ch, t.user_id, await badges.award(t.guild_id, t.user_id, 'tipper'));
        require('../../lib/achieve').bump(t.user_id, 'tips_given', 1).catch(() => {});
        require('../../lib/achieve').bump(t.barista_id, 'tips_got', 1).catch(() => {});
        return interaction.editReply({ content: `💝 You tipped **${n}** credits. Thank you!`, components: [] });
      }

      if (action === 'rate') {
        if (interaction.user.id !== (o.for_user ?? o.user_id)) return say('⭐ Only the guest who got it can rate it.');
        if (o.status !== 'served') return say('⭐ You can rate it once it\'s served.');
        const had = (await query('SELECT stars FROM reviews WHERE order_id = $1', [o.id])).rows[0];
        return interaction.reply({
          content: `⭐ **How was your ${ITEM[o.item].name}?**${had ? `\n-# you gave it ${had.stars}★, pick again to change it` : ''}`,
          components: [new ActionRowBuilder().addComponents([1, 2, 3, 4, 5].map((n) => new ButtonBuilder()
            .setCustomId(`order:stars:${o.id}:${n}`).setLabel('★'.repeat(n)).setStyle(n >= 4 ? ButtonStyle.Success : ButtonStyle.Secondary)))],
          flags: MessageFlags.Ephemeral,
        });
      }
      if (action === 'stars') {
        const n = Math.max(1, Math.min(5, Number(step)));
        if (interaction.user.id !== (o.for_user ?? o.user_id)) return say('⭐ Only the guest who got it can rate it.');
        const had = (await query('SELECT 1 FROM reviews WHERE order_id = $1', [o.id])).rowCount > 0;
        await query(`INSERT INTO reviews (guild_id, user_id, item, stars, order_id) VALUES ($1, $2, $3, $4, $5)
          ON CONFLICT (order_id) DO UPDATE SET stars = $4, at = now()`, [o.guild_id, interaction.user.id, o.item, n, o.id]);
        require('../../lib/stars').recompute(o.guild_id).catch(() => {});
        if (!had) require('../../lib/road').track(o.guild_id, interaction.user.id, 'review', 1).catch(() => {});
        // v1.3: 4★ or 5★ for a barista from the global board is a heart for them (favourite baristas get pinged first)
        if (!had && n >= 4 && o.global_at && o.barista_id && !String(o.barista_id).startsWith('npc:')) require('../../lib/board').heart(interaction.user.id, o.barista_id).catch(() => {});
        return interaction.update({
          content: `⭐ **Thanks!** You gave the ${ITEM[o.item].name} ${'★'.repeat(n)}${'☆'.repeat(5 - n)}\n-# a short note shows in the menu book for everyone`,
          components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`order:note:${o.id}`).setLabel('Add a short note').setEmoji('📝').setStyle(ButtonStyle.Secondary))],
        });
      }
      if (action === 'note') {
        const { ModalBuilder, TextInputBuilder, TextInputStyle } = require('discord.js');
        return interaction.showModal(new ModalBuilder().setCustomId(`order:notesave:${o.id}`).setTitle(`Your review of ${ITEM[o.item].name}`.slice(0, 45))
          .addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('note').setLabel('A short note (shows in the menu)')
            .setStyle(TextInputStyle.Short).setMaxLength(80).setRequired(true).setPlaceholder('perfect for rainy days'))));
      }
      if (action === 'notesave') {
        const raw = interaction.fields.getTextInputValue('note').trim();
        if (require('../../lib/wordfilter').isBad(raw)) return interaction.reply({ content: '📝 Let\'s keep reviews kind. Try different words?', flags: MessageFlags.Ephemeral });
        const clean = raw.replace(/\s+/g, ' ');
        await query('UPDATE reviews SET note = $2 WHERE order_id = $1 AND user_id = $3', [o.id, clean.slice(0, 80), interaction.user.id]);
        return interaction.reply({ content: `📝 Saved: *"${clean.slice(0, 80)}"*`, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
      }

      if (action === 'cancel') {
        if (interaction.user.id !== o.user_id) return say('✋ Only the guest who ordered can cancel it.');
        const r = await query("UPDATE orders SET status = 'cancelled' WHERE id = $1 AND status = 'waiting' RETURNING *", [orderId]);
        if (!r.rowCount) return say('🫖 Too late, someone is already brewing it!');
        await query('UPDATE wallets SET credits = credits + $3 WHERE guild_id = $1 AND user_id = $2', [WORLD, o.user_id, o.price]);
        await require('../../lib/pantry').putBack(o.guild_id, ITEM[o.item]).catch(() => {});
        require('../../lib/board').update(interaction.client, orderId, '✖️ the guest cancelled it', { done: true }).catch(() => {});
        await interaction.update({ content: ticket(r.rows[0], cafe, `cancelled · ${o.price} credits refunded`), embeds: [], components: [] });
        return;
      }

      if (action === 'claim') {
        // v1.3: an order on the global board can be claimed by any licensed barista, from any HQ or café
        const local = interaction.guildId === o.guild_id && cafe.barista_role && interaction.member?.roles.cache.has(cafe.barista_role);
        let lic = null;
        if (!local && o.global_at) {
          const st = await require('../../lib/licence').state(interaction.client, interaction.user.id);
          if (!st.ok) return say(`🎓 ${require('../../lib/licence').WHY[st.why]}`);
          lic = st.licence; await warmTier(interaction.user.id);
          const can = require('../../lib/licence').perksOf(lic.tier).orders; // #10: Seniors brew two at once, Head Baristas three
          const busy = (await query("SELECT count(*)::int AS n FROM orders WHERE barista_id = $1 AND status = 'brewing' AND global_at IS NOT NULL", [interaction.user.id])).rows[0].n;
          if (busy >= can) return say(`🫖 Finish the order you're brewing first${can < 2 ? ' (⭐ Senior Baristas can brew two at once)' : ''}.`);
        } else {
          if (!cafe.barista_role && !o.npc) return say('🤖 This café has no barista role, so Airi brews every order herself.');
          if (cafe.barista_role && !local) return say(`🫖 Only <@&${cafe.barista_role}> can brew orders.`);
        }
        // Baristas may brew their own order (no credits or XP for it); people without the role still can't brew
        const r = await query(
          "UPDATE orders SET status = 'brewing', barista_id = $2, claimed_at = now() WHERE id = $1 AND status = 'waiting' RETURNING *",
          [orderId, interaction.user.id],
        );
        if (!r.rowCount) {
          const now = (await query('SELECT status, barista_id FROM orders WHERE id = $1', [orderId])).rows[0];
          console.warn(`[order] claim #${orderId} by ${interaction.user.id} refused: status=${now?.status} barista=${now?.barista_id} (copy ${process.env.RENDER_INSTANCE_ID ?? 'local'})`);
          return say('🫖 Someone else is already on it!');
        }
        if (o.global_at) {
          await query('UPDATE orders SET barista_guild = $2 WHERE id = $1', [orderId, interaction.guildId]);
          require('../../lib/board').update(interaction.client, orderId, `🫖 being brewed by <@${interaction.user.id}>${lic ? ` · ${require('../../lib/licence').label(lic)}` : ''}`).catch(() => {});
        }
        await require('../../lib/collect').warmArts(interaction.user.id);
        const g = { item: o.item, gid: o.guild_id, uid: interaction.user.id, steps: stepsFor(ITEM[o.item]), idx: 0, mistakes: 0, started: Date.now() };
        await scheduler.schedule('order.abandon', new Date(Date.now() + BREW_LIMIT_MS + 5000), { id: orderId });
        const who = lic ? require('../../lib/licence').label(lic)
          : (({ emoji: e, name }) => `${e} ${name}`)(barista.rankFor(await barista.brews(o.guild_id, interaction.user.id)));
        const status = `<@${interaction.user.id}> (${who}) is brewing it…`;
        if (interaction.message?.id === o.message_id) {
          await interaction.update({ content: ticket(r.rows[0], cafe, status), embeds: [], components: [], allowedMentions: { parse: [] } });
        } else { // claimed from an HQ's order board: the guest's ticket updates in their café
          await editTicket(interaction.client, r.rows[0], status);
          await interaction.deferUpdate().catch(() => {});
        }
        return interaction.followUp({ ...gameView(orderId, g), flags: MessageFlags.Ephemeral });
      }

      if (action === 'art') { // the latte art step, with a pattern
        if (o.status === 'brewing' && o.barista_id === interaction.user.id && patternsFor(o.guild_id, interaction.user.id)[step]) await query('UPDATE orders SET art = $2 WHERE id = $1', [orderId, step]);
        action = 'step'; step = 'art';
      }
      if (action === 'step') {
        const g = {
          item: o.item, gid: o.guild_id, uid: interaction.user.id, steps: stepsFor(ITEM[o.item]), idx: o.brew_step, mistakes: o.brew_mistakes,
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
          return interaction.update(gameView(orderId, g, `❌ not that one! next is ${g.steps[g.idx].label}`));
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
        const sk = await require('../../lib/skills').of(o.guild_id, interaction.user.id);
        const quality = g.mistakes === 0 && secs <= require('../../lib/skills').perfectWindow(sk) ? 'perfect' : g.mistakes <= 1 ? 'good' : 'okay';
        await interaction.deferUpdate();
        const res = await serve(interaction.client, orderId, quality, interaction.user.id);
        return interaction.editReply({
          content: res?.selfBrew
            ? `${QUALITY[quality]}!\n-# your own order, enjoy it · served in ${secs.toFixed(1)}s · no credits or XP for brewing your own`
            : res
            ? `${QUALITY[quality]}!\n-# served in ${secs.toFixed(1)}s · ${g.mistakes} mistake${g.mistakes === 1 ? '' : 's'} · ${emoji.coins} +${res.wage} credits${quality === 'perfect' ? ' with the perfect bonus' : ''}${res.extra ? ` · ${res.extra}` : ''}`
            : 'Airi already served this one.',
          components: [], embeds: [],
        });
      }
    },
  },

  async setup(client) {
    require('../../lib/board').setup();
    require('../../lib/mystery').setup(client); // v1.3 #113: the mystery regular of the week
    require('../../lib/reminders').setup(); // v1.3 #116
    scheduler.on('rush.end', async (client, { guildId, channelId }) => {
      const n = (await query(
        "SELECT count(*)::int AS n FROM orders WHERE guild_id = $1 AND rush AND status = 'served' AND served_at > now() - interval '30 minutes'",
        [guildId])).rows[0].n;
      void channelId;
      await require('../../lib/cafelog').log(client, guildId, { content: n
        ? `-# 🔥 Rush hour is over! **${n}** order${n === 1 ? '' : 's'} served. Great teamwork, baristas ☕`
        : '-# 🔥 Rush hour is over. A quiet one today, the coffee\'s still warm ☕' }).catch(() => {});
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
           WHERE o.status = 'served' AND o.barista_id IS NOT NULL AND o.barista_id <> o.user_id AND o.served_at > now() - interval '7 days'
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

    // Nobody in the café took it within a minute: up on the global order board (v1.3)
    scheduler.on('order.global', async (client, { id }) => {
      const o = (await query('SELECT * FROM orders WHERE id = $1', [id])).rows[0];
      if (o?.status !== 'waiting') return;
      const r = await require('../../lib/board').publish(client, id);
      if (r) await editTicket(client, r.order, '⏳ no barista free here, so it went up on the global order board · Airi takes it soon if nobody does');
    });
    // Nobody claimed it in time: Airi brews it
    scheduler.on('order.auto', async (client, { id }) => {
      const o = (await query('SELECT status FROM orders WHERE id = $1', [id])).rows[0];
      if (o?.status === 'waiting') await serve(client, id, 'airi');
    });
    // A barista claimed it but never finished: Airi finishes it
    scheduler.on('order.abandon', async (client, { id }) => {
      const o = (await query('SELECT status, barista_id, global_at FROM orders WHERE id = $1', [id])).rows[0];
      if (o?.status === 'brewing') {
        // v1.3: leaving a global order half-made is a strike on the licence
        if (o.global_at && o.barista_id) {
          const l = await require('../../lib/licence').strike(client, o.barista_id).catch(() => null);
          const u = l ? await client.users.fetch(o.barista_id).catch(() => null) : null;
          await u?.send(l.suspended ? '⛔ **Your barista licence is suspended for 7 days** · that was the third order left half-made'
            : `⚠️ **A strike on your licence** · an order you claimed was left half-made, so Airi finished it\n-# ${l.strikes} of 3 · they fade with good brewing`).catch(() => {});
        }
        await query("UPDATE orders SET barista_id = NULL WHERE id = $1 AND status = 'brewing'", [id]);
        await serve(client, id, 'airi');
      }
    });
  },
};
