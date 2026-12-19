// v1.3 (#56, #47): a café's branch page in the Airi world: its trophies (league places, café of the week, mystery
// regulars won over, sister goals, Official HQ), its share of the World Road, its welcome drink and sisters.
// Sister cafés share a weekly goal; reaching it gives both a trophy and their members a little bonus.
const { query } = require('../db');

const T = { league1: '🥇', league2: '🥈', league3: '🥉', cotw: '🌟', mystery: '🕵️', sisters: '🤝', hq: '🏛️', hqleague: '🏆', critic: '🧐' };
async function give(gid, key, label) {
  await query('INSERT INTO cafe_trophies (guild_id, key, label) VALUES ($1, $2, $3)', [gid, key, label]).catch(() => {});
}
async function trophies(gid) {
  const r = (await query('SELECT key, count(*)::int AS n FROM cafe_trophies WHERE guild_id = $1 GROUP BY key', [gid])).rows;
  const wins = (await query('SELECT count(*)::int AS n FROM mystery_regular WHERE winner = $1', [gid]).catch(() => ({ rows: [{ n: 0 }] }))).rows[0].n;
  const map = Object.fromEntries(r.map((x) => [x.key, x.n]));
  if (wins) map.mystery = wins;
  return map;
}
async function line(gid) {
  const t = await trophies(gid);
  const share = await require('./worldroad').shareOf(gid).catch(() => null);
  const bits = Object.entries(t).filter(([k]) => T[k]).map(([k, n]) => `${T[k]}${n > 1 ? `×${n}` : ''}`);
  const hqb = require('./hqleague').badge(await require('./hq').get(gid).catch(() => null)); // v1.3 #18
  return [hqb, bits.length ? `trophies ${bits.join(' ')}` : null, share?.mine ? `${share.pct}% of the World Road this season` : null].filter(Boolean).join(' · ');
}

// Sister goal: 100 cups between the two cafés in a week (Sunday)
const GOAL = 100;
async function sisterWeek(client) {
  const pairs = (await query('SELECT a, b FROM sisters')).rows;
  for (const { a, b } of pairs) {
    const n = (await query("SELECT count(*)::int AS n FROM orders WHERE guild_id IN ($1, $2) AND status = 'served' AND served_at > now() - interval '7 days'", [a, b])).rows[0].n;
    if (n < GOAL) continue;
    for (const [me, other] of [[a, b], [b, a]]) {
      await give(me, 'sisters', `sister goal with ${client.guilds.cache.get(other)?.name ?? 'a sister café'}`);
      await query('UPDATE cafes SET till = till + 50 WHERE guild_id = $1', [me]);
      await require('./cafelog').log(client, me, { content: `🤝 **Sister goal reached!** ${n} cups this week together with **${client.guilds.cache.get(other)?.name ?? 'your sister café'}** · a 🤝 trophy for both cafés and +50 credits in the till`, allowedMentions: { parse: [] } }).catch(() => {});
    }
  }
}

module.exports = { T, GOAL, give, trophies, line, sisterWeek };
