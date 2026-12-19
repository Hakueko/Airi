// v1.3 (#109): Airi Wrapped. A year-end recap picture for a player (/profile wrapped) and for a café (/cafe wrapped):
// drinks, the favourite, the best day, the rarest find, the top barista. From what's already in the database.
const { query } = require('../db');
const { render } = require('./pixgrid');

const yearRange = (y) => [`${y}-01-01`, `${y + 1}-01-01`];
const fmtDay = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });

async function player(uid, year = new Date().getUTCFullYear()) {
  const [a, b] = yearRange(year);
  const q = (sql, args = []) => query(sql, [uid, a, b, ...args]).then((r) => r.rows);
  const [st] = await q(`SELECT count(*) FILTER (WHERE user_id = $1)::int AS ordered, count(*) FILTER (WHERE barista_id = $1)::int AS brewed,
      count(*) FILTER (WHERE barista_id = $1 AND quality = 'perfect')::int AS perfect, count(DISTINCT guild_id) FILTER (WHERE user_id = $1 OR barista_id = $1)::int AS cafes
    FROM orders WHERE status = 'served' AND served_at >= $2 AND served_at < $3 AND (user_id = $1 OR barista_id = $1)`);
  const [fav] = await q(`SELECT item, count(*)::int AS n FROM orders WHERE user_id = $1 AND status = 'served' AND served_at >= $2 AND served_at < $3 GROUP BY item ORDER BY n DESC LIMIT 1`);
  const [day] = await q(`SELECT served_at::date AS d, count(*)::int AS n FROM orders WHERE (user_id = $1 OR barista_id = $1) AND status = 'served' AND served_at >= $2 AND served_at < $3 GROUP BY 1 ORDER BY n DESC LIMIT 1`);
  const [top] = await q(`SELECT barista_id, count(*)::int AS n FROM orders WHERE user_id = $1 AND status = 'served' AND served_at >= $2 AND served_at < $3
    AND barista_id IS NOT NULL AND barista_id NOT IN ('airi', $1) AND barista_id NOT LIKE 'npc:%' GROUP BY 1 ORDER BY n DESC LIMIT 1`);
  const finds = await q(`SELECT item FROM collection_log WHERE user_id = $1 AND at >= $2 AND at < $3`);
  const C = require('./collect');
  const rarest = finds.map((f) => C.ITEMS[f.item]).filter(Boolean).sort((x, y) => C.ORDER.indexOf(y.rarity) - C.ORDER.indexOf(x.rarity))[0] ?? null;
  const [ach] = await q(`SELECT count(*)::int AS n FROM badges WHERE user_id = $1 AND earned_at >= $2 AND earned_at < $3`).catch(() => [{ n: 0 }]);
  return { year, ...st, fav: fav ?? null, day: day ?? null, top: top ?? null, rarest, finds: finds.length, achievements: ach?.n ?? 0 };
}

async function cafe(gid, year = new Date().getUTCFullYear()) {
  const [a, b] = yearRange(year);
  const q = (sql) => query(sql, [gid, a, b]).then((r) => r.rows);
  const [st] = await q(`SELECT count(*)::int AS served, count(DISTINCT user_id)::int AS guests, count(*) FILTER (WHERE quality = 'perfect')::int AS perfect,
      count(*) FILTER (WHERE npc IS NOT NULL)::int AS regulars FROM orders WHERE guild_id = $1 AND status = 'served' AND served_at >= $2 AND served_at < $3`);
  const [fav] = await q(`SELECT item, count(*)::int AS n FROM orders WHERE guild_id = $1 AND status = 'served' AND served_at >= $2 AND served_at < $3 GROUP BY item ORDER BY n DESC LIMIT 1`);
  const [day] = await q(`SELECT served_at::date AS d, count(*)::int AS n FROM orders WHERE guild_id = $1 AND status = 'served' AND served_at >= $2 AND served_at < $3 GROUP BY 1 ORDER BY n DESC LIMIT 1`);
  const [top] = await q(`SELECT barista_id, count(*)::int AS n FROM orders WHERE guild_id = $1 AND status = 'served' AND served_at >= $2 AND served_at < $3
    AND barista_id IS NOT NULL AND barista_id <> 'airi' AND barista_id NOT LIKE 'npc:%' GROUP BY 1 ORDER BY n DESC LIMIT 1`);
  const [guest] = await q(`SELECT user_id, count(*)::int AS n FROM orders WHERE guild_id = $1 AND status = 'served' AND served_at >= $2 AND served_at < $3 AND npc IS NULL GROUP BY 1 ORDER BY n DESC LIMIT 1`);
  return { year, ...st, fav: fav ?? null, day: day ?? null, top: top ?? null, guest: guest ?? null };
}

// The picture: 120×150 cells, a tall card made for sharing
async function card({ title, sub, rows, year, accent = 'rgb(226, 120, 90)', icon = 'cup' }) {
  const { paper } = require('./collect');
  const sprites = require('./sprites');
  return render(120, 50 + rows.length * 20 + 10, async (p) => {
    paper(p);
    p.rect(0, 0, 120, 34, accent);
    for (let i = 0; i < 14; i += 1) p.px((i * 37) % 120, 3 + ((i * 13) % 28), 'rgba(255,255,255,0.5)'); // confetti
    sprites.draw(p.g, icon, 6, 9, 'rgb(255, 244, 228)', 1.4);
    p.stroke = 'rgba(60, 30, 20, 0.45)';
    p.text(26, 10, `Airi Wrapped ${year}`, 11, 'rgb(255, 248, 236)', 90);
    p.text(26, 23, title, 7, 'rgb(255, 236, 214)', 90);
    p.stroke = 'rgba(255, 250, 240, 0.7)';
    let y = 44;
    for (const [label, value] of rows) {
      p.text(8, y, label, 6, 'rgb(150, 110, 80)', 104);
      p.text(8, y + 8, String(value), 9, 'rgb(90, 60, 40)', 104);
      p.rect(8, y + 15, 104, 1, 'rgb(226, 210, 184)');
      y += 20;
    }
    p.center(60, p.H - 6, sub, 5, 'rgb(170, 130, 100)', 112);
  }, `airi_wrapped_${year}.png`);
}

module.exports = { player, cafe, card, fmtDay };
