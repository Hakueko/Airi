// Next time a weekday + hour comes around (UTC). day: 0 = Sunday … 6 = Saturday
function nextAt(day, hour, minute = 0, from = new Date()) {
  const d = new Date(from); d.setUTCHours(hour, minute, 0, 0);
  let add = (day - d.getUTCDay() + 7) % 7;
  if (add === 0 && d <= from) add = 7;
  d.setUTCDate(d.getUTCDate() + add);
  return d;
}
// Next of several weekdays (e.g. Tue/Thu/Sat)
const nextOf = (days, hour, minute = 0, from = new Date()) => days.map((x) => nextAt(x, hour, minute, from)).sort((a, b) => a - b)[0];

// Registers a repeating scheduler job that plans its own next run
async function repeat(scheduler, query, kind, next, fn) {
  scheduler.on(kind, async (client, payload) => { try { await fn(client, payload); } finally { await scheduler.schedule(kind, next()); } });
  const has = await query(`SELECT 1 FROM jobs WHERE kind = $1 AND NOT done LIMIT 1`, [kind]).catch(() => null);
  if (has && !has.rowCount) await scheduler.schedule(kind, next());
}

module.exports = { nextAt, nextOf, repeat };
