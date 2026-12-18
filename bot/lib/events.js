// Server events: rush drops, counting, the weekly game tournament.
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const { WORLD } = require('./world'); // v1.3: players, pets, badges… are global
const { query, getSettings } = require('../db');
const scheduler = require('./scheduler');

// ---------- Weekly tournament: every game win = 1 point; ends Sunday 19:00 UTC ----------
const PRIZES = [150, 90, 50];

function weekEnd(now = new Date()) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 19, 0, 0));
  d.setUTCDate(d.getUTCDate() + ((7 - d.getUTCDay()) % 7)); // this Sunday
  if (d <= now) d.setUTCDate(d.getUTCDate() + 7);           // already past: next Sunday
  return d;
}

async function addPoints(guildId, userId, n = 1) {
  if ((await getSettings(guildId).catch(() => ({}))).tourneyOff) return;
  await query(`INSERT INTO tourney (guild_id, week, user_id, points) VALUES ($1, $2, $3, $4)
    ON CONFLICT (guild_id, week, user_id) DO UPDATE SET points = tourney.points + $4`, [guildId, weekEnd().toISOString(), userId, n]);
}

async function standings(guildId, week = weekEnd().toISOString(), n = 8) {
  return (await query('SELECT user_id, points FROM tourney WHERE guild_id = $1 AND week = $2 ORDER BY points DESC, user_id LIMIT $3', [guildId, week, n])).rows;
}

// Make sure the next "week over" job exists (once)
async function planWeek() {
  const has = await query("SELECT 1 FROM jobs WHERE kind = 'tourney.end' AND NOT done LIMIT 1");
  if (!has.rowCount) await scheduler.schedule('tourney.end', weekEnd(), { week: weekEnd().toISOString() });
}

async function endWeek(client, { week }) {
  const guilds = (await query('SELECT DISTINCT guild_id FROM tourney WHERE week = $1', [week])).rows.map((r) => r.guild_id);
  for (const gid of guilds) {
    try {
      const top = (await standings(gid, week, 3)).filter((r) => r.points > 0);
      if (!top.length) continue;
      const guild = client.guilds.cache.get(gid);
      const names = [];
      for (const [i, r] of top.entries()) {
        await require('./economy').touchWallet(gid, r.user_id);
        await query('UPDATE wallets SET credits = credits + $3 WHERE guild_id = $1 AND user_id = $2', [WORLD, r.user_id, PRIZES[i]]);
        const m = await guild?.members.fetch(r.user_id).catch(() => null);
        names.push(m?.displayName ?? 'a regular');
      }
      await require('./badges').award(gid, top[0].user_id, 'champion').catch(() => {});
      const medal = ['🥇', '🥈', '🥉'];
      await require('./cafelog').log(client, gid, {
        content: [`🏆 **The weekly tournament is over!**`, ...top.map((r, i) => `${medal[i]} <@${r.user_id}> · ${r.points} win${r.points === 1 ? '' : 's'} · +${PRIZES[i]} credits`), '-# A new week starts now. Every game win counts: /tournament'].join('\n'),
        allowedMentions: { users: top.map((r) => r.user_id) },
        airi: `The weekly game tournament just ended. ${names[0]} won it${names[1] ? `, ${names[1]} came second` : ''}${names[2] ? ` and ${names[2]} third` : ''}.`,
      });
    } catch (e) { console.warn('[tourney]', gid, e.message); }
  }
  await planWeek();
}

// ---------- Rush drops: a bag of beans falls during rush hour; first three to grab it win ----------
const DROP = { prizes: [15, 10, 5], openMs: 90_000 };
const drops = new Map(); // message id -> { guildId, grabbed: [userId], until }

async function planDrop(guildId, channelId, rushUntil) {
  if ((await getSettings(guildId).catch(() => ({}))).dropsOff) return;
  const left = new Date(rushUntil) - Date.now();
  if (left < 4 * 60e3) return;
  const at = Date.now() + 60e3 + Math.random() * (left - 3 * 60e3);
  await scheduler.schedule('drop.fall', new Date(at), { guildId, channelId });
}

function dropRow(id, closed) {
  return new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`drop:grab:${id}`)
    .setLabel(closed ? 'All gone' : 'Grab it!').setEmoji('🫘').setStyle(closed ? ButtonStyle.Secondary : ButtonStyle.Success).setDisabled(!!closed));
}

function dropText(d) {
  return ['🫘 **A bag of coffee beans just fell off the shelf!** The first three to grab it get credits.',
    ...d.grabbed.map((u, i) => `-# ${['🥇', '🥈', '🥉'][i]} <@${u}> +${DROP.prizes[i]} credits`)].join('\n');
}

async function fall(client, { guildId, channelId }) {
  const ch = await client.channels.fetch(channelId).catch(() => null);
  if (!ch?.send) return;
  const id = `${Date.now().toString(36)}`;
  const d = { guildId, grabbed: [], until: Date.now() + DROP.openMs };
  const msg = await ch.send({ content: dropText(d), components: [dropRow(id)], allowedMentions: { parse: [] } }).catch(() => null);
  if (!msg) return;
  d.msg = msg; drops.set(id, d);
  setTimeout(() => { if (drops.has(id)) { drops.delete(id); msg.edit({ content: dropText(d) + (d.grabbed.length < 3 ? '\n-# The rest rolled under the counter.' : ''), components: [dropRow(id, true)] }).catch(() => {}); } }, DROP.openMs);
}

async function grab(interaction, [, id]) {
  const d = drops.get(id);
  if (!d || Date.now() > d.until) return interaction.reply({ content: 'Too slow, the beans are gone! 🫘', flags: MessageFlags.Ephemeral });
  if (d.grabbed.includes(interaction.user.id)) return interaction.reply({ content: 'You already grabbed some! Leave a few for the others ☕', flags: MessageFlags.Ephemeral });
  if (d.grabbed.length >= 3) return interaction.reply({ content: 'All gone! 🫘', flags: MessageFlags.Ephemeral });
  const place = d.grabbed.push(interaction.user.id) - 1;
  await require('./economy').touchWallet(d.guildId, interaction.user.id);
  await query('UPDATE wallets SET credits = credits + $3 WHERE guild_id = $1 AND user_id = $2', [WORLD, interaction.user.id, DROP.prizes[place]]);
  const full = d.grabbed.length >= 3;
  if (full) drops.delete(id);
  return interaction.update({ content: dropText(d), components: [dropRow(id, full)], allowedMentions: { parse: [] } });
}

// ---------- Counting ----------
const countCh = new Map(); // guild -> channel id (loaded at start)
const queue = new Map();   // channel -> promise (one number at a time)
const MILESTONE = 100; const MILESTONE_PRIZE = 25;

async function loadCounting() {
  for (const r of (await query('SELECT guild_id, channel_id FROM counting')).rows) countCh.set(r.guild_id, r.channel_id);
}

async function setCounting(guildId, channelId) {
  if (!channelId) { await query('DELETE FROM counting WHERE guild_id = $1', [guildId]); countCh.delete(guildId); return; }
  await query(`INSERT INTO counting (guild_id, channel_id) VALUES ($1, $2)
    ON CONFLICT (guild_id) DO UPDATE SET channel_id = $2, current = 0, last_user = NULL`, [guildId, channelId]);
  countCh.set(guildId, channelId);
}

function onCount(message) {
  if (!message.guild || message.author.bot || countCh.get(message.guild.id) !== message.channel.id) return;
  const m = /^\s*(\d{1,9})\b/.exec(message.content ?? '');
  if (!m) return; // chatting in between is fine
  const n = Number(m[1]);
  const run = (queue.get(message.channel.id) ?? Promise.resolve()).then(() => count(message, n)).catch((e) => console.warn('[counting]', e.message));
  queue.set(message.channel.id, run);
}

async function count(message, n) {
  const gid = message.guild.id; const uid = message.author.id;
  const ok = await query(`UPDATE counting SET current = $2, last_user = $3,
      best = GREATEST(best, $2), best_at = CASE WHEN $2 > best THEN now() ELSE best_at END
    WHERE guild_id = $1 AND current = $2 - 1 AND last_user IS DISTINCT FROM $3 RETURNING best`, [gid, n, uid]);
  if (ok.rowCount) {
    if (n % MILESTONE === 0) {
      await require('./economy').touchWallet(gid, uid);
      await query('UPDATE wallets SET credits = credits + $3 WHERE guild_id = $1 AND user_id = $2', [WORLD, uid, MILESTONE_PRIZE]);
      await message.react('🎉').catch(() => {});
      return message.reply({ content: `🎉 **${n}!** +${MILESTONE_PRIZE} credits for ${message.member?.displayName ?? 'you'}. Keep going!`, allowedMentions: { parse: [] } }).catch(() => {});
    }
    return message.react('✅').catch(() => {});
  }
  const st = (await query('SELECT current, last_user, best FROM counting WHERE guild_id = $1', [gid])).rows[0];
  if (!st) return;
  const why = st.last_user === uid && n === st.current + 1 ? 'counted twice in a row' : `said **${n}**, but the next number was **${st.current + 1}**`;
  await query('UPDATE counting SET current = 0, last_user = NULL WHERE guild_id = $1', [gid]);
  await message.react('❌').catch(() => {});
  return message.reply({ content: `☕ Oh no, **${message.member?.displayName ?? 'someone'}** ${why}. We got to **${st.current}**! Start again from **1**.\n-# Best so far: ${st.best}`, allowedMentions: { parse: [] } }).catch(() => {});
}

module.exports = { PRIZES, DROP, weekEnd, addPoints, standings, planWeek, endWeek, planDrop, fall, grab, loadCounting, setCounting, onCount, countCh };
