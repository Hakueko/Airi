// /errand (v1.2): one-minute errands around town for materials and ingredients (3 a day). Which errands there are
// follows the Café Road: every new place adds its own. Materials go to the town (/town), ingredients to your basket,
// which you can give to the café's pantry or to someone's request on the board.
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, MessageFlags } = require('discord.js');
const { WORLD } = require('../../lib/world'); // v1.3: players, pets, badges… are global
const { query } = require('../../db');
const { getCafe, closedText } = require('../../lib/cafe');
const town = require('../../lib/town');
const road = require('../../lib/road');
const release = require('../../lib/release');

const PER_DAY = 3;
const LIMIT_MS = 60_000;
// game: whack (hit the right thing 5 times) · pick (find the 3 things on the list) · reel (wait for the bite, then reel, 3 casts)
const ERRANDS = {
  market:   { name: 'Market run', emoji: '🧺', place: 0, game: 'pick', about: 'find the things on your list at the market stalls', mats: ['fabric', 'glass'], ings: true },
  woodpile: { name: 'The woodpile', emoji: '🪓', place: 0, game: 'whack', target: '🪵', decoys: ['🍂', '🪨', '🌿', '🍄'], about: 'chop the logs, not the mushrooms', mats: ['planks', 'planks'] },
  brickyard:{ name: 'The brick yard', emoji: '🧱', place: 0, game: 'whack', target: '🧱', decoys: ['🪵', '🪣', '🧤', '🥾'], about: 'stack the bricks as they come out of the kiln', mats: ['bricks', 'stone'] },
  quarry:   { name: 'The quarry', emoji: '🪨', unlock: 'errand:bricks', game: 'whack', target: '🪨', decoys: ['🦔', '🌼', '🪵', '🐛'], about: 'split the good stones', mats: ['stone', 'stone'] },
  fish:     { name: 'Fishing at the mill', emoji: '🎣', place: 1, game: 'reel', about: 'wait for a bite, then reel it in · the miller trades fish for glass and stone', mats: ['glass', 'stone'] },
  tea:      { name: 'Tea picking', emoji: '🍵', place: 2, game: 'pick', about: 'pick the right leaves in the tea garden', mats: ['fabric', 'planks'], ings: ['tea', 'matcha', 'floral', 'mint'] },
  shells:   { name: 'Shell beach', emoji: '🐚', place: 3, game: 'whack', target: '🐚', decoys: ['🦀', '🪸', '🌊', '🪼'], about: 'collect sea glass and shells, mind the crabs', mats: ['glass', 'glass'] },
  apples:   { name: 'The orchard', emoji: '🍎', place: 4, game: 'pick', about: 'fill the basket for the harvest fair', mats: ['planks', 'fabric'], ings: ['apples', 'berries', 'spice', 'hazelnut'] },
  sled:     { name: 'Sled delivery', emoji: '🛷', place: 5, game: 'reel', about: 'wait for the right moment to push off down the hill', mats: ['stone', 'planks'] },
  lanterns: { name: 'Lantern lighting', emoji: '🏮', place: 6, game: 'whack', target: '🏮', decoys: ['🦉', '🌙', '🍡', '🎐'], about: 'light the lanterns along the market', mats: ['glass', 'fabric'] },
  parcels:  { name: 'Station parcels', emoji: '📦', place: 7, game: 'pick', about: 'find the parcels for the café on the platform', mats: ['planks', 'bricks', 'glass'], ings: true },
  books:    { name: 'Library run', emoji: '📚', place: 8, game: 'whack', target: '📕', decoys: ['📗', '📘', '📙', '🕯️'], about: 'bring back the red books, nothing else', mats: ['stone', 'bricks'] },
  clouds:   { name: 'Cloud gathering', emoji: '☁️', place: 9, game: 'whack', target: '☁️', decoys: ['⛅', '🌈', '🪁', '🕊️'], about: 'catch the fluffiest clouds for the cloud gardens', mats: ['fabric', 'glass', 'stone'] },
  // v1.3: seven more, open from the start
  beans:    { name: 'Bean sorting', emoji: '🫘', place: 0, game: 'whack', target: '🫘', decoys: ['🪨', '🌰', '🥜', '🐞'], about: 'pick out the good beans for the roaster', mats: ['fabric', 'planks'], ings: ['beans', 'hazelnut', 'cocoa'] },
  milk:     { name: 'Dairy farm', emoji: '🐄', place: 0, game: 'reel', about: 'wait for the cows to come home, then carry the milk churns', mats: ['planks', 'glass'], ings: ['milk', 'cream', 'butter'] },
  bakery:   { name: 'Bakery help', emoji: '🥖', place: 0, game: 'pick', about: 'fetch what the baker needs from the pantry', mats: ['bricks', 'fabric'], ings: ['flour', 'butter', 'eggs', 'sugar'] },
  flowers:  { name: 'Flower stall', emoji: '💐', place: 0, game: 'whack', target: '🌷', decoys: ['🥀', '🌵', '🍂', '🐝'], about: 'pick fresh tulips for the café tables, leave the wilted ones', mats: ['fabric', 'glass'], ings: ['floral', 'rosewater', 'mint'] },
  honey:    { name: 'The beehives', emoji: '🐝', place: 2, game: 'reel', about: 'wait for the bees to settle, then gently take a frame of honey', mats: ['planks', 'glass'], ings: ['honey', 'honey', 'floral'] },
  leaves:   { name: 'Leaf sweeping', emoji: '🍂', place: 4, game: 'whack', target: '🍂', decoys: ['🐿️', '🌰', '🍄', '🪲'], about: 'sweep the leaves off the terrace, don\'t bother the squirrel', mats: ['planks', 'fabric'] },
  stars:    { name: 'Stargazing walk', emoji: '🔭', place: 9, game: 'whack', target: '⭐', decoys: ['🌙', '☁️', '🛰️', '🦇'], about: 'help Ada count the shooting stars for the observatory', mats: ['glass', 'stone', 'fabric'] },
};
const PICK_POOL = ['beans', 'milk', 'cream', 'cocoa', 'sugar', 'flour', 'butter', 'eggs', 'berries', 'lemons', 'mint', 'vanilla', 'caramel', 'tea', 'apples', 'honey', 'bananas'];

async function available(gid) {
  if (gid === WORLD) return Object.entries(ERRANDS).filter(([, e]) => !e.unlock && e.place === 0).map(([k]) => k); // v1.3 #4: anywhere, the first street
  const r = await road.get(gid);
  const placeIdx = Math.floor((road.chapterOf(Math.min(r.level, 300)) - 1) / 3);
  return Object.entries(ERRANDS).filter(([, e]) => (e.unlock ? road.unlocked(gid, e.unlock) : e.place <= placeIdx)).map(([k]) => k);
}
async function doneToday(gid, uid) {
  return (await query('SELECT done FROM errands WHERE guild_id = $1 AND user_id = $2 AND day = CURRENT_DATE', [WORLD, uid])).rows[0]?.done ?? 0;
}

const games = new Map(); // token -> game
const shuffle = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
let seq = 0;

async function home(gid, uid, note = '') {
  const keys = await available(gid);
  const done = await doneToday(gid, uid);
  const mine = await town.mats(gid, uid);
  const mats = town.MAT_KEYS.filter((k) => mine[k]).map((k) => `${town.MATERIALS[k].emoji} ${mine[k]}`);
  const basket = Object.entries(mine).filter(([k, n]) => k.startsWith('ing:') && n > 0).map(([k, n]) => `${town.itemName(k).split(' ')[0]} ${n}`);
  const rows = [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('errand:go').setPlaceholder(done >= PER_DAY ? 'No errands left today' : 'Pick an errand…')
    .setDisabled(done >= PER_DAY).addOptions(keys.map((k) => ({ label: ERRANDS[k].name, value: k, emoji: ERRANDS[k].emoji, description: ERRANDS[k].about.slice(0, 100) }))))];
  if (basket.length && gid !== WORLD) rows.push(new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('errand:pantry').setLabel('Give my basket to the pantry').setEmoji('🧺').setStyle(ButtonStyle.Success)));
  return {
    content: [note,
      `🧺 **Errands around town** · ${PER_DAY - Math.min(done, PER_DAY)} of ${PER_DAY} left today`,
      '-# one minute each · materials go toward the town\'s buildings, ingredients into your basket',
      `-# your materials: ${mats.length ? mats.join(' · ') : 'none yet'}${basket.length ? ` · basket: ${basket.join(' · ')}` : ''}`,
      `-# new errands open as the café travels the road · ${keys.length} of ${Object.keys(ERRANDS).length} found`,
    ].filter(Boolean).join('\n'),
    components: rows, allowedMentions: { parse: [] },
  };
}

// ----- the games -----
function view(t, g, note = '') {
  const e = ERRANDS[g.key];
  const left = Math.max(0, Math.ceil((g.started + LIMIT_MS - Date.now()) / 1000));
  const head = `${e.emoji} **${e.name}** · ${e.about}`;
  if (g.game === 'whack') {
    const opts = shuffle([e.target, ...shuffle(e.decoys).slice(0, 4)]);
    g.right = opts.indexOf(e.target);
    return {
      content: [head, `-# round ${g.round + 1} of 5 · misses ${g.miss} · ${left}s left${note ? ` · ${note}` : ''}`, `**Tap the ${e.target}!**`].join('\n'),
      components: [new ActionRowBuilder().addComponents(opts.map((em, i) => new ButtonBuilder().setCustomId(`errand:hit:${t}:${i}:${g.round}`).setEmoji(em).setStyle(ButtonStyle.Secondary)))],
    };
  }
  if (g.game === 'pick') {
    const P = require('../../lib/pantry').ING;
    const list = g.want.map((k) => (g.got.includes(k) ? `~~${P[k].emoji} ${P[k].name}~~` : `${P[k].emoji} **${P[k].name}**`)).join(' · ');
    const rows = [0, 1].map((r) => new ActionRowBuilder().addComponents(g.stall.slice(r * 5, r * 5 + 5).map((k) => new ButtonBuilder()
      .setCustomId(`errand:take:${t}:${k}`).setEmoji(P[k].emoji).setStyle(g.got.includes(k) ? ButtonStyle.Success : ButtonStyle.Secondary).setDisabled(g.got.includes(k)))));
    return { content: [head, `-# the list: ${list}`, `-# wrong picks ${g.miss} · ${left}s left${note ? ` · ${note}` : ''}`].join('\n'), components: rows };
  }
  // reel
  const stateText = g.bite ? '🐟 **A bite! Reel it in!**' : g.waiting ? '🎣 *the line is still…*' : `🎣 Cast ${g.round + 1} of 3`;
  return {
    content: [head, `-# caught ${g.caught} · ${left}s left${note ? ` · ${note}` : ''}`, stateText].join('\n'),
    components: [new ActionRowBuilder().addComponents(g.bite
      ? new ButtonBuilder().setCustomId(`errand:reel:${t}:${g.round}`).setLabel('Reel!').setEmoji('🐟').setStyle(ButtonStyle.Success)
      : new ButtonBuilder().setCustomId(`errand:cast:${t}:${g.round}`).setLabel(g.waiting ? 'Waiting…' : 'Cast').setEmoji('🎣').setStyle(ButtonStyle.Primary).setDisabled(Boolean(g.waiting)))],
  };
}

async function finish(interaction, t, g) {
  games.delete(t);
  const e = ERRANDS[g.key];
  const gid = g.gid; const uid = g.uid;
  const r = await query(`INSERT INTO errands (guild_id, user_id, day, done) VALUES ($1, $2, CURRENT_DATE, 1)
    ON CONFLICT (guild_id, user_id, day) DO UPDATE SET done = errands.done + 1 RETURNING done`, [WORLD, uid]);
  if (r.rows[0].done > PER_DAY) return interaction.update({ content: '🧺 **That was one errand too many today**\n-# come back tomorrow', components: [] });
  require('../../lib/achieve').bump(uid, 'errands', 1).catch(() => {});
  const found = await require('../../lib/collect').maybeDrop(uid, 0.08).catch(() => null);
  if (found) g.found = found;
  const score = g.game === 'reel' ? g.caught / 3 : Math.max(0, (5 - g.miss) / 5);
  const late = Date.now() - g.started > LIMIT_MS;
  const k = late ? 0.4 : 0.5 + score * 0.5;
  const got = [];
  for (const m of e.mats) { const n = Math.max(1, Math.round((4 + Math.random() * 3) * k)); await town.giveMaterial(gid, uid, m, n); got.push(`${town.MATERIALS[m].emoji} ${n}`); }
  if (e.ings) {
    const pool = Array.isArray(e.ings) ? e.ings : (g.want ?? shuffle(PICK_POOL).slice(0, 3));
    for (const ing of shuffle(pool).slice(0, 2)) { const n = Math.max(1, Math.round(3 * k)); await town.giveMaterial(gid, uid, `ing:${ing}`, n); got.push(`${town.itemName(`ing:${ing}`).split(' ')[0]} ${n}`); }
  }
  const credits = Math.round(8 + 12 * score);
  await query(`INSERT INTO wallets (guild_id, user_id, credits, xp) VALUES ($1, $2, $3, 5)
    ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $3, xp = wallets.xp + 5`, [WORLD, uid, credits]);
  if (gid !== WORLD) road.track(gid, uid, 'errand', 1).catch(() => {});
  else require('../../lib/worldroad').track(null, uid, 'errand', 1).catch(() => {});
  const grade = late ? 'a bit slow, but done' : score >= 1 ? 'perfect run!' : score >= 0.6 ? 'nicely done' : 'done';
  const back = await home(gid, uid, `${e.emoji} **${e.name}: ${grade}** · ${got.join(' · ')} · +${credits} credits${g.found ? ` · ✨ found a ${g.found.item.name}!` : ''}`);
  return interaction.update(back);
}

module.exports = {
  release: '1.2',
  data: require('../../lib/install').anywhere(new SlashCommandBuilder().setName('errand').setDescription('Run a one-minute errand around town for materials and ingredients')),
  ERRANDS,
  async execute(interaction) {
    if (!require('../../lib/install').here(interaction)) return interaction.reply({ ...(await home(WORLD, interaction.user.id)), flags: MessageFlags.Ephemeral }); // v1.3 #4
    const gid = interaction.guildId;
    if (!(await release.isOn(gid))) return interaction.reply({ content: '🧺 **Errands are coming soon**', flags: MessageFlags.Ephemeral });
    const cafe = await getCafe(gid);
    if (!cafe.is_open) return interaction.reply({ content: closedText, flags: MessageFlags.Ephemeral });
    return interaction.reply({ ...(await home(gid, interaction.user.id)), flags: MessageFlags.Ephemeral });
  },
  components: {
    errand: async (interaction, [action, a, b, c]) => {
      const gid = require('../../lib/install').here(interaction) ? interaction.guildId : WORLD; const uid = interaction.user.id;
      if (action === 'go') {
        const key = interaction.values[0];
        if (!(await available(gid)).includes(key)) return interaction.update(await home(gid, uid, '🔒 That errand isn\'t open here yet.'));
        if ((await doneToday(gid, uid)) >= PER_DAY) return interaction.update(await home(gid, uid, '🌙 No errands left today.'));
        const e = ERRANDS[key];
        const t = `${Date.now().toString(36)}${(seq += 1)}`;
        const g = { key, gid, uid, game: e.game, round: 0, miss: 0, caught: 0, started: Date.now() };
        if (e.game === 'pick') { g.stall = shuffle(PICK_POOL).slice(0, 10); g.want = shuffle(g.stall).slice(0, 3); g.got = []; }
        games.set(t, g);
        setTimeout(() => games.delete(t), LIMIT_MS * 3).unref?.();
        return interaction.update(view(t, g));
      }
      if (action === 'pantry' && gid === WORLD) return interaction.deferUpdate();
      if (action === 'pantry') {
        const mine = await town.mats(gid, uid);
        const P = require('../../lib/pantry');
        const given = [];
        for (const [k, n] of Object.entries(mine)) {
          if (!k.startsWith('ing:') || n <= 0) continue;
          const ing = k.slice(4);
          if (!P.ING[ing] || !(await town.takeMaterial(gid, uid, k, n))) continue;
          await query('INSERT INTO pantry (guild_id, ing, qty, expires_at, source) VALUES ($1, $2, $3, $4, $5)', [gid, ing, n, new Date(Date.now() + P.ING[ing].days * 86400e3), uid]);
          given.push(`${P.ING[ing].emoji} ${n}`);
        }
        const total = Object.entries(mine).filter(([k]) => k.startsWith('ing:')).reduce((s, [, n]) => s + n, 0);
        if (total) road.track(gid, uid, 'material', total).catch(() => {});
        return interaction.update(await home(gid, uid, given.length ? `🧺 **Thank you!** ${given.join(' · ')} went into the café's pantry` : '🧺 Your basket is empty.'));
      }
      const t = a; const g = games.get(t);
      if (!g || g.uid !== uid) return interaction.update({ content: '⌛ **This errand is over**\n-# start a new one with /errand', components: [] });
      if (action === 'hit') {
        if (Number(c) !== g.round) return interaction.deferUpdate();
        if (Number(b) !== g.right) { g.miss += 1; return interaction.update(view(t, g, '❌ not that one')); }
        g.round += 1;
        if (g.round >= 5) return finish(interaction, t, g);
        return interaction.update(view(t, g));
      }
      if (action === 'take') {
        if (g.got.includes(b)) return interaction.deferUpdate();
        if (!g.want.includes(b)) { g.miss += 1; return interaction.update(view(t, g, '❌ that\'s not on the list')); }
        g.got.push(b);
        if (g.got.length >= g.want.length) return finish(interaction, t, g);
        return interaction.update(view(t, g));
      }
      if (action === 'cast') {
        if (Number(b) !== g.round || g.waiting) return interaction.deferUpdate();
        g.waiting = true;
        await interaction.update(view(t, g));
        const wait = 1800 + Math.random() * 3500;
        setTimeout(async () => {
          if (games.get(t) !== g) return;
          g.waiting = false; g.bite = Date.now();
          await interaction.editReply(view(t, g)).catch(() => {});
          setTimeout(async () => { // too slow: the fish got away
            if (games.get(t) !== g || !g.bite || g.round !== Number(b)) return;
            g.bite = null; g.round += 1;
            if (g.round >= 3) { const fake = { update: (p) => interaction.editReply(p) }; return finish(fake, t, g).catch(() => {}); }
            await interaction.editReply(view(t, g, '🐟 it got away')).catch(() => {});
          }, 2600).unref?.();
        }, wait).unref?.();
        return undefined;
      }
      if (action === 'reel') {
        if (Number(b) !== g.round || !g.bite) return interaction.deferUpdate();
        const ok = Date.now() - g.bite <= 2500;
        g.bite = null; if (ok) g.caught += 1; g.round += 1;
        if (g.round >= 3) return finish(interaction, t, g);
        return interaction.update(view(t, g, ok ? '🐟 got one!' : '🐟 it got away'));
      }
      return interaction.deferUpdate();
    },
  },
};
