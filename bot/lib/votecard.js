// Two-choice votes as a café picture: the question on the chalkboard, two mugs on the counter that fill with coffee
// as votes come in (the fuller mug is winning). Used by /wyr and /nhie.
const { boardCard, seasonal, clean } = require('./boardcard');
const { wrap } = require('./profilecard');

const INK = 'rgb(60, 36, 32)';
// A mug at x (left edge), standing on the counter (y 118), filled to `p` (0..1)
function mug(b, x, p, color, letter, pct) {
  const top = 62; const bottom = 116; const w = 40;
  b.rect(x - 1, top - 1, w + 2, bottom - top + 2, INK);              // outline
  b.rect(x, top, w, bottom - top, 'rgb(244, 236, 220)');             // porcelain
  const h = Math.round((bottom - top - 4) * p);
  if (h > 0) {
    b.rect(x + 2, bottom - 2 - h, w - 4, h, 'rgb(120, 72, 44)');      // coffee
    b.rect(x + 2, bottom - 2 - h, w - 4, Math.min(3, h), 'rgb(214, 170, 120)'); // crema
  }
  b.rect(x + 3, top + 3, 3, bottom - top - 10, 'rgba(255, 255, 255, 0.5)');    // shine
  b.rect(x + w + 1, top + 12, 3, 26, INK); b.rect(x + w + 3, top + 10, 8, 3, INK); b.rect(x + w + 3, top + 35, 8, 3, INK); b.rect(x + w + 9, top + 12, 3, 26, INK); // handle
  b.rect(x + w + 4, top + 13, 5, 22, 'rgb(244, 236, 220)');
  b.rect(x, top - 1, w, 4, color);                                    // coloured rim
  b.center(x + w / 2, top + 14, letter, letter.length > 1 ? 8 : 14, color, 36);
}

/** @param {object} o { title, a, b, counts: [n, n], labels: ['A', 'B'] } */
function voteCard(o) {
  const [na, nb] = o.counts; const total = na + nb;
  const pa = total ? na / total : 0; const pb = total ? nb / total : 0;
  return boardCard(seasonal('cards', 'vote.png'), (b) => {
    const { LEFT: L, C } = b;
    mug(b, 34, pa, 'rgb(214, 96, 100)', o.labels[0]);
    mug(b, 112, pb, 'rgb(110, 150, 220)', o.labels[1]);
    b.center(54, 52, total ? `${Math.round(pa * 100)}%` : '', 9, C.chalk, 40);
    b.center(132, 52, total ? `${Math.round(pb * 100)}%` : '', 9, C.chalk, 40);
    b.text(L, 29, o.title, 9, C.warm, 154);
    let y = 43;
    const block = (label, text, color) => {
      const lines = wrap(clean(text, 90), 26).slice(0, 3);
      b.text(L, y, label, 10, color, 14);
      lines.forEach((l, i) => b.text(L + 14, y + i * 9, l, 8.5, C.chalk, 140));
      y += lines.length * 9 + 6;
    };
    if (o.b) {
      block(o.labels[0], o.a, 'rgb(214, 96, 100)');
      b.text(L + 14, y - 2, 'or', 7, C.dim, 20); y += 7;
      block(o.labels[1], o.b, 'rgb(110, 150, 220)');
    } else {
      wrap(clean(o.a, 120), 24).slice(0, 5).forEach((l, i) => b.text(L, 46 + i * 11, l, 10, C.chalk, 154));
    }
    b.text(L, 110, total ? `${total} vote${total === 1 ? '' : 's'}` : 'be the first to vote!', 7, C.dim, 154);
  }, 'vote.png');
}

module.exports = { voteCard, mug };
