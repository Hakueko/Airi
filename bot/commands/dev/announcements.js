// "airi announcements setup" (owner line, Airi's home server): #announcements under Start here, right after #news.
// #news is Airi's own updates; #announcements is the owner's: vote reminders, movie nights, other server news.
// Members can read and react, only the team and Airi can post. An Announcement channel when the server has
// Community on (people can follow it), else a normal one. Running it again fixes the permissions and topic.
const { ChannelType, PermissionFlagsBits: P } = require('discord.js');
const style = require('../../lib/serverstyle');

const LINE = /^airi,?\s+announcements?\s+setup\s*$/i;
const START_CAT = ['starthere', 'infowelcome'];
const TOPIC = 'Server news from the team: vote reminders, movie nights and other little events 📣';
const norm = (n) => String(n ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const isText = (c) => c.type === ChannelType.GuildText || c.type === ChannelType.GuildAnnouncement;

async function setup(guild) {
  const me = guild.members.me;
  if (!me.permissions.has(P.ManageChannels)) throw new Error('I need **Manage Channels** for this.');
  await guild.channels.fetch();
  const perms = [
    { id: guild.roles.everyone.id, allow: [P.ViewChannel, P.ReadMessageHistory, P.AddReactions], deny: [P.SendMessages, P.CreatePublicThreads, P.CreatePrivateThreads, P.SendMessagesInThreads] },
    { id: me.id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.EmbedLinks, P.AttachFiles, P.MentionEveryone] },
  ];
  const cats = [...guild.channels.cache.values()];
  const cat = cats.find((c) => c.type === ChannelType.GuildCategory && START_CAT.includes(norm(c.name)));
  const styled = /⌦/.test(cat?.name ?? '');
  const name = styled ? style.decorate(1, 3, 'announcements', '📣') : '📣・announcements';
  let ch = cats.find((c) => isText(c) && ['announcements', 'announce'].includes(norm(c.name)));
  if (ch) {
    await ch.permissionOverwrites.set(perms).catch(() => {});
    await ch.setTopic(TOPIC).catch(() => {});
    return { ch, made: false };
  }
  const community = guild.features?.includes('COMMUNITY');
  const make = (type, n) => guild.channels.create({ name: n, type, parent: cat?.id, topic: TOPIC, permissionOverwrites: perms, reason: 'Airi: the owner\'s announcements' });
  ch = await make(community ? ChannelType.GuildAnnouncement : ChannelType.GuildText, name)
    .catch(() => make(ChannelType.GuildText, name))
    .catch(() => make(ChannelType.GuildText, 'announcements'));
  const news = cat && cats.find((c) => c.parentId === cat.id && isText(c) && norm(c.name) === 'news');
  if (news) await ch.setPosition(news.position + 1).catch(() => {});
  return { ch, made: true };
}

module.exports = {
  LINE, _setup: setup,
  setup(client) {
    client.on('messageCreate', async (message) => {
      const t = message.content?.trim();
      if (!t || !LINE.test(t) || !message.guild || message.author.bot) return;
      if (!(await require('./showroom').ownerIds(client).catch(() => [])).includes(message.author.id)) return;
      if (!require('../../lib/airihome').isHome(message.guild.id)) { await message.reply({ content: '📣 This one is for my home café.', allowedMentions: { parse: [] } }).catch(() => {}); return; }
      try {
        const { ch, made } = await setup(message.guild);
        await message.reply({ content: `📣 ${made ? 'made' : 'fixed up'} ${ch} · members can read and react, only the team posts\n-# for pings, mention the **Event ping** or **News ping** role (people pick them in #roles)`, allowedMentions: { parse: [] } });
      } catch (e) { console.error('[announce]', e); await message.reply({ content: `⚠️ ${e.message}`, allowedMentions: { parse: [] } }).catch(() => {}); }
    });
  },
};
