// The /pet card: the pet on its cushion (bot/assets/pets/cards) with its stats on the chalkboard
const { boardCard, seasonal, clean } = require('./boardcard');

/** @param {object} o { type, wearing, name, owner, species, level, happiness (0-100), mood, xp, need, fav, tricks: [names] } */
function petCard(o) {
  return boardCard(seasonal('pets/cards', `${o.type}${o.wearing ? `-${o.wearing}` : ''}.png`), (b) => {
    const { LEFT: L, C } = b;
    b.text(L, 31, `${clean(o.owner)}'s pet`, 9, C.warm, 150);
    b.text(L, 47, clean(o.name, 20), 19, C.chalk, 150);
    b.text(L, 63, `${o.species} · Level ${o.level}`, 9, C.chalk, 150);
    b.icon(L, 72, 'heart', 'rgb(240, 130, 150)');
    b.bar(L + 12, 72, 82, 8, o.happiness / 100, C.pink);
    b.text(L + 99, 76, o.mood, 8, C.warm, 52);
    b.icon(L, 86, 'star', 'rgb(240, 196, 90)');
    b.bar(L + 12, 86, 82, 8, o.xp / o.need, C.gold);
    b.text(L + 99, 90, `${o.xp}/${o.need} XP`, 8, C.warm, 52);
    b.text(L, o.tricks?.length ? 101 : 104, `loves ${o.fav}`, 8, C.dim, 150);
    if (o.tricks?.length) b.text(L, 110, `knows ${o.tricks.join(' · ')}`, 7, C.warm, 150);
  }, 'pet.png');
}

module.exports = { petCard };
