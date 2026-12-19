// v1.3 (#112): duo recipes. Special drinks that need two people brewing together, taking turns: one invites the
// other (/counter duo), and each step must be done by the right person with the right ingredient. Finish it
// together and you both get the drink on your tray, credits and a step closer to the "Better together" achievement.
const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { query } = require('../db');
const { WORLD } = require('./world');

const RECIPES = {
  twohearts: { name: 'Two Hearts Mocha', emoji: '💞', steps: [['🫘', 'Espresso'], ['🍫', 'Cocoa'], ['🥛', 'Steamed milk'], ['💗', 'Heart pour'], ['🍓', 'Strawberry dust'], ['💞', 'Second heart']] },
  twinpeaks: { name: 'Twin Peaks Frappé', emoji: '🏔️', steps: [['🧊', 'Ice'], ['🫘', 'Cold brew'], ['🥛', 'Milk'], ['🌀', 'Blend'], ['🍦', 'Cream peak'], ['🍦', 'Second peak']] },
  bubbles: { name: 'Best Friends Bubble Tea', emoji: '🧋', steps: [['🫧', 'Tapioca pearls'], ['🍵', 'Black tea'], ['🍯', 'Brown sugar'], ['🥛', 'Milk'], ['🧊', 'Ice'], ['🥤', 'Two straws']] },
  sunset: { name: 'Sunset Duet', emoji: '🌅', steps: [['🍊', 'Orange juice'], ['🧊', 'Ice'], ['🍒', 'Cherry syrup'], ['🫖', 'Hibiscus tea'], ['🌿', 'Mint'], ['🌅', 'Slow pour']] },
};
const DECOYS = [['🧂', 'Salt'], ['🧄', 'Garlic'], ['🌶️', 'Chili'], ['🥒', 'Pickle'], ['🧅', 'Onion'], ['🍋', 'Lemon']];
const PAY = 25; const PER_DAY = 3; const MINUTES = 5;

const turn = (d) => (d.step % 2 === 0 ? d.a : d.b);
function view(d, note = '') {
  const r = RECIPES[d.recipe];
  if (d.state === 'invite') {
    return { content: [`${r.emoji} **<@${d.a}> wants to brew a ${r.name} with <@${d.b}>!**`, `-# a duo recipe: you take turns, ${r.steps.length} steps, ${MINUTES} minutes · both of you get the drink and ${PAY} credits`].join('\n'),
      components: [new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`duo:yes:${d.id}`).setLabel('Brew together').setEmoji('🤝').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`duo:no:${d.id}`).setLabel('Not now').setStyle(ButtonStyle.Secondary))] };
  }
  const done = r.steps.slice(0, d.step).map(([e]) => e).join(' ');
  if (d.state !== 'open') return { content: note, components: [] };
  const right = r.steps[d.step];
  const seed = d.id * 7 + d.step * 3;
  const opts = [right, DECOYS[seed % DECOYS.length], DECOYS[(seed + 2) % DECOYS.length]];
  const order = [0, 1, 2].sort((x, y) => ((seed * (x + 3)) % 5) - ((seed * (y + 3)) % 5));
  return {
    content: [`${r.emoji} **${r.name}** · step ${d.step + 1} of ${r.steps.length} · <@${turn(d)}>'s turn`,
      `-# ${done || 'an empty cup'} · next: **${right[1]}** · ${d.mistakes ? `${d.mistakes} mistake${d.mistakes === 1 ? '' : 's'} · ` : ''}3 mistakes and the drink is ruined`, note ? `-# ${note}` : ''].filter(Boolean).join('\n'),
    components: [new ActionRowBuilder().addComponents(order.map((k) => new ButtonBuilder().setCustomId(`duo:step:${d.id}:${k === 0 ? 'ok' : `x${k}`}`)
      .setLabel(opts[k][1]).setEmoji(opts[k][0]).setStyle(ButtonStyle.Secondary)))],
  };
}

async function invite(a, b, recipe, gid, channelId) {
  if (a === b) return { text: '🤝 A duo recipe needs two people! Pick a friend.' };
  const today = (await query(`SELECT count(*)::int AS n FROM duo_brews WHERE ((a = $1 AND b = $2) OR (a = $2 AND b = $1)) AND state = 'done' AND started_at > now() - interval '1 day'`, [a, b])).rows[0].n;
  if (today >= PER_DAY) return { text: `🤝 You two already brewed ${PER_DAY} duo drinks today · more tomorrow!` };
  const key = RECIPES[recipe] ? recipe : Object.keys(RECIPES)[Math.floor(Math.random() * 4)];
  const d = (await query(`INSERT INTO duo_brews (a, b, recipe, state, guild_id, channel_id) VALUES ($1, $2, $3, 'invite', $4, $5) RETURNING *`, [a, b, key, gid, channelId])).rows[0];
  return { duo: d, ...view(d) };
}

async function press(i, [action, id, pick]) {
  const d = (await query('SELECT * FROM duo_brews WHERE id = $1', [id])).rows[0];
  const uid = i.user.id;
  const no = (t) => i.reply({ content: t, flags: 64 });
  if (!d) return no('🤝 That duo brew is gone.');
  if (![d.a, d.b].includes(uid)) return no('🤝 This one is for the two of them. Start your own with **/counter duo**!');
  if (action === 'no') {
    await query("UPDATE duo_brews SET state = 'declined' WHERE id = $1", [id]);
    return i.update({ content: `🤝 Maybe another time! <@${d.b}> is busy right now.`, components: [], allowedMentions: { parse: [] } });
  }
  if (action === 'yes') {
    if (uid !== d.b) return no(`🤝 Waiting for <@${d.b}> to say yes.`);
    const r = (await query("UPDATE duo_brews SET state = 'open', started_at = now() WHERE id = $1 AND state = 'invite' RETURNING *", [id])).rows[0];
    if (!r) return i.deferUpdate();
    return i.update({ ...view(r), allowedMentions: { parse: [] } });
  }
  if (d.state !== 'open') return i.deferUpdate();
  if (Date.now() - new Date(d.started_at).getTime() > MINUTES * 60e3) {
    await query("UPDATE duo_brews SET state = 'late' WHERE id = $1", [id]);
    return i.update({ content: `🕰️ **The ${RECIPES[d.recipe].name} went cold.** Duo drinks need ${MINUTES} minutes or less · try again!`, components: [] });
  }
  if (uid !== turn(d)) return no(`🤝 It's <@${turn(d)}>'s turn! Duo recipes go one step each.`);
  if (pick !== 'ok') {
    const r = (await query("UPDATE duo_brews SET mistakes = mistakes + 1, state = CASE WHEN mistakes + 1 >= 3 THEN 'ruined' ELSE state END WHERE id = $1 AND step = $2 RETURNING *", [id, d.step])).rows[0];
    if (r?.state === 'ruined') return i.update({ content: `😵 **Oh no, the ${RECIPES[d.recipe].name} is ruined!** Three wrong ingredients. Have a laugh and try again with **/counter duo**.`, components: [] });
    return i.update({ ...view(r ?? d, `oops, not that one! (${r?.mistakes ?? d.mistakes}/3)`), allowedMentions: { parse: [] } });
  }
  const r = (await query('UPDATE duo_brews SET step = step + 1 WHERE id = $1 AND step = $2 RETURNING *', [id, d.step])).rows[0];
  if (!r) return i.deferUpdate();
  const rec = RECIPES[r.recipe];
  if (r.step < rec.steps.length) return i.update({ ...view(r), allowedMentions: { parse: [] } });
  await query("UPDATE duo_brews SET state = 'done' WHERE id = $1", [id]);
  const pay = r.mistakes ? Math.round(PAY * 0.6) : PAY;
  for (const u of [r.a, r.b]) {
    await query(`INSERT INTO wallets (guild_id, user_id, credits) VALUES ($1, $2, $3) ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $3`, [WORLD, u, pay]);
    require('./achieve').bump(u, 'duo', 1).catch(() => {});
    require('./bond').add(u, 1).catch(() => {});
  }
  return i.update({ content: [`${rec.emoji} **${rec.name}, brewed together!**`, `-# ${rec.steps.map(([e]) => e).join(' ')} · ${r.mistakes ? `${r.mistakes} little mistake${r.mistakes === 1 ? '' : 's'}` : 'not a single mistake'} · <@${r.a}> and <@${r.b}> each get **${pay} credits**`].join('\n'), components: [], allowedMentions: { parse: [] } });
}

module.exports = { RECIPES, PAY, PER_DAY, invite, press, view };
