// The /loyalty card: ten stamps on the chalkboard, an ink pad and a rubber stamp on the counter
const { boardCard, seasonal, clean } = require('./boardcard');

/** @param {object} o { name, stamps, max, free, filled } */
function loyaltyCard(o) {
  return boardCard(seasonal('cards', 'loyalty.png'), (b) => {
    const { LEFT: L, C } = b;
    b.text(L, 31, `${clean(o.name)}'s loyalty card`, 9, C.warm, 150);
    b.text(L, 46, `${o.stamps} of ${o.max} stamps`, 13, C.chalk, 150);
    for (let i = 0; i < o.max; i += 1) {
      const x = L + 10 + (i % 5) * 29;
      const y = 66 + Math.floor(i / 5) * 19;
      if (i < o.stamps) {
        b.circle(x, y, 7, 'rgb(196, 86, 80)');
        b.icon(x - 4, y - 3, 'cup', 'rgb(246, 236, 214)');
      } else {
        b.circle(x, y, 7, null, 'rgb(110, 120, 112)');
      }
    }
    const left = o.max - o.stamps;
    b.text(L, 104, o.free ? `${o.free} free drink${o.free === 1 ? '' : 's'} waiting!` : `${left} more for a free drink`, 9, o.free ? C.gold : C.dim, 150);
  }, 'loyalty.png');
}

module.exports = { loyaltyCard };
