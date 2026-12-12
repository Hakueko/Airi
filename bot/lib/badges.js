// Badges people earn in a server's café. award() is safe to call any number of times.
const { query } = require('../db');

const BADGES = {
  first_order: { emoji: '☕', name: 'First order', about: 'Ordered for the first time' },
  first_brew: { emoji: '🫖', name: 'Apron on', about: 'Brewed a first order as a barista' },
  perfect_10: { emoji: '⭐', name: 'Steady hands', about: '10 perfect brews' },
  brews_100: { emoji: '🏆', name: 'Master barista', about: '100 orders brewed' },
  regular: { emoji: '🪑', name: 'Regular', about: '10 orders at this café' },
  generous: { emoji: '🎁', name: 'Generous', about: 'Treated friends 5 times' },
  sharer: { emoji: '🤝', name: 'Sharing is caring', about: 'Shared 5 treats with the table' },
  pet_parent: { emoji: '🐾', name: 'Pet parent', about: 'Adopted a café pet' },
  tipper: { emoji: '💝', name: 'Big heart', about: 'Tipped a barista' },
  finder: { emoji: '🔎', name: 'Lost & found', about: 'Returned something Airi found' },
  rush: { emoji: '🔥', name: 'Rush survivor', about: 'Brewed during a rush hour' },
  barista_week: { emoji: '👑', name: 'Barista of the week', about: 'Brewed the most orders in a week' },
  treat: { emoji: '🎀', name: 'My treat', about: 'Ordered a drink for a friend' },
  loyal: { emoji: '🎟️', name: 'Loyal guest', about: 'Filled a loyalty card' },
  host: { emoji: '🧳', name: 'Kind host', about: 'Brought a visiting guest what they asked for' },
  critic: { emoji: '🧐', name: 'Five stars', about: 'Impressed the food critic' },
  buddies: { emoji: '☕', name: 'Coffee buddies', about: 'Three coffee dates in a row with the same friend' },
  shift: { emoji: '⏱️', name: 'On the clock', about: 'Brewed 10 orders in one shift' },
  team: { emoji: '🎯', name: 'Team player', about: 'Helped the café reach its weekly goal' },
};

// Returns the badge if it's new for them, otherwise null
async function award(guildId, userId, badge) {
  const r = await query(
    'INSERT INTO badges (guild_id, user_id, badge) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING badge',
    [guildId, userId, badge],
  );
  return r.rowCount ? BADGES[badge] : null;
}

async function list(guildId, userId) {
  const r = await query('SELECT badge FROM badges WHERE guild_id = $1 AND user_id = $2 ORDER BY earned_at', [guildId, userId]);
  return r.rows.map((x) => BADGES[x.badge]).filter(Boolean);
}

// A small line in the channel when someone earns one
async function announce(channel, userId, badge) {
  if (!badge || !channel) return;
  const ch = channel?.guildId ? (await require('./cafelog').logChannel(channel.client, channel.guildId)) ?? channel : channel;
  await ch?.send({ content: `-# ${badge.emoji} <@${userId}> earned the **${badge.name}** badge!`, allowedMentions: { parse: [] } }).catch(() => {});
}

module.exports = { BADGES, award, list, announce };
