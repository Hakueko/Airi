// v1.3: Airi HQs. The main HQ is Airi's community server; other servers can apply to become Regional HQs.
// An HQ hosts the Barista Academy (run by Airi) and an order board for the global orders. The main HQ's staff
// approve or decline applications; Airi builds the approved HQ's channels and roles and keeps an eye on it.
const { ChannelType, PermissionFlagsBits: P, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { query } = require('../db');
const config = require('../config');

const TRIAL_DAYS = 30;
const MAX_REGIONAL = 5; // at launch; raise it as the world grows
const RULES = { minDays: 30, minActive: 10 }; // Airi there for 30+ days, 10+ people playing in the last week
const QUIET_DAYS = 14; // no graduations and no brews from its members → a warning, then a pause
const LIVE = ['main', 'trial', 'active'];

async function list({ live = false } = {}) {
  const r = await query(`SELECT * FROM hqs ${live ? 'WHERE status = ANY($1)' : ''} ORDER BY (status = 'main') DESC, decided_at`, live ? [LIVE] : []);
  return r.rows;
}
async function get(gid) {
  return (await query('SELECT * FROM hqs WHERE guild_id = $1', [gid])).rows[0] ?? null;
}
const isLive = (h) => Boolean(h && LIVE.includes(h.status));
async function liveHere(gid) { return isLive(await get(gid)); }

// The main HQ is always there (the support server). There's only one: when it moves to another server, the old
// one stops being an HQ.
async function ensureMain(client) {
  const id = config.supportGuildId;
  if (!id) return;
  const g = client.guilds.cache.get(id);
  const old = await query("UPDATE hqs SET status = 'revoked' WHERE status = 'main' AND guild_id <> $1 RETURNING guild_id, name", [id]);
  for (const h of old.rows) await require('./audit').log('hq.revoke', { actor: 'airi', target: h.guild_id, guildId: h.guild_id, data: { note: `the main HQ moved to ${g?.name ?? id}` } }).catch(() => {});
  if (old.rowCount) memberCache.clear();
  await query(`INSERT INTO hqs (guild_id, status, name, decided_at) VALUES ($1, 'main', $2, now())
    ON CONFLICT (guild_id) DO UPDATE SET status = 'main', name = COALESCE($2, hqs.name)`, [id, g?.name ?? 'Airi HQ']);
}

// Is this player in any live HQ? (licences pause while they aren't) · cached for 10 minutes
const memberCache = new Map();
async function memberOfAny(client, uid) {
  const c = memberCache.get(uid);
  if (c && Date.now() - c.at < 10 * 60e3) return c.yes;
  let yes = false;
  for (const h of await list({ live: true })) {
    const g = client.guilds.cache.get(h.guild_id);
    if (g && await g.members.fetch(uid).catch(() => null)) { yes = true; break; }
  }
  memberCache.set(uid, { yes, at: Date.now() });
  return yes;
}

// ---------- building an HQ (channels and roles), for the main HQ and approved Regional HQs ----------
const ROLE_DEFS = {
  head: { name: '👑 Head Barista', color: 0xE8B04B },
  mentor: { name: '🧑‍🏫 Mentor', color: 0x9B7BD4 },
  senior: { name: '⭐ Senior Barista', color: 0xE89A5B },
  barista: { name: '☕ Barista', color: 0xB07A52 },
};
// v1.3 (#74, #73, #19): community roles in the main HQ (given by its staff, not by Airi), and HQ leads for the council
const MAIN_ROLES = {
  lead: { name: '🏛️ HQ Lead', color: 0x6FA8DC }, moderator: { name: '🛡️ Moderator', color: 0x93C47D }, host: { name: '🎉 Event Host', color: 0xF6B26B },
  artist: { name: '🎨 Artist', color: 0xC27BA0 }, helper: { name: '🤝 Helper', color: 0x76A5AF },
};
const FAQ = [
  '☕ **Airi FAQ**',
  '**How do I start?** Use /order in any server with Airi. Your wallet, collection and pets follow you everywhere.',
  '**How do I become a barista?** /academy start in an Airi HQ: lessons, practice brews, a quiz and an exam. Then /counter shift.',
  '**What\'s the World Road?** One road for the whole Airi world. Every brew, order and errand anywhere moves it. See /world road.',
  '**Can my server become an HQ?** After 30 days with Airi and an open café, staff can /hq apply.',
  '**How do I delete my data?** /profile privacy.',
  '**Something wrong?** Ask in this server, a 🤝 Helper will help.',
].join('\n');
const RULES_TEXT = [
  '📜 **The Barista Code** (for everyone in this HQ)',
  '1. Be kind to guests and baristas. Cozy first.',
  '2. Brew honestly: no farming with friends or alts.',
  '3. Notes and postcards are for kind words only.',
  '4. Listen to the HQ staff and the Head Baristas.',
  '-# breaking the code can mean strikes on a licence (3 = suspended for a week)',
].join('\n');
async function build(guild, { main = false } = {}) {
  const h = (await get(guild.id)) ?? {};
  // In Airi's home server everything has its place already ("airi tidy server"): the HQ uses those channels (the
  // market feed goes to #café-news, the devlog to #news…) and the server's own roles, and only makes what's missing
  const home = guild.id === (process.env.HOME_GUILD_ID || config.homeGuildId);
  const tidy = home ? require('../commands/dev/tidy') : null;
  const style = require('./serverstyle');
  const plain = (n) => n.replace(/^[^\p{L}\p{N}]+/u, '').trim(); // "☕ Barista" → "Barista"
  const findRole = (d) => guild.roles.cache.find((r) => r.name === d.name) ?? (home ? style.findRole(guild, plain(d.name)) : null);
  const roles = { ...(h.roles ?? {}) };
  for (const [k, d] of Object.entries(ROLE_DEFS)) {
    if (roles[k] && guild.roles.cache.has(roles[k])) continue;
    roles[k] = (findRole(d) ?? await guild.roles.create({ name: d.name, color: d.color, reason: 'Airi HQ' }).catch(() => null))?.id ?? null;
  }
  const channels = { ...(h.channels ?? {}) };
  const have = (id) => id && guild.channels.cache.has(id);
  let cat = guild.channels.cache.find((c) => c.type === ChannelType.GuildCategory && /airi hq/i.test(c.name)) ?? null;
  const hqCategory = async () => cat ?? (cat = await guild.channels.create({ name: '☕ AIRI HQ', type: ChannelType.GuildCategory, reason: 'Airi HQ' }).catch(() => null));
  const me = guild.members.me.id;
  const readOnly = [
    { id: guild.roles.everyone.id, deny: [P.SendMessages, P.CreatePublicThreads, P.CreatePrivateThreads], allow: [P.ViewChannel, P.ReadMessageHistory] },
    { id: me, allow: [P.ViewChannel, P.SendMessages, P.EmbedLinks, P.AttachFiles, P.ManageMessages] },
  ];
  // true when a new channel was made (so the rules or the FAQ are posted only in a channel of their own)
  const make = async (key, name, topic, overwrites) => {
    if (have(channels[key])) return false;
    const spot = tidy ? tidy.spotFor(guild, name) : {};
    if (spot.channel) { channels[key] = spot.channel.id; return false; }
    const parent = spot.category ?? await hqCategory();
    const ch = await guild.channels.create({ name, type: ChannelType.GuildText, parent: parent?.id, topic, permissionOverwrites: overwrites, reason: 'Airi HQ' }).catch(() => null);
    channels[key] = ch?.id ?? null;
    return Boolean(ch);
  };
  await make('academy', '🎓・barista-academy', 'The Barista Academy: type /academy start here to train for your barista licence', [
    { id: guild.roles.everyone.id, allow: [P.ViewChannel, P.SendMessages, P.UseApplicationCommands, P.ReadMessageHistory] },
    { id: me, allow: [P.ViewChannel, P.SendMessages, P.EmbedLinks, P.AttachFiles] },
  ]);
  await make('board', '🧾・order-board', 'Orders from cafés everywhere: licensed baristas claim and brew them here', readOnly);
  await make('events', '🎉・hq-events', 'Graduations, championships and HQ events', readOnly);
  // v1.3: the Plaza feed and the rules in every HQ (#18); the community channels in the main HQ (#17, #63, #73, #19)
  await make('plaza', '🌍・plaza', 'The Plaza: rare finds, bosses, graduations and milestones from everywhere in the Airi world', readOnly);
  if (await make('rules', '📜・barista-code', 'The Barista Code', readOnly)) await guild.channels.cache.get(channels.rules)?.send({ content: RULES_TEXT }).catch(() => {});
  if (main) {
    for (const [k, d] of Object.entries(MAIN_ROLES)) {
      if (roles[k] && guild.roles.cache.has(roles[k])) continue;
      const found = findRole(d);
      if (!found && home) { roles[k] = null; continue; } // the home server has its own team roles: nothing extra there
      roles[k] = (found ?? await guild.roles.create({ name: d.name, color: d.color, reason: 'Airi HQ' }).catch(() => null))?.id ?? null;
    }
    await make('market', '🧺・market', 'New things on the world market (use /market to buy)', readOnly);
    await make('fame', '🏆・hall-of-fame', 'Champions, baristas of the month, cafés of the week', readOnly);
    await make('devlog', '📓・behind-the-counter', 'The weekly devlog and the public roadmap', readOnly);
    await make('ideas', '💡・recipe-ideas', 'Recipe ideas from players (vote with the buttons; the best join the menu)', readOnly);
    await make('story', '📖・story-club', 'Vote on what happens next to the regulars', readOnly);
    if (await make('faq', '❓・faq', 'Questions and answers', readOnly)) await guild.channels.cache.get(channels.faq)?.send({ content: FAQ }).catch(() => {});
    await make('council', '🏛️・hq-council', 'The council of HQ leads (private)', [
      { id: guild.roles.everyone.id, deny: [P.ViewChannel] },
      ...(roles.lead ? [{ id: roles.lead, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory] }] : []),
      { id: me, allow: [P.ViewChannel, P.SendMessages, P.EmbedLinks, P.AttachFiles] },
    ]);
    await make('applications', '🗂️・hq-applications', 'Applications from servers that want to become an Airi HQ (staff only)', [
      { id: guild.roles.everyone.id, deny: [P.ViewChannel] },
      { id: me, allow: [P.ViewChannel, P.SendMessages, P.EmbedLinks, P.AttachFiles] },
    ]);
  }
  await query('UPDATE hqs SET channels = $2, roles = $3 WHERE guild_id = $1', [guild.id, JSON.stringify(channels), JSON.stringify(roles)]);
  return { channels, roles };
}

// ---------- applying ----------
// What Airi checks by itself before an application goes to the main HQ
async function checks(client, guild) {
  const cafe = await require('./cafe').getCafe(guild.id);
  const days = guild.joinedAt ? (Date.now() - guild.joinedAt.getTime()) / 86400e3 : 0;
  const active = (await query("SELECT count(*)::int AS n FROM branch_members WHERE guild_id = $1 AND last_seen > now() - interval '7 days'", [guild.id])).rows[0].n;
  const nsfw = Number(guild.nsfwLevel ?? 0) === 1 || Number(guild.nsfwLevel ?? 0) === 3; // explicit or age-restricted
  const live = (await list({ live: true })).filter((h) => h.status !== 'main').length;
  const items = [
    { ok: days >= RULES.minDays, text: `Airi has been here ${Math.floor(days)} days (${RULES.minDays}+ needed)` },
    { ok: Boolean(cafe.channel_id && !cafe.popup), text: cafe.popup ? 'the café is still a pop-up (open it with /cafe)' : 'the café is open' },
    { ok: active >= RULES.minActive, text: `${active} people played here this week (${RULES.minActive}+ needed)` },
    { ok: !nsfw, text: nsfw ? 'the server is marked age-restricted' : 'not age-restricted' },
    { ok: live < MAX_REGIONAL, text: live < MAX_REGIONAL ? `${MAX_REGIONAL - live} Regional HQ spot${MAX_REGIONAL - live === 1 ? '' : 's'} open` : 'all Regional HQ spots are taken for now' },
  ];
  return { ok: items.every((x) => x.ok), items };
}

async function applicationsChannel(client) {
  const main = await get(config.supportGuildId);
  const id = main?.channels?.applications;
  return id ? client.channels.fetch(id).catch(() => null) : null;
}

async function apply(client, guild, user, form) {
  const prev = await get(guild.id);
  if (prev && ['applied', 'trial', 'active', 'main'].includes(prev.status)) return { already: prev.status };
  await query(`INSERT INTO hqs (guild_id, status, name, lang, timezone, about, rules_url, lead_id, applied_at)
    VALUES ($1, 'applied', $2, $3, $4, $5, $6, $7, now())
    ON CONFLICT (guild_id) DO UPDATE SET status = 'applied', name = $2, lang = $3, timezone = $4, about = $5, rules_url = $6, lead_id = $7, applied_at = now()`,
  [guild.id, guild.name, form.lang, form.timezone, form.about, form.rules, user.id]);
  const ch = await applicationsChannel(client);
  const c = await checks(client, guild);
  const msg = await ch?.send({
    content: [
      `🗂️ **HQ application · ${guild.name}**`,
      `-# from <@${user.id}> · ${guild.memberCount} members · server ${guild.id}`,
      `-# language: ${form.lang} · timezone: ${form.timezone}${form.rules ? ` · rules: ${form.rules}` : ''}`,
      `> ${form.about.slice(0, 900).replace(/\n/g, '\n> ')}`,
      ...c.items.map((x) => `-# ${x.ok ? '✅' : '⚠️'} ${x.text}`),
    ].join('\n'),
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`hq:approve:${guild.id}`).setLabel('Approve').setEmoji('✅').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`hq:decline:${guild.id}`).setLabel('Decline').setEmoji('✖️').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId(`hq:ask:${guild.id}`).setLabel('Ask a question').setEmoji('💬').setStyle(ButtonStyle.Secondary))],
    allowedMentions: { parse: [] },
  }).catch(() => null);
  if (msg) await query('UPDATE hqs SET review_msg = $2 WHERE guild_id = $1', [guild.id, msg.id]);
  return { ok: true, posted: Boolean(msg) };
}

// Tell the HQ's lead (DM, falling back to the server's café news)
async function tell(client, h, content) {
  const u = h.lead_id ? await client.users.fetch(h.lead_id).catch(() => null) : null;
  const sent = u ? await u.send({ content, allowedMentions: { parse: [] } }).then(() => true).catch(() => false) : false;
  if (!sent) await require('./cafelog').log(client, h.guild_id, { content }).catch(() => {});
}

async function approve(client, gid, by) {
  const h = await get(gid);
  const guild = client.guilds.cache.get(gid);
  if (!h || !guild) return { error: 'That server is gone or Airi isn\'t in it anymore.' };
  await query(`UPDATE hqs SET status = 'trial', decided_at = now(), decided_by = $2, trial_until = now() + make_interval(days => $3) WHERE guild_id = $1`, [gid, by, TRIAL_DAYS]);
  const built = await build(guild).catch((e) => ({ error: e.message }));
  await require('./scheduler').schedule('hq.trial', new Date(Date.now() + TRIAL_DAYS * 86400e3), { gid });
  await tell(client, h, [
    `🎉 **${guild.name} is now an Airi HQ (trial)!**`,
    `-# Airi made ${built.channels?.academy ? `<#${built.channels.academy}>` : 'the Academy channel'}, the order board and the barista roles · members can train for their barista licence with **/academy start**`,
    `-# after ${TRIAL_DAYS} days of being a friendly, active HQ it becomes a full Regional HQ`,
  ].join('\n'));
  memberCache.clear();
  await require('./audit').log('hq.approve', { actor: by, target: gid, guildId: gid });
  require('./plaza').add('hq', `${guild.name} is a new Airi HQ · the Barista Academy is open there`, { guildId: gid }).catch(() => {});
  return { ok: true, built };
}
async function decline(client, gid, by, reason = '') {
  const h = await get(gid);
  if (!h) return { error: 'No application.' };
  await query("UPDATE hqs SET status = 'declined', decided_at = now(), decided_by = $2 WHERE guild_id = $1", [gid, by]);
  await require('./audit').log('hq.decline', { actor: by, target: gid, guildId: gid, data: { note: reason } });
  await tell(client, h, `🗂️ **About your HQ application for ${h.name}**\n-# the Airi team said no for now${reason ? `: ${reason}` : ''} · you can apply again in a month`);
  return { ok: true };
}
async function setStatus(client, gid, status) {
  await query('UPDATE hqs SET status = $2 WHERE guild_id = $1', [gid, status]);
  memberCache.clear();
}

// Every day: trials that ended become full HQs; quiet HQs get a warning, then a pause
async function health(client) {
  for (const h of await list({ live: true })) {
    if (h.status === 'main') continue;
    const busy = (await query(`SELECT
        (SELECT count(*) FROM licences WHERE hq_guild = $1 AND issued_at > now() - make_interval(days => $2))
      + (SELECT count(*) FROM orders o JOIN branch_members b ON b.user_id = o.barista_id AND b.guild_id = $1
         WHERE o.global_at IS NOT NULL AND o.status = 'served' AND o.served_at > now() - make_interval(days => $2)) AS n`, [h.guild_id, QUIET_DAYS])).rows[0].n;
    if (Number(busy) > 0) { if (h.warned_at) await query('UPDATE hqs SET warned_at = NULL WHERE guild_id = $1', [h.guild_id]); continue; }
    if (!h.warned_at) {
      await query('UPDATE hqs SET warned_at = now() WHERE guild_id = $1', [h.guild_id]);
      await tell(client, h, `🌙 **${h.name} has been quiet** · no graduations or global brews in ${QUIET_DAYS} days\n-# an event or a few shifts on the order board keeps the HQ going · otherwise it pauses in 7 days`);
    } else if (Date.now() - new Date(h.warned_at).getTime() > 7 * 86400e3) {
      await setStatus(client, h.guild_id, 'paused');
      await tell(client, h, `⏸️ **${h.name} is paused as an Airi HQ** · it was quiet for too long\n-# ask the Airi team in the main HQ to switch it back on`);
    }
  }
}

// A channel of the main HQ by key (plaza, market, fame, devlog, ideas, story, events, academy…)
async function mainChannel(client, key) {
  const m = (await query("SELECT channels FROM hqs WHERE status = 'main' LIMIT 1")).rows[0];
  const id = m?.channels?.[key];
  return id ? client.channels.fetch(id).catch(() => null) : null;
}
// The same channel in every live HQ (the Plaza feed goes to all of them)
async function allChannels(client, key) {
  const rows = (await list({ live: true })).filter((h) => h.channels?.[key]);
  return (await Promise.all(rows.map((h) => client.channels.fetch(h.channels[key]).catch(() => null)))).filter(Boolean);
}

module.exports = {
  mainChannel, allChannels, MAIN_ROLES, FAQ, RULES_TEXT, TRIAL_DAYS, MAX_REGIONAL, RULES, LIVE, list, get, isLive, liveHere, ensureMain, memberOfAny, build, checks, apply, approve, decline, setStatus, health, applicationsChannel, memberCache };
