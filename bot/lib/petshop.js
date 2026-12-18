// The pet shop (snacks, toys, things to wear) and tricks a pet can learn.
// Tricks make good things happen in the café: sometimes a pet shows one off when an order lands.
const { query } = require('../db');
const { WORLD } = require('./world'); // v1.3: players, pets, badges… are global
const { PETS, CARE, happinessNow } = require('./pets');

const SNACKS = {
  biscuit: { name: 'Pet biscuit', emoji: '🦴', price: 12, happy: 20, xp: 10 },
  bowl: { name: 'Gourmet bowl', emoji: '🥣', price: 30, happy: 45, xp: 30 },
};
const TOYS = {
  yarn: { name: 'Ball of yarn', emoji: '🧶', price: 40, line: 'chased the ball of yarn under every table' },
  bone: { name: 'Squeaky bone', emoji: '🦴', price: 45, line: 'squeaked the bone until everyone laughed' },
  feather: { name: 'Feather wand', emoji: '🪶', price: 60, line: 'leapt after the feather wand like a tiny acrobat' },
};
// The picture on the /pet card changes with these (drawn in tools/banners/pets.py)
const WEAR = {
  santa: { name: 'Santa hat', emoji: '🎅', price: 80 },
  crown: { name: 'Flower crown', emoji: '🌸', price: 100 },
  glasses: { name: 'Round glasses', emoji: '👓', price: 90 },
  bowtie: { name: 'Bow tie', emoji: '🎀', price: 70 },
  beret: { name: 'Beret', emoji: '🎨', price: 110 },
};
const PLAY = { cooldownMin: 180, happy: 15, xp: 8 };

// Learn a trick: pay once, then one lesson an hour. Lessons need a happy-enough pet.
const TRICKS = {
  sit: { name: 'Sit', emoji: '🪑', level: 1, price: 20, lessons: 2 },
  paw: { name: 'Give paw', emoji: '🐾', level: 2, price: 30, lessons: 3 },
  spin: { name: 'Spin', emoji: '🌀', level: 3, price: 40, lessons: 3 },
  fetch: { name: 'Fetch', emoji: '🎾', level: 5, price: 60, lessons: 4 },
  dance: { name: 'Happy dance', emoji: '💃', level: 7, price: 80, lessons: 4 },
  latte: { name: 'Latte-art helper', emoji: '🎨', level: 10, price: 120, lessons: 5 },
};
const LESSON = { cooldownMin: 60, minHappy: 30, xp: 6, happyCost: 5 };

// What a trick does when a pet shows it off in the café
const SHOWS = {
  sit: { text: 'sat so politely that the guests dropped a few coins in the tip jar', credits: 5 },
  paw: { text: 'gave everyone a paw; the guests loved it and tipped', credits: 6 },
  spin: { text: 'spun in circles on the counter; the whole café clapped', credits: 8 },
  fetch: { text: 'fetched a lost coin purse from under the sofa', credits: 15 },
  dance: { text: 'did a happy dance by the fireplace and the café got cosier', credits: 6, cafeXp: 10 },
  latte: { text: 'helped pour the latte art; every cup came out perfect', credits: 10, cafeXp: 15 },
};
const SHOW_CHANCE = 0.08; // per order landing on a tray

function canBuy(p, kind, id) {
  if (kind === 'toy' || kind === 'wear') return !(p.owned ?? []).includes(id);
  return true;
}
const itemOf = (kind, id) => ({ snack: SNACKS, toy: TOYS, wear: WEAR }[kind]?.[id]);

// Pay from the owner's wallet and give the thing to the pet. Returns an error text or null.
async function buy(guildId, userId, kind, id) {
  const it = itemOf(kind, id);
  if (!it) return 'That isn\'t in the shop.';
  const p = (await query('SELECT * FROM pets WHERE guild_id = $1 AND user_id = $2', [WORLD, userId])).rows[0];
  if (!p) return 'Adopt a pet first with **/pet adopt**!';
  if (!canBuy(p, kind, id)) return `Your pet already has the ${it.name.toLowerCase()}.`;
  const paid = await query('UPDATE wallets SET credits = credits - $3 WHERE guild_id = $1 AND user_id = $2 AND credits >= $3 RETURNING credits', [WORLD, userId, it.price]);
  if (!paid.rowCount) return `You need **${it.price}** credits for the ${it.name.toLowerCase()}.`;
  if (kind === 'snack') {
    await query(`UPDATE pets SET snacks = jsonb_set(snacks, $3, to_jsonb(COALESCE((snacks->>$4)::int, 0) + 1)) WHERE guild_id = $1 AND user_id = $2`,
      [WORLD, userId, `{${id}}`, id]);
  } else {
    await query('UPDATE pets SET owned = array_append(owned, $3) WHERE guild_id = $1 AND user_id = $2', [WORLD, userId, id]);
    if (kind === 'wear') await query('UPDATE pets SET wearing = $3 WHERE guild_id = $1 AND user_id = $2', [WORLD, userId, id]);
  }
  return null;
}

// XP and levels for a pet (shared with feeding)
function addXp(p, amount) {
  let xp = p.xp + amount; let { level } = p;
  while (xp >= level * CARE.xpPerLevel) { xp -= level * CARE.xpPerLevel; level += 1; }
  return { xp, level };
}

// One lesson for the trick being learned. Returns { text, learned? }.
async function lesson(guildId, userId, trick) {
  const p = (await query('SELECT * FROM pets WHERE guild_id = $1 AND user_id = $2', [WORLD, userId])).rows[0];
  if (!p) return { text: '🐾 Adopt a pet first with **/pet adopt**!' };
  const t = TRICKS[trick];
  if (!t) return { text: 'That trick doesn\'t exist.' };
  if (p.tricks.includes(trick)) return { text: `${t.emoji} **${p.name}** already knows ${t.name}!` };
  if (p.level < t.level) return { text: `${t.emoji} ${t.name} needs a level ${t.level} pet (**${p.name}** is level ${p.level}).` };
  const next = p.trained_at ? new Date(p.trained_at).getTime() + LESSON.cooldownMin * 60e3 : 0;
  if (next > Date.now()) return { text: `💤 **${p.name}** is resting after the last lesson. Next lesson <t:${Math.floor(next / 1000)}:R>.` };
  const h = happinessNow(p);
  if (h < LESSON.minHappy) return { text: `🥺 **${p.name}** is too hungry to learn. Feed them first with **/pet feed**.` };
  // starting a new trick costs its price (switching tricks restarts the lessons)
  if (p.training !== trick) {
    const paid = await query('UPDATE wallets SET credits = credits - $3 WHERE guild_id = $1 AND user_id = $2 AND credits >= $3 RETURNING 1', [WORLD, userId, t.price]);
    if (!paid.rowCount) return { text: `💳 Lessons for ${t.name} cost **${t.price}** credits.` };
    p.lessons = 0;
  }
  const done = p.lessons + 1;
  const learned = done >= t.lessons;
  const { xp, level } = addXp(p, LESSON.xp);
  await query(
    `UPDATE pets SET training = $3, lessons = $4, trained_at = now(), xp = $5, level = $6,
       happiness = GREATEST(0, $7), happy_at = now(), tricks = CASE WHEN $8 THEN array_append(tricks, $9) ELSE tricks END
     WHERE guild_id = $1 AND user_id = $2`,
    [WORLD, userId, learned ? null : trick, learned ? 0 : done, xp, level, h - LESSON.happyCost, learned, trick],
  );
  if (learned) return { learned: true, text: `🎉 **${p.name}** learned **${t.emoji} ${t.name}**! They might show it off in the café now.` };
  return { text: `${t.emoji} Lesson ${done} of ${t.lessons} for **${t.name}** done. Good ${PETS[p.type].kind}! Next lesson in an hour.` };
}

// Play with a toy. Returns a text.
async function play(guildId, userId) {
  const p = (await query('SELECT * FROM pets WHERE guild_id = $1 AND user_id = $2', [WORLD, userId])).rows[0];
  if (!p) return { text: '🐾 Adopt a pet first with **/pet adopt**!' };
  const toys = (p.owned ?? []).filter((x) => TOYS[x]);
  if (!toys.length) return { text: '🧶 Your pet has no toys yet. Get one in **/pet shop**!' };
  const next = p.played_at ? new Date(p.played_at).getTime() + PLAY.cooldownMin * 60e3 : 0;
  if (next > Date.now()) return { text: `💤 **${p.name}** is tired from playing. Again <t:${Math.floor(next / 1000)}:R>.` };
  const toy = TOYS[toys[Math.floor(Math.random() * toys.length)]];
  const { xp, level } = addXp(p, PLAY.xp);
  await query('UPDATE pets SET played_at = now(), happiness = LEAST(100, $3), happy_at = now(), xp = $4, level = $5 WHERE guild_id = $1 AND user_id = $2',
    [WORLD, userId, happinessNow(p) + PLAY.happy, xp, level]);
  return { public: `-# ${toy.emoji} **${p.name}** ${toy.line}!${level > p.level ? ` They grew to **level ${level}**! 🎉` : ''}`, text: `${toy.emoji} Playtime! +${PLAY.happy} happiness.` };
}

// Sometimes, when an order lands on a tray, a pet with tricks shows one off. Returns a line, or null.
async function maybeShow(client, guildId, { force = false } = {}) {
  if (!force && Math.random() > SHOW_CHANCE) return null;
  const pets = (await query(
    `SELECT p.* FROM pets p JOIN branch_members b ON b.user_id = p.user_id AND b.guild_id = $3
     WHERE p.guild_id = $1 AND cardinality(p.tricks) > 0 AND ($2 OR b.last_seen > now() - interval '1 day')`, [WORLD, force, guildId],
  )).rows.filter((p) => PETS[p.type]);
  if (!pets.length) return null;
  const p = pets[Math.floor(Math.random() * pets.length)];
  const trick = p.tricks[Math.floor(Math.random() * p.tricks.length)];
  const s = SHOWS[trick];
  await query('UPDATE pets SET shows = shows + 1 WHERE guild_id = $1 AND user_id = $2', [WORLD, p.user_id]);
  await query(`INSERT INTO wallets (guild_id, user_id, credits) VALUES ($1, $2, $3)
               ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $3`, [WORLD, p.user_id, s.credits]);
  if (s.cafeXp) {
    const levels = require('./cafelevel');
    const g = await levels.gain(guildId, s.cafeXp, { served: false });
    if (g.up.length) await levels.announce(client, await require('./cafe').getCafe(guildId), g.up);
  }
  const line = `-# ${TRICKS[trick].emoji} **${p.name}** ${s.text}! <@${p.user_id}> got **${s.credits}** credits${s.cafeXp ? ` and the café +${s.cafeXp} XP` : ''}.`;
  await require('./cafelog').log(client, guildId, { content: line, allowedMentions: { parse: [] }, airi: `${p.name}, a regular's ${PETS[p.type].name.toLowerCase()}, just ${s.text} (the trick: ${TRICKS[trick].name}).` }).catch(() => {});
  return line;
}

module.exports = { SNACKS, TOYS, WEAR, TRICKS, PLAY, LESSON, SHOWS, buy, lesson, play, maybeShow, addXp, itemOf };
