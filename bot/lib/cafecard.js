// The /cafe card (tall): the brass till by the window, and everything about the café on the chalkboard
const { boardCard, seasonal, clean } = require('./boardcard');

/** @param {object} o { name, tagline, level, xp, need, served, till, best, barista, nextLevel, nextText } */
function cafeCard(o) {
  // v1.3 (#97): the view from the window follows the café's place on the Café Road (the kiosk is the town itself)
  const fs = require('node:fs');
  const placed = o.place && o.place !== 'kiosk' ? seasonal('cards/places', `${o.place}.png`) : null;
  return boardCard(placed && fs.existsSync(placed) ? placed : seasonal('cards', 'cafe.png'), async (b) => {
    const { LEFT: L, C } = b;
    await require('./decor').drawDecor(b, o.decor ?? [], 'tall');
    const R = L + 80; // second column
    b.text(L, 32, clean(o.tagline || 'a cozy little café', 34), 9, C.warm, 150);
    b.text(L, 50, clean(o.name || 'The café', 22), 19, C.chalk, 150);
    b.text(L, 68, `Level ${o.level} · ${o.served} ${o.served === 1 ? 'cup' : 'cups'} served`, 9, C.chalk, 150);
    b.icon(L, 77, 'star', 'rgb(240, 196, 90)');
    b.bar(L + 12, 77, 82, 8, o.xp / o.need, C.gold);
    b.text(L + 99, 81, `${o.xp}/${o.need} XP`, 8, C.warm, 52);
    b.icon(L, 90, 'coin', 'rgb(240, 196, 90)');
    b.text(L + 12, 94, `${o.till} credits in the till`, 8, C.chalk, 140);
    b.dots(L, 107, 150);
    b.text(L, 119, 'best seller', 8, C.warm, 75);
    b.text(L, 132, o.best ? clean(o.best, 22) : 'first cup soon…', 10, o.best ? C.chalk : C.dim, 74);
    b.text(R, 119, 'barista of the week', 8, C.warm, 75);
    b.text(R, 132, o.barista ? clean(o.barista) : 'not yet!', 10, o.barista ? C.chalk : C.dim, 74);
    if (o.week) {
      b.text(L, 150, o.week.done ? 'weekly goal · reached! 🎉' : 'weekly goal', 8, C.warm, 150);
      b.icon(L, 158, 'cup', 'rgb(240, 196, 90)');
      b.bar(L + 12, 158, 82, 8, o.week.n / o.week.goal, o.week.done ? C.green : C.gold);
      b.text(L + 99, 162, `${Math.min(o.week.n, o.week.goal)}/${o.week.goal} cups`, 8, C.warm, 52);
    } else if (o.nextLevel) {
      b.text(L, 150, `next unlock · level ${o.nextLevel}`, 8, C.warm, 150);
      b.text(L, 162, o.nextText, 9, C.chalk, 150);
    }
  }, 'cafe.png');
}

module.exports = { cafeCard };
