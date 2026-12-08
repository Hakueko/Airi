// The /cafe card: the brass till on the counter, the café's level and till on the chalkboard
const { boardCard, seasonal, clean } = require('./boardcard');

/** @param {object} o { name, tagline, level, xp, need, served, till, next } */
function cafeCard(o) {
  return boardCard(seasonal('cards', 'cafe.png'), (b) => {
    const { LEFT: L, C } = b;
    b.text(L, 31, clean(o.tagline || 'a cozy little café', 34), 9, C.warm, 150);
    b.text(L, 47, clean(o.name || 'The café', 22), 19, C.chalk, 150);
    b.text(L, 63, `Level ${o.level} · ${o.served} ${o.served === 1 ? 'cup' : 'cups'} served`, 9, C.chalk, 150);
    b.icon(L, 72, 'star', 'rgb(240, 196, 90)');
    b.bar(L + 12, 72, 82, 8, o.xp / o.need, C.gold);
    b.text(L + 99, 76, `${o.xp}/${o.need} XP`, 8, C.warm, 52);
    b.icon(L, 85, 'coin', 'rgb(240, 196, 90)');
    b.text(L + 12, 90, `${o.till} credits in the till`, 8, C.chalk, 140);
    if (o.next) b.text(L, 104, `next · ${o.next}`, 8, C.dim, 150);
  }, 'cafe.png');
}

module.exports = { cafeCard };
