// Solo shift (v1.1): five regulars in a row, just for you. Brew each one (same steps as the order board),
// combos for clean brews, tips and hearts. Everything counts for the café: the till, café XP, weekly goal and league.
const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { WORLD } = require('./world'); // v1.3: players, pets, badges… are global
const { query } = require('../db');

const SOLO = { customers: 5, perDay: 3, secs: 45 };
const PATTERNS = { heart: '🤍', leaf: '🌿', swan: '🦢', tulip: '🌷', bear: '🐻' };
const sessions = new Map(); // `${gid}:${uid}` -> session
const played = new Map();   // `${gid}:${uid}:${day}` -> n
const day = () => new Date().toISOString().slice(0, 10);
const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);

const left = (gid, uid) => SOLO.perDay - (played.get(`${gid}:${uid}:${day()}`) ?? 0);

async function nextCustomer(gid, s) {
  const npcs = require('./npcs');
  const { ITEMS, ITEM, stepsFor } = require('./cafe');
  const pantry = require('./pantry');
  const w = require('./weather').now(gid);
  for (let tries = 0; tries < 6; tries++) {
    const all = npcs.candidates(w, gid).length >= 3 ? npcs.candidates(w, gid) : npcs.KEYS.filter((k) => !npcs.NPC[k].gate);
    const pool = all.filter((k) => k !== s.cur?.npc && k !== s.prev); // someone new each time
    const key = pool[Math.floor(Math.random() * pool.length)];
    s.prev = s.cur?.npc;
    const itemId = npcs.choose(npcs.NPC[key], w, ITEMS.map((i) => i.id));
    const got = await pantry.take(gid, ITEM[itemId]);
    if (!got.ok) { s.log.push(`${npcs.NPC[key].emoji} ${npcs.NPC[key].name} wanted ${ITEM[itemId].name}, but it's sold out`); s.combo = 0; continue; }
    s.cur = { npc: key, item: itemId, steps: stepsFor(ITEM[itemId]), idx: 0, mistakes: 0, started: Date.now(), art: null };
    return true;
  }
  s.cur = null;
  return false;
}

async function start(gid, uid) {
  if (left(gid, uid) <= 0) return { text: `🧑‍🍳 You've done ${SOLO.perDay} solo shifts today. The regulars need their beauty sleep too!` };
  const s = { gid, uid, n: 0, points: 0, combo: 0, best: 0, served: 0, perfect: 0, earned: 0, log: [], cur: null };
  sessions.set(`${gid}:${uid}`, s);
  played.set(`${gid}:${uid}:${day()}`, (played.get(`${gid}:${uid}:${day()}`) ?? 0) + 1);
  if (!await nextCustomer(gid, s)) return finish(s);
  return view(s);
}

function view(s, note = '') {
  const npcs = require('./npcs');
  const { ITEM } = require('./cafe');
  const c = s.cur; const n = npcs.NPC[c.npc]; const it = ITEM[c.item];
  const next = c.steps[c.idx]; const art = next?.id === 'art';
  const done = c.steps.slice(0, c.idx).map((x) => `~~${x.label}~~`);
  const rows = [new ActionRowBuilder().addComponents(shuffle(c.steps).filter((x) => !(art && x.id === 'art')).map((x) => new ButtonBuilder()
    .setCustomId(`solo:step:${x.id}`).setLabel(x.label).setEmoji(x.emoji).setStyle(ButtonStyle.Secondary).setDisabled(c.steps.indexOf(x) < c.idx)))];
  if (art) rows.push(new ActionRowBuilder().addComponents(Object.entries(PATTERNS).map(([k, e]) => new ButtonBuilder().setCustomId(`solo:art:${k}`).setLabel(k).setEmoji(e).setStyle(ButtonStyle.Primary))));
  rows.push(new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('solo:end').setLabel('End shift').setEmoji('🚪').setStyle(ButtonStyle.Danger)));
  return {
    content: [
      note,
      `🧑‍🍳 **Solo shift** · customer ${s.n + 1}/${SOLO.customers} · ${s.points} points${s.combo > 1 ? ` · 🔥 combo ×${s.combo}` : ''}`,
      `${n.emoji} **${n.name}** would like ${it.emoji} **${it.name}**`,
      `-# loves ${PATTERNS[n.pattern]} ${n.pattern} latte art · clean and quick within ${SOLO.secs}s for a perfect brew`,
      `${done.length ? `${done.join(' → ')} → ` : ''}**${next.emoji} ${next.label}**${art ? ' (pick a pattern)' : ''}${c.mistakes ? ` · ❌ ${c.mistakes}` : ''}`,
    ].filter(Boolean).join('\n'),
    components: rows, allowedMentions: { parse: [] },
  };
}

// A step (or a latte art pattern) was pressed
async function press(client, gid, uid, stepId, pattern = null) {
  const s = sessions.get(`${gid}:${uid}`);
  if (!s?.cur) return { content: '🧑‍🍳 This shift is over. Start a new one with **/counter solo**.', components: [] };
  const c = s.cur;
  if (c.steps[c.idx]?.id !== stepId) { c.mistakes += 1; return view(s, `-# ❌ not that one! next is ${c.steps[c.idx].label}`); }
  if (pattern) c.art = pattern;
  c.idx += 1;
  if (c.idx < c.steps.length) return view(s);
  return served(client, s);
}

async function served(client, s) {
  const npcs = require('./npcs');
  const { ITEM } = require('./cafe');
  const c = s.cur; const n = npcs.NPC[c.npc]; const it = ITEM[c.item];
  const secs = (Date.now() - c.started) / 1000;
  const sk = await require('./skills').of(s.gid, s.uid);
  const quality = c.mistakes === 0 && secs <= SOLO.secs + 3 * sk.speed + sk.art ? 'perfect' : c.mistakes <= 1 ? 'good' : 'okay';
  s.combo = quality === 'perfect' ? s.combo + 1 : 0;
  s.best = Math.max(s.best, s.combo);
  const pts = { perfect: 10, good: 6, okay: 3 }[quality] + (c.art === n.pattern ? 3 : 0) + (s.combo > 1 ? s.combo - 1 : 0);
  s.points += pts; s.served += 1; if (quality === 'perfect') s.perfect += 1;
  // A real order row, served through the normal path (pays the barista, the till, café XP, hearts)
  const o = (await query(`INSERT INTO orders (guild_id, user_id, item, price, npc, status, barista_id, claimed_at, art)
    VALUES ($1, $2, $3, $4, $5, 'brewing', $6, now(), $7) RETURNING id`, [s.gid, `npc:${c.npc}`, c.item, it.price, c.npc, s.uid, c.art])).rows[0];
  const res = await require('../commands/cafe/order').__serve(client, o.id, quality, s.uid);
  s.earned += res?.wage ?? 0;
  const line = `${quality === 'perfect' ? '⭐' : quality === 'good' ? '👍' : '🙂'} ${n.name}: *"${n.sips[Math.floor(Math.random() * n.sips.length)]}"* · +${pts} points${res?.extra ? ` · ${res.extra}` : ''}`;
  s.log.push(line);
  s.n += 1;
  if (s.n >= SOLO.customers || !await nextCustomer(s.gid, s)) return finish(s, client);
  return view(s, `-# ${line}`);
}

async function finish(s, client) {
  sessions.delete(`${s.gid}:${s.uid}`);
  const bonus = s.served === SOLO.customers ? 10 : 0;
  if (bonus) await query('UPDATE wallets SET credits = credits + $3 WHERE guild_id = $1 AND user_id = $2', [WORLD, s.uid, bonus]);
  const best = (await query('UPDATE wallets SET solo_best = GREATEST(solo_best, $3) WHERE guild_id = $1 AND user_id = $2 RETURNING solo_best', [WORLD, s.uid, s.points])).rows[0]?.solo_best ?? s.points;
  if (s.served) require('./goals').bump(s.gid, s.uid, 'solo').catch(() => {});
  if (s.points >= 40) require('./badges').award(s.gid, s.uid, 'solo').catch(() => {});
  if (client && s.served) {
    const ch = await require('./cafelog').logChannel(client, s.gid);
    await ch?.send({ content: `-# 🧑‍🍳 <@${s.uid}> worked a solo shift: ${s.served} regulars served · ${s.points} points${s.best > 2 ? ` · combo ×${s.best}` : ''}`, allowedMentions: { parse: [] } }).catch(() => {});
  }
  return {
    content: [
      `🧑‍🍳 **Shift over!** ${s.points} points${s.points >= best && s.points > 0 ? ' · ✨ your best yet' : ` · best ${best}`}`,
      `-# ${s.served} served · ${s.perfect} perfect · best combo ×${s.best} · ${s.earned + bonus} credits earned${bonus ? ` (incl. +${bonus} full-shift bonus)` : ''} · ${left(s.gid, s.uid)} solo shifts left today`,
      ...s.log.slice(-6).map((l) => `-# ${l}`),
    ].join('\n'),
    components: [],
  };
}

function end(gid, uid, client) {
  const s = sessions.get(`${gid}:${uid}`);
  if (!s) return { content: '🧑‍🍳 No shift running.', components: [] };
  if (s.cur) require('./pantry').putBack(gid, require('./cafe').ITEM[s.cur.item]).catch(() => {});
  return finish(s, client);
}

module.exports = { SOLO, start, press, end, left };
