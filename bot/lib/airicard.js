// v1.3 (#102, #104): Airi's picture. She stands by the counter in today's outfit (or the one a close friend picked
// for her), with your bond level in little hearts. Pixel art from tools/banners/airi.py.
const path = require('node:path');
const { render } = require('./pixgrid');
const { paper } = require('./collect');

const DIR = path.join(__dirname, '..', 'assets', 'airi');
const cache = new Map();
async function sprite(outfit) {
  if (!cache.has(outfit)) {
    const cv = require('@napi-rs/canvas');
    cache.set(outfit, await cv.loadImage(path.join(DIR, `${outfit}.png`)).catch(() => null));
  }
  return cache.get(outfit);
}

// The bond card: 120×72 cells
async function bondCard({ name, level, points, next, outfit, outfitName }) {
  const im = await sprite(outfit);
  return render(120, 72, async (p) => {
    paper(p);
    // window and counter behind her
    p.rect(6, 8, 40, 30, 'rgb(170, 200, 226)'); p.rect(6, 8, 40, 1, 'rgb(120, 90, 70)'); p.rect(25, 8, 1, 30, 'rgb(120, 90, 70)'); p.rect(6, 22, 40, 1, 'rgb(120, 90, 70)');
    p.rect(0, 56, 52, 16, 'rgb(150, 100, 66)'); p.rect(0, 56, 52, 2, 'rgb(186, 134, 92)');
    if (im) await p.image(im, 26 - Math.floor(im.width / 2), 58 - im.height + 6);
    p.rect(0, 64, 52, 8, 'rgb(130, 86, 56)');
    // the words
    p.text(58, 10, `You and Airi`, 10, 'rgb(90, 60, 40)', 58);
    p.text(58, 21, name, 7, 'rgb(150, 110, 80)', 58);
    for (let i = 0; i < 10; i += 1) { // ten hearts, filled to your level
      const x = 58 + (i % 5) * 11; const y = 30 + Math.floor(i / 5) * 10;
      const c = i < level ? 'rgb(226, 110, 130)' : 'rgb(214, 196, 176)';
      p.rect(x + 1, y, 3, 2, c); p.rect(x + 5, y, 3, 2, c); p.rect(x, y + 1, 9, 3, c); p.rect(x + 1, y + 4, 7, 1, c); p.rect(x + 2, y + 5, 5, 1, c); p.rect(x + 3, y + 6, 3, 1, c); p.px(x + 4, y + 7, c);
    }
    p.text(58, 54, `level ${level} · ${points} points`, 6, 'rgb(130, 96, 70)', 58);
    p.text(58, 62, next ? `${next - points} to the next heart` : 'best friends!', 6, 'rgb(130, 96, 70)', 58);
    p.stroke = 'rgba(30, 22, 16, 0.5)'; p.text(4, 68, outfitName, 5, 'rgb(250, 236, 214)', 46);
  }, 'airi_bond.png');
}

// Just Airi, for outfit picks and the vote (all 8 in a row)
async function wardrobe(outfits, names, counts = {}) {
  const sp = await Promise.all(outfits.map(sprite));
  return render(outfits.length * 46 + 8, 84, async (p) => {
    paper(p);
    for (let i = 0; i < outfits.length; i += 1) {
      const x = 4 + i * 46 + 3;
      p.rect(x + 2, 6, 36, 62, 'rgba(255, 255, 255, 0.35)');
      if (sp[i]) await p.image(sp[i], x + 20 - Math.floor(sp[i].width / 2), 66 - sp[i].height);
      p.center(x + 20, 73, names[outfits[i]], 5, 'rgb(90, 60, 40)', 38);
      if (counts[outfits[i]] != null) p.center(x + 20, 80, `${counts[outfits[i]]} vote${counts[outfits[i]] === 1 ? '' : 's'}`, 5, 'rgb(150, 110, 80)', 38);
    }
  }, 'airi_outfits.png');
}

module.exports = { sprite, bondCard, wardrobe };
