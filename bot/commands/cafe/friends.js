// /friends (v1.3): friends in the Airi world, across every server. Friends see each other in /friends list
// (where they last played, their level and licence), can visit each other's home café and send postcards.
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const { query } = require('../../db');
const notes = require('../../lib/notes');
const { anywhere } = require('../../lib/install');

const eph = MessageFlags.Ephemeral;
const MAX = 100;

async function list(uid) {
  return (await query(`SELECT CASE WHEN a = $1 THEN b ELSE a END AS other, since FROM friends
    WHERE (a = $1 OR b = $1) AND state = 'friends' ORDER BY since`, [uid])).rows;
}
async function asked(uid) {
  return (await query("SELECT a FROM friends WHERE b = $1 AND state = 'asked' ORDER BY since", [uid])).rows.map((r) => r.a);
}
async function areFriends(x, y) {
  return (await query("SELECT 1 FROM friends WHERE ((a = $1 AND b = $2) OR (a = $2 AND b = $1)) AND state = 'friends'", [x, y])).rowCount > 0;
}

async function add(client, from, to) {
  if (to.bot || to.id === from.id) return '🫂 Pick someone else!';
  if (await areFriends(from.id, to.id)) return `🫂 You and <@${to.id}> are already friends.`;
  if ((await list(from.id)).length >= MAX) return `🫂 You have ${MAX} friends already, wow!`;
  // they already asked you: that's a yes
  const theirs = (await query("UPDATE friends SET state = 'friends', since = now() WHERE a = $2 AND b = $1 AND state = 'asked' RETURNING 1", [from.id, to.id])).rowCount;
  if (theirs) { await welcome(from.id, to.id); return `🫂 **You and <@${to.id}> are friends now!**`; }
  const r = await query("INSERT INTO friends (a, b) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING 1", [from.id, to.id]);
  if (!r.rowCount) return `🫂 You already asked <@${to.id}> · waiting for them.`;
  await notes.add(to.id, `🫂 ${from.globalName ?? from.username} would like to be friends · **/friends requests**`);
  void client;
  return `🫂 **Asked <@${to.id}> to be friends** · they'll see it next time they use Airi`;
}
async function welcome(a, b) {
  for (const u of [a, b]) require('../../lib/achieve').bump(u, 'friends', 1).catch(() => {});
  await notes.add(a, `🫂 <@${b}> and you are friends now!`);
}

module.exports = {
  data: anywhere(new SlashCommandBuilder()
    .setName('friends')
    .setDescription('Your friends in the Airi world 🫂')
    .addSubcommand((s) => s.setName('list').setDescription('Your friends, everywhere'))
    .addSubcommand((s) => s.setName('add').setDescription('Ask someone to be friends').addUserOption((o) => o.setName('user').setDescription('Who').setRequired(true)))
    .addSubcommand((s) => s.setName('requests').setDescription('People who asked to be your friend'))
    .addSubcommand((s) => s.setName('remove').setDescription('Stop being friends').addUserOption((o) => o.setName('user').setDescription('Who').setRequired(true)))),

  areFriends, add, list,

  async execute(interaction) {
    const sub = interaction.options.getSubcommand(false) ?? 'list';
    const uid = interaction.user.id;
    if (sub === 'add') return interaction.reply({ content: await add(interaction.client, interaction.user, interaction.options.getUser('user')), flags: eph, allowedMentions: { parse: [] } });
    if (sub === 'remove') {
      const o = interaction.options.getUser('user');
      const r = await query('DELETE FROM friends WHERE (a = $1 AND b = $2) OR (a = $2 AND b = $1)', [uid, o.id]);
      return interaction.reply({ content: r.rowCount ? `🍂 You and <@${o.id}> aren't friends anymore.` : `🫂 You and <@${o.id}> weren't friends.`, flags: eph, allowedMentions: { parse: [] } });
    }
    if (sub === 'requests') {
      const who = await asked(uid);
      if (!who.length) return interaction.reply({ content: '🫂 No friend requests right now.', flags: eph });
      return interaction.reply({
        content: `🫂 **Friend requests** · ${who.length}\n${who.slice(0, 5).map((u) => `-# <@${u}>`).join('\n')}`,
        components: who.slice(0, 5).map((u) => new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId(`friend:yes:${u}`).setLabel('Accept').setEmoji('🫂').setStyle(ButtonStyle.Success),
          new ButtonBuilder().setCustomId(`friend:no:${u}`).setLabel('No thanks').setStyle(ButtonStyle.Secondary))),
        flags: eph, allowedMentions: { parse: [] },
      });
    }
    await interaction.deferReply({ flags: eph });
    const fr = await list(uid);
    const pending = (await asked(uid)).length;
    if (!fr.length) return interaction.editReply(`🫂 **No friends yet**\n-# ask someone with **/friends add** · friends can visit your home café and send you postcards${pending ? `\n-# 📬 ${pending} request${pending === 1 ? '' : 's'} waiting: **/friends requests**` : ''}`);
    const info = (await query(`SELECT w.user_id, w.level, l.number, l.tier,
        (SELECT g.guild_id FROM branch_members g WHERE g.user_id = w.user_id ORDER BY g.last_seen DESC LIMIT 1) AS gid,
        (SELECT max(g.last_seen) FROM branch_members g WHERE g.user_id = w.user_id) AS seen
      FROM wallets w LEFT JOIN licences l ON l.user_id = w.user_id WHERE w.guild_id = '0' AND w.user_id = ANY($1)`, [fr.map((f) => f.other)])).rows;
    const by = new Map(info.map((r) => [r.user_id, r]));
    const lines = fr.sort((x, y) => new Date(by.get(y.other)?.seen ?? 0) - new Date(by.get(x.other)?.seen ?? 0)).slice(0, 20).map((f) => {
      const r = by.get(f.other) ?? {};
      const g = r.gid ? interaction.client.guilds.cache.get(r.gid)?.name : null;
      return `-# <@${f.other}> · level ${r.level ?? 1}${r.number ? ` · 🪪 #${String(r.number).padStart(4, '0')}` : ''}${r.seen ? ` · seen <t:${Math.floor(new Date(r.seen).getTime() / 1000)}:R>${g ? ` at ${g}` : ''}` : ''}`;
    });
    return interaction.editReply({ content: [`🫂 **Your friends** · ${fr.length}`, ...lines, fr.length > 20 ? `-# …and ${fr.length - 20} more` : '', pending ? `-# 📬 ${pending} request${pending === 1 ? '' : 's'} waiting: **/friends requests**` : ''].filter(Boolean).join('\n'), allowedMentions: { parse: [] } });
  },

  components: {
    friend: async (interaction, [action, other]) => {
      const uid = interaction.user.id;
      if (action === 'yes') {
        const r = (await query("UPDATE friends SET state = 'friends', since = now() WHERE a = $1 AND b = $2 AND state = 'asked' RETURNING 1", [other, uid])).rowCount;
        if (r) await welcome(other, uid);
        return interaction.update({ content: r ? `🫂 **You and <@${other}> are friends now!**` : '🫂 That request is gone.', components: [], allowedMentions: { parse: [] } });
      }
      if (action === 'no') {
        await query("DELETE FROM friends WHERE a = $1 AND b = $2 AND state = 'asked'", [other, uid]);
        return interaction.update({ content: '🍃 Okay, no worries.', components: [] });
      }
      if (action === 'ask') return interaction.reply({ content: await add(interaction.client, interaction.user, await interaction.client.users.fetch(other)), flags: eph, allowedMentions: { parse: [] } });
      return interaction.deferUpdate();
    },
  },
};
