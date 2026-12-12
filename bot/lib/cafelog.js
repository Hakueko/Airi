// Where the café's small news goes: the log channel if the café has one, otherwise the café channel.
// Orders, guests, lost & found and rush hours stay in the café channel; this is for everything else.
const { getCafe } = require('./cafe');

async function logChannel(client, guildId) {
  const cafe = await getCafe(guildId);
  const id = cafe.log_channel_id || cafe.channel_id;
  return id ? client.channels.fetch(id).catch(() => null) : null;
}

async function log(client, guildId, payload) {
  const ch = await logChannel(client, guildId);
  return ch?.send({ allowedMentions: { parse: [] }, ...(typeof payload === 'string' ? { content: payload } : payload) }).catch(() => null);
}

module.exports = { logChannel, log };
