const { card } = require('./ui');
const { emoji } = require('../config');
const { file } = require('./assets');
const { namedBanner, BOARD_SLOT } = require('./namecard');

const DEFAULT_WELCOME = "Hey {user}, welcome to **{server}**! 🎉 The kettle's on and there's a cozy seat by the window with your name on it. You're member **#{count}**, so make yourself at home ☕";

function fill(text, member) {
  return text
    .replaceAll('{user}', `<@${member.id}>`)
    .replaceAll('{server}', member.guild.name)
    .replaceAll('{count}', String(member.guild.memberCount));
}

async function welcomeCard(member, settings) {
  const embed = card()
    .setTitle(`Welcome to ${member.guild.name}! ☕`)
    .setDescription(fill(settings.welcomeMsg || DEFAULT_WELCOME, member))
    .setThumbnail(member.user.displayAvatarURL({ size: 256 }))
    .setFooter({ text: `Member #${member.guild.memberCount}` });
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
