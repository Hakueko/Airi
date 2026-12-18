// Badges people earn in a server's café. award() is safe to call any number of times.
const { query } = require('../db');
const { WORLD } = require('./world'); // v1.3: players, pets, badges… are global

const BADGES = {
  first_order: { emoji: '☕', name: 'First order', about: 'Ordered for the first time' },
  champion: { emoji: '🏆', name: 'Weekly champion', about: 'Won a weekly game tournament' },
  supporter: { emoji: '💌', name: 'Supporter', about: 'Voted for Airi 10 times' },
  alchemist: { emoji: '🧪', name: 'Alchemist', about: 'Discovered a secret drink in the lab' },
  bestfriend: { emoji: '💞', name: 'Best friends', about: 'Reached 10 hearts with a regular' },
  explorer: { emoji: '🧭', name: 'Explorer', about: 'Sent a pet on 10 expeditions' },
  sleuth: { emoji: '🔍', name: 'Café sleuth', about: 'Solved the weekly mystery first' },
  solo: { emoji: '🧑‍🍳', name: 'One-person rush', about: 'Scored 40+ points in a solo shift' },
  goals: { emoji: '🎯', name: 'Goal getter', about: 'Finished all three daily goals' },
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
  hopper: { emoji: '🛂', name: 'Café hopper', about: 'Got 3 stamps in the café passport' },
  globetrotter: { emoji: '🌍', name: 'Globetrotter', about: 'Got 10 stamps in the café passport' },
  trickster: { emoji: '🎓', name: 'Clever pet', about: 'Your pet learned 3 tricks' },
  xmas: { emoji: '🎄', name: 'Christmas spirit', about: 'Had 3 Christmas drinks during the festival' },
  valentine: { emoji: '💝', name: 'Sweetheart', about: 'Had 3 Valentine drinks during the festival' },
  blossom: { emoji: '🌸', name: 'Blossom season', about: 'Had 3 blossom drinks during the festival' },
  summer: { emoji: '🏖️', name: 'Summer days', about: 'Had 3 summer drinks during the festival' },
  spooky: { emoji: '🎃', name: 'Spooky sipper', about: 'Had 3 Halloween drinks during the festival' },
  festival_goal: { emoji: '🎆', name: 'Festival helper', about: 'Helped the café reach a festival goal' },
};

// Milestone badges (club_200, club_300, …) aren't listed above: they're made from their number
const BUILDER = { garden: ['🌱', 'Garden'], bakery: ['🥐', 'Bakery'], terrace: ['☂️', 'Terrace'], roastery: ['🫘', 'Roastery'] };
const info = (k) => (BADGES[k] ? { ...BADGES[k], reward: require('./achieve').ACH[k]?.reward ?? 25 } : null)
  ?? require('./achieve').ACH[k]
  ?? (/^club_(\d+)$/.test(k) ? { emoji: '🎂', name: `${k.slice(5)} Club`, about: `Celebrated Airi reaching ${k.slice(5)} servers` } : null)
  // v1.2: a badge for every chapter of the Café Road, and one for everyone who built each town building
  ?? (/^road_(\d+)$/.test(k) ? { emoji: '📜', name: `Road chapter ${k.slice(5)}`, about: `Helped the café through chapter ${k.slice(5)} of the Café Road` } : null)
  ?? (/^builder_(\w+)$/.test(k) && BUILDER[k.slice(8)] ? { emoji: BUILDER[k.slice(8)][0], name: `${BUILDER[k.slice(8)][1]} Builder`, about: `Helped build the town's ${BUILDER[k.slice(8)][1].toLowerCase()}` } : null);

// Returns the badge if it's new for them, otherwise null
// v1.3: every badge is an achievement with a reward; this one is announced in the channel, so it counts as seen
async function award(guildId, userId, badge) {
  const a = require('./achieve');
  if (a.ACH[badge]) {
    const got = await a.award(userId, badge);
    if (got) await query("UPDATE badges SET seen = true WHERE guild_id = '0' AND user_id = $1 AND badge = $2", [userId, badge]);
    return got ? info(badge) : null;
  }
  const r = await query(
    'INSERT INTO badges (guild_id, user_id, badge) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING badge',
    [WORLD, userId, badge],
  );
  if (r.rowCount) await query(`INSERT INTO wallets (guild_id, user_id, credits) VALUES ($1, $2, 25)
    ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + 25`, [WORLD, userId]);
  return r.rowCount ? info(badge) : null;
}

async function list(guildId, userId) {
  const r = await query('SELECT badge FROM badges WHERE guild_id = $1 AND user_id = $2 ORDER BY earned_at', [WORLD, userId]);
  return r.rows.map((x) => info(x.badge)).filter(Boolean);
}

// A small line in the channel when someone earns one
async function announce(channel, userId, badge) {
  if (!badge || !channel) return;
  const ch = channel?.guildId ? (await require('./cafelog').logChannel(channel.client, channel.guildId)) ?? channel : channel;
  await ch?.send({ content: `-# ${badge.emoji} <@${userId}> unlocked **${badge.name}**!${badge.reward ? ` +${badge.reward} credits` : ''}`, allowedMentions: { parse: [] } }).catch(() => {});
}

module.exports = { BADGES, info, award, list, announce };
