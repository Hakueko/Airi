// v1.3 "Airi World": a player is one account everywhere. Tables that hold a player's own things (wallet, pets,
// badges, tray, hearts with the regulars, roles, materials, errands, daily goals, game stats) keep their
// guild_id column, but it's always WORLD for those rows: the same player is the same row in every server.
// Where someone is (which servers they play in, when they were last seen there) lives in branch_members.
const WORLD = '0';

// Remembers that a player was in this server just now (for "who's around", server rankings and the like)
async function seen(gid, uid, extra = {}) {
  if (!gid || !uid || gid === WORLD) return;
  const { query } = require('../db');
  await query(`INSERT INTO branch_members (guild_id, user_id, last_seen, welcomed) VALUES ($1, $2, now(), $3)
    ON CONFLICT (guild_id, user_id) DO UPDATE SET last_seen = now(), welcomed = branch_members.welcomed OR $3`,
  [gid, uid, Boolean(extra.welcomed)]).catch(() => {});
}

module.exports = { WORLD, seen };
