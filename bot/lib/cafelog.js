// Where the café's small news goes: the log channel if the café has one, otherwise the café channel.
// Orders, guests, lost & found and rush hours stay in the café channel; this is for everything else.
const { getCafe } = require('./cafe');

async function logChannel(client, guildId) {
  const cafe = await getCafe(guildId);
  const id = cafe.log_channel_id || cafe.channel_id;
  return id ? client.channels.fetch(id).catch(() => null) : null;
}

// payload.airi (optional): what happened, in words. Airi then adds a short comment in her own voice (if her chat is on).
async function log(client, guildId, payload) {
  const ch = await logChannel(client, guildId);
  const { airi, ...msg } = typeof payload === 'string' ? { content: payload } : payload;
  const sent = await ch?.send({ allowedMentions: { parse: [] }, ...msg }).catch(() => null);
  if (sent && airi) {
    require('./airichat').comment(guildId, airi).then((c) => c && ch.send({ content: c, allowedMentions: { parse: [] } })).catch(() => {});
  }
  return sent;
}

module.exports = { logChannel, log };
