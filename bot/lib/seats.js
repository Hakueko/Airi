// The café's seats (the Christmas café): 4 tables of 4, 5 counter stools and 3 fireside armchairs.
// The seat list comes from scene.json, made by tools/banners/xmas_cafe.py together with the picture.
// Shared by /table, coffee dates and the café Activity. A seat lasts 2 hours.
const { query } = require('../db');
const SCENE = require('./scene.json');

const AREAS = [
  { key: 'the fireside', name: 'Fireside armchairs', emoji: '🔥', vibe: 'warming their hands by the fire' },
  { key: 'the counter', name: 'Counter stools', emoji: '🪑', vibe: 'chatting with the baristas' },
  ...Array.from({ length: new Set(SCENE.seats.filter((s) => s.area.startsWith('table')).map((s) => s.area)).size }, (_, i) => ({ key: `table ${i + 1}`, name: `Table ${i + 1}`, emoji: '☕', vibe: 'sharing stories over warm drinks' })),
];
const AREA_OF = Object.fromEntries(SCENE.seats.map((s) => [s.id, AREAS.findIndex((a) => a.key === s.area)]));
const SEATS_IN = AREAS.map((a) => SCENE.seats.filter((s) => s.area === a.key).map((s) => s.id));
const STAY_H = 2;

async function taken(guildId) {
  const r = await query(
    'SELECT user_id, seat, table_no FROM table_seats WHERE guild_id = $1 AND seat IS NOT NULL AND sat_at > now() - make_interval(hours => $2) ORDER BY sat_at',
    [guildId, STAY_H]);
  return r.rows;
}

// Sit someone in a seat (or the first free seat of an area). Returns { ok, seat, area, others } or { ok: false, why }
async function sit(guildId, userId, { seat, area }) {
  const now = await taken(guildId);
  const busy = new Set(now.filter((r) => r.user_id !== userId).map((r) => r.seat));
  let pick = seat;
  if (pick === undefined || pick === null) pick = (SEATS_IN[area] ?? []).find((s) => !busy.has(s));
  if (!pick || AREA_OF[pick] === undefined) return { ok: false, why: 'That area is full.' };
  if (busy.has(pick)) return { ok: false, why: 'Someone is already sitting there.' };
  // free expired seats so the unique index doesn't block
  await query('DELETE FROM table_seats WHERE guild_id = $1 AND sat_at < now() - make_interval(hours => $2)', [guildId, STAY_H]);
  try {
    await query(
      `INSERT INTO table_seats (guild_id, user_id, table_no, seat) VALUES ($1, $2, $3, $4)
       ON CONFLICT (guild_id, user_id) DO UPDATE SET table_no = $3, seat = $4, sat_at = now()`,
      [guildId, userId, AREA_OF[pick], pick]);
  } catch {
    return { ok: false, why: 'Someone just sat there!' };
  }
  const others = now.filter((r) => r.user_id !== userId && AREA_OF[r.seat] === AREA_OF[pick]).map((r) => r.user_id);
  return { ok: true, seat: pick, area: AREAS[AREA_OF[pick]], others };
}

async function leave(guildId, userId) {
  await query('DELETE FROM table_seats WHERE guild_id = $1 AND user_id = $2', [guildId, userId]);
}

// A table with room for everyone (tables first), for coffee dates
async function seatTogether(guildId, users) {
  const now = await taken(guildId);
  const busy = new Set(now.filter((r) => !users.includes(r.user_id)).map((r) => r.seat));
  const order = [...AREAS.keys()].slice(2).concat([0, 1]);
  const a = order.find((i) => SEATS_IN[i].filter((s) => !busy.has(s)).length >= users.length) ?? 2;
  for (const u of users) await sit(guildId, u, { area: a });
  return AREAS[a];
}

module.exports = { AREAS, AREA_OF, SEATS_IN, STAY_H, taken, sit, leave, seatTogether };
