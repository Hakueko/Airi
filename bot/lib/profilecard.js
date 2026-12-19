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
    if (o.frame?.color) { b.rect(57, 43, 74, 74, o.frame.color); b.rect(59, 45, 70, 70, 'rgba(0, 0, 0, 0.25)'); } // v1.3: profile frame
    await b.avatar(o.avatar, 62, 48, 64);
    if (o.pet) await b.imageOn(`pets/mini/${o.pet.file}.png`, 172, 113);
    b.text(L, 31, clean(o.name, 22), 15, C.chalk, 150);
    b.text(L, 44, o.title ? `${o.title} · level ${o.level}` : `${o.rank} · level ${o.level}`, 9, C.warm, 150);
    b.bar(L, 50, 96, 7, o.into / o.need, C.gold);
    b.text(L + 100, 54, `${o.into}/${o.need} XP`, 7, C.dim, 52);
    b.icon(L, 62, 'coin', 'rgb(240, 196, 90)'); b.text(L + 10, 66, `${o.credits} credits`, 8, C.chalk, 64);
    b.icon(L + 80, 62, 'cup', 'rgb(236, 232, 220)'); b.text(L + 90, 66, `${o.orders} orders`, 8, C.chalk, 60);
    b.icon(L, 73, 'star', 'rgb(240, 196, 90)'); b.text(L + 10, 77, `${o.badges} achievements`, 8, C.chalk, 66);
    b.icon(L + 80, 73, 'flame', 'rgb(240, 150, 90)'); b.text(L + 90, 77, o.stamps ? `${o.stamps} stamps` : o.position ? `#${o.position} here` : 'the Airi world', 8, C.chalk, 60);
    // v1.3: licence and collection, and the three showcase pieces drawn on the board
    b.icon(L, 84, 'cup', 'rgb(214, 160, 110)'); b.text(L + 10, 88, o.licence ?? 'no licence yet', 8, o.licence ? C.warm : C.dim, 66);
    b.icon(L + 80, 84, 'dice', 'rgb(150, 190, 230)'); b.text(L + 90, 88, `${o.collected ?? 0}/${require('./collect').COUNT} found`, 8, C.chalk, 60);
    const bio = wrap(clean(o.bio || 'No bio yet · /profile bio', 90), 26).slice(0, 2);
    bio.forEach((l, i) => b.text(L, 98 + i * 8, l, 7, o.bio ? C.chalk : C.dim, 84));
    if (o.showcase?.length && b.grid) {
      const Cl = require('./collect');
      const P = { g: b.grid, rect: (x, y, w, h, c) => b.rect(x, y, w, h, c), px: (x, y, c) => b.rect(x, y, 1, 1, c),
        disc: (cx, cy, r, c) => b.circle(cx, cy, r, c), ring: (cx, cy, r, c) => b.circle(cx, cy, r, null, c) };
      o.showcase.slice(0, 3).forEach((id, i) => { if (Cl.ITEMS[id]) Cl.drawItem(P, Cl.ITEMS[id], L + 88 + i * 21, 90); });
    }
    const foot = [o.fav && `loves ${clean(o.fav, 18)}`, o.pet && `${clean(o.pet.name, 14)} the ${o.pet.species}`, o.buddy && `${o.married ? 'married to' : 'buddy:'} ${clean(o.buddy, 12)}`].filter(Boolean).join(' · ');
    if (foot) { b.icon(L, 112, 'heart', 'rgb(240, 130, 150)'); b.text(L + 10, 116, foot, 7, C.warm, 142); }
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
