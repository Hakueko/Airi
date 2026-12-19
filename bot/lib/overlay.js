// v1.3 (#119): streamer mode. A café can turn on a live overlay page for OBS (a browser source): the orders viewers
// place with /order in the stream's Discord, who's brewing them, and the last ones served, in Airi's pixel style.
// The page needs the secret link from /cafe streamer (turning it off or on again makes a new link).
const crypto = require('node:crypto');
const { query } = require('../db');

const base = () => (process.env.RENDER_EXTERNAL_URL ?? '').replace(/\/$/, '');
async function toggle(gid, on) {
  const key = on ? crypto.randomBytes(12).toString('hex') : null;
  await query('UPDATE cafes SET overlay_key = $2 WHERE guild_id = $1', [gid, key]);
  return key ? { url: `${base() || 'https://<your Render address>'}/overlay?guild=${gid}&key=${key}` } : { off: true };
}
async function data(gid, key) {
  const c = (await query('SELECT name, overlay_key FROM cafes WHERE guild_id = $1', [gid])).rows[0];
  if (!c?.overlay_key || !key || c.overlay_key.length !== String(key).length || !crypto.timingSafeEqual(Buffer.from(c.overlay_key), Buffer.from(String(key)))) return null;
  const { ITEM } = require('./cafe');
  const rows = (await query(`SELECT id, user_id, item, status, barista_id, npc, served_at FROM orders WHERE guild_id = $1
    AND (status IN ('waiting', 'brewing') OR (status = 'served' AND served_at > now() - interval '10 minutes')) ORDER BY id DESC LIMIT 12`, [gid])).rows;
  const client = require('./cafe').getClient();
  const g = client?.guilds.cache.get(gid);
  const nm = async (id) => (!id ? null : id === 'airi' ? 'Airi' : id.startsWith('npc:') ? require('./npcs').NPC[id.slice(4)]?.name ?? 'a regular'
    : (await g?.members.fetch(id).catch(() => null))?.displayName ?? 'someone');
  return {
    cafe: c.name,
    orders: await Promise.all(rows.map(async (o) => ({ id: o.id, item: ITEM[o.item]?.name ?? o.item, emoji: ITEM[o.item]?.emoji ?? '☕', status: o.status,
      guest: o.npc ? require('./npcs').NPC[o.npc]?.name ?? 'a regular' : await nm(o.user_id), barista: await nm(o.barista_id) }))),
  };
}
const PAGE = `<!doctype html><html><head><meta charset="utf-8"><title>Airi overlay</title><style>
body { margin: 0; background: transparent; font-family: 'Trebuchet MS', sans-serif; color: #fff4e4; }
#box { width: 380px; background: rgba(40, 26, 18, .86); border: 4px solid #120a07; box-shadow: 4px 4px 0 #120a07; padding: 10px 12px; image-rendering: pixelated; }
h1 { font-size: 20px; margin: 0 0 6px; color: #ffd27a; text-shadow: 2px 2px 0 #120a07; } .o { display: flex; justify-content: space-between; padding: 4px 0; border-top: 2px dashed rgba(255,255,255,.12); font-size: 16px; }
.s { color: #c9b49a; font-size: 13px; } .waiting .s { color: #ffd27a; } .brewing .s { color: #9fe0a0; } .served { opacity: .6; } .foot { font-size: 12px; color: #c9b49a; margin-top: 6px; }
</style></head><body><div id="box"><h1>☕ <span id="name">Café</span></h1><div id="list"></div><div class="foot">order with /order in Discord · Airi</div></div><script>
const q = new URLSearchParams(location.search); const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
async function tick() { try { const r = await fetch('/overlay/data?guild=' + q.get('guild') + '&key=' + q.get('key')); if (!r.ok) throw 0; const d = await r.json();
  document.getElementById('name').textContent = d.cafe;
  document.getElementById('list').innerHTML = d.orders.length ? d.orders.map((o) => '<div class="o ' + o.status + '"><span>' + o.emoji + ' ' + esc(o.item) + ' <span class="s">for ' + esc(o.guest) + '</span></span><span class="s">' +
    (o.status === 'waiting' ? 'waiting' : o.status === 'brewing' ? esc(o.barista) + ' is brewing' : 'served ✓') + '</span></div>').join('') : '<div class="o"><span class="s">no orders yet · be the first!</span></div>';
} catch { document.getElementById('list').innerHTML = '<div class="o"><span class="s">streamer mode is off</span></div>'; } }
tick(); setInterval(tick, 4000);
</script></body></html>`;

module.exports = { toggle, data, PAGE };
