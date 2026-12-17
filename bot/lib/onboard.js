// First steps in a new server, so a café actually gets opened:
//  1. a welcome post in the server with "Set up for me" (one click: channels, Barista role, café opened)
//  2. a DM to whoever added Airi (from the audit log) and to the owner
//  3. one reminder a day later if the café still isn't set up, then never again
//  4. every "the café isn't open yet" reply gets the same one-click button for admins
//  5. "airi setup stats" (owner line) shows how many servers got their café going
const path = require('node:path');
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, AttachmentBuilder, PermissionFlagsBits: P, MessageFlags, AuditLogEvent } = require('discord.js');
const { query } = require('../db');
const scheduler = require('./scheduler');

const REMIND_AFTER = 24 * 3600e3;
const isAdmin = (i) => Boolean(i.memberPermissions?.has(P.ManageGuild));
const buttons = (disabled = false) => new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId('onboard:setup').setLabel('Set up for me').setEmoji('☕').setStyle(ButtonStyle.Success).setDisabled(disabled),
  new ButtonBuilder().setCustomId('onboard:show').setLabel('Show me first').setEmoji('👀').setStyle(ButtonStyle.Secondary).setDisabled(disabled));
const picture = () => new AttachmentBuilder(path.join(__dirname, '..', 'assets', 'grand_opening.png'), { name: 'airi-cafe.png' });

function welcomeText(guild, inviterId) {
  return [
    `☕ **Hi, I'm Airi!** Thanks for bringing me to **${guild.name}**${inviterId ? `, <@${inviterId}>` : ''}.`,
    '-# I turn your server into a cozy café: members order drinks, baristas brew them, regulars drop by, plus pets, games and more',
    '-# **Admins:** press **Set up for me** and I\'ll make the café channels and the Barista role and open the doors · it takes a few seconds',
    '-# rather look around first? **Show me first** opens the setup panel · everything is explained in /help',
  ].join('\n');
}

// A channel Airi can post in: the system channel, else the first text channel she can write to
function postChannel(guild) {
  const me = guild.members.me;
  const ok = (c) => c && c.isTextBased?.() && !c.isThread?.() && c.type !== 5 && c.permissionsFor?.(me)?.has?.([P.ViewChannel, P.SendMessages, P.AttachFiles]);
  if (ok(guild.systemChannel)) return guild.systemChannel;
  return [...guild.channels.cache.values()].filter(ok).sort((a, b) => (a.rawPosition ?? a.position ?? 0) - (b.rawPosition ?? b.position ?? 0))[0] ?? null;
}

// Who added Airi (needs View Audit Log; null when Airi can't see it)
async function inviterOf(guild) {
  const logs = await guild.fetchAuditLogs({ type: AuditLogEvent.BotAdd, limit: 5 }).catch(() => null);
  const e = logs?.entries?.find?.((x) => x.target?.id === guild.client.user.id && Date.now() - x.createdTimestamp < 10 * 60e3);
  return e?.executor ?? null;
}

async function cafeReady(gid) {
  const c = (await query('SELECT is_open FROM cafes WHERE guild_id = $1', [gid])).rows[0];
  return Boolean(c?.is_open);
}

async function onJoin(guild) {
  if (await cafeReady(guild.id)) return; // a café from before: nothing to set up
  const inviter = await inviterOf(guild);
  // the DMs: whoever added Airi, and the owner (once each, never in the server: the post below covers that)
  const help = require('../commands/utility/help');
  if (inviter && !inviter.bot) await help.welcomeOwner(guild, inviter, { channel: false }).catch(() => null);
  if (!inviter || inviter.id !== guild.ownerId) await help.welcomeOwner(guild, null, { channel: false, invitedBy: inviter && !inviter.bot ? (inviter.globalName ?? inviter.displayName ?? inviter.username) : null }).catch(() => null);
  // the welcome post in the server
  const ch = postChannel(guild);
  let msg = null;
  if (ch) {
    msg = await ch.send({ content: welcomeText(guild, inviter?.id), files: [picture()], components: [buttons()], allowedMentions: { users: inviter ? [inviter.id] : [] } }).catch((e) => { console.warn('[onboard] welcome', e.message); return null; });
  }
  await query(`INSERT INTO onboarding (guild_id, channel_id, message_id, inviter_id) VALUES ($1, $2, $3, $4)
    ON CONFLICT (guild_id) DO UPDATE SET channel_id = $2, message_id = $3, inviter_id = $4, joined_at = now(), reminded = false, done_at = NULL`,
  [guild.id, msg ? ch.id : null, msg?.id ?? null, inviter?.id ?? null]);
  if (msg) await scheduler.schedule('onboard.remind', new Date(Date.now() + REMIND_AFTER), { guildId: guild.id });
}

// The one reminder, a day later, only if the café still isn't open
async function remind(client, { guildId }) {
  const row = (await query('SELECT * FROM onboarding WHERE guild_id = $1', [guildId])).rows[0];
  if (!row || row.reminded || row.done_at || !row.channel_id) return;
  const guild = client.guilds.cache.get(guildId);
  if (!guild || await cafeReady(guildId)) return;
  await query('UPDATE onboarding SET reminded = true WHERE guild_id = $1', [guildId]);
  const ch = await client.channels.fetch(row.channel_id).catch(() => null);
  await ch?.send({
    content: ['☕ **Your café is still waiting!**', '-# an admin can press **Set up for me** and it\'s open in a few seconds · this is my only reminder'].join('\n'),
    components: [buttons()], allowedMentions: { parse: [] },
  }).catch(() => {});
}

// "Set up for me": the /start setup and opening, in one click
async function setupNow(interaction) {
  const g = interaction.guild;
  const start = require('../commands/cafe/start');
  const { getCafe, saveCafe } = require('./cafe');
  let cafe = await getCafe(g.id);
  const r = await start.autoSetup(g, cafe);
  cafe = r.cafe;
  if (!cafe.name || !cafe.channel_id) return { ok: false, note: r.note };
  const ch = await g.channels.fetch(cafe.channel_id).catch(() => null);
  if (!ch) return { ok: false, note: r.note };
  if (!cafe.is_open) {
    cafe = await saveCafe(g.id, { is_open: true, opened_at: cafe.opened_at ?? new Date() });
    await ch.send(start.grandOpening(cafe)).catch(() => {});
  }
  return { ok: true, cafe, ch, note: r.note };
}

async function onButton(interaction, action) {
  if (!interaction.guild) return;
  if (!isAdmin(interaction)) {
    return interaction.reply({ content: '🔒 **Only admins can set up the café**\n-# someone with **Manage Server** can press this · ask one of them!', flags: MessageFlags.Ephemeral });
  }
  if (action === 'show') {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const start = require('../commands/cafe/start');
    return interaction.editReply(await start.panel(interaction.guild, await require('./cafe').getCafe(interaction.guildId)));
  }
  if (action === 'setup') {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const r = await setupNow(interaction);
    if (!r.ok) return interaction.editReply({ content: r.note || '⚠️ I couldn\'t set it up. Try **/start** to pick the channels by hand.' });
    await query(`INSERT INTO onboarding (guild_id, done_at, done_by, done_how) VALUES ($1, now(), $2, 'button')
      ON CONFLICT (guild_id) DO UPDATE SET done_at = COALESCE(onboarding.done_at, now()), done_by = COALESCE(onboarding.done_by, $2), done_how = COALESCE(onboarding.done_how, 'button')`, [interaction.guildId, interaction.user.id]);
    // the welcome post: the buttons go grey, with who set it up
    if (interaction.message?.editable !== false && interaction.message?.author?.id === interaction.client.user.id) {
      await interaction.message.edit({ content: `${interaction.message.content.split('\n')[0]}\n-# ✅ set up by ${interaction.user} · the café is open in ${r.ch}`, components: [buttons(true)], allowedMentions: { parse: [] } }).catch(() => {});
    }
    return interaction.editReply({ content: [`🎉 **${r.cafe.name} is open!**`, `-# the Grand Opening is in ${r.ch} · give the **Barista** role to the people who should brew · change anything with /start`].join('\n') });
  }
}

// "The café isn't open yet" anywhere: admins get the buttons, members are told to ask an admin
function closedHook(target, payload) {
  const { closedText } = require('./cafe');
  if (!payload || typeof payload !== 'object' || payload.components?.length) return payload;
  if (typeof payload.content !== 'string' || !payload.content.startsWith(closedText)) return payload;
  if (!target?.isRepliable?.() && !target?.memberPermissions) return payload; // only interaction replies
  if (isAdmin(target)) {
    return { ...payload, content: '☕ **The café isn\'t open yet**\n-# set it up in one click, or look around first with **Show me first**', components: [buttons()] };
  }
  return { ...payload, content: '☕ **The café isn\'t open yet**\n-# ask an admin to set it up: it only takes one click' };
}

// Mark cafés opened through /start too, so the stats know
async function markDone(gid, how = 'start') {
  await query(`INSERT INTO onboarding (guild_id, done_at, done_how) VALUES ($1, now(), $2)
    ON CONFLICT (guild_id) DO UPDATE SET done_at = COALESCE(onboarding.done_at, now()), done_how = COALESCE(onboarding.done_how, $2)`, [gid, how]).catch(() => {});
}

// "airi setup stats": where each server Airi is in stands
async function stats(client) {
  const ids = [...client.guilds.cache.keys()];
  if (!ids.length) return '📊 No servers yet.';
  const cafes = new Map((await query(`SELECT c.guild_id, c.is_open, c.name, c.channel_id,
      (SELECT count(*)::int FROM orders o WHERE o.guild_id = c.guild_id AND o.created_at > now() - interval '7 days') AS week
    FROM cafes c WHERE c.guild_id = ANY($1)`, [ids])).rows.map((r) => [r.guild_id, r]));
  const ob = new Map((await query('SELECT * FROM onboarding WHERE guild_id = ANY($1)', [ids])).rows.map((r) => [r.guild_id, r]));
  let never = 0; let closed = 0; let quiet = 0; let active = 0;
  for (const id of ids) {
    const c = cafes.get(id);
    if (!c || !c.channel_id) never += 1;
    else if (!c.is_open) closed += 1;
    else if (!c.week) quiet += 1;
    else active += 1;
  }
  const recent = [...ob.values()].filter((r) => Date.now() - new Date(r.joined_at) < 7 * 86400e3 && r.message_id);
  const recentDone = recent.filter((r) => cafes.get(r.guild_id)?.is_open).length;
  const byButton = [...ob.values()].filter((r) => r.done_how === 'button').length;
  const pct = (n) => `${Math.round((n / ids.length) * 100)}%`;
  return [
    `📊 **Café setup** · ${ids.length} servers`,
    `-# ☕ **active** (orders this week) · ${active} · ${pct(active)}`,
    `-# 💤 **open but quiet** (no orders in 7 days) · ${quiet} · ${pct(quiet)}`,
    `-# 🔒 **set up but closed** · ${closed} · ${pct(closed)}`,
    `-# ❔ **never set up** · ${never} · ${pct(never)}`,
    `-# new this week: ${recent.length} welcomed · ${recentDone} opened their café · ${byButton} opened with the Set up button so far`,
  ].join('\n');
}

module.exports = { onJoin, remind, onButton, closedHook, markDone, stats, welcomeText, postChannel, inviterOf };
