// House drinks: the parts (drawn in tools/banners/drinks.py) and how they stack into a picture.
// A recipe is { glass, base, layer?, foam?, topping? } using the ids in bot/assets/drinks/meta.json.
const META = require('../assets/drinks/meta.json');
const { boardCard, seasonal, clean: chalk } = require('./boardcard');

const OPTIONS = {
  glass: Object.entries(META.glasses).map(([id, g]) => ({ id, name: g.name })),
  base: Object.entries(META.colors).map(([id, name]) => ({ id, name })),
  foam: Object.entries(META.foams).map(([id, name]) => ({ id, name })),
  topping: Object.entries(META.toppings).map(([id, name]) => ({ id, name })),
};
OPTIONS.layer = OPTIONS.base;

const STARTER = { glass: 'tall', base: 'latte', layer: null, foam: 'milkfoam', topping: null };

// Keeps only parts that exist, so a recipe from the database can never point at a missing file
function clean(r = {}) {
  const ok = (list, v) => (list.some((o) => o.id === v) ? v : null);
  return {
    glass: ok(OPTIONS.glass, r.glass) ?? STARTER.glass,
    base: ok(OPTIONS.base, r.base) ?? STARTER.base,
    layer: ok(OPTIONS.layer, r.layer),
    foam: ok(OPTIONS.foam, r.foam),
    topping: ok(OPTIONS.topping, r.topping),
  };
}

const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);

// Words for the recipe, and the brewing steps a barista clicks through
function describe(recipe) {
  const r = clean(recipe);
  const g = META.glasses[r.glass];
  const parts = [META.colors[r.base], r.layer && `${lower(META.colors[r.layer])} on top`, r.foam && lower(META.foams[r.foam]), r.topping && lower(META.toppings[r.topping])].filter(Boolean);
  const steps = [
    { id: 'glass', label: `Grab a ${lower(g.name)}`, emoji: '🥛' },
    { id: 'base', label: `Pour the ${lower(META.colors[r.base])}`, emoji: '🫗' },
  ];
  if (r.layer) steps.push({ id: 'layer', label: `Add the ${lower(META.colors[r.layer])}`, emoji: '🌈' });
  else steps.push({ id: 'stir', label: 'Give it a stir', emoji: '🥄' });
  if (r.foam) steps.push({ id: 'foam', label: `Top with ${lower(META.foams[r.foam])}`, emoji: '☁️' });
  if (r.topping) steps.push({ id: 'topping', label: `Finish with ${lower(META.toppings[r.topping])}`, emoji: '✨' });
  if (steps.length < 4) steps.push({ id: 'serve', label: 'Wipe the rim', emoji: '🧻' });
  return { text: `${g.name} · ${parts.join(', ')}`, steps, hot: g.hot };
}

// The picture: the drink on the counter, its name on the chalkboard
function drinkCard(recipe, name, file = 'drink.png', bg = null) {
  const r = clean(recipe);
  const [cx, cy] = META.cell;
  const dir = `drinks/${r.glass}`;
  return boardCard(bg ? require('path').join(__dirname, '..', 'assets', bg) : seasonal('drinks', 'bg.png'), async (b) => {
    await b.image(`${dir}/back.png`, cx, cy);
    await b.image(`${dir}/${r.layer ? `low_${r.base}` : `base_${r.base}`}.png`, cx, cy);
    if (r.layer) await b.image(`${dir}/layer_${r.layer}.png`, cx, cy);
    if (r.foam) await b.image(`${dir}/foam_${r.foam}.png`, cx, cy);
    await b.image(`${dir}/front.png`, cx, cy);
    if (r.topping) {
      const lift = Math.round((META.lift[r.glass]?.[r.foam] ?? 0) * (META.liftk[r.topping] ?? 1));
      await b.image(`${dir}/top_${r.topping}.png`, cx, cy - lift);
    }
    // the free line on the board, under "House drink"
    b.center(334, 102, chalk(name, 24), 10, 'rgb(240, 200, 140)', 70);
  }, file);
}

module.exports = { META, OPTIONS, STARTER, clean, describe, drinkCard };
