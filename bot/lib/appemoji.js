// v1.3: Airi's own (application) emoji for new things, uploaded from bot/assets by Airi herself on start,
// so new pets and (v1.3.2) every menu item have their pixel emoji everywhere, without anyone uploading them by hand.
const fs = require('node:fs');
const path = require('node:path');

const map = new Map(); // name -> '<:name:id>'
const WANT = () => {
  const dir = path.join(__dirname, '..', 'assets', 'pets', 'emoji');
  const fixed = new Set(Object.keys(require('../config').emoji.pets));
  const pets = fs.readdirSync(dir).filter((f) => f.endsWith('.png')).map((f) => f.slice(0, -4)).filter((k) => !fixed.has(k))
    .map((k) => ({ name: `pet_${k}`, file: path.join(dir, `${k}.png`) }));
  const menuDir = path.join(__dirname, '..', 'assets', 'menu', 'emoji');
  const menu = fs.existsSync(menuDir) ? fs.readdirSync(menuDir).filter((f) => f.endsWith('.png')).map((f) => ({ name: `menu_${f.slice(0, -4)}`, file: path.join(menuDir, f) })) : [];
  return [...pets, ...menu];
};

async function sync(client) {
  try {
    const have = await client.application.emojis.fetch();
    for (const e of have.values()) map.set(e.name, `<:${e.name}:${e.id}>`);
    for (const w of WANT()) {
      if (map.has(w.name)) continue;
      const e = await client.application.emojis.create({ attachment: w.file, name: w.name }).catch((err) => { console.warn('[appemoji]', w.name, err.message); return null; });
      if (e) map.set(e.name, `<:${e.name}:${e.id}>`);
    }
    console.log(`[appemoji] ${map.size} ready`);
  } catch (err) {
    console.warn('[appemoji] sync failed:', err.message);
  }
}
const get = (name) => map.get(name) ?? null;

module.exports = { sync, get };
