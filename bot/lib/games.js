// Shared bits for games: rewards (capped per day), stats and streaks, and the question service.
const { query } = require('../db');
const { WORLD } = require('./world'); // v1.3: players, pets, badges… are global
const { RULES, earn } = require('./economy');
const { getJSON } = require('./http');

// A win: credits (until today's game cap) and XP, then the level check. Returns the credits actually given.
async function reward(client, guildId, userId, { mult = 1 } = {}) {
  const before = (await query('SELECT credits FROM wallets WHERE guild_id = $1 AND user_id = $2', [WORLD, userId])).rows[0]?.credits ?? 0;
  await earn(guildId, userId, 'game', { credits: Math.round(RULES.game.credits * mult), xp: Math.round(RULES.game.xp * mult) });
  await require('./levels').check(client, guildId, userId).catch(() => {});
  const after = (await query('SELECT credits FROM wallets WHERE guild_id = $1 AND user_id = $2', [WORLD, userId])).rows[0]?.credits ?? 0;
  return after - before;
}

// Played (and won?) a game: returns { streak, best, won, played }
async function played(guildId, userId, game, won) {
  const w = won ? 1 : 0; // plain numbers: the database gets every value as text
  const r = await query(
    `INSERT INTO game_stats (guild_id, user_id, game, played, won, streak, best) VALUES ($1, $2, $3, 1, $4, $4, $4)
     ON CONFLICT (guild_id, user_id, game) DO UPDATE SET
       played = game_stats.played + 1, won = game_stats.won + $4,
       streak = CASE WHEN $4 = 1 THEN game_stats.streak + 1 ELSE 0 END,
       best = GREATEST(game_stats.best, CASE WHEN $4 = 1 THEN game_stats.streak + 1 ELSE 0 END)
     RETURNING streak, best, won, played`, [WORLD, userId, game, w]);
  if (w) require('./events').addPoints(guildId, userId, 1).catch(() => {}); // weekly tournament
  if (w) require('./achieve').bump(userId, 'games_won', 1).catch(() => {});
  if (w) require('./seasons').add(userId, 'game', 1).catch(() => {});
  if (w && game === 'trivia') { // the weekly Café Trivia hub event (#66)
    const d = new Date(); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    query(`INSERT INTO player_stats (user_id, stat, n) VALUES ($1, 'trivia_' || $2, 1) ON CONFLICT (user_id, stat) DO UPDATE SET n = player_stats.n + 1`, [userId, d.toISOString().slice(0, 10)]).catch(() => {});
  }
  return r.rows[0];
}

async function top(guildId, game, by = 'best', n = 8) {
  const col = { best: 'best', won: 'won' }[by] ?? 'best';
  return (await query(`SELECT user_id, ${col} AS v FROM game_stats WHERE guild_id = $1 AND game = $2 AND ${col} > 0 ORDER BY ${col} DESC LIMIT $3`, [WORLD, game, n])).rows;
}

// truthordarebot.xyz questions: truth, dare, wyr, nhie, paranoia; rating pg or pg13. Falls back to a few of our own.
const BACKUP = {
  truth: ['What\'s your comfort drink on a bad day?', 'What\'s the most embarrassing song you know all the words to?', 'What\'s a habit you\'d like to break?', 'Who in this server would you trust with your coffee order?'],
  dare: ['Change your nickname to a pastry for 10 minutes.', 'Describe your day using only drink names.', 'Send the third emoji in your recent list.', 'Compliment the last person who spoke.'],
  wyr: ['Would you rather only drink iced coffee or only hot coffee forever?', 'Would you rather have a café cat or a café dog?', 'Would you rather work the morning rush or the night shift?'],
  nhie: ['Never have I ever burned my tongue on a hot drink.', 'Never have I ever ordered something just because of its name.', 'Never have I ever fallen asleep in a café.'],
  paranoia: ['Who here would survive longest without coffee?', 'Who here is most likely to adopt five cats?', 'Who here would accidentally start a fire making toast?'],
};
async function question(type, rating = 'pg') {
  try {
    const q = await getJSON(`https://api.truthordarebot.xyz/v1/${type}?rating=${rating === 'pg13' ? 'pg13' : 'pg'}`, { ms: 4000 });
    if (q?.question) return q.question;
  } catch (e) { console.warn('[games] questions', e.message); }
  const list = BACKUP[type]; return list[Math.floor(Math.random() * list.length)];
}

module.exports = { reward, played, top, question };
