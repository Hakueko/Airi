// "airi perks setup" (owner only, typed in Airi's home): levels and boosts unlock real perks, and the community gets
// its own corner. Discord enforces it all with permissions, so nothing can be skipped:
//   everyone            chat everywhere · pictures only in the gallery channels
//   level 5  (Regular)  polls and threads
//   level 10 (Café friend)  pictures, GIFs and link previews in every channel
//   level 15 (Local favourite)  the soundboard in voice, and the cozy lounge
// (emojis from other servers stay open to everyone: Discord checks @everyone for them in Airi's own replies,
// so taking them away would hide her menu and pet emojis)
//   boosters            everything up to level 15 right away, +50% /daily credits, a thank-you from Airi
// Channels (one styled category): perks-guide (read-only, Airi's pinned guide), selfies, pet-pics, cozy-snaps, art
// (Airi leaves a 🤎 on every picture there), contests (the team posts them, members read and react), contest-entries
// (pictures for everyone), what-we-love (a forum: one post per book, film, series, anime, game or song, with tags)
// and cozy-lounge (level 15+ and boosters).
// Running it again fixes anything that drifted and edits the guide instead of posting a second one.
const { ChannelType, PermissionFlagsBits: P } = require('discord.js');
const { query } = require('../../db');
const style = require('../../lib/serverstyle');

const LINE = /^airi,?\s+perks\s+setup\s*$/i;
const CAT = { plain: '🌷 Community', label: 'COMMUNITY', title: 'CORNERS', emoji: '🌷' };
const norm = (n) => String(n ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
// key, name, names it answers to, topic, kind
const CHANNELS = [
  ['perksguide', 'perks-guide', ['perksguide', 'perks'], 'Levels, perks and boosts: how they work 🌷', 'guide'],
  ['selfies', 'selfies', ['selfies', 'selfie'], 'Your own selfies only · keep it sfw · be kind 🤍', 'gallery'],
  ['petpics', 'pet-pics', ['petpics', 'petphotos'], 'Your real pets, in all their glory 🐾', 'gallery'],
  ['cozysnaps', 'cozy-snaps', ['cozysnaps', 'snaps', 'photos'], 'Coffee, food, rainy windows, desk setups: your cozy moments ☕', 'gallery'],
  ['art', 'art', ['art', 'artwork', 'creations'], 'Your art and things you made 🎨', 'gallery'],
  ['contests', 'contests', ['contests', 'contest'], 'Contests from the team: the theme, the rules, the prize and the winners 🏆', 'board'],
  ['entries', 'contest-entries', ['contestentries', 'entries', 'submissions'], 'Your contest entries go here · check the rules in contests first ✨', 'entries'],
  ['love', 'what-we-love', ['whatwelove', 'recommendations', 'recs'], 'Books, films, series, anime, games, music… one post per thing you love, with its tag. Say why you love it, and no spoilers in the title 📚', 'forum'],
  ['lounge', 'cozy-lounge', ['cozylounge'], 'For Local favourites (level 15+) and boosters 🛋️', 'lounge'],
];
// the tags on what-we-love posts
const LOVE_TAGS = [['books', '📚'], ['films', '🎬'], ['series', '📺'], ['anime', '🌸'], ['games', '🎮'], ['music', '🎧'], ['other', '✨']];
const PERK = { 5: [P.SendPolls, P.CreatePublicThreads], 10: [P.AttachFiles, P.EmbedLinks], 15: [P.UseSoundboard, P.UseExternalSounds] };
const ALL_PERKS = Object.values(PERK).flat();
const PICS = [P.AttachFiles, P.EmbedLinks];
const isStaffRole = (r) => r.permissions.has(P.Administrator) || r.permissions.has(P.ManageMessages) || r.permissions.has(P.ModerateMembers) || r.permissions.has(P.ManageGuild);

function guide(ch, m) {
  const at = (k, plain) => (ch[k] ? `${ch[k]}` : `#${plain}`);
  return [
    '🌷 **Perks & levels**',
    '-# chat, play and hang around: Airi gives you XP, and every level opens something new',
    '',
    '**how you level up**',
    `💬 chatting · 🎙️ voice · ☕ café treats and orders · 🎲 games and events`,
    `-# ${m('profile')} shows your level · every new level also gives credits (level × 5)`,
    '',
    '**what you unlock**',
    `🌱 **everyone** · chat everywhere, and pictures in ${at('selfies', 'selfies')} ${at('petpics', 'pet-pics')} ${at('cozysnaps', 'cozy-snaps')} ${at('art', 'art')} ${at('entries', 'contest-entries')} ${at('love', 'what-we-love')}`,
    '🪑 **level 5 · Regular** · polls and threads',
    '☕ **level 10 · Café friend** · pictures, GIFs and link previews in every channel',
    `⭐ **level 15 · Local favourite** · the soundboard in voice, and ${at('lounge', 'cozy-lounge')}`,
    '🛋️ **level 20, 30, 50** · Coffee connoisseur, Café legend, Café royalty: fancier name colours as you climb',
    '',
    '**boosters** 💜',
    '🚀 everything up to level 15, right away',
    `✨ +50% credits from ${m('daily')}, in every server`,
    '🤎 a thank-you from Airi, and our cozy gratitude',
    '',
    '**more corners**',
    `🏆 ${at('contests', 'contests')} · contests from the team · enter in ${at('entries', 'contest-entries')}`,
    `📚 ${at('love', 'what-we-love')} · one post per book, film, series, anime, game or song you love`,
    '',
    '**gallery manners**',
    '📸 your own pictures only · keep it sfw · ask before posting someone else\'s face',
    `🆘 screenshots for help are always fine in ${at('support', 'support')} and tickets`,
    '-# Airi leaves a 🤎 on every picture · captions and kind comments welcome',
  ].join('\n');
}

async function setup(guild, say = async () => {}) {
  const me = guild.members.me;
  for (const [p, n] of [[P.ManageChannels, 'Manage Channels'], [P.ManageRoles, 'Manage Roles']]) if (!me.permissions.has(p)) throw new Error(`I need **${n}** for this.`);
  await guild.channels.fetch(); await guild.roles.fetch();
  const everyone = guild.roles.everyone;
  // Airi posts picture cards everywhere: her own role must allow pictures before @everyone loses them
  const own = new (require('discord.js').PermissionsBitField)(me.roles.cache.filter((x) => x.id !== everyone.id).map((x) => x.permissions));
  if (!own.has(P.Administrator) && !PICS.every((p) => own.has(p))) throw new Error('my own role needs **Attach Files** and **Embed Links** first (Server Settings → Roles → Airi), or my picture cards would stop working');
  const styled = [...guild.channels.cache.values()].some((c) => c.type === ChannelType.GuildCategory && /⌦/.test(c.name));

  // the level roles (from /levels role-add and the community build) and the booster role
  const lv = (await query('SELECT level, role_id FROM level_roles WHERE guild_id = $1 ORDER BY level', [guild.id])).rows
    .map((r) => ({ level: r.level, role: guild.roles.cache.get(r.role_id) })).filter((r) => r.role);
  const booster = guild.roles.premiumSubscriberRole ?? null;
  const myTop = me.roles.highest.position;
  const editable = (r) => r && !r.managed && r.position < myTop;
  const roleLog = [];

  await say('🌷 setting up the perks…');
  // 1. nobody gets perks by default: not @everyone, not the other member roles (pronouns, pings…). Staff keep theirs.
  if (ALL_PERKS.some((p) => everyone.permissions.has(p))) { await everyone.setPermissions(everyone.permissions.remove(ALL_PERKS), 'Airi perks: unlocked by levels'); roleLog.push('@everyone: perks now come with levels'); }
  const perkRoles = new Set(lv.map((x) => x.role.id)); if (booster) perkRoles.add(booster.id);
  for (const r of guild.roles.cache.values()) {
    if (r.id === everyone.id || perkRoles.has(r.id) || !editable(r) || isStaffRole(r) || r.tags?.botId) continue;
    if (ALL_PERKS.some((p) => r.permissions.has(p))) await r.setPermissions(r.permissions.remove(ALL_PERKS), 'Airi perks: unlocked by levels').catch(() => {});
  }
  // 2. each level role gets its perks (and the ones below it, so no one loses anything)
  for (const { level, role } of lv) {
    const want = Object.entries(PERK).filter(([l]) => level >= Number(l)).flatMap(([, ps]) => ps);
    if (want.length && editable(role) && !want.every((p) => role.permissions.has(p))) { await role.setPermissions(role.permissions.add(want), 'Airi perks').catch(() => {}); roleLog.push(`${role.name}: level ${level} perks`); }
  }
  // 3. boosters: everything up to level 15 (Discord lets bots edit the booster role's permissions)
  let boosterOk = false;
  if (booster) boosterOk = await booster.setPermissions(booster.permissions.add(ALL_PERKS), 'Airi perks: thank you for boosting').then(() => true).catch(() => false);

  await say('🌷 building the community corner…');
  const catName = styled ? `${CAT.label} ⌦ .｡.: ${CAT.title}` : CAT.plain;
  let cat = guild.channels.cache.find((c) => c.type === ChannelType.GuildCategory && (norm(c.name) === norm(catName) || ['community', 'communitycorners'].includes(norm(c.name))));
  if (!cat) cat = await guild.channels.create({ name: catName, type: ChannelType.GuildCategory, reason: 'Airi perks' });
  else if (cat.name !== catName) await cat.setName(catName).catch(() => {});

  const lounge15 = lv.filter((x) => x.level >= 15).map((x) => x.role);
  const mine = { id: me.id, allow: [P.ViewChannel, P.SendMessages, P.ManageMessages, P.AddReactions, P.EmbedLinks, P.AttachFiles, P.ReadMessageHistory] };
  const perms = {
    guide: [{ id: everyone.id, allow: [P.ViewChannel, P.ReadMessageHistory], deny: [P.SendMessages, P.CreatePublicThreads, P.CreatePrivateThreads] }, mine],
    gallery: [{ id: everyone.id, allow: [P.ViewChannel, P.SendMessages, P.AttachFiles, P.EmbedLinks, P.AddReactions] }, mine],
    board: [{ id: everyone.id, allow: [P.ViewChannel, P.ReadMessageHistory, P.AddReactions], deny: [P.SendMessages, P.CreatePublicThreads, P.CreatePrivateThreads, P.SendMessagesInThreads] }, mine],
    entries: [{ id: everyone.id, allow: [P.ViewChannel, P.SendMessages, P.AttachFiles, P.EmbedLinks, P.AddReactions] }, mine],
    forum: [{ id: everyone.id, allow: [P.ViewChannel, P.SendMessages, P.SendMessagesInThreads, P.AttachFiles, P.EmbedLinks, P.AddReactions, P.ReadMessageHistory] }, mine],
    lounge: [{ id: everyone.id, deny: [P.ViewChannel] }, ...[...lounge15, booster].filter(Boolean).map((r) => ({ id: r.id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles, P.EmbedLinks] })), mine],
  };
  const all = [...guild.channels.cache.values()].filter((c) => c.type === ChannelType.GuildText || c.type === ChannelType.GuildForum);
  const ch = {}; let made = 0;
  const tags = LOVE_TAGS.map(([n, e]) => ({ name: n, emoji: { id: null, name: e } }));
  for (const [key, name, names, topic, kind] of CHANNELS) {
    let c = all.find((x) => names.includes(norm(x.name)) || names.includes(style.styledKey(x.name)));
    if (!c) {
      const base = { name, parent: cat.id, topic, permissionOverwrites: perms[kind], reason: 'Airi perks' };
      // a forum needs Community on: without it, what-we-love is a normal channel
      c = kind === 'forum'
        ? await guild.channels.create({ ...base, type: ChannelType.GuildForum, availableTags: tags, defaultReactionEmoji: { id: null, name: '🤎' } }).catch(() => guild.channels.create({ ...base, type: ChannelType.GuildText }))
        : await guild.channels.create({ ...base, type: ChannelType.GuildText });
      made += 1;
    } else {
      if (kind === 'forum' && c.type === ChannelType.GuildForum && !c.availableTags?.length && c.setAvailableTags) await c.setAvailableTags(tags).catch(() => {});
      if (c.parentId !== cat.id) await c.setParent(cat.id, { lockPermissions: false, reason: 'Airi perks' }).catch(() => {});
      await c.permissionOverwrites.set(perms[kind], 'Airi perks').catch(() => {});
    }
    ch[key] = c;
  }
  // 4. pictures outside the gallery: a channel that hands @everyone pictures back would undo it all, so those allows go.
  // Support and tickets keep pictures for everyone: bug reports need screenshots.
  const gallery = new Set(CHANNELS.filter((x) => x[4] !== 'guide').map(([k]) => ch[k]?.id));
  const helpdesk = ['support', 'tickets'].map((k) => require('./tidy').plan(guild).keep.get(k)).filter(Boolean);
  for (const c of helpdesk) await c.permissionOverwrites.edit(everyone.id, { AttachFiles: true, EmbedLinks: true }, { reason: 'Airi perks: screenshots for help' }).catch(() => {});
  for (const c of helpdesk) gallery.add(c.id);
  let fixed = 0;
  for (const c of guild.channels.cache.values()) {
    if (gallery.has(c.id) || !c.permissionOverwrites) continue;
    const o = c.permissionOverwrites.cache.get(everyone.id);
    if (o && PICS.some((p) => o.allow.has(p))) { await c.permissionOverwrites.edit(everyone.id, { AttachFiles: null, EmbedLinks: null }, { reason: 'Airi perks' }).then(() => { fixed += 1; }).catch(() => {}); }
  }
  // names, order and place (right after the café)
  const order = CHANNELS.map(([k, n]) => [ch[k], n]);
  for (const [j, [c, n]] of order.entries()) {
    if (styled) { const want = style.decorate(j, order.length, n, CAT.emoji); if (c.name !== want) await c.setName(want).catch(() => c.setName(want.replace(/\s/g, '-')).catch(() => {})); }
  }
  await guild.channels.setPositions(order.map(([c], j) => ({ channel: c.id, position: j }))).catch(() => {});
  const cafeCat = guild.channels.cache.find((c) => c.type === ChannelType.GuildCategory && ['cafethecounter', 'thecafe'].includes(norm(c.name)));
  if (cafeCat) await cat.setPosition(cafeCat.position + 1).catch(() => {});

  // 5. Airi remembers the gallery and the lounge (she hearts pictures there)
  const home = require('../../lib/airihome');
  if (home.isHome(guild.id)) {
    await query('INSERT INTO airi_home (guild_id) VALUES ($1) ON CONFLICT DO NOTHING', [guild.id]);
    await query("UPDATE airi_home SET channels = channels || $2::jsonb WHERE guild_id = $1", [guild.id, JSON.stringify({ gallery: CHANNELS.filter((x) => x[4] === 'gallery').map(([k]) => ch[k].id), lounge: ch.lounge.id, perks: ch.perksguide.id })]);
  }

  // 6. the guide: edit Airi's pinned one, or post and pin it
  await say('🌷 writing the guide…');
  const ids = await require('../utility/help').idsFor(guild).catch(() => new Map());
  const m = (name) => (ids.get(name) ? `</${name}:${ids.get(name)}>` : `/${name}`);
  const text = guide(ch, m);
  const pins = await ch.perksguide.messages.fetchPinned().catch(() => null);
  const old = pins?.find((x) => x.author.id === me.id && x.content.startsWith('🌷 **Perks & levels**'));
  if (old) await old.edit({ content: text, allowedMentions: { parse: [] } });
  else { const msg = await ch.perksguide.send({ content: text, allowedMentions: { parse: [] } }); await msg.pin().catch(() => {}); }
  return { made, ch, levels: lv.map((x) => x.level), booster: !!booster, boosterOk, fixed, roleLog };
}

module.exports = {
  LINE, CHANNELS, PERK, guide, _setup: setup,
  setup(client) {
    client.on('messageCreate', async (message) => {
      const t = message.content?.trim();
      if (!message.guild || message.author.bot || !t || !LINE.test(t)) return;
      if (!(await require('./showroom').ownerIds(client).catch(() => [])).includes(message.author.id)) return;
      const reply = await message.reply({ content: '🌷 setting up perks…', allowedMentions: { parse: [] } }).catch(() => null);
      const say = (c) => reply?.edit({ content: c, allowedMentions: { parse: [] } }).catch(() => {});
      try {
        const r = await setup(message.guild, say);
        const missing = [5, 10, 15].filter((l) => !r.levels.includes(l));
        await say([`🌷 **Perks are on!** ${r.made} new channels · ${CHANNELS.map(([k]) => r.ch[k]).join(' ')}`,
          `-# level roles with perks: ${r.levels.filter((l) => [5, 10, 15].includes(l) || l > 15).join(', ') || 'none'} · pictures outside the gallery fixed in ${r.fixed} channels`,
          missing.length ? `⚠️ no level role for level ${missing.join(', ')}: add one with \`/levels role-add\`, then run this again` : '',
          r.booster ? (r.boosterOk ? '-# 💜 boosters have every perk' : '⚠️ I couldn\'t edit the booster role: give it Attach Files, Embed Links, Polls, Threads and Soundboard by hand') : '-# 💜 no booster role yet: it appears with the first boost, then run this again'].filter(Boolean).join('\n'));
      } catch (e) { console.error('[perks]', e); await say(`⚠️ ${e.message}`); }
    });
  },
};
