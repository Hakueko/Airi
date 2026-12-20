// "airi academy setup" (owner only, typed in the server): the Academy gets its own category, the cozy way.
//   guide          read-only: Airi's short guide to the Academy (she edits it when the line runs again)
//   barista-academy  the HQ's Academy channel (/academy start), moved in
//   order-board    the HQ's global order board, moved in: it's the licensed baristas' workplace
//   student-lounge for trainees: questions, tips, cheering each other on (everyone can talk)
//   barista-lounge only for licensed baristas (the HQ's ☕ Barista, ⭐ Senior, 🧑‍🏫 Mentor and 👑 Head Barista roles)
// In a styled server ("airi style server") the category and channels get the same cozy style.
const { ChannelType, PermissionFlagsBits: P } = require('discord.js');
const { query } = require('../../db');
const style = require('../../lib/serverstyle');

const LINE = /^airi,?\s+academy\s+setup\s*$/i;
const CAT = { plain: '🎓 The Academy', label: 'ACADEMY', title: 'BARISTA SCHOOL', emoji: '🎓' };
const norm = (n) => String(n ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
// key, name, plain names it answers to, topic
const CHANNELS = [
  ['guide', 'academy-guide', ['academyguide', 'guide'], 'How the Barista Academy works: read me first 🎓'],
  ['academy', 'barista-academy', ['baristaacademy', 'academy'], 'Type /academy start here to train for your barista licence'],
  ['board', 'order-board', ['orderboard'], 'Orders from cafés everywhere · licensed baristas: /counter shift to go on duty'],
  ['students', 'student-lounge', ['studentlounge', 'students'], 'For trainees: questions, tips and cheering each other on'],
  ['baristas', 'barista-lounge', ['baristalounge', 'baristas'], 'For licensed baristas: shop talk, tips and tired feet'],
];

function guide(ch) {
  const at = (k, plain) => (ch[k] ? `${ch[k]}` : `#${plain}`);
  return [
    '🎓 **The Barista Academy**',
    '-# learn the counter with Airi, earn your licence, and brew for cafés all over the world',
    '',
    '**how it works**',
    '📖 **Lessons** · 5 short lessons about the counter',
    '🫖 **Practice** · 3 practice brews, no pressure',
    '📝 **Quiz** · 5 questions, 4 right to pass',
    '🎓 **Exam** · 2 brews: one perfect, one at least good',
    '🤝 **Barista Code** · your promise to be kind and honest',
    '🪪 then your **numbered licence**, valid in every café of the Airi world',
    '-# missed a step? try it again in an hour · the steps you passed stay passed',
    '',
    '**where to go**',
    `🎓 ${at('academy', 'barista-academy')} · type **/academy start** to begin or carry on`,
    `💬 ${at('students', 'student-lounge')} · questions, tips, cheering each other on`,
    `🧾 ${at('board', 'order-board')} · orders from cafés everywhere · **/counter shift** to go on duty`,
    `☕ ${at('baristas', 'barista-lounge')} · opens up once you have your licence`,
    '',
    '**growing**',
    '⭐ **Senior Barista** · comes by itself: 100 global brews, 10 hours on shift, no strikes',
    '🧑‍🏫 **Mentor** · 👑 **Head Barista** · chosen by the staff',
    '-# **/academy licence** shows your card · **/academy skills** your rank · 3 strikes pause a licence for a week',
  ].join('\n');
}

async function setup(guild, say = async () => {}) {
  const me = guild.members.me;
  if (!me.permissions.has(P.ManageChannels)) throw new Error('I need **Manage Channels** for this.');
  await guild.channels.fetch();
  const hqRow = (await query('SELECT channels, roles FROM hqs WHERE guild_id = $1', [guild.id])).rows[0] ?? {};
  const styled = [...guild.channels.cache.values()].some((c) => c.type === ChannelType.GuildCategory && /⌦/.test(c.name));
  const catName = styled ? `${CAT.label} ⌦ .｡.: ${CAT.title}` : CAT.plain;
  let cat = guild.channels.cache.find((c) => c.type === ChannelType.GuildCategory && (norm(c.name) === norm(catName) || ['academy', 'theacademy', 'academybaristaschool'].includes(norm(c.name))));
  if (!cat) cat = await guild.channels.create({ name: catName, type: ChannelType.GuildCategory, reason: 'Airi academy' });
  else if (cat.name !== catName) await cat.setName(catName).catch(() => {});

  const everyone = guild.roles.everyone.id;
  const baristaRoles = ['barista', 'senior', 'mentor', 'head'].map((k) => hqRow.roles?.[k]).filter((id) => id && guild.roles.cache.has(id));
  const mine = { id: me.id, allow: [P.ViewChannel, P.SendMessages, P.ManageMessages, P.EmbedLinks, P.AttachFiles, P.ReadMessageHistory] };
  const perms = {
    guide: [{ id: everyone, allow: [P.ViewChannel, P.ReadMessageHistory], deny: [P.SendMessages, P.CreatePublicThreads, P.CreatePrivateThreads, P.AddReactions] }, mine],
    students: [mine],
    baristas: [{ id: everyone, deny: [P.ViewChannel] }, ...baristaRoles.map((id) => ({ id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory] })), mine],
  };
  const all = [...guild.channels.cache.values()].filter((c) => c.type === ChannelType.GuildText);
  const ch = {}; let made = 0; let moved = 0;
  for (const [key, name, names, topic] of CHANNELS) {
    const fixed = hqRow.channels?.[key]; // the HQ remembers its academy and board channels
    let c = (fixed && guild.channels.cache.get(fixed)) || all.find((x) => names.includes(norm(x.name)) || names.includes(style.styledKey(x.name)));
    if (!c && (key === 'academy' || key === 'board')) continue; // those belong to the HQ build: never made here
    if (!c) { c = await guild.channels.create({ name, type: ChannelType.GuildText, parent: cat.id, topic, permissionOverwrites: perms[key], reason: 'Airi academy' }); made += 1; }
    else {
      if (c.parentId !== cat.id) { await c.setParent(cat.id, { lockPermissions: false, reason: 'Airi academy' }).catch(() => {}); moved += 1; }
      if (perms[key] && key === 'baristas') await c.permissionOverwrites.set(perms[key]).catch(() => {}); // keep the lounge licence-only
    }
    ch[key] = c;
  }
  // order and (in a styled server) the cozy names
  const order = CHANNELS.map(([k, n]) => [ch[k], n]).filter(([c]) => c);
  for (const [j, [c, n]] of order.entries()) {
    if (styled) { const want = style.decorate(j, order.length, n, CAT.emoji); if (c.name !== want) await c.setName(want).catch(() => c.setName(want.replace(/\s/g, '-')).catch(() => {})); }
  }
  await guild.channels.setPositions(order.map(([c], j) => ({ channel: c.id, position: j }))).catch(() => {});
  // the category right after the café one
  const cafeCat = guild.channels.cache.find((c) => c.type === ChannelType.GuildCategory && ['cafethecounter', 'thecafe'].includes(norm(c.name)));
  if (cafeCat) await cat.setPosition(cafeCat.position + 1).catch(() => {});
  // the guide: edit Airi's pinned guide if it's there, else post and pin it
  await say('🎓 writing the guide…');
  const text = guide(ch);
  const pins = await ch.guide.messages.fetchPinned().catch(() => null);
  const old = pins?.find((m) => m.author.id === me.id && m.content.startsWith('🎓 **The Barista Academy**'));
  if (old) await old.edit({ content: text, allowedMentions: { parse: [] } });
  else { const m = await ch.guide.send({ content: text, allowedMentions: { parse: [] } }); await m.pin().catch(() => {}); }
  if (ch.students) {
    const hello = (await ch.students.messages.fetch({ limit: 5 }).catch(() => null))?.find((m) => m.author.id === me.id);
    if (!hello && made) await ch.students.send({ content: `☕ welcome, trainees! ask anything about the Academy here, help each other out, and tell us when you get your licence 🎓\n-# the steps are in ${ch.guide}`, allowedMentions: { parse: [] } }).catch(() => {});
  }
  return { made, moved, ch, baristaRoles: baristaRoles.length };
}

module.exports = {
  LINE, CHANNELS, guide, _setup: setup,
  setup(client) {
    client.on('messageCreate', async (message) => {
      const t = message.content?.trim();
      if (!message.guild || message.author.bot || !t || !LINE.test(t)) return;
      if (!(await require('./showroom').ownerIds(client).catch(() => [])).includes(message.author.id)) return;
      const reply = await message.reply({ content: '🎓 setting up the Academy…', allowedMentions: { parse: [] } }).catch(() => null);
      const say = (c) => reply?.edit({ content: c, allowedMentions: { parse: [] } }).catch(() => {});
      try {
        const r = await setup(message.guild, say);
        await say([`🎓 **The Academy has its own corner!** ${r.made} new channels · ${r.moved} moved in`,
          `-# ${CHANNELS.map(([k]) => r.ch[k]).filter(Boolean).join(' · ')}`,
          r.baristaRoles ? `-# the barista lounge opens for the ${r.baristaRoles} barista roles` : '⚠️ I couldn\'t find the HQ\'s barista roles, so only staff see the barista lounge for now'].join('\n'));
      } catch (e) { console.error('[academy room]', e); await say(`⚠️ ${e.message}`); }
    });
  },
};
