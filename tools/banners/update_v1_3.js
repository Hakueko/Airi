// The v1.3 Update Log picture: the world map (#95) with sample cafés, a home café, the new pets and a chalk sign.
// Run from the repo with the bot dependencies installed: node tools/banners/update_v1_3.js
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgres://a@x/a';
const path = require('path'); const fs = require('fs');
const cv = require('../../bot/lib/namecard.js').getCanvas();
const H = require('../../bot/lib/home.js'); const C = require('../../bot/lib/collect.js');
const db = require('../../bot/db.js');
(async () => {
  db.query = async () => ({ rows: [{ showcase: ['cup_rose_teacup', 'pin_star_night', 'art_swan'] }], rowCount: 0 });
  const home = await H.picture({ user_id: 'x', visits: 0, hearts: 0, layout: { ...H.DEFAULT, wall: 'wall_honey', floor: 'floor_walnut', window: 'win_snow', art: 'art_cat', lamp: 'lamp_fairy', rug: 'rug_red', table: 'table_marble', chair: 'chair_cushion', sofa: 'sofa_velvet', plant: 'plant_monstera', corner: 'corner_espresso' } }, { name: 'Mochi' });
  // the world map with made-up sample cafés (never real server names)
  const M = require('../../bot/lib/worldmap.js');
  const names = ['Moonlight Café', 'Bean Nook', 'Mochi House', 'Rainy Day Café', 'Café Lumi', 'Pip\'s Corner', 'The Cozy Cup', 'Maple Mug', 'Sakura Steam', 'Foam & Friends', 'Little Kettle', 'Starlight Brew'];
  M.data = async () => ({ main: { guild_id: 'm', name: 'Airi Community' }, total: 198,
    hqs: [['Café Roma HQ', 'UTC+1'], ['Maple HQ', 'UTC-5'], ['Sakura HQ', 'UTC+9'], ['Lisboa HQ', 'UTC+0'], ['Sydney HQ', 'UTC+10']].map(([n, tz], i) => ({ guild_id: `h${i}`, name: n, timezone: tz, status: 'active' })),
    cafes: Array.from({ length: 70 }, (_, i) => ({ guild_id: `c${i * 7919}`, name: names[i % names.length], cups: i < 12 ? 50 - i : 0, trophies: i % 5 === 0 ? 1 : 0 })),
    stamps: new Set(), road: { level: 1, chapterEnd: 50, parts: [{ have: 1, need: 3 }] } });
  const map = await M.picture(null, { title: 'The Airi world · v1.3' });
  const c = cv.createCanvas(2000, 1260); const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  x.fillStyle = '#3a2619'; x.fillRect(0, 0, 2000, 1260);
  x.drawImage(await cv.loadImage(map.attachment), 0, 0, 1000, 560);
  x.drawImage(await cv.loadImage(home.attachment), 1000, 30, 1000, 500);
  // a counter with the new pets
  x.translate(0, 60);
  x.fillStyle = '#6b4630'; x.fillRect(0, 500, 2000, 700); x.fillStyle = '#835a3d'; x.fillRect(0, 500, 2000, 40);
  for (let k = 0; k < 2000; k += 70) { x.fillStyle = '#5c3b28'; x.fillRect(k, 540, 4, 660); }
  const pets = ['fox', 'panda', 'penguin', 'koala', 'frog', 'owl', 'capybara', 'otter', 'axolotl', 'lamb', 'raccoon'];
  for (const [i, p] of pets.entries()) {
    const im = await cv.loadImage(path.join(__dirname, '../../bot/assets/pets/emoji', `${p}.png`));
    x.drawImage(im, 40 + i * 178, 560, 160, 160);
  }
  x.fillStyle = 'rgb(40,50,45)'; x.fillRect(60, 790, 1880, 340); x.strokeStyle = '#8a5a3a'; x.lineWidth = 16; x.strokeRect(60, 790, 1880, 340);
  x.textBaseline = 'middle';
  x.font = '96px Chalk'; x.fillStyle = '#ecc478'; x.fillText('Airi v1.3 · Airi World', 110, 880);
  x.font = '44px Chalk'; x.fillStyle = '#dcd8cc';
  x.fillText('one world map, every server · the Barista Academy · the global order board', 110, 980);
  x.fillText('collect, trade & gift · home cafés · seasons · 30 new treats · 11 new pets', 110, 1050);
  fs.writeFileSync(path.join(__dirname, '../../bot/assets/cards/update_v1_3.png'), await c.encode('png'));
  console.log('ok');
})();
