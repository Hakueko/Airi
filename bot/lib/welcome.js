const { card } = require('./ui');
const { emoji } = require('../config');

const DEFAULT_WELCOME = "Hey {user}, welcome to **{server}**! 🎉 The kettle's on and there's a cozy seat by the window with your name on it. You're member **#{count}**, so make yourself at home ☕";

function fill(text, member) {
  return text
    .replaceAll('{user}', `<@${member.id}>`)
    .replaceAll('{server}', member.guild.name)
    .replaceAll('{count}', String(member.guild.memberCount));
}

function welcomeCard(member, settings) {
  const embed = card()
    .setTitle(`Welcome to ${member.guild.name}! ☕`)
    .setDescription(fill(settings.welcomeMsg || DEFAULT_WELCOME, member))
    .setThumbnail(member.user.displayAvatarURL({ size: 256 }))
    .setFooter({ text: `Member #${member.guild.memberCount}` });
  if (settings.welcomeImg) embed.setImage(settings.welcomeImg);
  return { content: `Hi <@${member.id}>! 👋`, embeds: [embed], allowedMentions: { users: [member.id] } };
}

module.exports = { DEFAULT_WELCOME, welcomeCard, fill, arrow: emoji.arrow };
