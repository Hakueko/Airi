const { card } = require('./ui');
const { emoji } = require('../config');
const { file } = require('./assets');
const { namedBanner, BOARD_SLOT } = require('./namecard');

const DEFAULT_WELCOME = "Hey {user}, welcome to **{server}**! 🎉 The kettle's on and there's a cozy seat by the window with your name on it. You're member **#{count}**, so make yourself at home ☕";

function fill(text, member, { ping = true } = {}) {
  return text
    .replaceAll('{user}', ping ? `<@${member.id}>` : `**${member.displayName}**`)
    .replaceAll('{server}', member.guild.name)
    .replaceAll('{count}', String(member.guild.memberCount));
}

// In Airi's home server the card also carries the running giveaway and a few directions (instead of a second welcome
// message): where to start, where to say hi, where to chat
const plainName = (n) => String(n ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
async function homeHint(member) {
  const home = require('./airihome');
  if (!home.isHome(member.guild.id)) return '';
  const g = member.guild; const c = await home.channels(g).catch(() => ({}));
  const find = (...names) => [...g.channels.cache.values()].find((x) => x.type === 0 && names.includes(plainName(x.name))) ?? null;
  const lines = [];
  const { query } = require('../db');
  const ga = (await query("SELECT * FROM giveaways WHERE guild_id = $1 AND state IN ('waiting', 'open') ORDER BY id DESC LIMIT 1", [g.id]).catch(() => ({ rows: [] }))).rows[0];
  if (ga) {
    const where = g.channels.cache.get(ga.channel_id) ?? '#giveaway';
    lines.push(ga.state === 'waiting'
      ? `🎁 **${ga.winners}× ${ga.prize.replace(/^Discord\s+/i, '')} giveaway** when we reach **${ga.target_members} members** · we're ${Math.min(g.memberCount, ga.target_members)} now · ${where}`
      : `🎁 **${ga.winners}× ${ga.prize.replace(/^Discord\s+/i, '')} giveaway** is open · press Join in ${where}`);
  }
  const rules = find('rules'); const info = find('aboutairi', 'info');
  const start = [rules, info].filter(Boolean).join(' · ');
  const steps = [start && `start in ${start}`, c.intros && `say hi in ${c.intros}`, c.chat && `chat in ${c.chat}`].filter(Boolean);
  if (steps.length) lines.push(`${steps.join(' · ')} 🤎`);
  return lines.length ? `\n${lines.map((l) => `-# ${l}`).join('\n')}` : '';
}

async function welcomeCard(member, settings) {
  const embed = card()
    .setTitle(`Welcome to ${member.guild.name}! ☕`)
    // one ping per welcome: the "Hi @name" line above pings, the card itself uses their name
    .setDescription(fill(settings.welcomeMsg || DEFAULT_WELCOME, member, { ping: false }) + await homeHint(member))
    .setThumbnail(member.user.displayAvatarURL({ size: 256 }));
  if (!(settings.welcomeMsg || DEFAULT_WELCOME).includes('{count}')) embed.setFooter({ text: `Member #${member.guild.memberCount}` });
  // Their own banner if they set one, otherwise Airi's pixel café banner
  const files = [];
  if (settings.welcomeImg) embed.setImage(settings.welcomeImg);
  else {
    // WELCOME + their name on the chalkboard (falls back to the plain banner)
    const named = await namedBanner('welcome_named.png', member.displayName, BOARD_SLOT, 'welcome.png');
    files.push(named ?? file('welcome.png'));
    embed.setImage('attachment://welcome.png');
  }
  return { content: `Hi <@${member.id}>! 👋`, embeds: [embed], files, allowedMentions: { users: [member.id] } };
}

module.exports = { DEFAULT_WELCOME, welcomeCard, fill, arrow: emoji.arrow };
