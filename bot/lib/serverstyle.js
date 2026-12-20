// The cozy look for Airi's own server, in the "aesthetic server" style:
//   INFO ⌦ .｡.: WELCOME
//   ◜ヾwelcome_⁝🤎
//   ✘⌕ : rules
//   °ฅ・🤎about-airi
//   ◟ヾstatus_⁝🤎
// Used by the owner line "airi style server" (and "airi style server plain" to go back),
// and by the showroom/community builders so they recognise renamed channels and never make doubles.

// Per category: its builder name, its label and title, its emoji, then its channels in order: [key, name]
const STYLE = [
  { from: '📌 Start here', label: 'INFO', title: 'WELCOME', emoji: '🤎', channels: [
    ['welcome', 'welcome'], ['rules', 'rules'], ['info', 'about-airi'], ['roles', 'roles'], ['news', 'news'], ['status', 'status'],
  ] },
  { from: '☕ The café', label: 'CAFÉ', title: 'THE COUNTER', emoji: '☕', channels: [
    ['cafe', 'café'], ['cafenews', 'café-news'], ['baristanews', 'barista-board'], ['favorites', 'favourites'],
    ['chat', 'chit-chat'], ['games', 'games'], ['table', 'café table'], ['study', 'study corner'],
  ] },
  { from: '🌷 Community', label: 'OOC', title: 'LOUNGE', emoji: '🌰', channels: [
    ['intros', 'intros'], ['showcase', 'showcase'], ['pets', 'pet-corner'], ['intl', 'international'], ['birthdays', 'birthdays'],
    ['events', 'events'], ['giveaways', 'giveaways'], ['partners', 'partnerships'], ['suggestions', 'suggestions'], ['lounge', 'lounge'],
  ] },
  { from: '🛠️ Help & feedback', label: 'INFO', title: 'HELP DESK', emoji: '🧸', channels: [
    ['faq', 'faq'], ['support', 'support'], ['tickets', 'tickets'], ['help', 'quick-help'], ['bugs', 'bug-reports'], ['feedback', 'feedback'],
  ] },
  { from: '🏪 Café owners', label: 'OWNERS', title: 'THE NOOK', emoji: '🪵', channels: [
    ['ownerchat', 'owners-lounge'], ['ownerhelp', 'setup-help'], ['ownernews', 'owner-news'],
  ] },
  { from: '🔒 Team', label: 'STAFF', title: 'BACK ROOM', emoji: '💼', channels: [
    ['teamnews', 'staff-news'], ['teamchat', 'team-chat'], ['modlog', 'mod-log'], ['ticketlog', 'ticket-log'], ['errors', 'airi-errors'],
  ] },
];

const SP = ' '; // a thin space: Discord keeps it in text channel names where a normal space would become "-"
const DECOR = {
  first: (n, e) => `◜ヾ${n}_⁝${e}`,
  last: (n, e) => `◟ヾ${n}_⁝${e}`,
  middle: [
    (n) => `✘⌕${SP}:${SP}${n}`,
    (n, e) => `°ฅ・${e}${n}`,
    (n) => `˚₊‧➳❥-${n}`,
    (n, e) => `⁚₊✦${n}॥${e}・`,
    (n) => `꒰-❒-${n}-꒱`,
  ],
};
const decorate = (j, count, n, e) => (count === 1 || j === count - 1 ? DECOR.last(n, e) : j === 0 ? DECOR.first(n, e) : DECOR.middle[(j - 1) % DECOR.middle.length](n, e));
const catTitle = (i) => `${STYLE[i].label} ⌦ .｡.: ${STYLE[i].title}`;
const slug = (s) => s.toLowerCase().replace(/\s+/g, '-');
// Compare names ignoring case, the invisible emoji mark (U+FE0F), and spaces/dashes of any kind (Discord may change those)
const norm = (s) => String(s ?? '').replace(/️/g, '').toLowerCase().replace(/[\s -​　-]+/g, '');
const ALL = (n, e) => [DECOR.first(n, e), DECOR.last(n, e), ...DECOR.middle.map((f) => f(n, e))].map(norm);

// Which layout channel is this styled name? (whatever decoration it has)
function styledKey(name) {
  const x = norm(name);
  for (const cat of STYLE) for (const [key, n] of cat.channels) if (ALL(n, cat.emoji).includes(x)) return key;
  return null;
}
const existing = (guild, key) => guild.channels.cache.find((c) => !c.isThread?.() && styledKey(c.name) === key) ?? null;
const isCat = (c) => c.type === 4 || c.type === 'GuildCategory';
const existingCat = (guild, from) => {
  const i = STYLE.findIndex((c) => c.from === from);
  return i < 0 ? null : guild.channels.cache.find((c) => isCat(c) && norm(c.name) === norm(catTitle(i))) ?? null;
};
const isStyled = (name) => Boolean(styledKey(name)) || STYLE.some((c, i) => norm(catTitle(i)) === norm(name));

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
    const category = guild.channels.cache.find((c) => isCat(c) && (c.name === cat.from || norm(c.name) === norm(catTitle(i))));
    if (category) {
      const want = plain ? cat.from : catTitle(i);
      if (category.name !== want) { await category.setName(want, 'Airi server style'); renamed++; }
      catMoves.push({ channel: category.id, position: i });
    }
    const found = cat.channels.map(([key, name]) => ({ key, name, ch: existing(guild, key) ?? findOld(key) })).filter((x) => x.ch);
    missing += cat.channels.length - found.length;
    const moves = [];
    for (const [j, x] of found.entries()) {
      const want = plain ? original.get(x.key) : decorate(j, found.length, x.name, cat.emoji);
      if (norm(x.ch.name) !== norm(want)) {
        // if Discord refuses a character, try again with plain dashes instead of the thin spaces
        await x.ch.setName(want, 'Airi server style').catch(() => x.ch.setName(want.replaceAll(SP, '-'), 'Airi server style'));
        renamed++;
      }
      moves.push({ channel: x.ch.id, position: j });
      if (renamed && renamed % 8 === 0) await say(`🎀 Renaming… ${renamed} done`);
    }
    if (moves.length) await guild.channels.setPositions(moves).catch((e) => console.error('[style] order', e.message));
  }
  if (catMoves.length) await guild.channels.setPositions(catMoves).catch((e) => console.error('[style] categories', e.message));
  await say('🎀 Channels done, now the roles…');
  const roles = await applyRoles(guild, plain);
  return { renamed, missing, roles };
}


// ---------- roles ----------
// Plain role name -> the cozy one. Each group has its own decoration, like the channels.
const R = {
  staff: (n, e) => `✘⌕ : ${n} ⁝${e}`,
  cafe: (n, e) => `°ฅ・${e} ${n}`,
  special: (n, e) => `˚₊‧➳❥ ${n} ${e}`,
  level: (n, e) => `⁚₊✦ ${n} ॥${e}`,
  ping: (n, e) => `꒰ ${e} ꒱ ${n}`,
  pronoun: (n) => `ʚ ${n} ɞ`,
  region: (n, e) => `⌦ .｡.: ${n} ${e}`,
};
const ROLE_STYLE = new Map([
  ['Airi Team', R.staff('airi team', '💼')], ['Moderator', R.staff('moderator', '🛡️')], ['Support', R.staff('support', '🧸')], ['Helper', R.staff('helper', '🌱')],
  ['Barista', R.cafe('barista', '☕')], ['Café Owner', R.cafe('café owner', '🏪')], ['Guest', R.cafe('guest', '🫖')],
  ['Partner', R.special('partner', '🤝')], ['Contributor', R.special('contributor', '🪵')], ['Translator', R.special('translator', '🌍')],
  ['Bug Hunter', R.special('bug hunter', '🐞')], ['Event Winner', R.special('event winner', '🏆')], ['Supporter', R.special('supporter', '🤎')],
  ['Café royalty', R.level('café royalty', '👑')], ['Café legend', R.level('café legend', '🌟')], ['Coffee connoisseur', R.level('coffee connoisseur', '☕')],
  ['Local favourite', R.level('local favourite', '💖')], ['Café friend', R.level('café friend', '🌷')], ['Regular', R.level('regular', '🌰')],
  ['News ping', R.ping('news', '📢')], ['Status ping', R.ping('status', '🟢')], ['Event ping', R.ping('events', '🎉')], ['Giveaway ping', R.ping('giveaways', '🎁')],
  ['Poll ping', R.ping('polls', '📊')], ['Testing Airi', R.ping('tester', '🧪')],
  ['she/her', R.pronoun('she/her')], ['he/him', R.pronoun('he/him')], ['they/them', R.pronoun('they/them')], ['any pronouns', R.pronoun('any pronouns')], ['ask my pronouns', R.pronoun('ask my pronouns')],
  ['Europe', R.region('europe', '🌍')], ['North America', R.region('north america', '🌎')], ['South America', R.region('south america', '🌎')],
  ['Asia', R.region('asia', '🌏')], ['Oceania', R.region('oceania', '🌏')], ['Africa', R.region('africa', '🌍')],
]);
const PLAIN_OF = new Map([...ROLE_STYLE].map(([plain, cozy]) => [norm(cozy), plain]));
// The plain name of a role, whether it's styled or not
const plainOf = (name) => PLAIN_OF.get(norm(name)) ?? name;
// Finds a role by its plain name, styled or not
const findRole = (guild, plain) => guild.roles.cache.find((r) => r.name === plain || (ROLE_STYLE.has(plain) && norm(r.name) === norm(ROLE_STYLE.get(plain)))) ?? null;

async function applyRoles(guild, plain) {
  await guild.roles.fetch();
  let renamed = 0;
  for (const [name, cozy] of ROLE_STYLE) {
    const r = findRole(guild, name);
    if (!r || r.managed || r.editable === false) continue;
    const want = plain ? name : cozy;
    if (r.name !== want) { await r.setName(want, 'Airi server style').catch((e) => console.error('[style] role', name, e.message)); renamed++; }
  }
  return renamed;
}

// Same channel name, ignoring case, spaces vs dashes and the invisible emoji mark
const same = (a, b) => norm(a) === norm(b);

module.exports = { findRole, plainOf, ROLE_STYLE, same, STYLE, apply, existing, existingCat, isStyled, styledKey, catTitle, decorate };
