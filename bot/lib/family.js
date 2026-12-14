// Café families: adopt someone as your kid (bonds kind 'child': a = parent, b = kid).
// If you're married, your partner is the kid's parent too. One family per kid, up to 6 kids.
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const { query } = require('../db');
const bonds = require('./bonds');
const { boardCard, seasonal, clean } = require('./boardcard');

const RULES = { maxKids: 6, askMin: 10 };

async function parentIds(gid, uid) {
  const direct = (await query("SELECT a FROM bonds WHERE guild_id = $1 AND kind = 'child' AND b = $2", [gid, uid])).rows.map((r) => r.a);
  const out = [...direct];
  for (const p of direct) { const pp = await bonds.partnerOf(gid, p); if (pp && !out.includes(pp.id)) out.push(pp.id); }
  return out;
}
async function kidIds(gid, uid) {
  const partner = await bonds.partnerOf(gid, uid);
  const r = await query("SELECT b FROM bonds WHERE guild_id = $1 AND kind = 'child' AND a = ANY($2::text[]) ORDER BY since", [gid, `{${[uid, partner?.id].filter(Boolean).join(',')}}`]);
  return [...new Set(r.rows.map((x) => x.b))];
}
async function siblingIds(gid, uid) {
  const out = new Set();
  for (const p of (await query("SELECT a FROM bonds WHERE guild_id = $1 AND kind = 'child' AND b = $2", [gid, uid])).rows) {
    for (const k of await kidIds(gid, p.a)) if (k !== uid) out.add(k);
  }
  return [...out];
}
// Is x somewhere above y (parent, grandparent…)?
async function isAncestor(gid, x, y, depth = 0) {
  if (depth > 6) return false;
  for (const p of await parentIds(gid, y)) { if (p === x || await isAncestor(gid, x, p, depth + 1)) return true; }
  return false;
}

async function blocked(gid, parent, kid) {
  const partner = await bonds.partnerOf(gid, parent);
  if (partner?.id === kid) return 'You can\'t adopt your partner! 💍';
  if ((await query("SELECT 1 FROM bonds WHERE guild_id = $1 AND kind = 'child' AND b = $2", [gid, kid])).rowCount) return 'They\'re already part of a family here.';
  if ((await kidIds(gid, parent)).length >= RULES.maxKids) return `Your family already has ${RULES.maxKids} kids, the house is full!`;
  if (await isAncestor(gid, kid, parent)) return 'You can\'t adopt someone from higher up in your own family tree! 🌳';
  return null;
}

async function ask(interaction, target) {
  const me = interaction.user;
  if (target.bot) return interaction.reply({ content: '🤖 Bots already have a family (the server racks).', flags: MessageFlags.Ephemeral });
  if (target.id === me.id) return interaction.reply({ content: '👪 You can\'t adopt yourself!', flags: MessageFlags.Ephemeral });
  const no = await blocked(interaction.guildId, me.id, target.id);
  if (no) return interaction.reply({ content: `👪 ${no}`, flags: MessageFlags.Ephemeral });
  const partner = await bonds.partnerOf(interaction.guildId, me.id);
  const id = (a) => `fam:${a}:${me.id}:${target.id}:${Date.now()}`;
  return interaction.reply({
    content: `👪 <@${target.id}>, **${interaction.member.displayName}**${partner ? ` and <@${partner.id}>` : ''} would love to adopt you into their café family!`,
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(id('yes')).setLabel('Yes, join the family').setEmoji('🏡').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(id('no')).setLabel('No thanks').setStyle(ButtonStyle.Secondary))],
    allowedMentions: { users: [target.id] },
  });
}

async function onButton(interaction, [answer, parent, kid, at]) {
  if (answer === 'leave' || answer === 'stay') return null; // handled by the command
  if (interaction.user.id !== kid) return interaction.reply({ content: 'Only the person who was asked can answer 👪', flags: MessageFlags.Ephemeral });
  if (Date.now() - Number(at) > RULES.askMin * 60e3) return interaction.update({ content: '⌛ That question expired. Ask again!', components: [] });
  if (answer === 'no') return interaction.update({ content: `👪 <@${kid}> said no thanks. Still friends!`, components: [], allowedMentions: { parse: [] } });
  const no = await blocked(interaction.guildId, parent, kid);
  if (no) return interaction.update({ content: `👪 ${no.replace('Your family', 'That family').replace('You can\'t', 'Can\'t')}`, components: [] });
  await query("INSERT INTO bonds (guild_id, a, b, kind) VALUES ($1, $2, $3, 'child') ON CONFLICT DO NOTHING", [interaction.guildId, parent, kid]);
  return interaction.update({ content: `🏡 <@${parent}> adopted <@${kid}>! Welcome to the family.\n-# See the family photo with /family view`, components: [], allowedMentions: { parse: [] } });
}

// The family photo: you (framed on the counter) and the tree on the chalkboard
async function card(guild, userId) {
  const gid = guild.id;
  const partner = await bonds.partnerOf(gid, userId);
  const [parents, kids, sibs] = await Promise.all([parentIds(gid, userId), kidIds(gid, userId), siblingIds(gid, userId)]);
  const ids = [...new Set([userId, partner?.id, ...parents, ...kids].filter(Boolean))];
  const people = new Map();
  for (const id of ids) {
    const m = await guild.members.fetch(id).catch(() => null);
    people.set(id, { name: m?.displayName ?? 'someone', avatar: (m ?? null)?.displayAvatarURL?.({ extension: 'png', size: 64 }) });
  }
  const sibNames = [];
  for (const id of sibs.slice(0, 6)) sibNames.push((await guild.members.fetch(id).catch(() => null))?.displayName ?? 'someone');
  const me = people.get(userId);
  const pic = await boardCard(seasonal('cards', 'vote.png'), async (b) => {
    const { LEFT: L, C } = b;
    // the framed photo on the counter
    b.rect(66, 112, 44, 6, 'rgb(70, 44, 28)');                                   // little stand
    b.rect(62, 66, 52, 50, 'rgb(96, 60, 36)'); b.rect(65, 69, 46, 44, 'rgb(236, 224, 200)');
    if (me.avatar) await b.avatar(me.avatar, 68, 71, 40);
    b.text(L - 3, 27, `${clean(me.name, 18)}'s family`, 9, C.warm, 160);
    const row = async (list, y) => {
      const n = list.length; if (!n) return;
      const gap = Math.min(30, 168 / n); const cx = L + 78;
      for (const [i, id] of list.entries()) {
        const x = Math.round(cx - ((n - 1) * gap) / 2 + i * gap);
        const p = people.get(id);
        b.rect(x - 8, y - 1, 16, 16, id === userId ? C.gold : C.chalk);
        if (p.avatar) await b.avatar(p.avatar, x - 7, y, 14);
        b.center(x, y + 20, clean(p.name, 9), 6, id === userId ? C.gold : C.chalk, gap + 4);
      }
    };
    await row(parents, 32);
    if (!parents.length) b.center(L + 78, 42, 'no parents yet', 6, C.dim, 100);
    await row([userId, partner?.id].filter(Boolean), 56);
    await row(kids, 80);
    if (!kids.length) b.center(L + 78, 90, 'no kids yet', 6, C.dim, 100);
    if (sibNames.length) b.text(L - 3, 112, `Siblings: ${sibNames.map((s) => clean(s, 10)).join(', ')}`, 6, C.dim, 170);
  }, 'family.png').catch(() => null);
  return { pic, partner, parents, kids, sibs, people, sibNames };
}

module.exports = { RULES, parentIds, kidIds, siblingIds, blocked, ask, onButton, card };
