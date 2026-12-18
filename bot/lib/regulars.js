// What Airi knows about one of her regulars (in this server), as short facts for her chat.
const { query } = require('../db');
const { WORLD } = require('./world'); // v1.3: players, pets, badges… are global

const safe = (p) => p.catch(() => ({ rows: [] }));

async function dossier(guild, userId) {
  const gid = guild.id;
  const [w, fav, pet, bond, buddy, user, badges, passport, brew, open, seat, best, barista] = await Promise.all([
    safe(query('SELECT credits, xp, daily_streak, messages, voice_min FROM wallets WHERE guild_id = $1 AND user_id = $2', [WORLD, userId])),
    safe(query(`SELECT item, count(*)::int AS n FROM orders WHERE guild_id = $1 AND user_id = $2 AND status <> 'cancelled'
                GROUP BY item ORDER BY n DESC LIMIT 2`, [gid, userId])),
    safe(query('SELECT type, name, level, wearing, tricks FROM pets WHERE guild_id = $1 AND user_id = $2', [WORLD, userId])),
    safe(query(`SELECT kind, CASE WHEN a = $2 THEN b ELSE a END AS other FROM bonds WHERE guild_id = $1 AND (a = $2 OR b = $2)`, [gid, userId])),
    safe(query(`SELECT CASE WHEN a = $2 THEN b ELSE a END AS other, total FROM coffee_dates WHERE guild_id = $1 AND (a = $2 OR b = $2) ORDER BY total DESC LIMIT 1`, [gid, userId])),
    safe(query('SELECT birthday_month, birthday_day, bio FROM users WHERE user_id = $1', [userId])),
    safe(query('SELECT count(*)::int AS n FROM badges WHERE guild_id = $1 AND user_id = $2', [WORLD, userId])),
    safe(query('SELECT count(*)::int AS n FROM passport WHERE user_id = $1', [userId])),
    safe(query('SELECT guesses, solved FROM brewdle WHERE guild_id = $1 AND user_id = $2 AND day = CURRENT_DATE', [gid, userId])),
    safe(query("SELECT item, status FROM orders WHERE guild_id = $1 AND user_id = $2 AND status IN ('waiting', 'brewing') ORDER BY id DESC LIMIT 1", [gid, userId])),
    safe(query('SELECT seat FROM table_seats WHERE guild_id = $1 AND user_id = $2', [gid, userId])),
    safe(query('SELECT game, best FROM game_stats WHERE guild_id = $1 AND user_id = $2 AND best > 1 ORDER BY best DESC LIMIT 2', [WORLD, userId])),
    safe(query("SELECT count(*)::int AS n FROM orders WHERE guild_id = $1 AND barista_id = $2 AND status = 'served'", [gid, userId])),
  ]);
  const { ITEM } = require('./cafe');
  const { PETS } = require('./pets');
  const levels = require('./levels');
  const name = async (id) => (await guild.members.fetch(id).catch(() => null))?.displayName ?? 'someone who left';
  const facts = [];
  const wl = w.rows[0];
  if (wl) {
    const lv = levels.fromXp(wl.xp);
    facts.push(`level ${lv.level} (${levels.rankOf(lv.level).name}), ${wl.credits} credits${wl.daily_streak > 1 ? `, a ${wl.daily_streak}-day daily streak` : ''}`);
  } else facts.push('new here: no wallet yet, a brand new face');
  if (fav.rows.length) {
    const [a, b] = fav.rows;
    facts.push(`usual order: ${ITEM[a.item]?.name ?? a.item} (${a.n}×)${b ? `, sometimes ${ITEM[b.item]?.name ?? b.item}` : ''}`);
  } else facts.push('has never ordered anything yet');
  const p = pet.rows[0];
  if (p && PETS[p.type]) facts.push(`pet: ${p.name} the ${PETS[p.type].name}, level ${p.level}${p.wearing ? `, wearing a ${p.wearing}` : ''}${p.tricks?.length ? `, knows ${p.tricks.join(', ')}` : ''}`);
  for (const b of bond.rows) facts.push(`${b.kind === 'partner' ? 'married to' : 'besties with'} ${await name(b.other)}`);
  if (buddy.rows[0] && !bond.rows.some((b) => b.kind === 'partner')) facts.push(`coffee buddy: ${await name(buddy.rows[0].other)} (${buddy.rows[0].total} coffee dates)`);
  const u = user.rows[0];
  if (u?.birthday_month) {
    const now = new Date(); const today = now.getUTCMonth() + 1 === u.birthday_month && now.getUTCDate() === u.birthday_day;
    facts.push(today ? 'IT IS THEIR BIRTHDAY TODAY' : `birthday: ${u.birthday_day}/${u.birthday_month}`);
  }
  if (u?.bio) facts.push(`their bio: "${u.bio}"`);
  if (badges.rows[0]?.n) facts.push(`${badges.rows[0].n} badges`);
  if (passport.rows[0]?.n > 1) facts.push(`has visited ${passport.rows[0].n} cafés with Airi`);
  if (barista.rows[0]?.n) facts.push(`works as a barista here: ${barista.rows[0].n} drinks brewed`);
  const br = brew.rows[0];
  if (br) facts.push(br.solved ? `solved today's Brewdle in ${br.guesses.length}` : `${br.guesses.length} tries into today's Brewdle, not solved yet`);
  if (open.rows[0]) facts.push(`waiting for their ${ITEM[open.rows[0].item]?.name ?? 'order'} (${open.rows[0].status})`);
  if (seat.rows[0]) facts.push('sitting in the café right now (the voice channel café)');
  for (const g of best.rows) facts.push(`best ${g.game === 'flags' ? 'flag' : g.game} streak: ${g.best}`);
  if (wl?.voice_min > 600) facts.push(`spends a lot of time in voice (${Math.round(wl.voice_min / 60)} h)`);
  return facts.join('; ');
}

module.exports = { dossier };
