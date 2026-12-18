// v1.3: a record of everything that moves value between players or changes someone's standing
// (trades, gifts, market sales, licence and HQ actions), so staff can look back when something seems off.
const { query } = require('../db');

async function log(kind, { actor = null, target = null, guildId = null, data = {} } = {}) {
  await query('INSERT INTO audit (kind, actor, target, guild_id, data) VALUES ($1, $2, $3, $4, $5)',
    [kind, actor, target, guildId, JSON.stringify(data)]).catch((e) => console.warn('[audit]', e.message));
}
async function about(uid, limit = 10) {
  return (await query('SELECT * FROM audit WHERE target = $1 OR actor = $1 ORDER BY at DESC LIMIT $2', [uid, limit])).rows;
}

module.exports = { log, about };
