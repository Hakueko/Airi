// Barista skills (v1.1): one point per rank reached (Barista, Senior, Head barista, Master roaster).
//   speed → +3s on the perfect-brew window per point
//   art   → latte art the regular loves pays +2 more per point, and +1s on the perfect window
//   charm → +10% tips from regulars per point
//   care  → pets gain +10% XP per point and bring back more from expeditions
const { query } = require('../db');
const { WORLD } = require('./world'); // v1.3: players, pets, badges… are global
const barista = require('./barista');

const SKILLS = {
  speed: { name: 'Speed', emoji: '⚡', what: '+3s to brew a perfect cup' },
  art: { name: 'Latte art', emoji: '🎨', what: '+2 tip for a regular\'s favourite pattern, +1s perfect window' },
  charm: { name: 'Charm', emoji: '💬', what: '+10% tips from regulars' },
  care: { name: 'Pet care', emoji: '🐾', what: '+10% pet XP, more from expeditions' },
};
const MAX = 3;

async function of(gid, uid) {
  const r = (await query('SELECT skills FROM wallets WHERE guild_id = $1 AND user_id = $2', [WORLD, uid])).rows[0];
  const s = r?.skills ?? {};
  return { speed: s.speed ?? 0, art: s.art ?? 0, charm: s.charm ?? 0, care: s.care ?? 0 };
}
async function points(gid, uid) {
  const n = await barista.brews(gid, uid);
  const earned = barista.RANKS.indexOf(barista.rankFor(n));
  const s = await of(gid, uid);
  return { earned, spent: s.speed + s.art + s.charm + s.care, free: earned - (s.speed + s.art + s.charm + s.care), skills: s, brews: n };
}
async function learn(gid, uid, key) {
  if (!SKILLS[key]) return { ok: false, text: 'Unknown skill.' };
  const p = await points(gid, uid);
  if (p.free <= 0) return { ok: false, text: 'No free skill points. You get one at every new rank.' };
  if (p.skills[key] >= MAX) return { ok: false, text: `${SKILLS[key].name} is already at the top.` };
  await query(`INSERT INTO wallets (guild_id, user_id, skills) VALUES ($1, $2, jsonb_build_object($3::text, 1))
    ON CONFLICT (guild_id, user_id) DO UPDATE SET skills = wallets.skills || jsonb_build_object($3::text, COALESCE((wallets.skills->>$3)::int, 0) + 1)`, [WORLD, uid, key]);
  return { ok: true, text: `${SKILLS[key].emoji} **${SKILLS[key].name}** is now level ${p.skills[key] + 1}` };
}
// The perfect-brew window in seconds for someone
const perfectWindow = (s) => 20 + 3 * (s.speed ?? 0) + (s.art ?? 0);

module.exports = { SKILLS, MAX, of, points, learn, perfectWindow };
