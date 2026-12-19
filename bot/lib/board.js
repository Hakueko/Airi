// v1.3: the global order board. Orders from cafés without their own barista on hand go up on the order board of
// every Airi HQ, where licensed baristas claim and brew them (the same Claim & brew as in any café). If nobody
// takes it in time, Airi brews it, so no guest ever waits long.
// When: cafés with no barista role → straight away · "overflow" (default) → after a minute without a claim ·
// "global" → straight away · "local" → never.
const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { query } = require('../db');

const OVERFLOW_MS = 60_000; // a café's own baristas get the first minute
const SHIFT_HOURS = 2;

async function onShift() {
  return (await query('SELECT user_id FROM board_shifts WHERE until > now()')).rows.map((r) => r.user_id);
}
async function clockIn(uid) {
  await clockOut(uid); // an old shift that ran out: count its minutes first
  const r = (await query(`INSERT INTO board_shifts (user_id, until) VALUES ($1, now() + make_interval(hours => $2))
    ON CONFLICT (user_id) DO UPDATE SET until = now() + make_interval(hours => $2) RETURNING *`, [uid, SHIFT_HOURS])).rows[0];
  if (r && (await require('./reminders').of(uid)).has('shift')) {
    await require('./scheduler').schedule('remind.shift', new Date(new Date(r.until).getTime() - 600e3), { uid, until: new Date(r.until).toISOString() });
  }
  return r;
}
async function clockOut(uid) {
  const r = (await query('DELETE FROM board_shifts WHERE user_id = $1 RETURNING *', [uid])).rows[0];
  if (r) {
    const min = Math.max(0, Math.round((Math.min(Date.now(), new Date(r.until).getTime()) - new Date(r.since).getTime()) / 60e3));
    await query('UPDATE licences SET shift_min = shift_min + $2 WHERE user_id = $1', [uid, min]);
    return { ...r, minutes: min };
  }
  return null;
}
async function isOnShift(uid) {
  return (await query('SELECT 1 FROM board_shifts WHERE user_id = $1 AND until > now()', [uid])).rowCount > 0;
}

// The guest's favourite barista (the one they gave the most hearts), for a ping
async function favouriteOf(guestId) {
  return (await query('SELECT barista_id FROM barista_hearts WHERE guest_id = $1 ORDER BY hearts DESC, last_at DESC LIMIT 1', [guestId])).rows[0]?.barista_id ?? null;
}
async function heart(guestId, baristaId) {
  await query(`INSERT INTO barista_hearts (guest_id, barista_id, hearts) VALUES ($1, $2, 1)
    ON CONFLICT (guest_id, barista_id) DO UPDATE SET hearts = barista_hearts.hearts + 1, last_at = now()`, [guestId, baristaId]);
  // this month's hearts, for the barista of the month (#65)
  await query(`INSERT INTO player_stats (user_id, stat, n) VALUES ($1, 'hearts_' || to_char(now(), 'YYYY-MM'), 1)
    ON CONFLICT (user_id, stat) DO UPDATE SET n = player_stats.n + 1`, [baristaId]).catch(() => {});
}

function card(o, cafe, it, guestName) {
  return [
    `🧾 **Order #${o.id}** · ${it?.emoji ?? '☕'} ${it?.name ?? o.item}${o.art ? ` · 🎨 ${o.art}` : ''}`,
    `-# for ${guestName} at **${cafe.name ?? 'a café'}**${o.note ? ` · "${o.note}"` : ''} · Airi steps in if nobody takes it`,
  ].join('\n');
}

// Put an order up on every HQ's board (once)
async function publish(client, orderId) {
  const o = (await query("UPDATE orders SET global_at = now() WHERE id = $1 AND status = 'waiting' AND global_at IS NULL RETURNING *", [orderId])).rows[0];
  if (!o) return null;
  const cafe = await require('./cafe').getCafe(o.guild_id);
  const { ITEM } = require('./cafe');
  const npcs = require('./npcs');
  const guestName = o.npc ? `${npcs.NPC[o.npc]?.emoji ?? ''} ${npcs.NPC[o.npc]?.name ?? 'a regular'}`
    : ((u) => u?.globalName ?? u?.displayName ?? u?.username)(await client.users.fetch(o.for_user ?? o.user_id).catch(() => null)) ?? 'a guest';
  const shift = await onShift();
  const fav = o.npc ? null : await favouriteOf(o.for_user ?? o.user_id);
  const posted = [];
  const pic = await require('./decor').itemPicture(o.guild_id, o.item, o.for_user ?? o.user_id).catch(() => null);
  const locale = client.guilds.cache.get(o.guild_id)?.preferredLocale; const HL = require('./hqleague'); // v1.3 #18: guest's language first
  for (const h of HL.byLanguage(await require('./hq').list({ live: true }), locale)) {
    const ch = h.channels?.board ? await client.channels.fetch(h.channels.board).catch(() => null) : null;
    if (!ch) continue;
    // ping the baristas on shift who are in this HQ (and the guest's favourite barista, if they're on shift)
    const here = [];
    for (const uid of shift) if (await ch.guild.members.fetch(uid).catch(() => null)) here.push(uid);
    const ping = here.length ? `-# 🔔 ${here.slice(0, 10).map((u) => `<@${u}>`).join(' ')}${fav && here.includes(fav) ? ' · 💗 a guest of yours' : ''}` : '';
    const msg = await ch.send({
      content: [card(o, cafe, ITEM[o.item], guestName), HL.speaks(h.lang, locale) && h.status !== 'main' ? '-# 🗣️ the guest speaks your HQ\'s language' : '', ping].filter(Boolean).join('\n'),
      components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`order:claim:${o.id}`).setLabel('Claim & brew').setEmoji('🫖').setStyle(ButtonStyle.Success))],
      files: pic ? [pic] : [],
      allowedMentions: { users: here.slice(0, 10) },
    }).catch(() => null);
    if (msg) {
      posted.push(msg);
      await query('INSERT INTO order_boards (order_id, channel_id, message_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [o.id, ch.id, msg.id]);
    }
  }
  return { order: o, posted: posted.length };
}

// Show what happened to the order on every board it's on (claimed, served, cancelled); the buttons go away.
// Finished posts tidy themselves away after a while so the board stays about what's open now.
async function update(client, orderId, line, { done = false } = {}) {
  const rows = (await query('SELECT * FROM order_boards WHERE order_id = $1', [orderId])).rows;
  for (const r of rows) {
    const ch = await client.channels.fetch(r.channel_id).catch(() => null);
    const msg = await ch?.messages.fetch(r.message_id).catch(() => null);
    if (!msg) continue;
    const head = String(msg.content ?? '').split('\n')[0];
    await msg.edit({ content: `${head}\n-# ${line}`, components: [], allowedMentions: { parse: [] } }).catch(() => {});
  }
  if (done && rows.length) await require('./scheduler').schedule('board.tidy', new Date(Date.now() + 10 * 60e3), { id: orderId });
  return rows.length;
}

// Take the order's posts off every board
async function clear(client, orderId) {
  const rows = (await query('DELETE FROM order_boards WHERE order_id = $1 RETURNING *', [orderId])).rows;
  for (const r of rows) {
    const ch = await client.channels.fetch(r.channel_id).catch(() => null);
    await ch?.messages.delete(r.message_id).catch(() => {});
  }
  return rows.length;
}

// What's on the board now (for /counter board and the Activity)
async function open(limit = 15) {
  return (await query(`SELECT * FROM orders WHERE status = 'waiting' AND global_at IS NOT NULL ORDER BY global_at LIMIT $1`, [limit])).rows;
}

function setup() {
  require('./scheduler').on('board.tidy', async (client, { id }) => { await clear(client, id); });
}

module.exports = { OVERFLOW_MS, SHIFT_HOURS, onShift, clockIn, clockOut, isOnShift, favouriteOf, heart, publish, update, clear, open, setup };
