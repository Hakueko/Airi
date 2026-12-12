// The /start card: the café's settings on the chalkboard and an OPEN / CLOSED sign in the window
const { boardCard, seasonal, clean } = require('./boardcard');

const SIGN = {
  open: { text: 'OPEN', color: 'rgb(70, 140, 80)' },
  closed: { text: 'CLOSED', color: 'rgb(180, 70, 60)' },
  ready: { text: 'SOON', color: 'rgb(150, 100, 60)' },
};

/** @param {object} o { status: open|closed|ready, name, tagline, channel, role, gift, guests, mischief } */
function startCard(o) {
  return boardCard(seasonal('cards', 'start.png'), (b) => {
    const { LEFT: L, C } = b;
    const R = L + 80;
    const val = (x, y, v, empty) => b.text(x, y, v ? clean(v, 22) : empty, 10, v ? C.chalk : C.dim, 74);
    const sign = SIGN[o.status] ?? SIGN.ready;
    b.center(95, 110, sign.text, 17, sign.color, 60);
    b.text(L, 32, 'café settings · staff only', 9, C.warm, 150);
    b.text(L, 50, o.name ? clean(o.name, 22) : 'your café', 19, o.name ? C.chalk : C.dim, 150);
    b.text(L, 66, o.tagline ? clean(o.tagline, 40) : 'no tagline yet', 9, C.dim, 150);
    b.dots(L, 78, 150);
    b.text(L, 90, 'café channel', 8, C.warm, 75);
    val(L, 102, o.channel && `#${o.channel}`, 'not set');
    b.text(R, 90, 'barista role', 8, C.warm, 75);
    val(R, 102, o.role && `@${o.role}`, 'none');
    b.text(L, 120, 'welcome gift', 8, C.warm, 75);
    val(L, 132, `${o.gift} credits`);
    b.text(R, 120, 'guests welcomed', 8, C.warm, 75);
    val(R, 132, String(o.guests));
    b.text(L, 150, 'news channel', 8, C.warm, 75);
    val(L, 162, o.log && `#${o.log}`, 'café channel');
    b.text(R, 150, 'pet mischief', 8, C.warm, 75);
    val(R, 162, o.mischief ? 'on' : 'off');
  }, 'start.png');
}

module.exports = { startCard };
