// v1.3: collectibles. 166 things to collect (plus keepsakes and guest cups), drawn in pixel art by code, in seven families:
// cups (36), enamel pins (30), coffee bags from 20 origins, postcards from 24 places, latte art cards (25)
// and seasonal pieces (15). Every item has a rarity; sets give a reward when they're complete.
// Items come from play: crates (earned, or a few bought), brewing drops, errands, the road, achievements;
// and from other players through the market, trades and gifts.
const { query } = require('../db');
const sprites = require('./sprites');

const RARITY = {
  common: { name: 'Common', color: 'rgb(196, 190, 176)', ink: 'rgb(130, 120, 106)', weight: 60, value: 8, emoji: '⚪' },
  uncommon: { name: 'Uncommon', color: 'rgb(140, 200, 140)', ink: 'rgb(70, 140, 70)', weight: 25, value: 20, emoji: '🟢' },
  rare: { name: 'Rare', color: 'rgb(120, 170, 230)', ink: 'rgb(50, 110, 190)', weight: 10, value: 60, emoji: '🔵' },
  epic: { name: 'Epic', color: 'rgb(190, 130, 220)', ink: 'rgb(140, 70, 180)', weight: 4, value: 180, emoji: '🟣' },
  legendary: { name: 'Legendary', color: 'rgb(240, 170, 80)', ink: 'rgb(200, 120, 30)', weight: 0.9, value: 600, emoji: '🟠' },
  golden: { name: 'Golden', color: 'rgb(250, 220, 110)', ink: 'rgb(190, 150, 20)', weight: 0.1, value: 2000, emoji: '🌟' },
};
const ORDER = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'golden'];
const FAMILY = {
  cup: { name: 'Cups', one: 'cup', emoji: '☕' },
  pin: { name: 'Enamel pins', one: 'pin', emoji: '📍' },
  bag: { name: 'Coffee bags', one: 'coffee bag', emoji: '🫘' },
  card: { name: 'Postcards', one: 'postcard', emoji: '💌' },
  art: { name: 'Latte art cards', one: 'art card', emoji: '🎨' },
  season: { name: 'Seasonal', one: 'seasonal piece', emoji: '🎐' },
  sweet: { name: 'Sweets', one: 'sweet', emoji: '🧁' },
  keep: { name: 'Keepsakes', one: 'keepsake', emoji: '🤍' },
};

// ---------- the catalogue ----------
const ITEMS = {};
const add = (id, o) => { ITEMS[id] = { id, ...o }; };

const SHAPES = { teacup: 'Teacup', mug: 'Mug', tumbler: 'Tumbler', bowl: 'Latte Bowl', espresso: 'Espresso Cup', glass: 'Latte Glass' };
const GLAZES = {
  cream: { name: 'Cream', c: [236, 226, 204], r: 0 }, rose: { name: 'Rose', c: [228, 150, 160], r: 0 },
  moss: { name: 'Moss', c: [130, 168, 110], r: 1 }, sky: { name: 'Sky', c: [130, 180, 220], r: 1 },
  plum: { name: 'Plum', c: [150, 100, 150], r: 2 }, honey: { name: 'Honey', c: [232, 180, 80], r: 2 },
};
const SHAPE_R = { teacup: 0, mug: 0, tumbler: 0, bowl: 1, espresso: 1, glass: 2 };
for (const [sk, sn] of Object.entries(SHAPES)) {
  for (const [gk, gl] of Object.entries(GLAZES)) {
    add(`cup_${gk}_${sk}`, { family: 'cup', name: `${gl.name} ${sn}`, shape: sk, glaze: gk, rarity: ORDER[Math.min(4, gl.r + SHAPE_R[sk])] });
  }
}
const PINS = [
  ['heart', 'rose'], ['star', 'honey'], ['cup', 'cream'], ['leaf', 'moss'], ['moon', 'plum'], ['sun', 'honey'], ['cat', 'cream'], ['paw', 'rose'],
  ['bean', 'cocoa'], ['snowflake', 'sky'], ['cloud', 'sky'], ['note', 'plum'], ['flower', 'rose'], ['crown', 'honey'], ['swan', 'cream'],
  ['bunny', 'rose'], ['fish', 'sky'], ['owl', 'cocoa'], ['ghost', 'plum'], ['tree', 'moss'], ['butterfly', 'sky'], ['tulip', 'rose'],
  ['bear', 'cocoa'], ['wave', 'sky'], ['maple', 'ember'], ['train', 'ember'], ['key', 'honey'], ['sparkle', 'plum'], ['rosetta', 'cream'], ['star', 'night'],
];
const PIN_COL = { rose: [214, 110, 130], honey: [226, 170, 60], cream: [214, 196, 160], moss: [100, 150, 90], plum: [130, 90, 150], cocoa: [140, 96, 70], sky: [100, 150, 210], ember: [210, 100, 60], night: [50, 60, 110] };
const PIN_R = ['common', 'common', 'common', 'common', 'uncommon', 'common', 'uncommon', 'common', 'common', 'uncommon', 'common', 'uncommon', 'common', 'rare', 'uncommon',
  'uncommon', 'common', 'rare', 'uncommon', 'common', 'rare', 'common', 'uncommon', 'common', 'uncommon', 'rare', 'rare', 'epic', 'rare', 'legendary'];
PINS.forEach(([icon, col], i) => {
  const name = `${icon === 'star' && col === 'night' ? 'Night Star' : icon[0].toUpperCase() + icon.slice(1)} Pin`;
  add(`pin_${icon}${col === 'night' ? '_night' : ''}`, { family: 'pin', name, icon, col, rarity: PIN_R[i] });
});
const ORIGINS = [
  ['ethiopia', 'Ethiopia Yirgacheffe', [214, 120, 80], 'common'], ['colombia', 'Colombia Huila', [220, 180, 70], 'common'], ['brazil', 'Brazil Santos', [100, 160, 90], 'common'],
  ['kenya', 'Kenya AA', [190, 70, 70], 'common'], ['guatemala', 'Guatemala Antigua', [90, 140, 200], 'common'], ['costarica', 'Costa Rica Tarrazú', [150, 190, 110], 'uncommon'],
  ['sumatra', 'Sumatra Mandheling', [120, 90, 70], 'uncommon'], ['vietnam', 'Vietnam Dalat', [210, 90, 90], 'common'], ['india', 'India Monsooned', [230, 150, 60], 'uncommon'],
  ['peru', 'Peru Cajamarca', [200, 80, 110], 'common'], ['honduras', 'Honduras Marcala', [80, 130, 170], 'common'], ['rwanda', 'Rwanda Kivu', [100, 170, 150], 'uncommon'],
  ['yemen', 'Yemen Mocha', [180, 120, 60], 'rare'], ['jamaica', 'Jamaica Blue Mountain', [80, 120, 200], 'epic'], ['hawaii', 'Hawaii Kona', [230, 120, 90], 'rare'],
  ['panama', 'Panama Geisha', [200, 160, 220], 'legendary'], ['mexico', 'Mexico Chiapas', [90, 160, 90], 'common'], ['tanzania', 'Tanzania Peaberry', [220, 200, 90], 'uncommon'],
  ['burundi', 'Burundi Kayanza', [170, 110, 160], 'uncommon'], ['bolivia', 'Bolivia Caranavi', [210, 70, 60], 'rare'],
];
for (const [k, name, c, r] of ORIGINS) add(`bag_${k}`, { family: 'bag', name, short: name.split(' ').slice(0, name.startsWith('Costa') ? 2 : 1).join(' '), c, rarity: r });
const PLACES = [
  ['dublin', 'Dublin', 'day', 'city', 'bridge', 'common'], ['kyoto', 'Kyoto', 'sunset', 'hills', 'pagoda', 'uncommon'], ['lisbon', 'Lisbon', 'day', 'sea', 'tower', 'common'],
  ['rome', 'Rome', 'sunset', 'city', 'dome', 'common'], ['oslo', 'Oslo', 'night', 'sea', 'cabin', 'uncommon'], ['seoul', 'Seoul', 'night', 'city', 'tower', 'common'],
  ['paris', 'Paris', 'night', 'city', 'spire', 'uncommon'], ['vienna', 'Vienna', 'day', 'city', 'dome', 'common'], ['istanbul', 'Istanbul', 'sunset', 'sea', 'dome', 'uncommon'],
  ['havana', 'Havana', 'day', 'sea', 'tower', 'common'], ['reykjavik', 'Reykjavík', 'aurora', 'hills', 'cabin', 'rare'], ['capetown', 'Cape Town', 'day', 'mountain', 'lighthouse', 'uncommon'],
  ['hanoi', 'Hanoi', 'sunset', 'hills', 'pagoda', 'common'], ['mexicocity', 'Mexico City', 'day', 'city', 'dome', 'common'], ['marrakech', 'Marrakech', 'sunset', 'desert', 'tower', 'uncommon'],
  ['buenosaires', 'Buenos Aires', 'day', 'city', 'spire', 'common'], ['bergen', 'Bergen', 'day', 'mountain', 'cabin', 'common'], ['edinburgh', 'Edinburgh', 'night', 'hills', 'castle', 'uncommon'],
  ['prague', 'Prague', 'sunset', 'city', 'castle', 'uncommon'], ['sydney', 'Sydney', 'day', 'sea', 'lighthouse', 'common'], ['vancouver', 'Vancouver', 'day', 'mountain', 'tower', 'common'],
  ['bali', 'Bali', 'sunset', 'sea', 'pagoda', 'rare'], ['santorini', 'Santorini', 'day', 'sea', 'dome', 'rare'], ['hokkaido', 'Hokkaido', 'aurora', 'mountain', 'cabin', 'epic'],
];
for (const [k, name, sky, land, mark, r] of PLACES) add(`card_${k}`, { family: 'card', name: `Postcard from ${name}`, place: name, sky, land, mark, rarity: r });
const ARTS = ['heart', 'leaf', 'swan', 'tulip', 'bear', 'star', 'rosetta', 'cat', 'wave', 'maple', 'snowflake', 'moon', 'train', 'crown', 'cloud',
  'bunny', 'sun', 'flower', 'paw', 'note', 'butterfly', 'fish', 'owl', 'ghost', 'tree'];
const ART_R = ['common', 'common', 'uncommon', 'common', 'uncommon', 'common', 'uncommon', 'uncommon', 'common', 'uncommon', 'rare', 'uncommon', 'rare', 'epic', 'common',
  'uncommon', 'common', 'common', 'common', 'uncommon', 'rare', 'uncommon', 'rare', 'rare', 'uncommon'];
ARTS.forEach((a, i) => add(`art_${a}`, { family: 'art', name: `${a[0].toUpperCase()}${a.slice(1)} Latte Art`, icon: a, rarity: ART_R[i] }));
const SEASON_GLAZE = {
  frost: { name: 'Frost', c: [200, 225, 240], deco: 'snowflake', season: 'winter' }, sakura: { name: 'Sakura', c: [244, 190, 200], deco: 'flower', season: 'spring' },
  sunny: { name: 'Sunny', c: [250, 210, 110], deco: 'sun', season: 'summer' }, pumpkin: { name: 'Pumpkin', c: [226, 130, 60], deco: 'ghost', season: 'autumn' },
  golden: { name: 'Golden', c: [240, 200, 90], deco: 'sparkle', season: null },
};
for (const [gk, gl] of Object.entries(SEASON_GLAZE)) {
  if (gl.event) continue;
  for (const sk of ['teacup', 'mug', 'bowl']) {
    add(`season_${gk}_${sk}`, { family: 'season', name: `${gl.name} ${SHAPES[sk]}`, short: `${gl.name} ${sk === 'bowl' ? 'Bowl' : SHAPES[sk]}`, shape: sk, glaze: gk, season: gl.season, rarity: gk === 'golden' ? 'golden' : sk === 'bowl' ? 'epic' : 'rare' });
  }
}

// v1.3 #55: art-led events bring three cups in a new look that only drop while the event is on
for (const [ek, a] of Object.entries(require('./worldgoal').ART)) {
  SEASON_GLAZE[`ev_${ek}`] = { ...a.glaze, season: null, event: ek };
  for (const sk of ['teacup', 'mug', 'bowl']) add(`event_${ek}_${sk}`, { family: 'season', name: `${a.glaze.name} ${SHAPES[sk]}`, shape: sk, glaze: `ev_${ek}`, event: ek, rarity: sk === 'bowl' ? 'epic' : 'rare', why: `from ${a.name}`, short: `${a.glaze.name} ${sk === 'bowl' ? 'Bowl' : SHAPES[sk]}` });
}

// ---------- sets ----------
const SETS = {
  bakery: { name: 'The Bakery Shelf', items: ['sweet_macaron_rose', 'sweet_macaron_pistachio', 'sweet_macaron_lemon', 'sweet_macaron_lavender'], reward: 160 },
  donuts: { name: 'Donut Box', items: ['sweet_donut_pink', 'sweet_donut_choc', 'sweet_donut_rainbow'], reward: 200 },
  teatime: { name: 'Tea Time', items: ['sweet_cake_straw', 'sweet_tart_lemon', 'sweet_croissant', 'cup_cream_teacup'], reward: 240 },
  rose: { name: 'Rose Garden', items: ['cup_rose_teacup', 'cup_rose_mug', 'pin_heart', 'pin_flower', 'art_tulip'], reward: 120 },
  starry: { name: 'Starry Night', items: ['pin_star_night', 'pin_moon', 'art_moon', 'art_star', 'card_hokkaido'], reward: 400 },
  origins: { name: 'Around the World in Beans', items: ORIGINS.map(([k]) => `bag_${k}`), reward: 800 },
  africa: { name: 'African Origins', items: ['bag_ethiopia', 'bag_kenya', 'bag_rwanda', 'bag_tanzania', 'bag_burundi'], reward: 150 },
  latam: { name: 'Latin Harvest', items: ['bag_colombia', 'bag_brazil', 'bag_guatemala', 'bag_costarica', 'bag_peru', 'bag_mexico'], reward: 150 },
  pets: { name: 'Café Friends', items: ['pin_cat', 'pin_paw', 'pin_bunny', 'art_cat', 'art_bear', 'art_bunny'], reward: 160 },
  sea: { name: 'By the Sea', items: ['card_lisbon', 'card_sydney', 'card_santorini', 'pin_fish', 'art_wave'], reward: 220 },
  europe: { name: 'European Tour', items: ['card_dublin', 'card_rome', 'card_paris', 'card_vienna', 'card_prague', 'card_edinburgh'], reward: 250 },
  asia: { name: 'Eastern Mornings', items: ['card_kyoto', 'card_seoul', 'card_hanoi', 'card_bali', 'card_hokkaido'], reward: 350 },
  artist: { name: 'The Artist', items: ARTS.map((a) => `art_${a}`), reward: 900 },
  classic: { name: 'Classic Counter', items: ['cup_cream_teacup', 'cup_cream_mug', 'cup_cream_espresso', 'cup_cream_glass', 'pin_cup', 'art_heart'], reward: 140 },
  forest: { name: 'Forest Walk', items: ['cup_moss_mug', 'pin_leaf', 'pin_tree', 'pin_owl', 'art_leaf', 'art_tree'], reward: 200 },
  seasons: { name: 'Four Seasons', items: ['season_frost_teacup', 'season_sakura_teacup', 'season_sunny_teacup', 'season_pumpkin_teacup'], reward: 500 },
  golden: { name: 'Pure Gold', items: ['season_golden_teacup', 'season_golden_mug', 'season_golden_bowl'], reward: 3000 },
};
for (const [gk, gl] of Object.entries(GLAZES)) SETS[`glaze_${gk}`] = { name: `${gl.name} Collection`, items: Object.keys(SHAPES).map((sk) => `cup_${gk}_${sk}`), reward: [100, 100, 160, 160, 260, 260][Object.keys(GLAZES).indexOf(gk)] };

// v1.3 (#34): little sweets made of sugar and clay, from the bakery shelf
const SWEETS = [
  ['macaron_rose', 'Rose Macaron', 'macaron', [236, 160, 176], 'common'], ['macaron_pistachio', 'Pistachio Macaron', 'macaron', [170, 206, 140], 'common'],
  ['macaron_lemon', 'Lemon Macaron', 'macaron', [244, 220, 120], 'common'], ['macaron_lavender', 'Lavender Macaron', 'macaron', [190, 160, 220], 'uncommon'],
  ['donut_pink', 'Pink Donut', 'donut', [240, 150, 180], 'common'], ['donut_choc', 'Chocolate Donut', 'donut', [120, 76, 50], 'common'],
  ['donut_rainbow', 'Rainbow Sprinkle Donut', 'donut', [250, 246, 236], 'rare'], ['cupcake_berry', 'Berry Cupcake', 'cupcake', [214, 90, 120], 'uncommon'],
  ['cupcake_vanilla', 'Vanilla Cupcake', 'cupcake', [250, 236, 206], 'common'], ['cupcake_matcha', 'Matcha Cupcake', 'cupcake', [150, 190, 110], 'uncommon'],
  ['cake_straw', 'Strawberry Shortcake', 'cake', [250, 244, 236], 'rare'], ['cake_choc', 'Midnight Chocolate Cake', 'cake', [90, 56, 40], 'epic'],
  ['tart_lemon', 'Lemon Tart', 'tart', [246, 214, 90], 'uncommon'], ['croissant', 'Croissant Twist', 'croissant', [214, 160, 90], 'common'],
  ['cookie_star', 'Star Cookie', 'cookie', [226, 180, 120], 'common'], ['golden_eclair', 'Golden Éclair', 'eclair', [240, 200, 90], 'legendary'],
];
for (const [k, name, shape, c, r] of SWEETS) add(`sweet_${k}`, { family: 'sweet', name, short: name === 'Pink Donut' ? 'Pink Donut' : name.replace(/ Macaron| Sprinkle| Donut| Cupcake| Cake| Cookie/g, '').replace('Strawberry Shortcake', 'Shortcake').replace('Midnight Chocolate', 'Midnight'), shape, c, rarity: r });

// Keepsakes: never in crates or drops. Earned once (your first mug, a mystery regular won over, a guest artist's cup).
// "bound" ones stay with you (no market, trades or gifts).
const KEEP = [
  ['first', 'Your First Mug', 'mug', [246, 236, 214], 'heart', 'uncommon', true, 'Airi gave it to you on your very first day'],
  ['marlow', 'Marlow\'s Compass Cup', 'teacup', [120, 160, 200], 'key', 'epic', false, 'from Marlow the old sailor'],
  ['saffron', 'Saffron\'s Spice Bowl', 'bowl', [226, 160, 70], 'leaf', 'epic', false, 'from Saffron the spice merchant'],
  ['celeste', 'Celeste\'s Starry Cup', 'teacup', [70, 80, 140], 'star', 'epic', false, 'from Celeste the lighthouse keeper'],
  ['bruno', 'Bruno\'s Bakery Mug', 'mug', [220, 170, 110], 'bean', 'epic', false, 'from Bruno the old baker'],
  ['wren', 'Wren\'s Songbird Cup', 'espresso', [230, 160, 150], 'note', 'epic', false, 'from Wren the street musician'],
  ['oak', 'Professor Oakes\' Owl Mug', 'mug', [150, 120, 90], 'owl', 'epic', false, 'from the travelling professor'],
  ['yuki', 'Yuki\'s Snow Cup', 'teacup', [220, 235, 245], 'snowflake', 'epic', false, 'from Yuki the snow painter'],
  ['goldencup', 'The Golden Cup', 'teacup', [240, 200, 90], 'crown', 'legendary', true, 'for helping the whole world finish a World Road chapter'],
  ['tomas', 'Tomás\' Sunny Tumbler', 'tumbler', [250, 200, 90], 'sun', 'epic', false, 'from Tomás the beach lifeguard'],
];
const keepShort = (n) => (n.startsWith('Professor') ? 'Prof. Oakes' : n.replace(/^Your /, '').replace(/^The /, '').replace(/'s? .*$/, ''));
for (const [k, name, shape, c, deco, r, bound, why] of KEEP) add(`keep_${k}`, { family: 'keep', name, short: keepShort(name), shape, c, deco, rarity: r, bound, why, keep: true });
// Guest-designed cups (v1.3 #119): loaded from the database with their artist's picture
async function loadGuests() {
  const r = await query('SELECT id, name, artist, png FROM guest_items').catch(() => ({ rows: [] }));
  const cv = (() => { try { return require('@napi-rs/canvas'); } catch { return null; } })();
  for (const g of r.rows) {
    if (cv) guestImg.set(g.id, await cv.loadImage(g.png).catch(() => null));
    add(g.id, { family: 'season', name: g.name, artist: g.artist, rarity: 'epic', guest: true, why: `designed by ${g.artist}` });
  }
}
// The owner line "airi guest cup <name> by <artist>" with a picture: downloads it, keeps it, adds the item
async function addGuest(name, artist, url) {
  const r = await fetch(url).catch(() => null);
  if (!r?.ok) return { error: 'I couldn\'t download the picture.' };
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > 512e3) return { error: 'That picture is too big (keep it under 500 KB).' };
  const id = `guest_${name.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 20)}`;
  if (ITEMS[id]) return { error: 'There\'s already a cup with that name.' };
  await query('INSERT INTO guest_items (id, name, artist, png) VALUES ($1, $2, $3, $4)', [id, name, artist, buf]);
  await loadGuests();
  await require('./plaza').add('event', `a new cup joined the collection: ${name}, designed by ${artist}! Find it in Season Crates`).catch(() => {});
  return { item: ITEMS[id] };
}

const byRarity = (r, family = null) => Object.values(ITEMS).filter((i) => !i.keep && i.rarity === r && (!family || i.family === family) && (!i.season || i.season === require('./cafe').season()) && (!i.event || i.event === require('./worldgoal').artNow()?.key));

// ---------- crates ----------
const CRATES = {
  small: { name: 'Small Crate', emoji: '📦', price: 60, items: 1, max: 'rare' },
  big: { name: 'Big Crate', emoji: '🎁', price: 150, items: 3, max: 'rare', min: 'uncommon' },
  grand: { name: 'Grand Crate', emoji: '🧺', price: 400, items: 5, max: 'rare', min: 'uncommon' },
  // earned only (votes, streaks, achievements, the road, events): the whole table, up to Golden
  vote: { name: 'Vote Crate', emoji: '💌', items: 1, earned: true },
  star: { name: 'Star Crate', emoji: '🌟', items: 2, earned: true, min: 'uncommon' },
  season: { name: 'Season Crate', emoji: '🎐', items: 3, earned: true, min: 'rare', family: 'season' },
};
function roll(crate, rnd = Math.random) {
  const c = CRATES[crate];
  const lo = ORDER.indexOf(c.min ?? 'common'); const hi = ORDER.indexOf(c.max ?? 'golden');
  const tiers = ORDER.slice(lo, hi + 1);
  const total = tiers.reduce((s, t) => s + RARITY[t].weight, 0);
  const out = [];
  for (let i = 0; i < c.items; i += 1) {
    let x = rnd() * total; let tier = tiers[0];
    for (const t of tiers) { x -= RARITY[t].weight; if (x <= 0) { tier = t; break; } }
    let pool = byRarity(tier, c.family);
    for (let k = ORDER.indexOf(tier); !pool.length && k >= 0; k -= 1) pool = byRarity(ORDER[k], c.family);
    if (!pool.length) pool = Object.values(ITEMS).filter((it) => it.rarity === tier);
    out.push(pool[Math.floor(rnd() * pool.length)].id);
  }
  return out;
}

// ---------- owning things ----------
async function give(uid, itemId, qty = 1, source = 'play') {
  if (!ITEMS[itemId]) throw new Error(`no item ${itemId}`);
  const r = (await query(`INSERT INTO collection (user_id, item, qty, source) VALUES ($1, $2, $3, $4)
    ON CONFLICT (user_id, item) DO UPDATE SET qty = collection.qty + $3 RETURNING (xmax = 0) AS new, qty`, [uid, itemId, qty, source])).rows[0];
  const sets = r.new ? await completedSets(uid, itemId) : [];
  if (r.new) require('./achieve').bump(uid, 'collected', 1).catch(() => {});
  const it = ITEMS[itemId];
  if (r.new && (['legendary', 'golden'].includes(it.rarity) || it.family === 'keep')) { // a moment postcard (#110)
    require('./moments').add(uid, it.family === 'keep' ? 'keep' : 'find', it.name, it.why ?? RARITY[it.rarity].name, itemId).catch(() => {});
  }
  if (itemId.startsWith('art_') && arts.has(uid)) arts.get(uid).add(itemId);
  return { item: ITEMS[itemId], new: r.new, qty: r.qty, sets };
}
// Latte art cards a player owns (they unlock those patterns when brewing), cached for the sync brewing panel
const arts = new Map();
async function warmArts(uid) {
  arts.set(uid, new Set((await query("SELECT item FROM collection WHERE user_id = $1 AND item LIKE 'art_%' AND qty > 0", [uid])).rows.map((r) => r.item)));
}
const artsOf = (uid) => arts.get(uid) ?? new Set();

async function take(uid, itemId, qty = 1) {
  const r = await query('UPDATE collection SET qty = qty - $3 WHERE user_id = $1 AND item = $2 AND qty >= $3 RETURNING qty', [uid, itemId, qty]);
  if (!r.rowCount) return false;
  if (r.rows[0].qty === 0) { await query('DELETE FROM collection WHERE user_id = $1 AND item = $2 AND qty = 0', [uid, itemId]); arts.get(uid)?.delete(itemId); }
  return true;
}
async function owned(uid) {
  return new Map((await query('SELECT item, qty FROM collection WHERE user_id = $1', [uid])).rows.map((r) => [r.item, r.qty]));
}
// Sets that this new item completes: pays the set reward once
async function completedSets(uid, itemId) {
  const have = await owned(uid);
  const done = [];
  for (const [k, s] of Object.entries(SETS)) {
    if (!s.items.includes(itemId) || !s.items.every((i) => have.has(i))) continue;
    const r = await query('INSERT INTO sets_done (user_id, set_key) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING 1', [uid, k]);
    if (!r.rowCount) continue;
    await query(`INSERT INTO wallets (guild_id, user_id, credits) VALUES ('0', $1, $2)
      ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $2`, [uid, s.reward]);
    require('./achieve').bump(uid, 'sets', 1).catch(() => {});
    if (s.reward >= 200) require('./moments').add(uid, 'set', s.name, `${s.items.length} pieces · +${s.reward} credits`, s.items[s.items.length - 1]).catch(() => {});
    if (s.reward >= 400) require('./plaza').add('set', `someone completed the ${s.name} set!`, { userId: uid }).catch(() => {});
    done.push({ key: k, ...s });
  }
  return done;
}
async function openCrate(uid, crate, source = 'crate') {
  const got = [];
  for (const id of roll(crate)) got.push(await give(uid, id, 1, source));
  // something very rare: the whole world hears about it
  const best = got.map((g) => g.item).find((i) => ['legendary', 'golden'].includes(i.rarity));
  if (best) require('./plaza').add('rare', `someone just found a ${RARITY[best.rarity].name.toLowerCase()} ${best.name}!`, { userId: uid }).catch(() => {});
  require('./achieve').bump(uid, 'crates', 1).catch(() => {});
  return got;
}
// Earned crates wait in your collection until you open them
async function grantCrate(uid, crate, n = 1) {
  await query(`INSERT INTO crates (user_id, crate, qty) VALUES ($1, $2, $3)
    ON CONFLICT (user_id, crate) DO UPDATE SET qty = crates.qty + $3`, [uid, crate, n]);
}
async function cratesOf(uid) {
  return (await query('SELECT crate, qty FROM crates WHERE user_id = $1 AND qty > 0', [uid])).rows;
}
async function useCrate(uid, crate) {
  return (await query('UPDATE crates SET qty = qty - 1 WHERE user_id = $1 AND crate = $2 AND qty > 0 RETURNING qty', [uid, crate])).rowCount > 0;
}
// A little chance of a drop while playing (brewing, errands, games…); never more than 5 a day
let pinsDay = { at: 0, on: false };
async function maybeDrop(uid, chance = 0.04, source = 'drop') {
  if (Date.now() - pinsDay.at > 300e3) pinsDay = { at: Date.now(), on: Number((await query("SELECT n FROM player_stats WHERE user_id = 'world' AND stat = 'pins_until'").catch(() => ({ rows: [] }))).rows[0]?.n ?? 0) * 1000 > Date.now() };
  if (pinsDay.on) chance *= 2; // a World Road unlock: twice the finds for a day
  if (Math.random() >= chance) return null;
  const today = (await query("SELECT count(*)::int AS n FROM collection_log WHERE user_id = $1 AND source = 'drop' AND at > now() - interval '1 day'", [uid])).rows[0].n;
  if (today >= 5) return null;
  const [id] = roll('small');
  await query('INSERT INTO collection_log (user_id, item, source) VALUES ($1, $2, $3)', [uid, id, 'drop']);
  return give(uid, id, 1, source);
}

// ---------- drawing ----------
const rgb = (c, k = 1) => `rgb(${Math.max(0, Math.min(255, Math.round(c[0] * k)))}, ${Math.max(0, Math.min(255, Math.round(c[1] * k)))}, ${Math.max(0, Math.min(255, Math.round(c[2] * k)))})`;
const glazeOf = (it) => (it.c && it.family === 'keep' ? it.c : it.family === 'season' ? SEASON_GLAZE[it.glaze].c : GLAZES[it.glaze].c);
const guestImg = new Map();

// Sweets: little pixel pastries on a plate
function drawSweet(p, it, x, y, locked) {
  const sil = 'rgb(70, 58, 50)';
  const col = (c, k = 1) => (locked ? sil : rgb(c, k));
  const ink = locked ? sil : 'rgb(60, 40, 30)';
  const c = it.c;
  p.rect(x + 3, y + 20, 18, 2, locked ? sil : 'rgb(236, 230, 220)'); p.rect(x + 3, y + 22, 18, 1, ink); // plate
  if (it.shape === 'macaron') {
    p.rect(x + 6, y + 9, 12, 4, col(c)); p.rect(x + 5, y + 10, 14, 2, col(c)); p.rect(x + 6, y + 13, 12, 2, col([250, 240, 226])); p.rect(x + 6, y + 15, 12, 4, col(c, 0.92)); p.rect(x + 5, y + 16, 14, 2, col(c, 0.92));
    p.rect(x + 7, y + 10, 3, 1, locked ? sil : 'rgba(255,255,255,0.5)');
  } else if (it.shape === 'donut') {
    p.disc(x + 12, y + 14, 7, locked ? sil : rgb([214, 160, 100], 1)); p.disc(x + 12, y + 13, 6, col(c)); p.disc(x + 12, y + 13, 2, locked ? sil : 'rgb(244, 232, 208)');
    if (!locked && it.id.includes('rainbow')) for (let k = 0; k < 8; k += 1) p.px(x + 7 + ((k * 5) % 11), y + 9 + ((k * 3) % 8), ['rgb(240,90,90)', 'rgb(90,160,240)', 'rgb(240,200,60)', 'rgb(120,200,120)'][k % 4]);
  } else if (it.shape === 'cupcake') {
    p.rect(x + 7, y + 13, 10, 7, col([226, 170, 120])); for (let k = 0; k < 5; k += 1) p.rect(x + 8 + k * 2, y + 13, 1, 7, col([196, 140, 96]));
    p.disc(x + 12, y + 10, 5, col(c)); p.disc(x + 12, y + 7, 3, col(c, 1.06)); if (!locked) p.px(x + 12, y + 4, 'rgb(220, 50, 70)');
  } else if (it.shape === 'cake') {
    p.rect(x + 5, y + 10, 14, 10, col(c)); p.rect(x + 5, y + 14, 14, 2, col(it.id.includes('choc') ? [60, 36, 26] : [240, 150, 160])); p.rect(x + 5, y + 9, 14, 2, col([255, 250, 244]));
    if (!locked) { p.rect(x + 10, y + 6, 4, 3, 'rgb(220, 50, 70)'); p.px(x + 11, y + 5, 'rgb(90, 150, 70)'); }
  } else if (it.shape === 'tart') {
    p.rect(x + 4, y + 13, 16, 6, col([214, 160, 100])); p.rect(x + 5, y + 12, 14, 3, col(c)); p.rect(x + 4, y + 13, 16, 1, col([196, 140, 80]));
    if (!locked) { p.px(x + 9, y + 12, 'rgb(255, 255, 240)'); p.px(x + 14, y + 12, 'rgb(255, 255, 240)'); }
  } else if (it.shape === 'croissant') {
    for (let k = -4; k <= 4; k += 1) { const h = 5 - Math.abs(k) * 0.6; p.rect(x + 12 + k * 1.5, y + 16 - h, 2, h + 2, col(c, k % 2 ? 0.9 : 1.05)); }
  } else if (it.shape === 'cookie') {
    p.disc(x + 12, y + 14, 6, col(c)); if (!locked) require('./sprites').draw(p.g, 'star', x + 9, y + 11, 'rgb(255, 244, 220)', 0.6);
  } else if (it.shape === 'eclair') {
    p.rect(x + 4, y + 13, 16, 6, col([226, 176, 110])); p.rect(x + 5, y + 12, 14, 3, col(c)); if (!locked) { p.px(x + 7, y + 12, 'rgb(255,255,230)'); p.px(x + 15, y + 13, 'rgb(255,255,230)'); }
  }
  p.rect(x + 3, y + 22, 18, 1, ink);
}

// Each item is drawn in a 24×24 cell box with its top-left at (x, y)
function drawItem(p, it, x, y, { locked = false } = {}) {
  const sil = 'rgb(70, 58, 50)';
  const col = (c, k) => (locked ? sil : rgb(c, k));
  const ink = locked ? sil : 'rgb(60, 40, 30)';
  if (it.family === 'sweet') { drawSweet(p, it, x, y, locked); return; }
  if (it.guest) { // an artist's picture, drawn into the 24×24 box
    const im = guestImg.get(it.id);
    if (im) { p.g.drawImage(im, x, y, 24, 24); if (locked) p.rect(x, y, 24, 24, 'rgb(70, 58, 50)'); }
    return;
  }
  if (it.family === 'cup' || it.family === 'season' || it.family === 'keep') {
    const c = glazeOf(it);
    const shp = it.shape;
    const shadow = 'rgba(0,0,0,0.18)';
    p.rect(x + 3, y + 21, 18, 2, shadow);
    if (shp === 'teacup' || shp === 'espresso') { // saucer
      p.rect(x + 2, y + 19, 20, 2, col(c, 0.85)); p.rect(x + 3, y + 21, 18, 1, ink);
    }
    const dims = { teacup: [5, 11, 14, 8], mug: [5, 6, 12, 15], tumbler: [7, 4, 10, 17], bowl: [3, 11, 18, 8], espresso: [7, 12, 9, 7], glass: [7, 3, 9, 18] }[shp];
    const [bx, by, bw, bh] = dims;
    if (shp === 'glass') {
      p.rect(x + bx, y + by, bw, bh, locked ? sil : 'rgba(220,235,240,0.55)');
      p.rect(x + bx + 1, y + by + 7, bw - 2, bh - 8, col([170, 120, 80], 1));
      p.rect(x + bx + 1, y + by + 4, bw - 2, 3, col([236, 222, 196], 1));
      p.rect(x + bx, y + by, 1, bh, ink); p.rect(x + bx + bw - 1, y + by, 1, bh, ink); p.rect(x + bx, y + by + bh - 1, bw, 1, ink);
      p.rect(x + bx + 2, y + by + 1, 1, bh - 3, locked ? sil : 'rgba(255,255,255,0.6)');
      p.rect(x + bx + 1, y + by + 10, bw - 2, 1, col(c, 1)); p.rect(x + bx + 1, y + by + 12, bw - 2, 1, col(c, 0.85));
    } else {
      // body
      for (let j = 0; j < bh; j += 1) {
        const inset = shp === 'bowl' ? Math.max(0, Math.floor((j - bh + 4) * 1.2)) : shp === 'teacup' || shp === 'espresso' ? Math.max(0, j - bh + 3) : 0;
        p.rect(x + bx + inset, y + by + j, bw - inset * 2, 1, col(c, j < 2 ? 1.08 : 1 - j * 0.012));
      }
      p.rect(x + bx, y + by, bw, 1, ink); p.rect(x + bx + 1, y + by + 1, bw - 2, 1, col([110, 70, 45], 1)); // rim + coffee
      p.rect(x + bx - 0, y + by, 1, bh - 2, ink); p.rect(x + bx + bw - 1, y + by, 1, bh - 2, ink);
      p.rect(x + bx + 2, y + by + 3, 1, Math.max(1, bh - 6), locked ? sil : 'rgba(255,255,255,0.45)');
      // handle
      if (shp !== 'bowl' && shp !== 'tumbler') {
        const hy = y + by + 2; const hx = x + bx + bw;
        p.rect(hx, hy, 3, 1, ink); p.rect(hx + 2, hy, 1, Math.min(6, bh - 3), ink); p.rect(hx, hy + Math.min(6, bh - 3), 3, 1, ink);
      }
      if (shp === 'tumbler') { p.rect(x + bx, y + by + 6, bw, 3, col([150, 110, 80], 1)); p.rect(x + bx - 1, y + by - 1, bw + 2, 2, col([90, 90, 90], 1)); }
      // decals
      if (it.family === 'keep' && !locked) sprites.draw(p.g, it.deco, x + bx + Math.floor(bw / 2) - 3, y + by + Math.floor(bh / 2) - 2, rgb(c, 0.6), 0.6);
      if (it.family === 'season' && !locked) sprites.draw(p.g, SEASON_GLAZE[it.glaze].deco, x + bx + Math.floor(bw / 2) - 3, y + by + Math.floor(bh / 2) - 2, rgb(c, 0.65), 0.6);
      if (it.glaze === 'plum' && !locked) for (let k = 0; k < 6; k += 1) p.px(x + bx + 2 + ((k * 5) % (bw - 3)), y + by + 3 + ((k * 3) % (bh - 4)), rgb(c, 1.3));
      if (it.glaze === 'golden' && !locked) { p.px(x + bx + 3, y + by + 2, 'rgb(255,255,230)'); p.px(x + bx + bw - 3, y + by + 4, 'rgb(255,255,230)'); }
      if (shp !== 'tumbler' && !locked) { p.rect(x + bx + 3, y + by - 3, 1, 2, 'rgba(255,255,255,0.35)'); p.rect(x + bx + 6, y + by - 4, 1, 2, 'rgba(255,255,255,0.3)'); }
    }
    return;
  }
  if (it.family === 'pin') {
    const c = PIN_COL[it.col];
    p.disc(x + 12, y + 12, 11, locked ? sil : 'rgb(214, 172, 80)');
    p.disc(x + 12, y + 12, 9, col(c, 1));
    p.rect(x + 7, y + 5, 4, 1, locked ? sil : 'rgba(255,255,255,0.35)');
    if (!locked) sprites.draw(p.g, it.icon, x + 7, y + 7, it.col === 'cream' ? 'rgb(120, 80, 50)' : 'rgb(255, 248, 236)');
    return;
  }
  if (it.family === 'bag') {
    const kraft = [196, 160, 112];
    for (let j = 0; j < 20; j += 1) p.rect(x + 4 - (j > 4 ? 1 : 0), y + 3 + j, 16 + (j > 4 ? 2 : 0), 1, col(kraft, 1 - j * 0.008));
    p.rect(x + 4, y + 2, 16, 2, col(kraft, 0.8)); p.rect(x + 6, y + 1, 12, 1, ink);
    p.rect(x + 5, y + 9, 14, 10, col(it.c, 1)); p.rect(x + 5, y + 9, 14, 1, ink); p.rect(x + 5, y + 18, 14, 1, ink);
    if (!locked) sprites.draw(p.g, 'bean', x + 7, y + 9, 'rgb(255, 246, 230)');
    p.rect(x + 3, y + 22, 18, 1, ink);
    return;
  }
  if (it.family === 'card') {
    p.rect(x, y + 3, 24, 18, locked ? sil : 'rgb(246, 238, 222)');
    const sky = { day: [[150, 200, 236], [196, 226, 244]], sunset: [[236, 150, 110], [246, 200, 140]], night: [[40, 50, 90], [70, 80, 130]], aurora: [[30, 50, 80], [70, 160, 140]] }[it.sky];
    const ix = x + 1; const iy = y + 4; const iw = 22; const ih = 16;
    for (let j = 0; j < ih; j += 1) p.rect(ix, iy + j, iw, 1, col(j < ih / 2 ? sky[0] : sky[1], 1));
    if (!locked) {
      if (it.sky === 'night' || it.sky === 'aurora') { p.px(ix + 3, iy + 2, 'rgb(250,250,220)'); p.px(ix + 15, iy + 3, 'rgb(250,250,220)'); p.disc(ix + 18, iy + 3, 2, 'rgb(240,236,200)'); }
      else p.disc(ix + 17, iy + 4, 2, it.sky === 'sunset' ? 'rgb(250,210,120)' : 'rgb(255,240,170)');
      if (it.sky === 'aurora') for (let k = 0; k < iw; k += 1) p.px(ix + k, iy + 5 + Math.round(Math.sin(k / 3) * 1.5), 'rgb(120,230,170)');
    }
    const land = { city: [120, 110, 120], sea: [70, 130, 190], hills: [110, 160, 100], mountain: [130, 140, 150], desert: [220, 180, 120] }[it.land];
    for (let k = 0; k < iw; k += 1) {
      const h = it.land === 'sea' ? 5 : it.land === 'mountain' ? 6 + Math.abs(((k * 7) % 11) - 5) : it.land === 'hills' ? 5 + Math.round(Math.sin(k / 3) * 2) : 4;
      p.rect(ix + k, iy + ih - h, 1, h, col(land, 1));
      if (it.land === 'mountain' && h > 9 && !locked) p.px(ix + k, iy + ih - h, 'rgb(240,240,240)');
    }
    const mk = locked ? sil : 'rgb(60, 50, 60)';
    const mx = ix + 5; const base = iy + ih - 4;
    if (it.mark === 'tower') { p.rect(mx, base - 9, 2, 9, mk); p.rect(mx - 1, base - 10, 4, 1, mk); }
    if (it.mark === 'spire') { p.rect(mx + 1, base - 11, 1, 11, mk); p.rect(mx, base - 6, 3, 6, mk); p.rect(mx - 1, base - 2, 5, 2, mk); }
    if (it.mark === 'dome') { p.disc(mx + 2, base - 4, 3, mk); p.rect(mx - 1, base - 4, 7, 4, mk); p.rect(mx + 2, base - 9, 1, 2, mk); }
    if (it.mark === 'pagoda') for (let k = 0; k < 3; k += 1) { p.rect(mx - 2 + k, base - 3 - k * 3, 8 - k * 2, 1, mk); p.rect(mx + k - 1, base - 2 - k * 3, 6 - k * 2, 2, mk); }
    if (it.mark === 'bridge') { for (let k = 0; k < 14; k += 1) p.px(mx - 3 + k, base - 2 - Math.round(Math.sin((k / 13) * Math.PI) * 3), mk); p.rect(mx - 3, base - 2, 14, 1, mk); }
    if (it.mark === 'lighthouse') { p.rect(mx + 1, base - 9, 3, 9, locked ? sil : 'rgb(236,236,236)'); p.rect(mx + 1, base - 7, 3, 2, locked ? sil : 'rgb(210,80,80)'); p.rect(mx + 1, base - 10, 3, 1, 'rgb(250,220,120)'); }
    if (it.mark === 'cabin') { p.rect(mx, base - 4, 6, 4, mk); for (let k = 0; k < 4; k += 1) p.rect(mx - 1 + k, base - 5 - k, 8 - k * 2, 1, mk); if (!locked) p.px(mx + 2, base - 2, 'rgb(250,210,120)'); }
    if (it.mark === 'castle') { p.rect(mx - 1, base - 6, 9, 6, mk); for (let k = 0; k < 9; k += 2) p.rect(mx - 1 + k, base - 7, 1, 1, mk); p.rect(mx + 2, base - 10, 3, 4, mk); }
    if (!locked) { p.rect(x + 18, y + 3, 5, 6, 'rgb(214, 110, 100)'); p.rect(x + 19, y + 4, 3, 4, 'rgb(246, 238, 222)'); }
    p.rect(x, y + 3, 24, 1, ink); p.rect(x, y + 20, 24, 1, ink); p.rect(x, y + 3, 1, 18, ink); p.rect(x + 23, y + 3, 1, 18, ink);
    return;
  }
  if (it.family === 'art') {
    p.disc(x + 12, y + 12, 11, col([236, 230, 220], 1)); // saucer
    p.disc(x + 12, y + 12, 9, col([110, 70, 45], 1));
    p.disc(x + 12, y + 12, 8, col([176, 120, 74], 1)); // crema
    p.ring(x + 12, y + 12, 8, col([150, 98, 60], 1));
    if (!locked) sprites.draw(p.g, it.icon, x + 7, y + 7, 'rgb(250, 240, 222)');
  }
}

// One item, big, on a little display stand: the picture for /collection item and drops
async function itemCard(itemId, { qty = 1, owner = null } = {}) {
  const it = ITEMS[itemId];
  const R = RARITY[it.rarity];
  return require('./pixgrid').render(200, 80, (p) => {
    paper(p);
    p.rect(0, 70, 200, 10, 'rgb(150, 104, 70)'); p.rect(0, 70, 200, 1, 'rgb(110, 74, 48)');
    // the item, drawn at 2× on a cushion
    const grid = p.g;
    p.rect(22, 62, 56, 6, 'rgb(170, 80, 80)'); p.rect(24, 60, 52, 2, 'rgb(196, 100, 96)');
    grid.save(); grid.translate(26, 12); grid.scale(2, 2);
    drawItem(p, it, 0, 0);
    grid.restore();
    if (it.rarity === 'golden' || it.rarity === 'legendary') for (let k = 0; k < 14; k += 1) p.px(20 + ((k * 37) % 60), 8 + ((k * 23) % 50), 'rgb(255, 240, 180)');
    p.text(96, 16, FAMILY[it.family].name, 7, 'rgb(150, 110, 80)', 100);
    p.text(96, 28, it.name, 11, 'rgb(90, 60, 40)', 100);
    p.rect(96, 36, 4, 4, R.color); p.text(102, 38, R.name, 8, R.ink, 60);
    p.text(96, 50, qty > 1 ? `you have ${qty}` : owner ? `${owner}'s` : 'in your collection', 7, 'rgb(150, 110, 80)', 100);
    const sets = Object.values(SETS).filter((s) => s.items.includes(itemId)).map((s) => s.name);
    if (sets.length) p.text(96, 60, `part of ${sets.slice(0, 2).join(' · ')}`, 6, 'rgb(150, 110, 80)', 100);
  }, `${itemId}.png`);
}

function paper(p) {
  p.stroke = 'rgba(255, 250, 240, 0.7)';
  p.rect(0, 0, p.W, p.H, 'rgb(244, 232, 208)');
  for (let y = 0; y < p.H; y += 1) for (let x = 0; x < p.W; x += 1) if (((x * 73856093) ^ (y * 19349663)) % 29 === 0) p.px(x, y, 'rgb(234, 220, 194)');
}

// A page of the collection book: 10 items of one family, owned ones in colour, missing ones as silhouettes
async function bookPage(family, page, have, title) {
  const list = Object.values(ITEMS).filter((i) => i.family === family);
  const per = 10;
  const items = list.slice(page * per, page * per + per);
  const got = list.filter((i) => have.has(i.id)).length;
  return require('./pixgrid').render(200, 100, (p) => {
    paper(p);
    p.rect(99, 0, 2, 100, 'rgb(220, 200, 170)'); // the book's fold
    p.text(8, 8, title ?? FAMILY[family].name, 10, 'rgb(90, 60, 40)', 120);
    p.right(192, 8, `${got} / ${list.length}`, 9, 'rgb(150, 110, 80)');
    items.forEach((it, i) => {
      const col = i % 5; const row = Math.floor(i / 5);
      const x = 8 + col * 38 + (col >= 3 ? 4 : 0); const y = 18 + row * 40;
      const own = have.has(it.id);
      p.rect(x - 1, y - 1, 28, 28, own ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.05)');
      drawItem(p, it, x + 1, y + 1, { locked: !own });
      p.rect(x - 1, y + 27, 28, 1, RARITY[it.rarity].color);
      p.center(x + 13, y + 32, own ? (it.short ?? it.name.replace(/ Latte Art| Pin|Postcard from /g, '')) : '???', 5, own ? 'rgb(90, 60, 40)' : 'rgb(170, 150, 130)', 34);
      if (own && have.get(it.id) > 1) p.right(x + 27, y + 2, `×${have.get(it.id)}`, 5, 'rgb(150, 110, 80)');
    });
    const pages = Math.ceil(list.length / per);
    p.center(100, 96, `page ${page + 1} of ${pages}`, 5, 'rgb(170, 140, 110)');
  }, `book_${family}_${page + 1}.png`);
}

const COUNT = Object.values(ITEMS).filter((i) => !i.keep && !i.guest).length;
module.exports = { COUNT, SWEETS, KEEP, loadGuests, addGuest, guestImg, RARITY, ORDER, FAMILY, ITEMS, SETS, CRATES, roll, give, take, owned, completedSets, warmArts, artsOf, openCrate, grantCrate, cratesOf, useCrate, maybeDrop, drawItem, itemCard, bookPage, paper };
