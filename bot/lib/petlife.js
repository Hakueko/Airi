// Pets, v1.1: growth stages, expeditions (they go out and come back with finds and a story),
// café jobs (greeter, mouser, singer) and playdates with other pets.
const { query } = require('../db');
const { WORLD } = require('./world'); // v1.3: players, pets, badges… are global
const { PETS, CARE, happinessNow } = require('./pets');

// Growth: little → young → grown, by level
function stage(level) {
  if (level >= 15) return { key: 'grown', name: 'Grown', emoji: '🌳' };
  if (level >= 5) return { key: 'young', name: 'Young', emoji: '🌿' };
  return { key: 'little', name: 'Little', emoji: '🌱' };
}

// Café jobs: one at a time, change once a day
const JOBS = {
  greeter: { name: 'Greeter', emoji: '👋', what: 'greets the regulars at the door: +2 on every regular\'s tip you get' },
  mouser: { name: 'Pantry guard', emoji: '🐭', what: 'keeps mice away from the pantry: every morning one batch keeps a day longer' },
  singer: { name: 'Singer', emoji: '🎶', what: 'sings by the window: regulars visit this café a little more often' },
};

const TRIPS = { 2: { finds: 1 }, 4: { finds: 2 }, 8: { finds: 3 }, 12: { finds: 2, travel: true } }; // v1.3: 12h = a trip to another café
const PLACES = ['the old market', 'the park pond', 'the bakery alley', 'the train station', 'the flower shop', 'the riverside', 'the library steps', 'the rooftops', 'the harbour', 'the little forest behind the café'];
const DOINGS = ['chased a very rude pigeon', 'made friends with a sleepy street cat', 'got lost and found the way back by smell', 'helped an old lady find her glasses', 'watched the boats for hours', 'napped in a sunbeam', 'followed a butterfly too far', 'got a treat from a stranger', 'splashed in every puddle', 'sat with a busker and listened'];
const SOUVENIRS = ['a shiny acorn', 'a seashell', 'a tiny map', 'a red feather', 'a lost button', 'a four-leaf clover', 'a smooth pebble', 'a pine cone', 'a blue marble', 'a postcard from the sea', 'a little bell', 'a silk ribbon', 'a key nobody can place', 'a cherry blossom', 'a toy boat', 'a golden leaf', 'a bottle cap with a star', 'a snow globe', 'a pressed violet', 'a wooden whistle'];
const FIND_ING = [['berries', 4, 'wild berries'], ['mint', 4, 'fresh mint'], ['apples', 3, 'fallen apples'], ['lemons', 2, 'two lemons'], ['almonds', 4, 'a pocket of almonds'], ['floral', 6, 'lavender sprigs']];
const pick = (a) => a[Math.floor(Math.random() * a.length)];

async function startTrip(gid, uid, hours) {
  const p = (await query('SELECT * FROM pets WHERE guild_id = $1 AND user_id = $2', [WORLD, uid])).rows[0];
  if (!p) return { text: '🐾 Adopt a pet first with **/pet adopt**!' };
  if (p.trip_until && new Date(p.trip_until) > new Date()) return { text: `🧭 **${p.name}** is already out exploring, back <t:${Math.floor(new Date(p.trip_until) / 1000)}:R>.` };
  if (!TRIPS[hours]) return { text: 'Pick 2, 4, 8 or 12 hours.' };
  if (happinessNow(p) < 30) return { text: `🥺 **${p.name}** is too hungry to go exploring. Feed them first with **/pet feed**.` };
  const until = new Date(Date.now() + hours * 3600e3);
  await query('UPDATE pets SET trip_until = $3, trip_hours = $4 WHERE guild_id = $1 AND user_id = $2', [WORLD, uid, until, hours]);
  await require('./scheduler').schedule('pet.trip', until, { guildId: gid, userId: uid });
  return { ok: true, text: `🧭 **${p.name}** trotted off on a ${hours}-hour expedition!\n-# back <t:${Math.floor(until / 1000)}:R> with finds and a story · no meals or play while they're out` };
}

const onTrip = (p) => Boolean(p?.trip_until && new Date(p.trip_until) > new Date());

// Back home: finds (credits, snacks, ingredients for the café, souvenirs), XP and a little story in the café news
async function endTrip(client, { guildId: gid, userId: uid }) {
  const p = (await query('UPDATE pets SET trip_until = NULL, trips = trips + 1 WHERE guild_id = $1 AND user_id = $2 AND trip_until IS NOT NULL AND trip_until <= now() + interval \'1 minute\' RETURNING *', [WORLD, uid])).rows[0];
  if (!p) return;
  const care = (await require('./skills').of(gid, uid)).care;
  const finds = TRIPS[p.trip_hours ?? 2].finds + (care >= 2 ? 1 : 0);
  const got = []; let credits = 0; const souvenirs = [];
  for (let i = 0; i < finds; i++) {
    const r = Math.random();
    if (r < 0.35) { const c = 5 + Math.floor(Math.random() * 16); credits += c; got.push(`${c} credits`); }
    else if (r < 0.6) {
      const [ing, n, words] = pick(FIND_ING);
      const pantry = require('./pantry');
      await query('INSERT INTO pantry (guild_id, ing, qty, expires_at, source) VALUES ($1, $2, $3, $4, \'pet\')', [gid, ing, n, new Date(Date.now() + pantry.ING[ing].days * 86400e3)]);
      got.push(`${words} for the pantry`);
    } else if (r < 0.75) {
      await query("UPDATE pets SET snacks = jsonb_set(snacks, '{biscuit}', to_jsonb(COALESCE((snacks->>'biscuit')::int, 0) + 1)) WHERE guild_id = $1 AND user_id = $2", [WORLD, uid]);
      got.push('a pet biscuit (for later)');
    } else {
      const s = pick(SOUVENIRS.filter((x) => !(p.souvenirs ?? []).includes(x))) ?? pick(SOUVENIRS);
      souvenirs.push(s); got.push(s);
    }
  }
  const xp = Math.round(10 * (p.trip_hours ?? 2) * (1 + 0.1 * care));
  await query(`UPDATE pets SET xp = xp + $3, souvenirs = COALESCE((SELECT array_agg(DISTINCT x) FROM unnest(souvenirs || $4::text[]) x), '{}') WHERE guild_id = $1 AND user_id = $2`, [WORLD, uid, xp, souvenirs]);
  await levelUp(gid, uid);
  if (credits) await query('UPDATE wallets SET credits = credits + $3 WHERE guild_id = $1 AND user_id = $2', [WORLD, uid, credits]);
  if (p.trips + 0 >= 10) await require('./badges').award(gid, uid, 'explorer').catch(() => {});
  const t = PETS[p.type];
  // v1.3: a trip to another café in the Airi world brings back a postcard for the collection
  let where = pick(PLACES);
  if (TRIPS[p.trip_hours]?.travel) {
    const cafes = (await query(`SELECT guild_id, name FROM cafes WHERE NOT popup AND is_open AND visitors_on AND guild_id <> $1 ORDER BY random() LIMIT 1`, [gid])).rows[0];
    if (cafes) where = `${cafes.name}, a café far away`;
    const C = require('./collect');
    const cards = Object.values(C.ITEMS).filter((i) => i.family === 'card');
    const weights = cards.map((c) => C.RARITY[c.rarity].weight);
    let x = Math.random() * weights.reduce((s, w) => s + w, 0); let card = cards[0];
    for (let i = 0; i < cards.length; i += 1) { x -= weights[i]; if (x <= 0) { card = cards[i]; break; } }
    const g = await C.give(uid, card.id, 1, 'pet');
    got.push(`a ${card.name}${g.new ? ' (new!)' : ''}`);
  }
  const line = `🧭 **${p.name}** the ${t.name.toLowerCase()} came back from ${where}! They ${pick(DOINGS)}.\n-# <@${uid}> · brought home ${got.join(', ')} · +${xp} pet XP`;
  const ch = await require('./cafelog').logChannel(client, gid);
  await ch?.send({ content: line, allowedMentions: { users: [uid] } }).catch(() => {});
  await require('./reminders').send(client, uid, 'pet', `🧭 **${p.name} is back home!** They brought ${got.join(', ')}`).catch(() => {});
}

// Pet level-ups after XP (same rule as feeding: level n -> n+1 needs n × 50)
async function levelUp(gid, uid) {
  const p = (await query('SELECT xp, level FROM pets WHERE guild_id = $1 AND user_id = $2', [WORLD, uid])).rows[0];
  if (!p) return;
  let { xp, level } = p;
  while (xp >= level * CARE.xpPerLevel) { xp -= level * CARE.xpPerLevel; level += 1; }
  if (level !== p.level) await query('UPDATE pets SET xp = $3, level = $4 WHERE guild_id = $1 AND user_id = $2', [WORLD, uid, xp, level]);
}

async function setJob(gid, uid, job) {
  const p = (await query('SELECT * FROM pets WHERE guild_id = $1 AND user_id = $2', [WORLD, uid])).rows[0];
  if (!p) return { text: '🐾 Adopt a pet first with **/pet adopt**!' };
  if (job !== 'none' && !JOBS[job]) return { text: 'Pick a job from the list.' };
  await query('UPDATE pets SET job = $3 WHERE guild_id = $1 AND user_id = $2', [WORLD, uid, job === 'none' ? null : job]);
  return { ok: true, text: job === 'none' ? `🛋️ **${p.name}** is taking a break from work.` : `${JOBS[job].emoji} **${p.name}** is the café's new **${JOBS[job].name.toLowerCase()}**!\n-# ${JOBS[job].what}` };
}
async function hasJob(gid, job, uid = null) {
  // pets are global (v1.3): a pet works in this café when its owner plays here (seen in the last week)
  const r = await query(`SELECT 1 FROM pets p JOIN branch_members b ON b.user_id = p.user_id AND b.guild_id = $1
    WHERE p.guild_id = $3 AND p.job = $2 AND (p.trip_until IS NULL OR p.trip_until < now()) AND b.last_seen > now() - interval '7 days'
    ${uid ? 'AND p.user_id = $4' : ''} LIMIT 1`, uid ? [gid, job, WORLD, uid] : [gid, job, WORLD]);
  return r.rowCount > 0;
}

// Two pets play together: both get happier and learn something (once every 12 hours per pet)
async function playdate(gid, uid, otherId) {
  const [a, b] = await Promise.all([uid, otherId].map((u) => query('SELECT * FROM pets WHERE guild_id = $1 AND user_id = $2', [WORLD, u]).then((r) => r.rows[0])));
  if (!a) return { text: '🐾 Adopt a pet first with **/pet adopt**!' };
  if (!b) return { text: '🐾 They don\'t have a pet here yet.' };
  if (onTrip(a) || onTrip(b)) return { text: `🧭 ${onTrip(a) ? a.name : b.name} is out exploring right now.` };
  const soon = [a, b].find((p) => p.playdate_at && Date.now() - new Date(p.playdate_at) < 12 * 3600e3);
  if (soon) return { text: `💤 **${soon.name}** is still tired from the last playdate. Try again later!` };
  for (const p of [a, b]) {
    await query('UPDATE pets SET happiness = LEAST(100, $3 + 15), happy_at = now(), xp = xp + 20, playdate_at = now() WHERE guild_id = $1 AND user_id = $2', [WORLD, p.user_id, happinessNow(p)]);
    await levelUp(gid, p.user_id);
  }
  require('./goals').bump(gid, uid, 'pet').catch(() => {});
  const fun = pick([`chased the same ribbon for an hour`, `shared a muffin crumb by crumb`, `fell asleep in one big pile`, `played hide and seek under the tables`, `barked and meowed a little song together`, `raced around the counter twice`]);
  return { ok: true, public: `🐾 **${a.name}** and **${b.name}** had a playdate: they ${fun}!\n-# <@${uid}> and <@${otherId}> · both pets +15 happiness and +20 XP` };
}

module.exports = { stage, JOBS, TRIPS, SOUVENIRS, startTrip, endTrip, onTrip, setJob, hasJob, playdate, levelUp };
