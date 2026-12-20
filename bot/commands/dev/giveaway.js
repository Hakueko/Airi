// Giveaways in Airi's home server, run with owner lines typed there:
//   airi giveaway setup          the #giveaway channel (read-only, under Start here, after news) with a pinned guide
//   airi giveaway start [prize]  posts the entry message with a Join button; Airi draws 3 winners in 7 days
//                                (prize: "Discord Nitro" if left out)
//   airi giveaway start at 100 [prize]  a "coming soon" post with a member counter; when the server reaches 100
//                                members the giveaway opens by itself (and Airi says so in the chat)
//   airi giveaway end            draws the winners now
//   airi giveaway reroll [@user] one new winner (in place of @user, if named): for a prize nobody claims
//   airi giveaway cancel         stops the open giveaway, nobody wins
//   airi giveaway status         entries and time left
// The draw is a scheduler job ("giveaway.end"), so it survives restarts and deploys. Winners are drawn at random
// (crypto.randomInt) from everyone who pressed Join and is still in the server. Airi doesn't hand out the prize
// herself: the winners open a ticket and the owner gifts it.
const crypto = require('node:crypto');
const { ChannelType, PermissionFlagsBits: P, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { query } = require('../../db');
const scheduler = require('../../lib/scheduler');
const style = require('../../lib/serverstyle');

const LINE = /^airi,?\s+giveaway\s+(setup|start|end|reroll|cancel|status)\b\s*(.*)$/i;
const WINNERS = 3;
const DAYS = 7;
const MIN_ACCOUNT_DAYS = 7; // brand-new accounts can't join: keeps alts out
const START_CAT = ['starthere', 'infowelcome'];
const norm = (n) => String(n ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const ts = (d, f) => `<t:${Math.floor(new Date(d).getTime() / 1000)}:${f}>`;
const findText = (guild, names) => guild.channels.cache.find((c) => c.type === ChannelType.GuildText && names.includes(norm(c.name)));
const tickets = (guild) => findText(guild, ['tickets']);
const isHome = (gid) => require('../../lib/airihome').isHome(gid);

function guideText(guild) {
  const t = tickets(guild);
  return [
    '🎁 **Giveaways**',
    '-# little gifts from the café, now and then · Airi runs every draw herself',
    '',
    '**how it works**',
    '🎁 press **Join** on the giveaway post, that\'s all',
    '🍀 one entry each, so everyone has the same chance',
    '🎲 when the time is up, Airi picks the winners at random and pings them here',
    `🎫 winners open a ticket in ${t ?? '#tickets'} within **48 hours** to claim, or a new winner is drawn`,
    '',
    '**the small print**',
    `-# you need to still be in the server when Airi draws · accounts younger than ${MIN_ACCOUNT_DAYS} days can't join · alt accounts are removed`,
  ].join('\n');
}

function bar(now, goal) {
  const f = Math.max(0, Math.min(10, Math.floor((now / goal) * 10)));
  return `${'▰'.repeat(f)}${'▱'.repeat(10 - f)}`;
}
function postText(g, count, guild) {
  const t = tickets(guild);
  if (g.state === 'waiting') {
    const now = guild?.memberCount ?? 0;
    return [
      `🎁 **${g.prize} giveaway** · coming soon`,
      `-# ${g.winners} winners · drawn by Airi at random`,
      '',
      `🌱 opens when the café reaches **${g.target_members} members**`,
      `\`${bar(now, g.target_members)}\` ${Math.min(now, g.target_members)} / ${g.target_members}`,
      '',
      `-# invite a friend to get there sooner · ${require('../../config').supportUrl}`,
    ].join('\n');
  }
  if (g.state === 'cancelled') return `🎁 **${g.prize} giveaway**\n-# this giveaway was cancelled · thanks to everyone who joined 🤎`;
  if (g.state === 'ended') {
    const w = g.winner_ids.length ? g.winner_ids.map((id) => `<@${id}>`).join(' · ') : 'nobody this time';
    return [`🎁 **${g.prize} giveaway** · ended`, `🏆 ${w}`, `-# ${count} entered · ended ${ts(g.ends_at, 'f')}`].join('\n');
  }
  return [
    `🎁 **${g.prize} giveaway**`,
    `-# ${g.winners} winners · drawn by Airi at random`,
    '',
    '🎁 press **Join** below, that\'s all',
    '🍀 one entry each, everyone has the same chance',
    `⏳ ends ${ts(g.ends_at, 'F')} · ${ts(g.ends_at, 'R')}`,
    '',
    `-# ${count} entered · you must still be in the server at the draw · winners claim in ${t ?? '#tickets'}`,
  ].join('\n');
}
const joinRow = (id, off = false) => new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId(`ga:join:${id}`).setEmoji('🎁').setLabel('Join').setStyle(ButtonStyle.Success).setDisabled(off));
const entries = async (id) => (await query('SELECT count(*)::int AS n FROM giveaway_entries WHERE giveaway_id = $1', [id])).rows[0].n;
const latest = async (guildId, states) => (await query('SELECT * FROM giveaways WHERE guild_id = $1 AND state = ANY($2) ORDER BY id DESC LIMIT 1', [guildId, states])).rows[0];

async function postMessage(client, g) {
  const ch = await client.channels.fetch(g.channel_id).catch(() => null);
  return ch && g.message_id ? ch.messages.fetch(g.message_id).catch(() => null) : null;
}
// keep the entry count on the post fresh, at most one edit every 15 seconds per giveaway
const refreshAt = new Map();
async function refresh(client, id, now = false) {
  const wait = (refreshAt.get(id) ?? 0) - Date.now();
  if (!now && wait > 0) return;
  refreshAt.set(id, Date.now() + 15e3);
  if (!now) setTimeout(() => refresh(client, id, true).catch(() => {}), 15e3).unref?.();
  const g = (await query('SELECT * FROM giveaways WHERE id = $1', [id])).rows[0];
  const msg = g && await postMessage(client, g);
  if (msg) await msg.edit({ content: postText(g, await entries(id), msg.guild), components: [joinRow(id, g.state !== 'open')], allowedMentions: { parse: [] } }).catch(() => {});
}

async function setupChannel(guild) {
  const me = guild.members.me;
  if (!me.permissions.has(P.ManageChannels)) throw new Error('I need **Manage Channels** for this.');
  await guild.channels.fetch();
  const everyone = guild.roles.everyone.id;
  const perms = [
    { id: everyone, allow: [P.ViewChannel, P.ReadMessageHistory], deny: [P.SendMessages, P.CreatePublicThreads, P.CreatePrivateThreads, P.AddReactions] },
    { id: me.id, allow: [P.ViewChannel, P.SendMessages, P.ManageMessages, P.ReadMessageHistory, P.MentionEveryone] },
  ];
  const cat = guild.channels.cache.find((c) => c.type === ChannelType.GuildCategory && START_CAT.includes(norm(c.name)));
  const styled = /⌦/.test(cat?.name ?? '');
  const name = styled ? style.decorate(1, 3, 'giveaway', '🤎') : '🎁・giveaway';
  const topic = 'Little gifts from the café · press Join on the post · Airi draws the winners at random 🎁';
  let ch = findText(guild, ['giveaway', 'giveaways']);
  let made = false;
  if (!ch) {
    ch = await guild.channels.create({ name, type: ChannelType.GuildText, parent: cat?.id, topic, permissionOverwrites: perms, reason: 'Airi giveaway' })
      .catch(() => guild.channels.create({ name: name.replace(/\s/g, '-'), type: ChannelType.GuildText, parent: cat?.id, topic, permissionOverwrites: perms, reason: 'Airi giveaway' }));
    made = true;
    const news = cat && guild.channels.cache.find((c) => c.parentId === cat.id && c.type === ChannelType.GuildText && ['news', 'announcements'].includes(norm(c.name)));
    if (news) await ch.setPosition(news.position + 1).catch(() => {});
  } else {
    await ch.setTopic(topic).catch(() => {});
    await ch.permissionOverwrites.set(perms).catch(() => {});
  }
  const text = guideText(guild);
  const pins = await ch.messages.fetchPinned().catch(() => null);
  const old = pins?.find((m) => m.author.id === me.id && m.content.startsWith('🎁 **Giveaways**'));
  if (old) await old.edit({ content: text, allowedMentions: { parse: [] } });
  else { const m = await ch.send({ content: text, allowedMentions: { parse: [] } }); await m.pin().catch(() => {}); }
  return { ch, made };
}

async function start(guild, prize, target = null) {
  if (await latest(guild.id, ['open', 'waiting'])) throw new Error('A giveaway is already running · `airi giveaway end` or `airi giveaway cancel` first.');
  const { ch } = await setupChannel(guild);
  const waiting = target && guild.memberCount < target;
  const endsAt = new Date(Date.now() + DAYS * 86400e3);
  const g = (await query('INSERT INTO giveaways (guild_id, channel_id, prize, winners, ends_at, state, target_members) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *',
    [guild.id, ch.id, prize, WINNERS, endsAt, waiting ? 'waiting' : 'open', target])).rows[0];
  const msg = await ch.send({ content: postText(g, 0, guild), components: waiting ? [] : [joinRow(g.id)], allowedMentions: { parse: [] } });
  await query('UPDATE giveaways SET message_id = $2 WHERE id = $1', [g.id, msg.id]);
  if (!waiting) await scheduler.schedule('giveaway.end', endsAt, { id: g.id });
  return { g, ch, msg, waiting };
}

// a member joined or left: open the waiting giveaway once the server is big enough, else move its counter
const counterAt = new Map();
async function members(guild) {
  const w = (await query("SELECT * FROM giveaways WHERE guild_id = $1 AND state = 'waiting' ORDER BY id DESC LIMIT 1", [guild.id])).rows[0];
  if (!w) return null;
  if (guild.memberCount >= w.target_members) {
    const endsAt = new Date(Date.now() + DAYS * 86400e3);
    const g = (await query("UPDATE giveaways SET state = 'open', ends_at = $2 WHERE id = $1 AND state = 'waiting' RETURNING *", [w.id, endsAt])).rows[0];
    if (!g) return null; // someone else opened it a moment ago
    await scheduler.schedule('giveaway.end', endsAt, { id: g.id });
    const msg = await postMessage(guild.client, g);
    if (msg) await msg.edit({ content: postText(g, 0, guild), components: [joinRow(g.id)], allowedMentions: { parse: [] } }).catch(() => {});
    const chat = guild.channels.cache.get(require('../../config').homeChannels?.chat);
    const where = msg?.url ?? `<#${g.channel_id}>`;
    await chat?.send({ content: `🎉 **we're ${g.target_members}!** thank you all 🤎\nthe **${g.prize} giveaway** is open: ${g.winners} winners, drawn ${ts(endsAt, 'R')} · press Join here → ${where}`, allowedMentions: { parse: [] } }).catch(() => {});
    return 'opened';
  }
  if ((counterAt.get(w.id) ?? 0) > Date.now()) return 'waiting';
  counterAt.set(w.id, Date.now() + 30e3); // the counter moves at most every 30 seconds
  const msg = await postMessage(guild.client, w);
  if (msg) await msg.edit({ content: postText(w, 0, guild), components: [], allowedMentions: { parse: [] } }).catch(() => {});
  return 'waiting';
}

// shuffled entrants who are still in the server (and aren't excluded), up to n
async function pick(guild, id, n, exclude = []) {
  const all = (await query('SELECT user_id FROM giveaway_entries WHERE giveaway_id = $1', [id])).rows.map((r) => r.user_id).filter((u) => !exclude.includes(u));
  for (let i = all.length - 1; i > 0; i -= 1) { const j = crypto.randomInt(i + 1); [all[i], all[j]] = [all[j], all[i]]; }
  const out = [];
  for (const u of all) {
    if (out.length >= n) break;
    if (await guild.members.fetch(u).catch(() => null)) out.push(u);
  }
  return out;
}

async function draw(client, id) {
  const g = (await query("UPDATE giveaways SET state = 'ended', ends_at = LEAST(ends_at, now()) WHERE id = $1 AND state = 'open' RETURNING *", [id])).rows[0];
  if (!g) return null; // already drawn or cancelled
  const guild = await client.guilds.fetch(g.guild_id).catch(() => null);
  if (!guild) return null;
  const winners = await pick(guild, g.id, g.winners);
  await query('UPDATE giveaways SET winner_ids = $2 WHERE id = $1', [g.id, winners]);
  g.winner_ids = winners;
  const count = await entries(g.id);
  const msg = await postMessage(client, g);
  if (msg) await msg.edit({ content: postText(g, count, guild), components: [joinRow(g.id, true)], allowedMentions: { parse: [] } }).catch(() => {});
  const ch = msg?.channel ?? await client.channels.fetch(g.channel_id).catch(() => null);
  const t = tickets(guild);
  const text = winners.length
    ? [`🎉 **the ${g.prize} giveaway is over!**`, `congrats ${winners.map((u) => `<@${u}>`).join(', ')} 🤎`,
      `-# ${count} entered · open a ticket in ${t ?? '#tickets'} within 48 hours to claim your prize`].join('\n')
    : `🎁 **the ${g.prize} giveaway is over** · nobody joined this time, so nobody wins 🥲`;
  if (ch) await (msg ? msg.reply({ content: text, allowedMentions: { users: winners } }) : ch.send({ content: text, allowedMentions: { users: winners } })).catch(() => {});
  return { g, winners, count };
}

async function reroll(client, guild, replace) {
  const g = await latest(guild.id, ['ended']);
  if (!g) throw new Error('There\'s no finished giveaway to reroll.');
  const [won] = await pick(guild, g.id, 1, g.winner_ids);
  if (!won) throw new Error('Everyone who joined has already won · nobody left to draw.');
  const list = replace && g.winner_ids.includes(replace) ? g.winner_ids.map((u) => (u === replace ? won : u)) : [...g.winner_ids, won];
  await query('UPDATE giveaways SET winner_ids = $2 WHERE id = $1', [g.id, list]);
  g.winner_ids = list;
  const msg = await postMessage(client, g);
  if (msg) await msg.edit({ content: postText(g, await entries(g.id), guild), components: [joinRow(g.id, true)], allowedMentions: { parse: [] } }).catch(() => {});
  const ch = msg?.channel ?? await client.channels.fetch(g.channel_id).catch(() => null);
  const t = tickets(guild);
  await ch?.send({ content: `🎲 **a new winner for the ${g.prize} giveaway:** <@${won}> 🤎\n-# open a ticket in ${t ?? '#tickets'} within 48 hours to claim`, allowedMentions: { users: [won] } }).catch(() => {});
  return won;
}

async function onButton(interaction, [action, idS]) {
  const id = Number(idS);
  const g = (await query('SELECT * FROM giveaways WHERE id = $1', [id])).rows[0];
  if (!g || g.state !== 'open') return interaction.reply({ content: '⏳ This giveaway is already over.', ephemeral: true });
  if (action === 'leave') {
    await query('DELETE FROM giveaway_entries WHERE giveaway_id = $1 AND user_id = $2', [id, interaction.user.id]);
    refresh(interaction.client, id).catch(() => {});
    return interaction.update({ content: '🍃 You left the giveaway. Press **Join** again any time before it ends.', components: [] });
  }
  if (interaction.user.bot) return interaction.reply({ content: '🤖 Bots can\'t join.', ephemeral: true });
  if (Date.now() - interaction.user.createdTimestamp < MIN_ACCOUNT_DAYS * 86400e3) {
    return interaction.reply({ content: `🌱 Your account is a little too new for giveaways · come back when it's ${MIN_ACCOUNT_DAYS} days old!`, ephemeral: true });
  }
  const r = await query('INSERT INTO giveaway_entries (giveaway_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [id, interaction.user.id]);
  if (!r.rowCount) {
    return interaction.reply({ content: `🎁 You're already in! Airi draws ${ts(g.ends_at, 'R')}.`, ephemeral: true,
      components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`ga:leave:${id}`).setLabel('Leave the giveaway').setStyle(ButtonStyle.Secondary))] });
  }
  refresh(interaction.client, id).catch(() => {});
  return interaction.reply({ content: `🍀 You're in! Airi draws the winners ${ts(g.ends_at, 'R')} · good luck 🤎`, ephemeral: true });
}

async function owner(message, m) {
  const { guild, client } = message;
  const action = m[1].toLowerCase(); const arg = m[2].trim();
  const reply = await message.reply({ content: '🎁 one moment…', allowedMentions: { parse: [] } }).catch(() => null);
  const say = (c) => reply?.edit({ content: c, allowedMentions: { parse: [] } }).catch(() => {});
  try {
    if (action === 'setup') {
      const { ch, made } = await setupChannel(guild);
      return say(`🎁 ${made ? 'made' : 'refreshed'} ${ch} with its pinned guide\n-# \`airi giveaway start\` posts a ${WINNERS}-winner Nitro giveaway that ends in ${DAYS} days`);
    }
    if (action === 'start') {
      const at = /^at\s+(\d+)\s*(.*)$/i.exec(arg);
      if (at) {
        const goal = Number(at[1]);
        const { g, ch, msg, waiting } = await start(guild, at[2].trim() || 'Discord Nitro', goal);
        if (waiting) return say(`🌱 **${g.prize} giveaway** waits in ${ch} · it opens by itself at **${goal} members** (now ${guild.memberCount}) and ends 7 days later\n-# ${msg.url}`);
        return say(`🎁 you already have ${guild.memberCount} members, so the **${g.prize} giveaway is live** in ${ch} · Airi draws ${ts(g.ends_at, 'F')}\n-# ${msg.url}`);
      }
      const { g, ch, msg } = await start(guild, arg || 'Discord Nitro');
      return say(`🎁 **${g.prize} giveaway is live** in ${ch} · ${WINNERS} winners · Airi draws ${ts(g.ends_at, 'F')}\n-# ${msg.url}`);
    }
    if (action === 'end') {
      if (await latest(guild.id, ['waiting'])) return say('🌱 The giveaway hasn\'t opened yet · it opens by itself at its member goal (or `airi giveaway cancel`).');
      const g = await latest(guild.id, ['open']);
      if (!g) return say('🎁 There\'s no giveaway running.');
      const r = await draw(client, g.id);
      return say(r?.winners.length ? `🎉 drawn! ${r.winners.map((u) => `<@${u}>`).join(', ')} · ${r.count} entered` : '🎁 ended · nobody had joined');
    }
    if (action === 'reroll') {
      const won = await reroll(client, guild, message.mentions.users.first()?.id);
      return say(`🎲 new winner: <@${won}>`);
    }
    if (action === 'cancel') {
      const g = (await query("UPDATE giveaways SET state = 'cancelled' WHERE id = (SELECT id FROM giveaways WHERE guild_id = $1 AND state IN ('open', 'waiting') ORDER BY id DESC LIMIT 1) RETURNING *", [guild.id])).rows[0];
      if (!g) return say('🎁 There\'s no giveaway running.');
      const msg = await postMessage(client, g);
      if (msg) await msg.edit({ content: postText(g, 0, guild), components: [], allowedMentions: { parse: [] } }).catch(() => {});
      return say(`🎁 the ${g.prize} giveaway is cancelled · nobody wins`);
    }
    const g = await latest(guild.id, ['waiting', 'open', 'ended']);
    if (!g) return say('🎁 No giveaways yet · `airi giveaway start` posts one.');
    if (g.state === 'waiting') return say(`🌱 **${g.prize}** · waiting · ${guild.memberCount} / ${g.target_members} members`);
    return say(`🎁 **${g.prize}** · ${g.state} · ${await entries(g.id)} entered · ${g.state === 'open' ? `draws ${ts(g.ends_at, 'R')}` : `winners: ${g.winner_ids.map((u) => `<@${u}>`).join(', ') || 'none'}`}`);
  } catch (e) { console.error('[giveaway]', e); return say(`⚠️ ${e.message}`); }
}

module.exports = {
  LINE, guideText, postText, _draw: draw, _start: start, _pick: pick, _onButton: onButton, _members: members,
  components: { ga: (interaction, parts) => onButton(interaction, parts) },
  setup(client) {
    scheduler.on('giveaway.end', async (c, { id }) => { await draw(c, id); });
    client.on('messageCreate', async (message) => {
      const t = message.content?.trim(); const m = t && LINE.exec(t);
      if (!m || !message.guild || message.author.bot) return;
      if (!(await require('./showroom').ownerIds(client).catch(() => [])).includes(message.author.id)) return;
      if (!isHome(message.guild.id)) { await message.reply({ content: '🎁 Giveaways only run in my home café.', allowedMentions: { parse: [] } }).catch(() => {}); return; }
      await owner(message, m);
    });
    const count = (member) => { if (isHome(member.guild.id)) members(member.guild).catch((e) => console.warn('[giveaway] members', e.message)); };
    client.on('guildMemberAdd', count);
    client.on('guildMemberRemove', count);
    client.once('ready', async (c) => { // people may have joined while Airi was away
      const home = c.guilds.cache.get(require('../../lib/airihome').HOME());
      if (home) members(home).catch(() => {});
    });
  },
};
