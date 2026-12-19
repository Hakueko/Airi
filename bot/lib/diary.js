// v1.3: Airi's diary. Every morning she writes a few lines about yesterday in the Airi world (from what really
// happened: cups, cafés, new baristas, rare finds), in her own cozy voice. No AI needed, no cost.
const { query } = require('../db');

const pick = (a, seed) => a[Math.abs(seed) % a.length];
const OPEN = ['Dear diary,', 'Dear diary ☕', 'Hello again, diary.', 'Diary, what a day.', 'A quiet note before the morning rush:'];
const CLOSE = ['Tomorrow I\'ll warm the milk a little earlier.', 'I hope everyone slept well.', 'The kettle is on. See you tomorrow.', 'My feet hurt, but my heart is full.', 'I left a light on for the night owls.'];

async function write(day = new Date(Date.now() - 86400e3)) {
  const d = day.toISOString().slice(0, 10);
  const st = (await query(`SELECT count(*)::int AS cups, count(DISTINCT guild_id)::int AS cafes, count(*) FILTER (WHERE quality = 'perfect')::int AS perfect,
      count(*) FILTER (WHERE global_at IS NOT NULL)::int AS global
    FROM orders WHERE status = 'served' AND served_at::date = $1`, [d])).rows[0];
  const top = (await query("SELECT item, count(*)::int AS n FROM orders WHERE status = 'served' AND served_at::date = $1 GROUP BY item ORDER BY n DESC LIMIT 1", [d])).rows[0];
  const grads = (await query('SELECT count(*)::int AS n FROM licences WHERE issued_at::date = $1', [d])).rows[0].n;
  const big = (await query("SELECT text FROM plaza WHERE at::date = $1 AND kind IN ('rare', 'boss', 'cotw', 'hq', 'set') ORDER BY at DESC LIMIT 2", [d])).rows;
  const seed = Number(d.replace(/-/g, ''));
  const { ITEM } = require('./cafe');
  const lines = [pick(OPEN, seed)];
  if (!st.cups) lines.push('Nobody came in today. I polished every cup twice and practised my latte art hearts.');
  else {
    lines.push(`${st.cups} cup${st.cups === 1 ? '' : 's'} in ${st.cafes} café${st.cafes === 1 ? '' : 's'} today${st.perfect ? `, and ${st.perfect} of them were perfect` : ''}.`);
    if (top && ITEM[top.item]) lines.push(pick([`Everyone wanted ${ITEM[top.item].name} (${top.n} of them!).`, `The ${ITEM[top.item].name} was the star of the day.`, `I lost count of the ${ITEM[top.item].name}s. ${top.n}, I think.`], seed));
    if (st.global) lines.push(`${st.global} order${st.global === 1 ? '' : 's'} travelled across the world to a barista in an HQ. I love that.`);
  }
  if (grads) lines.push(grads === 1 ? 'A new barista graduated from the Academy. I cried a little.' : `${grads} new baristas graduated from the Academy. So proud.`);
  for (const b of big) lines.push(`And: ${b.text.replace(/!$/, '')}!`);
  lines.push(pick(CLOSE, seed + 3));
  const text = lines.join(' ');
  await query('INSERT INTO airi_diary (day, text) VALUES ($1, $2) ON CONFLICT (day) DO UPDATE SET text = $2', [d, text]);
  return text;
}
async function recent(n = 3) {
  return (await query('SELECT * FROM airi_diary ORDER BY day DESC LIMIT $1', [n])).rows;
}

module.exports = { write, recent };
