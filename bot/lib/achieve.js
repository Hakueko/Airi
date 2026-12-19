// v1.3: achievements. Counters for everything people do (brews, orders, collecting, streaks, games, trades…)
// and tiered achievements on top of them, plus every v1.1/v1.2 badge. About 100 in all, each with a reward
// (10–200 credits, the biggest ones also a Star Crate). They live in the badges table, so old badge code keeps
// working. New ones are shown to their owner the next time they use Airi (a small private note).
const { query } = require('../db');

// [stat, emoji, name template, about template, tiers]  · tiers: [threshold, key, reward]
const TIERED = [
  ['brews', '🫖', ['Apron on', 'Steady pour', 'Busy hands', 'Master barista', 'Café legend', 'Coffee royalty', 'A thousand cups'], 'Brewed {n} orders', [[1, 'first_brew'], [10, 'brews_10'], [50, 'brews_50'], [100, 'brews_100'], [250, 'brews_250'], [500, 'brews_500'], [1000, 'brews_1000']]],
  ['perfect', '⭐', ['Steady hands', 'Perfectionist', 'Flawless'], '{n} perfect brews', [[10, 'perfect_10'], [50, 'perfect_50'], [200, 'perfect_200']]],
  ['orders', '☕', ['First order', 'Regular', 'Café lover', 'Lives at the café'], 'Ordered {n} times', [[1, 'first_order'], [10, 'regular'], [50, 'orders_50'], [200, 'orders_200']]],
  ['global', '🌍', ['World barista', 'Board favourite', 'Barista without borders'], 'Brewed {n} orders from the global board', [[10, 'global_10'], [100, 'global_100'], [500, 'global_500']]],
  ['tips_got', '💝', ['Appreciated', 'Tip jar full'], 'Got {n} tips', [[10, 'tips_got_10'], [100, 'tips_got_100']]],
  ['tips_given', '💝', ['Big heart', 'Generous guest'], 'Tipped baristas {n} times', [[1, 'tipper'], [25, 'tips_given_25']]],
  ['collected', '🗃️', ['Collector', 'Shelf filler', 'Curator', 'Museum', 'Complete'], 'Collected {n} different things', [[10, 'collect_10'], [25, 'collect_25'], [50, 'collect_50'], [100, 'collect_100'], [150, 'collect_150']]],
  ['sets', '🧩', ['First set', 'Set maker', 'Set master', 'Every set'], 'Completed {n} collection sets', [[1, 'sets_1'], [5, 'sets_5'], [10, 'sets_10'], [20, 'sets_20']]],
  ['crates', '📦', ['Unboxer', 'Crate fan'], 'Opened {n} crates', [[10, 'crates_10'], [50, 'crates_50']]],
  ['streak', '🔥', ['One week', 'One month', 'Hundred days', 'A whole year'], 'A {n}-day daily streak', [[7, 'streak_7'], [30, 'streak_30'], [100, 'streak_100'], [365, 'streak_365']]],
  ['errands', '🧺', ['Helpful', 'Errand runner', 'Town favourite'], 'Did {n} errands', [[10, 'errands_10'], [50, 'errands_50'], [200, 'errands_200']]],
  ['botd', '🏅', ['Barista of the day', 'Crowd favourite', 'Star of the counter'], 'Barista of the day {n} times', [[1, 'botd_1'], [10, 'botd_10'], [50, 'botd_50']]],
  ['duo', '🤝', ['Better together', 'Perfect pair', 'Inseparable'], 'Brewed {n} duo recipes', [[1, 'duo_1'], [10, 'duo_10'], [50, 'duo_50']]],
  ['games_won', '🎲', ['Game on', 'Champion player', 'Unbeatable'], 'Won {n} games', [[10, 'games_10'], [100, 'games_100'], [500, 'games_500']]],
  ['messages', '💬', ['Chatty', 'Chatterbox', 'Voice of the café'], 'Sent {n} messages where Airi lives', [[100, 'chat_100'], [1000, 'chat_1000'], [10000, 'chat_10000']]],
  ['voice_min', '🎧', ['Good listener', 'Night owl'], '{h} hours in voice', [[600, 'voice_10h'], [6000, 'voice_100h']]],
  ['gifts', '🎁', ['Gift giver', 'Santa'], 'Sent {n} gifts', [[5, 'gifts_5'], [25, 'gifts_25']]],
  ['trades', '🤝', ['Fair trade', 'Trader'], 'Finished {n} trades', [[1, 'trades_1'], [25, 'trades_25']]],
  ['sold', '🏷️', ['First sale', 'Shopkeeper'], 'Sold {n} things on the market', [[1, 'sold_1'], [50, 'sold_50']]],
  ['friends', '🫂', ['Friendly', 'Popular'], '{n} friends', [[5, 'friends_5'], [20, 'friends_20']]],
  ['stamps', '🛂', ['Café hopper', 'Globetrotter', 'World traveller', 'Passport full'], '{n} passport stamps', [[3, 'hopper'], [10, 'globetrotter'], [25, 'stamps_25'], [50, 'stamps_50']]],
  ['road', '🗺️', ['On the road', 'Road tripper'], 'Helped finish {n} road levels', [[10, 'road_10'], [50, 'road_50']]],
  ['study_min', '📚', ['Study buddy', 'Scholar'], '{h} hours of study', [[300, 'study_5h'], [3000, 'study_50h']]],
  ['pet_care', '🐾', ['Pet friend', 'Best pet parent'], 'Cared for pets {n} times', [[50, 'petcare_50'], [500, 'petcare_500']]],
  ['level', '🌱', ['Growing', 'Regular face', 'Café veteran', 'Airi\'s finest'], 'Reached level {n}', [[10, 'level_10'], [25, 'level_25'], [50, 'level_50'], [100, 'level_100']]],
  ['visits', '🏡', ['Visitor', 'Good neighbour'], 'Visited {n} home cafés', [[5, 'homes_5'], [25, 'homes_25']]],
  ['postcards', '💌', ['Pen pal', 'Letter writer'], 'Sent {n} postcards', [[5, 'postcards_5'], [50, 'postcards_50']]],
];
const ONE_OFF = {
  graduate: { emoji: '🎓', name: 'Graduate', about: 'Passed the Barista Academy', reward: 100 },
  senior: { emoji: '⭐', name: 'Senior Barista', about: 'Became a Senior Barista', reward: 200, crate: 'star' },
  mentor: { emoji: '🧑‍🏫', name: 'Mentor', about: 'Chosen as a Mentor by the HQ staff', reward: 200, crate: 'star' },
  founding_barista: { emoji: '🏅', name: 'Founding Barista', about: 'Graduated in the Academy\'s first week (or among the first 100 licences)', reward: 150, crate: 'star' },
  founder: { emoji: '🌍', name: 'Founding Player', about: 'Played in the first week of the Airi world', reward: 50, crate: 'star' },
  home_open: { emoji: '🏡', name: 'Home sweet home', about: 'Opened your home café', reward: 25 },
  season_pass: { emoji: '🎐', name: 'Season complete', about: 'Finished a season pass', reward: 200, crate: 'season' },
  world_boss: { emoji: '🐉', name: 'Boss brew', about: 'Helped beat a world boss', reward: 100 },
  airi_bond: { emoji: '🤍', name: 'Airi\'s friend', about: 'Reached bond level 10 with Airi', reward: 150 },
  guided: { emoji: '🧑‍🏫', name: 'Good teacher', about: 'Mentored a trainee to graduation', reward: 60 },
  botm: { emoji: '💝', name: 'Barista of the month', about: 'Got the most hearts from guests in a month', reward: 250, crate: 'season' },
  member_week: { emoji: '🌼', name: 'Member of the week', about: 'Chosen as your café\'s member of the week', reward: 50 },
  inviter: { emoji: '💌', name: 'Founder', about: 'Brought Airi to a server that became an active café', reward: 150, crate: 'star' },
  ambassador: { emoji: '🕊️', name: 'Ambassador', about: 'Brought Airi to three active cafés', reward: 300, crate: 'season' },
  booster: { emoji: '💎', name: 'Booster', about: 'Boosted the Airi community server', reward: 0 },
  hq_official: { emoji: '🏛️', name: 'Official HQ', about: 'Staff of an Official Airi HQ', reward: 100 },
  champion_barista: { emoji: '🏆', name: 'Barista champion', about: 'Won the monthly barista championship', reward: 200, crate: 'season' },
};
const REWARD = [10, 25, 50, 100, 150, 200, 200];

const ACH = {};
const STAT_TIERS = {};
for (const [stat, emoji, names, about, tiers] of TIERED) {
  STAT_TIERS[stat] = tiers.map(([n, key], i) => {
    const big = i >= tiers.length - 1 && tiers.length > 2;
    ACH[key] = { emoji, name: names[i], about: (n === 1 ? about.replace(/\{n\} ((?:\w+ )?\w+?)s\b/, '1 $1') : about).replace('{n}', n).replace('{h}', Math.round(n / 60)), reward: REWARD[Math.min(i, REWARD.length - 1)], crate: big ? 'star' : null, stat, n };
    return { n, key };
  });
}
Object.assign(ACH, ONE_OFF);

async function get(uid, stat) {
  return Number((await query('SELECT n FROM player_stats WHERE user_id = $1 AND stat = $2', [uid, stat])).rows[0]?.n ?? 0);
}
// Count something; returns the achievements this just earned
async function bump(uid, stat, by = 1) {
  if (!uid || String(uid).startsWith('npc:') || uid === 'airi') return [];
  const n = Number((await query(`INSERT INTO player_stats (user_id, stat, n) VALUES ($1, $2, $3)
    ON CONFLICT (user_id, stat) DO UPDATE SET n = player_stats.n + $3 RETURNING n`, [uid, stat, by])).rows[0].n);
  return check(uid, stat, n, n - by);
}
// For things that are a value, not a count (streak, level): keeps the highest
async function reach(uid, stat, value) {
  if (!uid) return [];
  const r = (await query(`INSERT INTO player_stats (user_id, stat, n) VALUES ($1, $2, $3)
    ON CONFLICT (user_id, stat) DO UPDATE SET n = GREATEST(player_stats.n, $3) RETURNING n, (SELECT n FROM player_stats WHERE user_id = $1 AND stat = $2) AS was`, [uid, stat, value])).rows[0];
  return check(uid, stat, Number(r.n), Number(r.was ?? 0));
}
async function check(uid, stat, now, was) {
  const out = [];
  for (const t of STAT_TIERS[stat] ?? []) if (now >= t.n && was < t.n) { const a = await award(uid, t.key); if (a) out.push(a); }
  return out;
}
// Give an achievement (and its reward) once; it waits to be shown
async function award(uid, key) {
  const a = ACH[key];
  const r = await query("INSERT INTO badges (guild_id, user_id, badge, seen) VALUES ('0', $1, $2, false) ON CONFLICT DO NOTHING RETURNING badge", [uid, key]);
  if (!r.rowCount) return null;
  if (a?.reward) {
    await query(`INSERT INTO wallets (guild_id, user_id, credits) VALUES ('0', $1, $2)
      ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $2`, [uid, a.reward]);
  }
  if (a?.crate) await require('./collect').grantCrate(uid, a.crate);
  return a ? { key, ...a } : { key };
}
// After a command: tell them about anything new (one private note)
async function flush(interaction) {
  const uid = interaction.user?.id;
  if (!uid) return;
  const r = (await query("UPDATE badges SET seen = true WHERE guild_id = '0' AND user_id = $1 AND NOT seen RETURNING badge", [uid])).rows;
  if (!r.length) return;
  const info = r.map((x) => require('./badges').info(x.badge)).filter(Boolean);
  if (!info.length) return;
  const lines = info.slice(0, 4).map((a) => `-# ${a.emoji} **${a.name}** · ${a.about}${a.reward ? ` · +${a.reward} credits` : ''}${a.crate ? ' · 🌟 a crate' : ''}`);
  const more = info.length > 4 ? `\n-# …and ${info.length - 4} more · **/profile achievements**` : '';
  const send = { content: `🏆 **Achievement${info.length > 1 ? 's' : ''} unlocked!**\n${lines.join('\n')}${more}`, flags: 64 };
  if (interaction.replied || interaction.deferred) await interaction.followUp(send).catch(() => {});
}

const COUNT = () => Object.keys(ACH).length;
module.exports = { ACH, STAT_TIERS, TIERED, bump, reach, award, get, flush, COUNT };
