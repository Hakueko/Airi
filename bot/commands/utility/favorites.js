// Café favorites: messages with enough ⭐ get reposted in the favorites channel.
const { Events, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits } = require('discord.js');
const { query, getSettings } = require('../../db');
const { card } = require('../../lib/ui');
const { colors } = require('../../config');

const STAR = '⭐';
const busy = new Set(); // avoid two updates of the same message at once

function favoriteCard(message, stars) {
  const embed = card(colors.gold)
    .setAuthor({ name: message.member?.displayName ?? message.author.username, iconURL: message.author.displayAvatarURL() })
    .setDescription(message.content?.slice(0, 4000) || null)
    .setFooter({ text: `#${message.channel.name}` })
    .setTimestamp(message.createdAt);
  const img = message.attachments.find((a) => a.contentType?.startsWith('image/'));
  if (img) embed.setImage(img.url);
  else if (message.embeds[0]?.image?.url) embed.setImage(message.embeds[0].image.url);
  if (!message.content && !img) embed.setDescription('*(a message without text)*');
  return {
    content: `${STAR} **${stars}** · ${message.channel}`,
    embeds: [embed],
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setLabel('Jump to message').setStyle(ButtonStyle.Link).setURL(message.url),
    )],
    allowedMentions: { parse: [] },
  };
}

async function update(reaction) {
  if (reaction.partial) reaction = await reaction.fetch().catch(() => null);
  if (!reaction || reaction.emoji.name !== STAR) return;
  const message = reaction.message.partial ? await reaction.message.fetch().catch(() => null) : reaction.message;
  if (!message?.inGuild() || message.author.bot) return;

  const s = await getSettings(message.guildId);
  if (!s.favoritesCh || message.channelId === s.favoritesCh) return;
  const target = await message.guild.channels.fetch(s.favoritesCh).catch(() => null);
  if (!target) return;
  if (message.channel.nsfw && !target.nsfw) return; // never move NSFW posts into a normal channel
  if (!target.permissionsFor(message.guild.members.me)?.has([PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) return;

  if (busy.has(message.id)) return;
  busy.add(message.id);
  try {
    // Stars from the author on their own message don't count
    const users = await reaction.users.fetch().catch(() => null);
    const stars = users ? users.filter((u) => !u.bot && u.id !== message.author.id).size : reaction.count;
    const needed = Number(s.favoritesMin) || 3;
    const row = (await query('SELECT favorite_msg_id FROM favorites WHERE message_id = $1', [message.id])).rows[0];

    if (row?.favorite_msg_id) {
      const fav = await target.messages.fetch(row.favorite_msg_id).catch(() => null);
      await fav?.edit(favoriteCard(message, stars)).catch(() => {});
      await query('UPDATE favorites SET stars = $2 WHERE message_id = $1', [message.id, stars]);
    } else if (stars >= needed) {
      const fav = await target.send(favoriteCard(message, stars));
      await query(
        `INSERT INTO favorites (message_id, guild_id, favorite_msg_id, stars) VALUES ($1, $2, $3, $4)
         ON CONFLICT (message_id) DO UPDATE SET favorite_msg_id = $3, stars = $4`,
        [message.id, message.guildId, fav.id, stars],
      );
    }
  } finally {
    busy.delete(message.id);
  }
}

module.exports = {
  setup(client) {
    const run = (r) => update(r).catch((err) => console.error('[favorites]', err.message));
    client.on(Events.MessageReactionAdd, run);
    client.on(Events.MessageReactionRemove, run);
  },
};
