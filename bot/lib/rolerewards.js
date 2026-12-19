// v1.3 #57: free role rewards, set by staff in /settings → Role rewards (next to the level roles in /levels).
// - place:<1-10>   everyone who helped on this café's road, once the café reaches that place on the Café Road
// - title:<1-5>    players whose best road title (any of the five roles) reaches that tier
// - licence:<tier> Airi barista licence tiers (barista, senior, mentor, head)
// - league:podium  the café's 5 busiest members in a week the café finished top 3 in its division (moves weekly)
const { query } = require('../db');

const KINDS = {
  place: { name: 'Café Road place', emoji: '🗺️' }, title: { name: 'Road title', emoji: '🧭' },
  licence: { name: 'Licence tier', emoji: '🪪' }, league: { name: 'League podium', emoji: '🏆' },
};
function choices() {
  const road = require('./road');
  const out = [];
  road.PLACES.forEach((p, i) => { if (i > 0) out.push({ kind: 'place', key: String(i + 1), label: `Reached ${p.name}`, emoji: p.emoji, about: `everyone who helped once the café gets to place ${i + 1}` }); });
  road.TITLE_AT.forEach((n, i) => out.push({ kind: 'title', key: String(i + 1), label: `Road title tier ${i + 1}`, emoji: '🧭', about: `${n}+ in any role (e.g. ${road.ROLES.barista.titles[i]})` }));
  for (const t of ['barista', 'senior', 'mentor', 'head']) out.push({ kind: 'licence', key: t, label: `Licence: ${t[0].toUpperCase()}${t.slice(1)}`, emoji: '🪪', about: 'Airi barista licence tier (or higher)' });
  out.push({ kind: 'league', key: 'podium', label: 'League podium', emoji: '🏆', about: 'the 5 busiest members in a top-3 week, moves weekly' });
  return out;
}
async function list(gid) { return (await query('SELECT * FROM role_rewards WHERE guild_id = $1 ORDER BY kind, key', [gid])).rows; }
async function set(gid, kind, key, roleId) {
  if (!roleId) await query('DELETE FROM role_rewards WHERE guild_id = $1 AND kind = $2 AND key = $3', [gid, kind, key]);
  else await query('INSERT INTO role_rewards (guild_id, kind, key, role_id) VALUES ($1, $2, $3, $4) ON CONFLICT (guild_id, kind, key) DO UPDATE SET role_id = $4', [gid, kind, key, roleId]);
}

const TIERS = ['barista', 'senior', 'mentor', 'head'];
// Which of this café's rewards the player earned
async function earned(gid, uid, rows) {
  const want = new Set();
  const road = require('./road');
  if (rows.some((r) => r.kind === 'place')) {
    const lv = (await road.get(gid)).level; const place = Math.floor((Math.min(lv, road.LEVELS) - 1) / road.PER_CHAPTER / 3) + 1;
    const helped = (await query('SELECT 1 FROM road_help WHERE guild_id = $1 AND user_id = $2 LIMIT 1', [gid, uid])).rowCount;
    for (const r of rows) if (r.kind === 'place' && helped && place >= Number(r.key)) want.add(r.role_id);
  }
  if (rows.some((r) => r.kind === 'title')) {
    const best = Math.max(0, ...(await road.rolesOf(gid, uid)).map((x) => road.TITLE_AT.filter((n) => x.xp >= n).length));
    for (const r of rows) if (r.kind === 'title' && best >= Number(r.key)) want.add(r.role_id);
  }
  if (rows.some((r) => r.kind === 'licence')) {
    const tier = await require('./licence').tierOf(uid).catch(() => null); const ti = TIERS.indexOf(tier);
    for (const r of rows) if (r.kind === 'licence' && ti >= 0 && ti >= TIERS.indexOf(r.key)) want.add(r.role_id);
  }
  return want;
}
// Adds what they earned (league roles are handled weekly). Throttled: once every 10 minutes per member.
const seen = new Map();
async function sync(guild, uid, { force = false } = {}) {
  if (!guild) return 0;
  const k = `${guild.id}:${uid}`;
  if (!force && Date.now() - (seen.get(k) ?? 0) < 600e3) return 0;
  seen.set(k, Date.now());
  const rows = (await list(guild.id)).filter((r) => r.kind !== 'league');
  if (!rows.length) return 0;
  const want = await earned(guild.id, uid, rows);
  if (!want.size) return 0;
  const m = await guild.members.fetch(uid).catch(() => null); if (!m) return 0;
  let n = 0;
  for (const id of want) if (!m.roles.cache.has(id)) { await m.roles.add(id, 'Airi role reward').then(() => { n += 1; }).catch(() => {}); }
  return n;
}
// Weekly, after the leagues close: the podium role moves to this week's busiest members of podium cafés
async function league(client, podium) {
  const rows = (await query("SELECT * FROM role_rewards WHERE kind = 'league'")).rows;
  for (const r of rows) {
    const guild = client.guilds.cache.get(r.guild_id); if (!guild) continue;
    const role = guild.roles.cache.get(r.role_id); if (!role) continue;
    const top = podium.has(r.guild_id) ? (await query(`SELECT user_id FROM orders WHERE guild_id = $1 AND status = 'served' AND served_at > now() - interval '7 days'
      AND user_id NOT LIKE 'npc:%' GROUP BY 1 ORDER BY count(*) DESC LIMIT 5`, [r.guild_id])).rows.map((x) => x.user_id) : [];
    for (const m of role.members?.values?.() ?? []) if (!top.includes(m.id)) await m.roles.remove(role, 'Airi league podium moved on').catch(() => {});
    for (const u of top) await (await guild.members.fetch(u).catch(() => null))?.roles.add(role, 'Airi league podium').catch(() => {});
  }
}

module.exports = { KINDS, choices, list, set, earned, sync, league };
