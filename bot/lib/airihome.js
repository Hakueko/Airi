// v1.3.2: Airi at home. In her own community server (config.homeGuildId) Airi is part of the staff and keeps the
// place alive by herself. Nowhere else: every function here checks the server first.
//   greet      a short personal welcome in the chat for every new member, and a reply to their introduction
//   help       answers questions in the support channels and forum (with what every command does), and calls the
//              Support team when she isn't sure
//   guard      spam guard: deletes scam links, mass pings, floods, slurs and invite spam from brand-new members,
//              a 10-minute timeout for a second strike, every action logged in the staff log. Staff are never touched.
//   liven      a chat starter when the chat has been quiet for a while (max 3 a day, 09:00–23:00 Irish time)
//   games      2 pop-up games a day at random times, 3 hours apart (trivia, word scramble, guess the number, fastest click)
//   pace       at least an hour between anything she starts herself (starters, games, the event)
//   month      on the 1st: café of the month, the gallery picture with the most love last month, with a prize
//   seasons    a seasonal emoji on the café category (🎄 December, 🎃 Halloween…) and a seasonal touch in her
//              messages; it switches back by itself
//   events     an evening event every day at 20:15 (Trivia Night, Word Race or Number Hunt), announced at 20:00
//              with the opt-in "Event ping" role (people pick it themselves with the button)
// Owner lines (typed in the home server): airi home setup | status | pause | resume | starter | game [kind] |
//   event [kind] | set chat|welcome|intros|support|log|events #channel
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, PermissionFlagsBits: P, ChannelType } = require('discord.js');
const { query, getSettings } = require('../db');
const config = require('../config');

const HOME = () => process.env.HOME_GUILD_ID || config.homeGuildId;
const isHome = (gid) => !!gid && gid === HOME();
const TZ = 'Europe/Dublin';
const DAY = { starters: 3, games: 2 };
const GAP_MIN = 60; // at least an hour between anything Airi starts herself (chat starter, game, event)
const QUIET_MIN = 75; // minutes without messages before a chat starter
const EVENT_AT = { announce: 20 * 60, start: 20 * 60 + 15 }; // minutes after midnight, Irish time
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function local(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(d).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
}

// ---------- the home's settings ----------
async function row() {
  const gid = HOME();
  await query('INSERT INTO airi_home (guild_id) VALUES ($1) ON CONFLICT DO NOTHING', [gid]);
  // dates as plain text ("2026-12-19"): Postgres hands DATE back as a JS Date, which never equals today's string
  return (await query(`SELECT *, to_char(day, 'YYYY-MM-DD') AS day, to_char(last_event, 'YYYY-MM-DD') AS last_event FROM airi_home WHERE guild_id = $1`, [gid])).rows[0];
}
const save = (fields) => {
  const keys = Object.keys(fields);
  return query(`UPDATE airi_home SET ${keys.map((k, i) => `${k} = $${i + 2}`).join(', ')} WHERE guild_id = $1`, [HOME(), ...keys.map((k) => fields[k])]);
};
const SLOTS = {
  chat: /^(general|chat|chats|cafechat|maincafe|mainchat|lounge|talk|chatting|hangout)$/,
  welcome: /^(welcome|welcomes|arrivals|joins)$/,
  intros: /^(introductions?|intros?|introduce\w*)$/,
  support: /^(support|help|questions?|askforhelp|setuphelp)$/,
  log: /^(modlog|mod ?logs?|airilog|stafflog|logs?)$/,
  events: /^(events?|community ?events)$/,
};
function find(guild, slot) {
  const { words } = require('./chatchannels');
  const everyone = guild.roles?.everyone;
  const open = (c) => slot === 'log' || !everyone || c.permissionsFor?.(everyone)?.has(P.ViewChannel) !== false; // never a staff-only channel for the public slots
  const list = [...guild.channels.cache.values()].filter((c) => [ChannelType.GuildText, ChannelType.GuildForum, ChannelType.GuildAnnouncement].includes(c.type) && open(c));
  return list.find((c) => words(c.name).some((w) => SLOTS[slot].test(w)) && (slot !== 'support' || c.type !== ChannelType.GuildAnnouncement)) ?? null;
}
async function channels(guild) {
  const r = await row(); const out = {};
  for (const slot of Object.keys(SLOTS)) {
    const id = r.channels?.[slot] || config.homeChannels?.[slot]; out[slot] = (id && guild.channels.cache.get(id)) || find(guild, slot);
  }
  if (!out.chat) out.chat = guild.systemChannel ?? null;
  return out;
}
const staffRole = (guild, name) => require('./serverstyle').findRole(guild, name);
const isStaff = (member) => !!member && (member.permissions.has(P.ManageMessages) || member.permissions.has(P.ModerateMembers)
  || member.roles.cache.some((r) => ['Airi Team', 'Moderator', 'Support'].includes(require('./serverstyle').plainOf(r.name))));
async function eventRole(guild) {
  const r = await row();
  return (r.role_id && guild.roles.cache.get(r.role_id)) || staffRole(guild, 'Event ping') || null;
}
const ping = (role) => (role ? { content: `<@&${role.id}>`, allowedMentions: { roles: [role.id] } } : { allowedMentions: { parse: [] } });

// ---------- Airi's voice (Claude), with a plain line when there's no key or the call fails ----------
async function say(instruction, fallback, { tokens = 220 } = {}) {
  const chat = require('./airichat');
  if (!process.env.ANTHROPIC_API_KEY || !(await chat.spend(HOME()).catch(() => false))) return fallback;
  try {
    const { text, usage } = await chat.ask(`${chat.PERSONA}\n\n${homeContext()}`, `${instruction}\nWrite only your message, inside <reply></reply>.`, tokens);
    await query('UPDATE chat_usage SET in_tokens = in_tokens + $2, out_tokens = out_tokens + $3 WHERE guild_id = $1 AND day = CURRENT_DATE', [HOME(), usage.input_tokens ?? 0, usage.output_tokens ?? 0]).catch(() => {});
    const out = chat.tidy(text).replace(/@(everyone|here)/g, '@\u200b$1').replace(/<@[!&]?\d+>/g, '').trim();
    return out || fallback;
  } catch (e) { console.warn('[home] say', e.message); return fallback; }
}
// ---------- seasons ----------
const SEASONS = [ // [from MM-DD, to MM-DD, key, emoji, about]
  ['01-01', '01-06', 'newyear', '✨', 'the first days of the new year'],
  ['02-07', '02-14', 'valentine', '💝', 'Valentine\'s week'],
  ['03-20', '04-20', 'spring', '🌸', 'spring, with cherry blossoms'],
  ['06-21', '08-31', 'summer', '☀️', 'summer, iced drinks weather'],
  ['10-15', '10-31', 'halloween', '🎃', 'Halloween season, spooky but cozy'],
  ['12-01', '12-31', 'winter', '🎄', 'the winter holidays, snow and hot chocolate'],
];
function season(d = new Date()) {
  const md = local(d).day.slice(5);
  const x = SEASONS.find(([a, b]) => md >= a && md <= b);
  return x ? { key: x[2], emoji: x[3], about: x[4] } : null;
}
const SEASON_MARKS = SEASONS.map((x) => x[3]);
// the café category wears the season's emoji at the end of its name
async function decorate(guild) {
  const r = await row(); const s = season(); const want = s?.key ?? null;
  if ((r.season ?? null) === want) return 'same';
  const plainName = (n) => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  const cat = [...guild.channels.cache.values()].find((c) => c.type === ChannelType.GuildCategory && ['cafethecounter', 'thecafe'].includes(plainName(c.name)));
  if (cat && guild.members.me.permissions.has(P.ManageChannels)) {
    let base = cat.name; for (const m of SEASON_MARKS) base = base.replace(new RegExp(`\\s*${m}\\s*$`, 'u'), '');
    const name = s ? `${base} ${s.emoji}` : base;
    if (name !== cat.name) await cat.setName(name, 'Airi: seasonal decor').catch(() => {});
  }
  await save({ season: want });
  return want ?? 'plain';
}

let knowledge = '';
function homeContext() {
  const s = season();
  return [
    s ? `It's ${s.about} right now: let a little of it show in what you say, without overdoing it.` : '',
    'This server is your home: "Airi | Cafe", the community and support server for you, the Airi Discord bot. You are part of its staff team.',
    'Here you welcome new people, help with questions about your commands, keep the chat cozy and friendly, and run little games and events.',
    'For anything you can\'t solve (bugs, payments, reports about people) the Support team takes over.',
    `The server's invite link, when someone asks for it: ${config.supportUrl}`,
    knowledge ? `Your commands, so you can explain them:\n${knowledge}` : '',
  ].filter(Boolean).join('\n');
}
function learn(client) { // every command and its subcommands, one line each
  const lines = [];
  for (const c of client.commands?.values() ?? []) {
    const d = c.data?.toJSON?.() ?? c.data; if (!d?.name) continue;
    const subs = (d.options ?? []).filter((o) => o.type === 1 || o.type === 2).map((o) => o.name);
    lines.push(`/${d.name}: ${d.description ?? ''}${subs.length ? ` (${subs.slice(0, 12).join(', ')})` : ''}`);
  }
  knowledge = lines.sort().join('\n').slice(0, 9000);
}

// ---------- greet ----------
const joins = []; // recent joins, to calm down during a raid
// ---------- the Guest role: everyone who joins gets it ----------
async function joinRole(guild, { create = false } = {}) {
  const style = require('./serverstyle');
  let role = style.findRole(guild, 'Guest');
  if (role || !create || !guild.members.me?.permissions.has(P.ManageRoles)) return role;
  const reg = style.findRole(guild, 'Regular'); // a styled server gets a styled name too
  const name = reg && reg.name !== 'Regular' ? style.ROLE_STYLE.get('Guest') : 'Guest';
  role = await guild.roles.create({ name, color: 0xD7C2A8, reason: 'Airi home: the role everyone gets when they join' }).catch(() => null);
  return role;
}
async function giveJoinRole(member) {
  if (!isHome(member.guild.id) || member.user.bot || member.pending) return false; // pending: after the rules screen (guildMemberUpdate)
  const role = await joinRole(member.guild, { create: true });
  if (!role || member.roles.cache.has(role.id)) return false;
  return Boolean(await member.roles.add(role, 'Airi home: welcome!').catch(() => null));
}

async function greet(member) {
  if (!isHome(member.guild.id) || member.user.bot) return;
  await giveJoinRole(member).catch((e) => console.warn('[home] join role', e.message));
  const r = await row(); if (r.paused) return;
  const once = await query('INSERT INTO airi_home_seen (guild_id, user_id, what) VALUES ($1, $2, \'welcome\') ON CONFLICT DO NOTHING RETURNING 1', [member.guild.id, member.id]);
  if (!once.rowCount) return; // the join event and the join message both arrive: greet once (and not again if they rejoin)
  const now = Date.now(); joins.push(now); while (joins.length && now - joins[0] > 60e3) joins.shift();
  if (joins.length > 5) return; // lots of joins at once: the welcome card is enough
  // the café's welcome card is on: it already says hello (with one ping and the introductions line), so no second one
  if ((await getSettings(member.guild.id).catch(() => ({}))).welcomeCh) return;
  const ch = (await channels(member.guild)).chat; if (!ch) return;
  const intros = (await channels(member.guild)).intros;
  const text = await say(`${member.displayName} just joined the server for the first time. Welcome them in one or two warm, short sentences, like a barista seeing a new face walk in. Maybe offer them a drink.${intros ? ' Gently invite them to say hi in the introductions channel.' : ''} Don't use their name more than once.`,
    `welcome in! grab a seat, the kettle's on${intros ? ` · say hi in ${intros} when you're settled` : ''}`);
  const line = `${member} ${text.replace(/#introductions?/i, intros ? `${intros}` : '#introductions')}`;
  await ch.send({ content: line.slice(0, 1900), allowedMentions: { users: [member.id] } }).catch(() => {});
}
async function onIntro(message) {
  const seen = await query('INSERT INTO airi_home_seen (guild_id, user_id, what) VALUES ($1, $2, \'intro\') ON CONFLICT DO NOTHING RETURNING 1', [message.guild.id, message.author.id]);
  if (!seen.rowCount) return; // one reply per person
  const text = await say(`${message.member?.displayName ?? 'Someone'} introduced themselves: "${message.content.slice(0, 900)}". Reply warmly in one or two short sentences: pick up one thing they said, and make them feel at home.`,
    'so happy you\'re here! make yourself at home ☕', { tokens: 200 });
  await message.reply({ content: text.slice(0, 1900), allowedMentions: { parse: [], repliedUser: false } }).catch(() => {});
  require('./bond').add(message.author.id, 2).catch(() => {});
}

// ---------- help ----------
async function onSupport(message) {
  const ch = message.channel;
  const first = ch.isThread?.() && message.id === ch.id; // the first post of a forum thread
  const asked = first || /\?\s*$|^(how|what|why|where|when|can|is|does|do|help)\b/i.test(message.content.trim());
  if (!asked || isStaff(message.member)) return;
  if (!first) { const k = `${ch.id}`; if (Date.now() - (helped.get(k) ?? 0) < 10 * 60e3) return; helped.set(k, Date.now()); }
  const q = `${first ? `Forum post titled "${ch.name}": ` : ''}${message.content.slice(0, 1800)}`;
  await ch.sendTyping?.().catch(() => {});
  const text = await say(`${message.member?.displayName ?? 'Someone'} asks for help: "${q}"\nAnswer as Airi and as part of the staff: clearly and kindly, using your commands list (name the exact /commands and what to press). Short steps are fine. If it's a bug, a missing permission you can't see, a payment, a report about a person, or you're not sure, say the Support team will take a look and end your message with the word [[STAFF]].`,
    'the Support team will take a look soon! [[STAFF]]', { tokens: 700 });
  const needs = /\[\[STAFF\]\]/.test(text);
  const support = needs ? staffRole(message.guild, 'Support') : null;
  const out = `${text.replace(/\s*\[\[STAFF\]\]\s*/g, '').trim()}${needs ? `\n-# ${support ? `<@&${support.id}>` : 'Support team'}, could you have a look? 🧸` : ''}`;
  await message.reply({ content: out.slice(0, 1990), allowedMentions: { parse: [], roles: support ? [support.id] : [], repliedUser: false } }).catch(() => {});
}
const helped = new Map();

// ---------- guard ----------
const OFFICIAL = /^(?:[a-z0-9-]+\.)*(discord\.com|discord\.gg|discord\.gift|discordapp\.com|discordapp\.net|discord\.media|discord\.new|discord\.dev|discordstatus\.com|steampowered\.com|steamcommunity\.com)$/i;
const LOOKALIKE = /(d[il1]s?c[o0]r[dcb]|disc[o0]rd|dlscord|discrod|disocrd|steamc[o0]m+un|stea?mcommun|st[e3]am-?gift|nitro-?(gift|drop|free))/i;
const LURE = /\b(free\s*nitro|nitro\s*(for\s*free|giveaway|gift)|steam\s*(gift|giveaway)|claim\s*(your|ur)\s*(nitro|gift|reward)|crypto\s*(giveaway|airdrop)|airdrop|onlyfans|18\+\s*(content|server)|i'?m\s*leaving\s*(cs|steam)|gift\s*for\s*you)\b/i;
const INVITE = /(discord\.gg|discord(?:app)?\.com\/invite)\/[a-z0-9-]+/i;
const recentMsgs = new Map(); // user -> [{ at, text, ch }]
const strikes = new Map(); // user -> [times]
function hosts(text) { return [...String(text).matchAll(/https?:\/\/([^\s/<>]+)/gi)].map((m) => m[1].toLowerCase().replace(/^www\./, '')); }
function verdict(message) {
  const t = message.content ?? '';
  const hs = hosts(t);
  if (hs.some((h) => !OFFICIAL.test(h) && LOOKALIKE.test(h))) return 'a fake Discord or Steam link (scam)';
  if (hs.length && LURE.test(t)) return 'a "free nitro / gift" scam link';
  if (/@(everyone|here)/.test(t) && !message.member?.permissions.has(P.MentionEveryone) && (hs.length || LURE.test(t))) return 'an @everyone ping with a link';
  const pinged = new Set([...message.mentions.users.keys()].filter((id) => id !== message.author.id));
  if (pinged.size >= 5) return `pinging ${pinged.size} people at once`;
  if (require('./wordfilter').isBad(t)) return 'a slur or hateful word';
  const joined = message.member?.joinedTimestamp ?? 0;
  if (INVITE.test(t) && Date.now() - joined < 24 * 3600e3) return 'a server invite from someone who just joined';
  // floods: the same message 3 times in 30 seconds, or in 3 channels
  const now = Date.now(); const norm = t.toLowerCase().replace(/\s+/g, ' ').trim();
  const list = (recentMsgs.get(message.author.id) ?? []).filter((m) => now - m.at < 30e3);
  list.push({ at: now, text: norm, ch: message.channel.id }); recentMsgs.set(message.author.id, list.slice(-12));
  if (norm.length >= 6 || message.attachments.size) {
    const same = list.filter((m) => m.text === norm);
    if (same.length >= 3 || new Set(same.map((m) => m.ch)).size >= 3) return 'the same message again and again';
  }
  if (list.length >= 9) return 'too many messages too fast';
  return null;
}
async function guard(message) {
  if (!message.member || isStaff(message.member) || message.author.bot) return false;
  const why = verdict(message); if (!why) return false;
  const me = message.guild.members.me;
  const chans = await channels(message.guild);
  const deleted = me.permissionsIn(message.channel).has(P.ManageMessages) ? await message.delete().then(() => true).catch(() => false) : false;
  const now = Date.now(); const s = (strikes.get(message.author.id) ?? []).filter((x) => now - x < 10 * 60e3); s.push(now); strikes.set(message.author.id, s);
  const scam = /scam/.test(why);
  let timedOut = false;
  if ((s.length >= 2 || scam) && message.member.moderatable && me.permissions.has(P.ModerateMembers)) {
    timedOut = await message.member.timeout(10 * 60e3, `Airi spam guard: ${why}`).then(() => true).catch(() => false);
  }
  if (deleted) {
    const note = await message.channel.send({ content: `🧹 ${message.author}, I tidied that away: ${why}.${timedOut ? ' Take a 10-minute breather, okay?' : ' Please keep it cozy!'}`, allowedMentions: { users: [message.author.id] } }).catch(() => null);
    if (note) setTimeout(() => note.delete().catch(() => {}), 15_000);
  }
  if (chans.log) {
    const e = new EmbedBuilder().setColor(scam ? config.colors.dare : config.colors.gold)
      .setAuthor({ name: `🛡️ Airi spam guard · ${message.author.username}`, iconURL: message.author.displayAvatarURL() })
      .setDescription([`**Why:** ${why}`, `**Where:** ${message.channel}`, `**Done:** ${[deleted ? 'deleted' : 'could not delete', timedOut ? 'timed out for 10 minutes' : s.length >= 2 ? 'could not time out' : 'first strike: a warning'].join(' · ')}`,
        `**Message:**\n${(message.content || '(attachment)').replace(/```/g, '`\u200b``').slice(0, 900)}`].join('\n'))
      .setFooter({ text: `user ${message.author.id}` }).setTimestamp();
    await chans.log.send({ embeds: [e], allowedMentions: { parse: [] } }).catch(() => {});
  }
  return true;
}

// less than an hour since Airi last started something herself?
const quietGap = (r) => r.last_action && Date.now() - new Date(r.last_action).getTime() < GAP_MIN * 60e3;

// ---------- boosts ----------
async function thankBooster(message) {
  const c = await channels(message.guild); const ch = c.chat ?? message.channel;
  const name = message.member?.displayName ?? 'someone';
  const text = await say(`${name} just boosted the server! Thank them warmly in one or two short sentences, from behind the counter. Mention that boosters get every perk up to level 15 and +50% credits from /daily.`,
    'thank you for boosting! every perk up to level 15 is yours now, and /daily pays you 50% more 💜');
  await ch.send({ content: `💜 ${message.author} ${text}`.slice(0, 1900), allowedMentions: { users: [message.author.id] } }).catch(() => {});
  require('./bond').add(message.author.id, 10).catch(() => {});
}
// is this user boosting Airi's home? (for the +50% /daily, in every server)
async function isBooster(client, uid) {
  const g = client.guilds.cache.get(HOME()); if (!g) return false;
  const m = g.members.cache.get(uid) ?? await g.members.fetch(uid).catch(() => null);
  return !!m?.premiumSinceTimestamp;
}

// ---------- liven: chat starters ----------
const STARTERS = [
  'what\'s everyone drinking right now? be honest, even if it\'s the third coffee',
  'tiny question for the café: rainy day in, or sunny day out?',
  'what\'s one small thing that made your day better today?',
  'if your pet could order one drink at the counter, what would it be?',
  'quick, describe your mood as a pastry',
  'what song is stuck in your head today?',
  'what are you up to this weekend? i\'m planning to finally fix my swan latte art. again.',
];
async function starter(client, { force = false } = {}) {
  const guild = client.guilds.cache.get(HOME()); if (!guild) return 'not in the home server';
  const r = await row(); const { day, min } = local();
  if (!force && (r.paused || min < 9 * 60 || min > 23 * 60)) return 'resting';
  const starters = r.day === day ? r.starters : 0;
  if (!force && quietGap(r)) return 'too soon after the last thing I started';
  if (!force && starters >= DAY.starters) return 'enough for today';
  const ch = (await channels(guild)).chat; if (!ch) return 'no chat channel';
  const last = (await ch.messages.fetch({ limit: 1 }).catch(() => null))?.first();
  if (!force && last && Date.now() - last.createdTimestamp < QUIET_MIN * 60e3) return 'the chat is busy';
  if (!force && last?.author.id === client.user.id) return 'my message is the last one';
  const text = await say('The café chat has been quiet for a while. Start a conversation: one short, fun, easy question anyone can answer, from behind the counter. Don\'t say it\'s been quiet. Something different from "how is your day".', pick(STARTERS));
  await ch.send({ content: text.slice(0, 600), allowedMentions: { parse: [] } });
  await query('UPDATE airi_home SET day = $2, starters = $3, games = CASE WHEN day = $2 THEN games ELSE 0 END, last_starter = now(), last_action = now() WHERE guild_id = $1', [HOME(), day, starters + 1]);
  return 'sent';
}

// ---------- games ----------
let game = null; // the one running game: { kind, channelId, check(message), ... }
let gameNote = ''; // why the last planned pop-up game did or didn't start (shown by "airi home status")
const WORDS = ['LATTE', 'MOCHA', 'CREMA', 'BEANS', 'ROAST', 'SCONE', 'HONEY', 'SYRUP', 'TOAST', 'MATCHA', 'CROISSANT', 'ESPRESSO', 'CAPPUCCINO', 'BISCOTTI', 'CINNAMON',
  'MUFFIN', 'KETTLE', 'BARISTA', 'CARAMEL', 'VANILLA', 'PASTRY', 'TEAPOT', 'SAUCER', 'BLANKET', 'RAINDROP', 'CANDLE', 'COOKIE', 'WAFFLE', 'PANCAKE', 'MARSHMALLOW', 'HAZELNUT', 'AFFOGATO', 'MACARON', 'CHAI', 'COCOA'];
function scramble(w) { let s; do { s = shuffle([...w]).join(''); } while (s === w && w.length > 2); return s; }
const POPUPS = ['trivia', 'scramble', 'number', 'click'];
const EVENTS = {
  trivia: { name: 'Trivia Night', emoji: '🧠', rounds: 5, what: '5 trivia questions, press the right letter first' },
  words: { name: 'Word Race', emoji: '🔤', rounds: 5, what: '5 scrambled café words, type the word first' },
  numbers: { name: 'Number Hunt', emoji: '🔢', rounds: 3, what: '3 secret numbers, I say higher or lower' },
};
async function win(client, guild, uid, mult = 2) {
  const games = require('./games');
  const credits = await games.reward(client, guild.id, uid, { mult }).catch(() => 0);
  await games.played(guild.id, uid, 'airi_home', true).catch(() => {});
  require('./bond').add(uid, 1).catch(() => {});
  return credits;
}
// One round. Resolves with the winner's id (or null). Typed games are answered in the chat; trivia and click with buttons.
function round(client, ch, kind, { label = '', ms } = {}) {
  return new Promise(async (resolve) => { // eslint-disable-line no-async-promise-executor
    const end = (who, msg) => { if (!game || game.id !== id) return; const reveal = game.reveal; game = null; resolve({ who, msg, reveal }); };
    const id = `${Date.now()}`;
    const head = label ? `${label}\n` : '';
    try {
      if (kind === 'trivia') {
        const q = await require('../commands/fun/trivia').fetchQuestion('any', 'easy').catch(() => null)
          ?? { text: 'Which drink is made with espresso and steamed milk, with a thin layer of foam?', answers: ['Latte', 'Americano', 'Ristretto', 'Lungo'], correct: 0, category: 'Café' };
        const L = ['🇦', '🇧', '🇨', '🇩'];
        const guessed = new Set();
        const msg = await ch.send({ content: `${head}🧠 **Pop-up trivia** · ${q.category}\n**${q.text}**\n${q.answers.map((a, i) => `${L[i]} ${a}`).join('\n')}\n-# first right answer wins · one guess each · 30 seconds`,
          components: [new ActionRowBuilder().addComponents(q.answers.map((_, i) => new ButtonBuilder().setCustomId(`ahome:t:${id}:${i}`).setEmoji(L[i]).setStyle(ButtonStyle.Secondary)))], allowedMentions: { parse: [] } });
        game = { id, kind, channelId: ch.id, msg, button: (uid, i) => { if (guessed.has(uid)) return 'You already guessed this one!'; guessed.add(uid); if (Number(i) === q.correct) { end(uid, msg); return null; } return 'Not that one, sorry!'; },
          reveal: `${L[q.correct]} **${q.answers[q.correct]}**` };
        setTimeout(() => end(null, msg), ms ?? 30_000);
      } else if (kind === 'scramble') {
        const w = pick(WORDS); const s = scramble(w);
        const msg = await ch.send({ content: `${head}🔤 **Pop-up word scramble!** Unscramble this café word: **\`${s.split('').join(' ')}\`**\n-# type it in the chat · first one wins · 60 seconds`, allowedMentions: { parse: [] } });
        game = { id, kind, channelId: ch.id, msg, check: (m) => { if (m.content.trim().toUpperCase().replace(/[^A-Z]/g, '') === w) end(m.author.id, m); }, reveal: `**${w}**` };
        setTimeout(() => { if (game?.id === id) ch.send({ content: `-# 💡 hint: it starts with **${w[0]}** and ends with **${w.at(-1)}**`, allowedMentions: { parse: [] } }).catch(() => {}); }, (ms ?? 60_000) / 2);
        setTimeout(() => end(null, msg), ms ?? 60_000);
      } else if (kind === 'number') {
        const n = 1 + Math.floor(Math.random() * 100);
        const msg = await ch.send({ content: `${head}🔢 **Guess my number!** I'm thinking of a number from **1 to 100**.\n-# type numbers in the chat · I react ⬆️ higher or ⬇️ lower · first to hit it wins · 90 seconds`, allowedMentions: { parse: [] } });
        game = { id, kind, channelId: ch.id, msg, check: (m) => { const g = /^\s*(\d{1,3})\s*$/.exec(m.content); if (!g) return; const v = Number(g[1]); if (v === n) end(m.author.id, m); else m.react(v < n ? '⬆️' : '⬇️').catch(() => {}); }, reveal: `**${n}**` };
        setTimeout(() => end(null, msg), ms ?? 90_000);
      } else { // click
        const msg = await ch.send({ content: `${head}☕ **Fastest hands in the café!** A button appears below in a few seconds… first to press it wins.`, allowedMentions: { parse: [] } });
        game = { id, kind, channelId: ch.id, msg, button: (uid) => { end(uid, msg); return null; }, reveal: '' };
        await sleep(3000 + Math.random() * 6000);
        if (game?.id !== id) return;
        await msg.edit({ content: `${head}☕ **NOW!** Press it!`, components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`ahome:c:${id}:0`).setEmoji('☕').setLabel('Mine!').setStyle(ButtonStyle.Success))] }).catch(() => {});
        setTimeout(() => end(null, msg), ms ?? 30_000);
      }
    } catch (e) { console.warn('[home] round', e.message); game = null; resolve({ who: null }); }
  });
}
async function closeRound(r) {
  if (r.msg?.author?.id === r.msg?.client?.user?.id && r.msg?.components?.length) await r.msg.edit({ components: [] }).catch(() => {});
}
async function popup(client, kind = pick(POPUPS), { force = false } = {}) {
  const guild = client.guilds.cache.get(HOME()); if (!guild) return 'not in the home server';
  if (game) return 'a game is already running';
  const ch = (await channels(guild)).chat; if (!ch) return 'no chat channel';
  const role = await eventRole(guild);
  if (role) await ch.send({ ...ping(role), content: `<@&${role.id}> 🎲 a pop-up game, right now!` }).catch(() => {});
  const r = await round(client, ch, kind);
  const answer = r.reveal;
  await closeRound(r);
  if (r.who) {
    const credits = await win(client, guild, r.who, 2);
    await ch.send({ content: `🎉 <@${r.who}> got it${answer ? `: ${answer}` : ''}! **+${credits} credits** from Airi 🤍`, allowedMentions: { users: [r.who] } }).catch(() => {});
  } else {
    await ch.send({ content: `⏳ time's up${answer ? ` · it was ${answer}` : ''}. next time!`, allowedMentions: { parse: [] } }).catch(() => {});
  }
  await query('UPDATE airi_home SET last_action = now() WHERE guild_id = $1', [HOME()]);
  return r.who ? 'won' : 'nobody won';
}

async function event(client, kind = pick(Object.keys(EVENTS))) {
  const guild = client.guilds.cache.get(HOME()); if (!guild) return 'not in the home server';
  if (game) return 'a game is already running';
  const ev = EVENTS[kind] ?? EVENTS.trivia; const ch = (await channels(guild)).chat; if (!ch) return 'no chat channel';
  const one = { trivia: 'trivia', words: 'scramble', numbers: 'number' }[kind];
  const score = new Map();
  await ch.send({ content: `${ev.emoji} **${ev.name} starts now!** ${ev.what}. Points for every round, prizes for the top 3 🏆`, allowedMentions: { parse: [] } }).catch(() => {});
  for (let i = 1; i <= ev.rounds; i += 1) {
    await sleep(4000);
    const r = await round(client, ch, one, { label: `**Round ${i} of ${ev.rounds}**` });
    const answer = r.reveal; await closeRound(r);
    if (r.who) score.set(r.who, (score.get(r.who) ?? 0) + 1);
    await ch.send({ content: r.who ? `✅ point for <@${r.who}>${answer ? ` · ${answer}` : ''}` : `⏳ nobody${answer ? ` · it was ${answer}` : ''}`, allowedMentions: { parse: [] } }).catch(() => {});
  }
  const top = [...score.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  const medals = ['🥇', '🥈', '🥉']; const mult = [4, 2, 1]; const lines = [];
  for (const [k, [uid, pts]] of top.entries()) { const c = await win(client, guild, uid, mult[k]); lines.push(`${medals[k]} <@${uid}> · ${pts} point${pts === 1 ? '' : 's'} · +${c} credits`); }
  const result = lines.length ? `${ev.emoji} **${ev.name} · the winners**\n${lines.join('\n')}\n-# thanks for playing! same time tomorrow 🤍` : `${ev.emoji} **${ev.name}** ended with no points. we'll get them tomorrow!`;
  await ch.send({ content: result, allowedMentions: { users: top.map((t) => t[0]) } }).catch(() => {});
  const evch = (await channels(guild)).events;
  if (evch && evch.id !== ch.id && lines.length) await evch.send({ content: result, allowedMentions: { parse: [] } }).catch(() => {});
  return lines.length ? 'done' : 'nobody played';
}

// ---------- café of the month ----------
// The gallery picture of last month with the most reactions (Airi's own 🤎 not counted) wins credits and a shout-out.
const MONTH_PRIZE = 300;
async function cafeOfTheMonth(client, { force = false } = {}) {
  const guild = client.guilds.cache.get(HOME()); if (!guild) return 'not in the home server';
  const r = await row();
  const { day } = local(); const [y, mo] = day.split('-').map(Number);
  const prev = mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, '0')}`;
  if (!force && r.last_gallery === prev) return 'already picked';
  const from = new Date(`${prev}-01T00:00:00Z`).getTime(); const to = new Date(`${day.slice(0, 7)}-01T00:00:00Z`).getTime();
  let best = null;
  for (const id of r.channels?.gallery ?? []) {
    const ch = guild.channels.cache.get(id); if (!ch?.messages) continue;
    let before; let done = false;
    for (let page = 0; page < 10 && !done; page += 1) {
      const batch = await ch.messages.fetch({ limit: 100, ...(before ? { before } : {}) }).catch(() => null);
      if (!batch?.size) break;
      for (const m of batch.values()) {
        if (m.createdTimestamp < from) { done = true; break; }
        if (m.createdTimestamp >= to || m.author.bot) continue;
        const pic = m.attachments.some((a) => /^(image|video)\//.test(a.contentType ?? ''));
        if (!pic) continue;
        const love = [...m.reactions.cache.values()].reduce((n, x) => n + x.count - (x.me ? 1 : 0), 0);
        if (!best || love > best.love) best = { m, love, ch };
      }
      before = batch.last()?.id;
    }
  }
  await save({ last_gallery: prev });
  if (!best || best.love < 2) return 'not enough love last month';
  const { WORLD } = require('./world');
  await query('UPDATE wallets SET credits = credits + $3 WHERE guild_id = $1 AND user_id = $2', [WORLD, best.m.author.id, MONTH_PRIZE]).catch(() => {});
  require('./bond').add(best.m.author.id, 10).catch(() => {});
  const chat = (await channels(guild)).chat;
  const month = new Date(`${prev}-15T12:00:00Z`).toLocaleString('en-GB', { month: 'long', timeZone: 'UTC' });
  const text = await say(`${best.m.member?.displayName ?? 'Someone'}'s picture in the ${best.ch.name} channel got the most love in ${month} (${best.love} reactions). Announce them as the café's picture of the month in one or two short, warm sentences.`,
    `the café's picture of the month for ${month}!`);
  await chat?.send({ content: `📸 **picture of the month** · ${best.m.author} ${text}
-# ${best.love} reactions in ${best.ch} · +${MONTH_PRIZE} credits · ${best.m.url}`.slice(0, 1990), allowedMentions: { users: [best.m.author.id] } }).catch(() => {});
  await best.m.react('🏆').catch(() => {});
  await save({ last_action: new Date() });
  return 'picked';
}

// ---------- the clock: every 10 minutes ----------
async function tick(client) {
  const guild = client.guilds.cache.get(HOME()); if (!guild) return;
  const r = await row(); if (r.paused) return;
  const { day, min } = local();
  await decorate(guild).catch((e) => console.warn('[home] season', e.message));
  if (day.endsWith('-01') && min >= 12 * 60 && min < 20 * 60 && !game) { const x = await cafeOfTheMonth(client).catch((e) => { console.warn('[home] month', e.message); return null; }); if (x === 'picked') return; }
  if (r.day !== day) { // a new day: plan the pop-up games between 12:00 and 22:00, 3 hours apart, away from the event
    const plan = [];
    for (let tries = 0; plan.length < DAY.games && tries < 500; tries += 1) { const m = 12 * 60 + Math.floor(Math.random() * 10 * 60); if (Math.abs(m - EVENT_AT.start) > 90 && plan.every((p) => Math.abs(p - m) >= 180)) plan.push(m); }
    await query('UPDATE airi_home SET day = $2, starters = 0, games = 0, plan = $3::jsonb WHERE guild_id = $1', [HOME(), day, JSON.stringify(plan.sort((a, b) => a - b))]);
    Object.assign(r, { day, starters: 0, games: 0, plan });
  }
  // the evening event: announce at 20:00, start at 20:15
  const lastEv = r.last_event;
  if (lastEv !== day && min >= EVENT_AT.announce && min < EVENT_AT.start + 30) {
    const kinds = Object.keys(EVENTS); const kind = kinds[(Number(day.replace(/-/g, '')) % kinds.length)];
    await save({ last_event: day, last_action: new Date() });
    const ch = (await channels(guild)).chat; const role = await eventRole(guild); const ev = EVENTS[kind];
    const at = Math.max(Date.now() + 60e3, Date.now() + (EVENT_AT.start - min) * 60e3);
    if (ch) {
      const text = await say(`In about ${Math.round((at - Date.now()) / 60e3)} minutes you're hosting tonight's ${ev.name} in the café chat (${ev.what}; prizes for the top 3). Invite everyone in one or two short, excited-but-cozy sentences.`, `tonight's ${ev.name} starts in a few minutes! ${ev.what}. come play 🤍`);
      await ch.send({ ...ping(role), content: `${role ? `<@&${role.id}> ` : ''}${ev.emoji} **${ev.name}** <t:${Math.floor(at / 1000)}:R>\n${text}`,
        components: role ? [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('ahome:role').setEmoji('🔔').setLabel('Ping me for Airi\'s games').setStyle(ButtonStyle.Secondary))] : [] }).catch(() => {});
    }
    await require('./scheduler').schedule('home.event', at, { kind });
  }
  // a pop-up game when its planned time came. If it can't start yet it WAITS (it's only counted once it really
  // starts), so a quiet afternoon delays a game instead of quietly using it up; the window closes at 22:30.
  const plan = r.plan ?? [];
  const due = plan.filter((m) => m <= min).length;
  if (!game && r.games < Math.min(due, DAY.games) && min >= 12 * 60 && min <= 22 * 60 + 30) {
    if (quietGap(r)) { gameNote = 'waiting: I started something less than an hour ago'; return; }
    const ch = (await channels(guild)).chat;
    if (!ch) { gameNote = 'no chat channel (`airi home setup`)'; return; }
    // someone chatted in the last 12 hours (Airi's own starters and other bots don't count)
    const recent = await ch.messages.fetch({ limit: 50 }).catch(() => null);
    const human = recent?.find((m) => !m.author.bot);
    if (!human || Date.now() - human.createdTimestamp > 12 * 3600e3) { gameNote = 'waiting: nobody has chatted in the last 12 hours'; return; }
    await query('UPDATE airi_home SET games = games + 1 WHERE guild_id = $1', [HOME()]); // counted as it starts, so a tick never starts two
    gameNote = `started at ${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
    popup(client).catch((e) => { gameNote = `failed: ${e.message}`; console.warn('[home] popup', e.message); });
    return;
  }
  await starter(client).catch((e) => console.warn('[home] starter', e.message));
}

// ---------- messages, buttons, owner lines ----------
async function onMessage(message) {
  if (!message.guild || !isHome(message.guild.id) || message.author.bot) return;
  if (message.type === 7 && message.member) { greet(message.member).catch(() => {}); return; } // "joined the server" system message (works without the members intent)
  if ([8, 9, 10, 11].includes(message.type)) { thankBooster(message).catch((e) => console.warn('[home] boost', e.message)); return; } // a boost (and a new boost level)
  if (!message.content && !message.attachments.size) return;
  const r = await row().catch(() => null); if (!r || r.paused) return;
  if (await guard(message).catch((e) => { console.warn('[home] guard', e.message); return false; })) return;
  if (game?.check && message.channel.id === game.channelId) { try { game.check(message); } catch { /* ignore */ } return; }
  // the gallery channels: a 🤎 on every picture
  if ((r.channels?.gallery ?? []).includes(message.channel.id) && (message.attachments.some((a) => /^(image|video)\//.test(a.contentType ?? '')) || /https?:\/\/\S+\.(png|jpe?g|gif|webp)/i.test(message.content))) {
    message.react('🤎').catch(() => {}); return;
  }
  const c = await channels(message.guild);
  const base = message.channel.isThread?.() ? message.channel.parent : message.channel;
  if (c.intros && base?.id === c.intros.id && message.content.length >= 15) return onIntro(message).catch((e) => console.warn('[home] intro', e.message));
  if (c.support && base?.id === c.support.id && !message.mentions.users.has(message.client.user.id)) return onSupport(message).catch((e) => console.warn('[home] support', e.message));
}
async function onButton(interaction, [kind, id, i]) {
  if (kind === 'role') {
    const role = await eventRole(interaction.guild);
    if (!role) return interaction.reply({ content: '🔔 The ping role isn\'t set up yet.', ephemeral: true });
    const has = interaction.member.roles.cache.has(role.id);
    await (has ? interaction.member.roles.remove(role) : interaction.member.roles.add(role)).catch(() => null);
    return interaction.reply({ content: has ? '🔕 No more pings for my games. Come by anyway!' : '🔔 You\'ll get a ping for my games and evening events!', ephemeral: true });
  }
  if (!game || game.id !== id || !game.button) return interaction.reply({ content: '⏳ That game already ended!', ephemeral: true });
  const g = game;
  const res = g.button(interaction.user.id, i);
  if (res) return interaction.reply({ content: res, ephemeral: true });
  return interaction.deferUpdate().catch(() => {});
}
const LINE = /^airi,?\s+home\s+(setup|status|pause|resume|starter|game|event|set|month)\b\s*(.*)$/i;
async function owner(message) {
  const m = LINE.exec(message.content.trim()); if (!m) return false;
  if (!isHome(message.guild?.id)) { await message.reply({ content: '🏡 That only works in my home server.', allowedMentions: { parse: [] } }).catch(() => {}); return true; }
  const owners = await require('../commands/dev/showroom').ownerIds(message.client).catch(() => []);
  if (!owners.includes(message.author.id)) return true;
  const reply = (content) => message.reply({ content, allowedMentions: { parse: [] } }).catch(() => {});
  const [, what, rest] = m; const g = message.guild; const client = message.client;
  if (what === 'set') {
    const s = /^(chat|welcome|intros|support|log|events)\s+<#(\d+)>/i.exec(rest);
    if (!s) return reply('🏡 Use: `airi home set chat|welcome|intros|support|log|events #channel`');
    const r = await row(); await save({ channels: JSON.stringify({ ...(r.channels ?? {}), [s[1].toLowerCase()]: s[2] }) });
    return reply(`🏡 ${s[1]} → <#${s[2]}>`);
  }
  if (what === 'pause' || what === 'resume') { await row(); await save({ paused: what === 'pause' }); return reply(what === 'pause' ? '🏡 Resting: no greetings, games, help or spam guard until `airi home resume`.' : '🏡 I\'m back at the counter!'); }
  if (what === 'starter') return reply(`🏡 chat starter: ${await starter(client, { force: true })}`);
  if (what === 'month') return reply(`🏡 picture of the month: ${await cafeOfTheMonth(client, { force: true })}`);
  if (what === 'game') { const k = POPUPS.includes(rest.trim()) ? rest.trim() : undefined; popup(client, k, { force: true }).then((x) => reply(`🏡 pop-up: ${x}`)); return true; }
  if (what === 'event') { const k = EVENTS[rest.trim()] ? rest.trim() : undefined; event(client, k).then((x) => reply(`🏡 event: ${x}`)); return true; }
  if (what === 'setup') {
    await row();
    const me = g.members.me; const out = [];
    let role = await eventRole(g);
    if (!role && me.permissions.has(P.ManageRoles)) { role = await g.roles.create({ name: 'Event ping', mentionable: true, reason: 'Airi home: opt-in pings for her games' }).catch(() => null); }
    if (role) await save({ role_id: role.id });
    await query('UPDATE cafes SET chat_mode = \'chatty\' WHERE guild_id = $1', [g.id]).catch(() => {}); require('./airichat').forget(g.id);
    const c = await channels(g);
    if (c.chat && role) {
      await c.chat.send({ content: '🔔 **Want a ping when I start a game or tonight\'s event?** Press the button (press again to stop).', allowedMentions: { parse: [] },
        components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('ahome:role').setEmoji('🔔').setLabel('Ping me for Airi\'s games').setStyle(ButtonStyle.Secondary))] }).catch(() => {});
    }
    // the Guest role: made if missing, and given to everyone already here (new people get it when they join)
    const guest = await joinRole(g, { create: true }); let given = 0;
    if (guest) {
      const all = await g.members.fetch().catch(() => null);
      for (const m of all?.values() ?? []) {
        if (m.user.bot || m.pending || m.roles.cache.has(guest.id)) continue;
        if (await m.roles.add(guest, 'Airi home: the Guest role').catch(() => null)) given += 1;
      }
    }
    out.push(guest ? `join role: ${guest} · everyone gets it when they join${given ? ` · just given to ${given} people already here` : ''}` : 'join role: — (I need **Manage Roles**)');
    const need = [[P.ManageMessages, 'Manage Messages (spam guard)'], [P.ModerateMembers, 'Timeout Members (spam guard)'], [P.ManageRoles, 'Manage Roles (the ping and Guest roles)']].filter(([p]) => !me.permissions.has(p)).map(([, n]) => n);
    for (const slot of Object.keys(SLOTS)) out.push(`${slot}: ${c[slot] ? `${c[slot]}` : '— (use `airi home set ' + slot + ' #channel`)'}`);
    return reply([`🏡 **Airi's home is set up** · chat mode: chatty · ping role: ${role ? `<@&${role.id}>` : 'none'}`, ...out.map((x) => `-# ${x}`),
      need.length ? `⚠️ I still need: ${need.join(', ')}` : '-# permissions: all good',
      process.env.MESSAGE_CONTENT_INTENT === 'true' ? '' : '⚠️ MESSAGE_CONTENT_INTENT is off on Render: I can\'t read the chat for games, help and the spam guard.'].filter(Boolean).join('\n'));
  }
  // status
  const r = await row(); const c = await channels(g); const { min } = local();
  const next = (r.plan ?? []).filter((x) => x > min).map((x) => `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`);
  return reply([`🏡 **Airi's home** · ${r.paused ? 'resting' : 'on duty'}`,
    `-# today: ${r.day === local().day ? r.starters : 0}/${DAY.starters} chat starters · ${r.day === local().day ? r.games : 0}/${DAY.games} pop-up games${next.length ? ` (next at ${next.join(', ')})` : ''} · evening event ${r.last_event === local().day ? 'done' : 'at 20:15'} · at least ${GAP_MIN} min between them`,
    gameNote ? `-# last pop-up game: ${gameNote}` : '',
    `-# ${Object.keys(SLOTS).map((s) => `${s}: ${c[s] ? `${c[s]}` : '—'}`).join(' · ')}`,
    process.env.MESSAGE_CONTENT_INTENT === 'true' ? '' : '⚠️ MESSAGE_CONTENT_INTENT is off on Render: typed games (scramble, numbers) can\'t be answered'].filter(Boolean).join('\n'));
}

module.exports = { channels, joinRole, giveJoinRole, season, decorate, cafeOfTheMonth, isBooster, HOME, isHome, homeContext, learn, greet, onMessage, onButton, owner, tick, popup, event, starter, verdict, guard, LINE, _state: () => ({ game }) };
