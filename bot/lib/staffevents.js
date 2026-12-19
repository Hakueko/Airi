// v1.3 (#60, #114): events server staff can start, free: a café party in the Activity (with a buffet and draw &
// guess), a double-XP hour, and a raffle paid from the café's till. Announced in the café's news channel.
const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { query } = require('../db');
const { WORLD } = require('./world');

const boosts = new Map(); // gid -> until (double XP)
let launchUntil = 0; // v1.3 #96: double XP everywhere in launch week
const setLaunch = (t) => { launchUntil = Number(t) || 0; };
const xpX = (gid) => ((boosts.get(gid) ?? 0) > Date.now() || launchUntil > Date.now() ? 2 : 1);

async function announce(client, gid, payload) {
  return require('./cafelog').log(client, gid, { allowedMentions: { parse: [] }, ...payload }).catch(() => null);
}

async function party(client, gid, by, minutes = 60) {
  require('./hangout').startParty(gid, by, minutes);
  await announce(client, gid, { content: [`🎉 **Café party! Everyone to the café Activity**`,
    `-# for the next ${minutes} minutes: a buffet of treats (one every 10 minutes), draw & guess latte art, and everyone together · open the Activity from the voice channel's 🚀 menu or with **/cafe view**`].join('\n') });
}
async function doubleXp(client, gid, minutes = 60) {
  boosts.set(gid, Date.now() + minutes * 60e3);
  await query('UPDATE cafes SET xp_boost_until = $2 WHERE guild_id = $1', [gid, new Date(boosts.get(gid))]).catch(() => {}); // survives a restart
  await announce(client, gid, { content: `✨ **Double XP for the next ${minutes} minutes!**\n-# chatting and hanging out in voice earn twice the XP here · ends <t:${Math.floor((Date.now() + minutes * 60e3) / 1000)}:R>` });
}

// Raffle: staff pick a prize from the till; members join with a button; one winner when it ends
async function raffle(client, gid, ch, by, prize, minutes) {
  const t = (await query('UPDATE cafes SET till = till - $2 WHERE guild_id = $1 AND till >= $2 RETURNING till', [gid, prize])).rows[0];
  if (!t) return { error: `The café till doesn't have ${prize} credits. It fills up with every order.` };
  const ends = new Date(Date.now() + minutes * 60e3);
  const msg = await ch.send({
    content: [`🎟️ **Raffle! ${prize} credits from the café's till**`, `-# press the button to join · one winner ${`<t:${Math.floor(ends / 1000)}:R>`} · started by <@${by}>`].join('\n'),
    components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('raffle:join').setLabel('Join · 0').setEmoji('🎟️').setStyle(ButtonStyle.Success))],
    allowedMentions: { parse: [] },
  });
  await query('INSERT INTO raffles (message_id, guild_id, channel_id, prize, ends_at, by_user) VALUES ($1, $2, $3, $4, $5, $6)', [msg.id, gid, ch.id, prize, ends, by]);
  await require('./scheduler').schedule('staff.raffle', ends, { id: msg.id });
  return { ok: true, url: msg.url };
}
async function join(interaction) {
  const id = interaction.message.id;
  const r = (await query(`UPDATE raffles SET people = array_append(people, $2) WHERE message_id = $1 AND NOT ($2 = ANY(people)) AND ends_at > now() RETURNING people`, [id, interaction.user.id])).rows[0];
  if (!r) return interaction.reply({ content: '🎟️ You\'re already in (or it has ended). Good luck!', flags: 64 });
  return interaction.update({ components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('raffle:join').setLabel(`Join · ${r.people.length}`).setEmoji('🎟️').setStyle(ButtonStyle.Success))] });
}
async function draw(client, id) {
  const r = (await query("UPDATE raffles SET done = true WHERE message_id = $1 AND NOT done RETURNING *", [id])).rows[0];
  if (!r) return;
  const ch = await client.channels.fetch(r.channel_id).catch(() => null);
  const msg = await ch?.messages.fetch(r.message_id).catch(() => null);
  if (!r.people.length) {
    await query('UPDATE cafes SET till = till + $2 WHERE guild_id = $1', [r.guild_id, r.prize]);
    await msg?.edit({ content: `🎟️ **The raffle ended with nobody in it.** The ${r.prize} credits went back to the till.`, components: [] }).catch(() => {});
    return;
  }
  const win = r.people[Math.floor(Math.random() * r.people.length)];
  await query(`INSERT INTO wallets (guild_id, user_id, credits) VALUES ($1, $2, $3) ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $3`, [WORLD, win, r.prize]);
  await msg?.edit({ content: `🎟️ **Raffle: <@${win}> won ${r.prize} credits!**\n-# ${r.people.length} people joined · thank you all ☕`, components: [], allowedMentions: { parse: [] } }).catch(() => {});
  await ch?.send({ content: `🎉 Congratulations <@${win}>! **+${r.prize} credits** from the raffle`, allowedMentions: { users: [win] } }).catch(() => {});
}

function setup() {
  query('SELECT guild_id, xp_boost_until FROM cafes WHERE xp_boost_until > now()').then((r) => r.rows.forEach((x) => boosts.set(x.guild_id, new Date(x.xp_boost_until).getTime()))).catch(() => {});
  const sch = require('./scheduler');
  sch.on('staff.raffle', (client, { id }) => draw(client, id));
  sch.on('staff.party', (client, { gid, by, minutes }) => party(client, gid, by, minutes));
}

module.exports = { setLaunch, xpX, party, doubleXp, raffle, join, draw, setup };
