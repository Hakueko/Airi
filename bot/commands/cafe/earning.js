// Passive earning: chatting and voice time give credits (only where the café is open).
const { Events } = require('discord.js');
const { RULES, earn } = require('../../lib/economy');
const { getCafe } = require('../../lib/cafe');

const lastChat = new Map(); // `${guild}:${user}` -> time of last rewarded message
const openCache = new Map(); // guild -> { open, until }

async function cafeOpen(guildId) {
  const c = openCache.get(guildId);
  if (c && c.until > Date.now()) return c.open;
  const open = (await getCafe(guildId)).is_open;
  openCache.set(guildId, { open, until: Date.now() + 60_000 });
  return open;
}

const isNew = (user) => Date.now() - user.createdTimestamp < RULES.newAccountDays * 86400e3;
const half = (n, user) => (isNew(user) ? Math.max(1, Math.floor(n / 2)) : n);

async function onMessage(message) {
  if (message.author.bot || !message.inGuild()) return;
  const k = `${message.guildId}:${message.author.id}`;
  const now = Date.now();
  if (now - (lastChat.get(k) ?? 0) < RULES.chat.cooldownMs) return;
  lastChat.set(k, now);
  if (!(await cafeOpen(message.guildId))) return;
  await earn(message.guildId, message.author.id, 'chat', {
    credits: half(RULES.chat.credits, message.author), xp: RULES.chat.xp, message: true,
  });
  await require('../../lib/levels').check(message.client, message.guildId, message.author.id);
}

// Every 5 minutes: reward people actually hanging out in voice
async function voiceTick(client) {
  for (const guild of client.guilds.cache.values()) {
    const afk = guild.afkChannelId;
    const channels = guild.channels.cache.filter((c) => c.isVoiceBased() && c.id !== afk);
    let open = null;
    for (const ch of channels.values()) {
      const humans = ch.members.filter((m) => !m.user.bot);
      if (humans.size < 2) continue; // alone in a channel doesn't count
      for (const m of humans.values()) {
        const v = m.voice;
        if (v.selfDeaf || v.serverDeaf) continue; // not really listening
        open ??= await cafeOpen(guild.id);
        if (!open) break;
        await earn(guild.id, m.id, 'voice', {
          credits: half(RULES.voice.credits, m.user), xp: RULES.voice.xp, minutes: RULES.voice.everyMs / 60_000,
        }).then(() => require('../../lib/levels').check(client, guild.id, m.id)).catch((e) => console.error('[voice]', e.message));
      }
    }
  }
}

module.exports = {
  setup(client) {
    client.on(Events.MessageCreate, (m) => onMessage(m).catch((e) => console.error('[chat earn]', e.message)));
    // A repeating loop (not a one-off wait), started once the bot is ready
    client.once(Events.ClientReady, () => {
      setInterval(() => voiceTick(client).catch((e) => console.error('[voice]', e.message)), RULES.voice.everyMs);
    });
  },
  _test: { cafeOpen },
};
