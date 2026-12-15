// The cozy look for Airi's own server: category and channel names in a "café tree" style.
//   ☕ ˚₊‧ 01 ┊ the door ‧₊˚
//   ╭・🌷・welcome
//   ┊・📜・rules
//   ╰・🟢・status
// Used by the owner line "airi style server" (and "airi style server plain" to go back),
// and by the showroom/community builders so they recognise renamed channels and never make doubles.

// Per category: its builder name, its cozy title, then its channels in order: [key, emoji, name]
const STYLE = [
  { from: '📌 Start here', title: 'the door', channels: [
    ['welcome', '🌷', 'welcome'], ['rules', '📜', 'rules'], ['info', '📖', 'about-airi'], ['roles', '🎀', 'roles'],
    ['news', '📢', 'news'], ['status', '🟢', 'status'],
  ] },
  { from: '☕ The café', title: 'the counter', channels: [
    ['cafe', '☕', 'café'], ['cafenews', '🔔', 'café-news'], ['baristanews', '📋', 'barista-board'], ['favorites', '⭐', 'favourites-wall'],
    ['chat', '💬', 'chit-chat'], ['games', '🎲', 'games'], ['table', '🪑', 'café table'], ['study', '📚', 'study corner'],
  ] },
  { from: '🌷 Community', title: 'the lounge', channels: [
    ['intros', '👋', 'introductions'], ['showcase', '🖼️', 'showcase'], ['pets', '🐾', 'pet-corner'], ['intl', '🌍', 'international'],
    ['birthdays', '🎂', 'birthdays'], ['events', '🎉', 'events'], ['giveaways', '🎁', 'giveaways'], ['partners', '🤝', 'partners'],
    ['suggestions', '💡', 'suggestions'], ['lounge', '🛋️', 'lounge'],
  ] },
  { from: '🛠️ Help & feedback', title: 'help desk', channels: [
    ['faq', '❓', 'faq'], ['support', '🆘', 'support'], ['tickets', '🎫', 'tickets'], ['help', '🙋', 'quick-help'],
    ['bugs', '🐞', 'bug-reports'], ['feedback', '💌', 'feedback'],
  ] },
  { from: '🏪 Café owners', title: 'owners\' nook', channels: [
    ['ownerchat', '🏪', 'owners-lounge'], ['ownerhelp', '🧭', 'setup-help'], ['ownernews', '📣', 'owner-news'],
  ] },
  { from: '🔒 Team', title: 'back room', channels: [
    ['teamnews', '📌', 'staff-news'], ['teamchat', '💬', 'team-chat'], ['modlog', '🛡️', 'mod-log'], ['ticketlog', '🎫', 'ticket-log'],
    ['errors', '⚠️', 'airi-errors'],
  ] },
];

const catTitle = (i, title) => `☕ ˚₊‧ ${String(i + 1).padStart(2, '0')} ┊ ${title} ‧₊˚`;
const VOICE = new Set(['table', 'study', 'lounge']);
// the part of a cozy name that never changes (the ╭ ┊ ╰ in front depends on the order)
const core = (key, emoji, name) => (VOICE.has(key) ? `・${emoji} ${name}` : `・${emoji}・${name}`);
const slug = (s) => s.toLowerCase().replace(/\s+/g, '-');
// Discord may drop the invisible emoji variation mark (U+FE0F) and lowercases text channels
const norm = (s) => String(s ?? '').replace(/\uFE0F/g, '').toLowerCase();

// Has this channel been styled for this key? (whatever tree mark it has)
function styledKey(name) {
  for (const cat of STYLE) for (const [key, emoji, n] of cat.channels) { const c = norm(core(key, emoji, n)); if (norm(name).endsWith(c) || norm(name).endsWith(slug(c))) return key; }
  return null;
}
const existing = (guild, key) => guild.channels.cache.find((c) => !c.isThread?.() && styledKey(c.name) === key) ?? null;
const isCat = (c) => c.type === 4 || c.type === 'GuildCategory';
const existingCat = (guild, from) => {
  const i = STYLE.findIndex((c) => c.from === from);
  return i < 0 ? null : guild.channels.cache.find((c) => isCat(c) && c.name === catTitle(i, STYLE[i].title)) ?? null;
};
const isStyled = (name) => Boolean(styledKey(name)) || STYLE.some((c, i) => catTitle(i, c.title) === name);

// Renames (and orders) everything. plain = back to the builders' original names.
async function apply(guild, { plain = false, say = async () => {} } = {}) {
  const { LAYOUT: A } = require('../commands/dev/showroom');
  const { LAYOUT: B } = require('../commands/dev/community');
  const original = new Map(); // key -> builder name
  for (const cat of [...A, ...B]) for (const c of cat.channels) original.set(c.key, c.name);
  const findOld = (key) => {
    const n = original.get(key); if (!n) return null;
    return guild.channels.cache.find((c) => !c.isThread?.() && same(c.name, n)) ?? null;
  };
  await guild.channels.fetch();
  let renamed = 0; let missing = 0;
  const catMoves = [];
  for (const [i, cat] of STYLE.entries()) {
    const category = guild.channels.cache.find((c) => isCat(c) && (c.name === cat.from || c.name === catTitle(i, cat.title)));
    if (category) {
      const want = plain ? cat.from : catTitle(i, cat.title);
      if (category.name !== want) { await category.setName(want, 'Airi server style'); renamed++; }
      catMoves.push({ channel: category.id, position: i });
    }
    const found = cat.channels.map(([key, emoji, name]) => ({ key, emoji, name, ch: existing(guild, key) ?? findOld(key) })).filter((x) => x.ch);
    missing += cat.channels.length - found.length;
    const moves = [];
    for (const [j, x] of found.entries()) {
      const mark = found.length === 1 ? '╰' : j === 0 ? '╭' : j === found.length - 1 ? '╰' : '┊';
      const want = plain ? original.get(x.key) : `${mark}${core(x.key, x.emoji, x.name)}`;
      const now = x.ch.name;
      const same = norm(now) === norm(want) || norm(now) === norm(slug(want));
      if (!same) { await x.ch.setName(want, 'Airi server style'); renamed++; }
      moves.push({ channel: x.ch.id, position: j });
      if (renamed && renamed % 8 === 0) await say(`🎀 Renaming… ${renamed} done`);
    }
    if (moves.length) await guild.channels.setPositions(moves).catch((e) => console.error('[style] order', e.message));
  }
  if (catMoves.length) await guild.channels.setPositions(catMoves).catch((e) => console.error('[style] categories', e.message));
  return { renamed, missing };
}

// Same channel name, ignoring case, spaces vs dashes and the invisible emoji mark
const same = (a, b) => norm(a) === norm(b) || norm(a) === norm(slug(b));

module.exports = { same, STYLE, apply, existing, existingCat, isStyled, styledKey, catTitle };
