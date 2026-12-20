// "airi refresh posts" (owner only, typed in Airi's home): rewrites Airi's own info posts so they match the server
// as it is now (after "airi tidy server"): only channels that still exist, and the one official invite
// (config.supportUrl). She edits her posts in place; she never posts a second copy.
//   about-airi  what Airi is, where to go, quick answers and links (the old info + welcome + FAQ in one)
//   rules       the server rules and how we moderate
//   tickets     the private-help post with its button
const config = require('../../config');
const tidy = require('./tidy');

const LINE = /^airi,?\s+refresh\s+posts\s*$/i;

function about({ ch, m, links }) {
  const where = [
    ch.rules && `📜 ${ch.rules} · the short, cozy rules`,
    ch.roles && `🎭 ${ch.roles} · pick your pings and pronouns`,
    ch.news && `📢 ${ch.news} · updates, status and sneak peeks`,
    ch.chat && `💬 ${ch.chat} · just chatting, Airi pops in too`,
    ch.cafe && `☕ ${ch.cafe} · try her: ${m('daily')}, then ${m('order')} a drink`,
    ch.intros && `👋 ${ch.intros} · say hi, Airi will answer`,
    ch.guide && `🎓 ${ch.guide} · the Barista Academy, step by step`,
    ch.perksguide && `🌷 ${ch.perksguide} · levels, perks and the picture channels`,
    ch.support && `🆘 ${ch.support} · questions and bugs`,
    ch.tickets && `🎫 ${ch.tickets} · something private`,
  ].filter(Boolean);
  return [
    '# 📖 About Airi',
    'Airi is a cozy café bot: she turns a server into a little café its members run together. This is her home.',
    '',
    '**what she does**',
    '☕ **a café that runs itself** · members order, baristas brew, the pantry fills up',
    '🐾 **café pets** · adopt, dress up, teach tricks, send them on trips',
    '🎓 **barista academy** · earn a licence and brew for cafés all over the world',
    '🎲 **games** · Brewdle, trivia and Airi\'s daily games here',
    '🎧 **café radio** · lo-fi and rain sounds in voice',
    '💬 **talk to her** · mention Airi and she answers and remembers you',
    '',
    '**where to go**',
    ...where,
    '',
    '**quick answers**',
    `**commands don't show up?** refresh Discord (Ctrl+R)`,
    `**set her up in your server?** ${m('start')} → **Set up for me**, she makes everything herself`,
    `**"I need permission to…"?** give her **Manage Channels** and **Manage Roles**`,
    '',
    '**links**',
    `☕ [add Airi to your server](${links.invite}) · 🗳️ [vote on top.gg](${links.vote})`,
    `💌 invite your friends: ${links.server}`,
    '',
    `-# ${m('help')} shows every command · ${m('about')} shows Airi's version`,
  ].join('\n');
}

async function refresh(guild, say = async () => {}) {
  const community = require('./community');
  await guild.channels.fetch();
  const p = tidy.plan(guild);
  const ch = Object.fromEntries([...p.keep.entries()]);
  if (!ch.info) throw new Error('I can\'t find the about-airi channel.');
  const ids = await require('../utility/help').idsFor(guild);
  const m = (name, sub) => (ids.get(name) ? `</${name}${sub ? ` ${sub}` : ''}:${ids.get(name)}>` : `/${name}${sub ? ` ${sub}` : ''}`);
  const links = {
    invite: `https://discord.com/oauth2/authorize?client_id=${guild.client.user.id}&permissions=${require('../../lib/register').INVITE_PERMISSIONS}&scope=bot+applications.commands`,
    vote: `https://top.gg/bot/${guild.client.user.id}/vote`,
    server: config.supportUrl,
  };
  const done = [];
  await say('📝 rewriting about-airi…');
  const text = about({ ch, m, links });
  if (text.length > 2000) throw new Error(`the about post is too long (${text.length})`);
  await community.upsert(ch.info, { content: text }); done.push(`${ch.info}`);
  // the community build's texts, with today's channels (a missing one reads as plain text, never "undefined")
  const named = new Proxy(ch, { get: (t, k) => t[k] ?? (typeof k === 'string' ? `#${k}` : undefined) });
  const t = community.texts({ guild, ch: named, role: {}, m, links });
  if (ch.rules) { await community.upsert(ch.rules, { content: t.rules1 }); await community.upsert(ch.rules, { content: t.rules2 }); done.push(`${ch.rules}`); }
  if (ch.tickets) { await community.upsert(ch.tickets, { content: t.tickets, components: community.ticketButton() }); done.push(`${ch.tickets}`); }
  return done;
}

module.exports = {
  LINE, about, _refresh: refresh,
  setup(client) {
    client.on('messageCreate', async (message) => {
      const t = message.content?.trim();
      if (!message.guild || message.author.bot || !t || !LINE.test(t)) return;
      if (!(await require('./showroom').ownerIds(client).catch(() => [])).includes(message.author.id)) return;
      const reply = await message.reply({ content: '📝 refreshing my posts…', allowedMentions: { parse: [] } }).catch(() => null);
      const say = (c) => reply?.edit({ content: c, allowedMentions: { parse: [] } }).catch(() => {});
      try {
        const done = await refresh(message.guild, say);
        await say(`✨ **Posts refreshed** · ${done.join(' · ')}\n-# every link points at today's channels, invite: ${config.supportUrl}`);
      } catch (e) { console.error('[posts]', e); await say(`⚠️ ${e.message}`); }
    });
  },
};
