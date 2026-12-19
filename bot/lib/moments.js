// v1.3 (#110): moment postcards. Big moments (your licence, a legendary or golden find, a big set, a world boss
// beaten, Airi's close friend) are kept as little pixel postcards you can look back on and share (/profile moments).
const { query } = require('../db');
const { render } = require('./pixgrid');

const KIND = {
  licence: { emoji: '🎓', sky: 'rgb(150, 190, 230)', label: 'A barista is born' },
  find: { emoji: '🌟', sky: 'rgb(240, 200, 120)', label: 'A very rare find' },
  set: { emoji: '🧩', sky: 'rgb(170, 210, 160)', label: 'A set complete' },
  boss: { emoji: '🐉', sky: 'rgb(200, 150, 210)', label: 'A world boss beaten' },
  bond: { emoji: '🤍', sky: 'rgb(244, 190, 200)', label: 'Airi\'s friend' },
  keep: { emoji: '🤍', sky: 'rgb(236, 210, 170)', label: 'A keepsake' },
};

async function add(uid, kind, title, detail = null, item = null) {
  if (!uid || String(uid).startsWith('npc:')) return;
  await query('INSERT INTO moments (user_id, kind, title, detail, item) VALUES ($1, $2, $3, $4, $5)', [uid, kind, title, detail, item]);
  require('./notes').add(uid, `${KIND[kind]?.emoji ?? '💌'} A new moment postcard: **${title}** (see /profile moments)`).catch(() => {});
}
async function list(uid, n = 25) {
  return (await query('SELECT * FROM moments WHERE user_id = $1 ORDER BY at DESC LIMIT $2', [uid, n])).rows;
}
async function get(id) {
  return (await query('SELECT * FROM moments WHERE id = $1', [id])).rows[0] ?? null;
}

// A 120×80 postcard: the picture on the left, the words and a stamp on the right
async function postcard(m, name) {
  const C = require('./collect');
  const k = KIND[m.kind] ?? KIND.keep;
  const it = m.item ? C.ITEMS[m.item] : null;
  return render(120, 80, async (p) => {
    p.rect(0, 0, 120, 80, 'rgb(250, 242, 226)');
    p.rect(1, 1, 118, 78, 'rgb(244, 232, 208)');
    for (let i = 0; i < 120; i += 4) { p.rect(i, 0, 2, 1, 'rgb(210, 90, 80)'); p.rect(i + 2, 0, 2, 1, 'rgb(90, 130, 200)'); p.rect(i, 79, 2, 1, 'rgb(90, 130, 200)'); p.rect(i + 2, 79, 2, 1, 'rgb(210, 90, 80)'); }
    // the picture
    p.rect(5, 6, 54, 68, k.sky);
    for (let x = 5; x < 59; x += 1) p.rect(x, 54 + Math.round(Math.sin(x / 6) * 2), 1, 20 - Math.round(Math.sin(x / 6) * 2), 'rgb(140, 180, 120)');
    p.rect(5, 70, 54, 4, 'rgb(120, 160, 100)');
    if (it) { const g = p.g; g.save(); g.translate(13, 20); g.scale(1.6, 1.6); C.drawItem(p, it, 0, 0); g.restore(); }
    else { const sprites = require('./sprites'); sprites.draw(p.g, { licence: 'star', boss: 'crown', bond: 'heart', set: 'sparkle', find: 'sparkle' }[m.kind] ?? 'cup', 20, 26, 'rgb(255, 250, 240)', 2.4); }
    p.rect(60, 8, 1, 64, 'rgb(214, 196, 170)');
    // the words
    p.text(65, 10, k.label, 6, 'rgb(150, 110, 80)', 50);
    p.text(65, 20, m.title, 8, 'rgb(90, 60, 40)', 50);
    if (m.detail) p.text(65, 31, m.detail, 5, 'rgb(130, 96, 70)', 50);
    p.text(65, 58, name, 6, 'rgb(90, 60, 40)', 36);
    p.text(65, 67, new Date(m.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }), 5, 'rgb(150, 110, 80)', 36);
    // the stamp
    p.rect(101, 50, 15, 19, 'rgb(255, 252, 244)'); p.rect(103, 52, 11, 15, 'rgb(226, 120, 90)');
    require('./sprites').draw(p.g, 'cup', 105, 55, 'rgb(255, 244, 228)', 1);
    p.center(108, 74, 'Airi', 4, 'rgb(150, 110, 80)', 16);
  }, `moment_${m.id}.png`);
}

module.exports = { KIND, add, list, get, postcard };
