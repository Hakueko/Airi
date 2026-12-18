// The /profile card: your avatar in a photo frame on the counter, your pet on its cushion, your stats on the board.
// And the /leaderboard card: a trophy on the counter and the top 8 on the board.
const { boardCard, seasonal, clean } = require('./boardcard');

// Splits a bio into lines that fit the board
function wrap(text, max) {
  const out = []; let line = '';
  for (const w of text.split(/\s+/)) {
    if ((line + ' ' + w).trim().length > max) { if (line) out.push(line); line = w; } else line = `${line} ${w}`.trim();
  }
  if (line) out.push(line);
  return out;
}

/** @param {object} o { name, avatar (url), level, rank, into, need, credits, orders, badges, position, bio, pet: {file, name}, buddy } */
function profileCard(o) {
  return boardCard(seasonal('cards', 'profile.png'), async (b) => {
    const { LEFT: L, C } = b;
    await b.avatar(o.avatar, 62, 48, 64);
    if (o.pet) await b.imageOn(`pets/mini/${o.pet.file}.png`, 172, 113);
    b.text(L, 31, clean(o.name, 22), 15, C.chalk, 150);
    b.text(L, 44, `${o.rank} · level ${o.level}`, 9, C.warm, 150);
    b.bar(L, 50, 96, 7, o.into / o.need, C.gold);
    b.text(L + 100, 54, `${o.into}/${o.need} XP`, 7, C.dim, 52);
    b.icon(L, 62, 'coin', 'rgb(240, 196, 90)'); b.text(L + 10, 66, `${o.credits} credits`, 8, C.chalk, 64);
    b.icon(L + 80, 62, 'cup', 'rgb(236, 232, 220)'); b.text(L + 90, 66, `${o.orders} orders`, 8, C.chalk, 60);
    b.icon(L, 73, 'star', 'rgb(240, 196, 90)'); b.text(L + 10, 77, `${o.badges} badges`, 8, C.chalk, 64);
    b.icon(L + 80, 73, 'flame', 'rgb(240, 150, 90)'); b.text(L + 90, 77, o.position ? `#${o.position} here` : 'the Airi world', 8, C.chalk, 60);
    const bio = wrap(clean(o.bio || 'No bio yet · /profile bio', 90), 38).slice(0, 2);
    bio.forEach((l, i) => b.text(L, 90 + i * 8, l, 7, o.bio ? C.chalk : C.dim, 152));
    const foot = [o.pet && `${clean(o.pet.name, 14)} the ${o.pet.species}`, o.buddy && `${o.married ? 'married to' : 'buddy:'} ${clean(o.buddy, 12)}`].filter(Boolean).join(' · ');
    if (foot) { b.icon(L, 104, 'heart', 'rgb(240, 130, 150)'); b.text(L + 10, 108, foot, 7, C.warm, 142); }
  }, 'profile.png');
}

/** @param {object} o { title, rows: [{ name, value }], unit } */
function leaderboardCard(o) {
  return boardCard(seasonal('cards', 'leaderboard.png'), (b) => {
    const { LEFT: L, C } = b;
    // places on the podium
    b.center(80, 109, '2', 8, 'rgb(90, 90, 100)', 10); b.center(108, 97, '1', 8, 'rgb(120, 80, 20)', 10); b.center(136, 115, '3', 8, 'rgb(110, 60, 30)', 10);
    b.text(L, 31, o.title, 12, C.warm, 150);
    o.rows.slice(0, 8).forEach((r, i) => {
      const y = 44 + i * 9;
      b.text(L, y, `${i + 1}.`, 8, i < 3 ? C.gold : C.dim, 12);
      b.text(L + 12, y, clean(r.name, 16), 8, C.chalk, 96);
      b.right(L + 156, y, String(r.value), 8, i < 3 ? C.gold : C.chalk);
    });
    if (!o.rows.length) b.text(L, 60, 'Nobody here yet!', 9, C.dim, 150);
  }, 'leaderboard.png');
}

module.exports = { profileCard, leaderboardCard, wrap };
