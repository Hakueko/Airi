// /table: sit at one of the café's tables. Sharing a table with someone gives +10% XP while you chat.
const { SlashCommandBuilder, MessageFlags, ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle, Events } = require('discord.js');
const { query } = require('../../db');
const { getCafe, closedText } = require('../../lib/cafe');

const TABLES = [
  { name: 'Window seat', emoji: '🪟', vibe: 'watching the snow fall' },
  { name: 'Fireplace corner', emoji: '🔥', vibe: 'warming their hands by the fire' },
  { name: 'Big wooden table', emoji: '🪵', vibe: 'sharing stories over warm drinks' },
  { name: 'Cozy booth', emoji: '🛋️', vibe: 'whispering and giggling in the booth' },
  { name: 'Counter stools', emoji: '🪑', vibe: 'chatting with the baristas' },
  { name: 'Bookshelf nook', emoji: '📚', vibe: 'reading quietly side by side' },
];
const STAY_H = 2;

async function seats(guildId) {
  const r = await query(
    `SELECT user_id, table_no FROM table_seats WHERE guild_id = $1 AND sat_at > now() - make_interval(hours => $2) ORDER BY sat_at`,
    [guildId, STAY_H]);
  const by = TABLES.map(() => []);
  for (const s of r.rows) by[s.table_no]?.push(s.user_id);
  return by;
}

async function view(guildId, userId, note = '') {
  const by = await seats(guildId);
  const mine = by.findIndex((list) => list.includes(userId));
  const lines = TABLES.map((t, i) => `${t.emoji} **${t.name}** ${by[i].length ? `· ${by[i].map((u) => `<@${u}>`).join(' ')}` : '· *free*'}`);
  return {
    content: [
      '## 🪑 Tables',
      ...lines,
      '',
      mine >= 0 ? `-# You're at the **${TABLES[mine].name}**${by[mine].length > 1 ? ' · +10% XP while you chat together ✨' : '. Invite someone to join you for +10% XP!'}` : '-# Sit with someone for **+10% XP** while you chat. Seats last 2 hours.',
      note ? `-# ${note}` : '',
    ].filter(Boolean).join('\n'),
    components: [
      new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('table:sit').setPlaceholder('Sit at…')
        .addOptions(TABLES.map((t, i) => ({ label: t.name, value: String(i), emoji: t.emoji, description: `${by[i].length} sitting`, default: i === mine })))),
      new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('table:leave').setLabel('Get up').setEmoji('🚶').setStyle(ButtonStyle.Secondary).setDisabled(mine < 0)),
    ],
    allowedMentions: { parse: [] },
  };
}

// Now and then Airi mentions a busy table (no pings)
async function ambient(client) {
  const r = await query(
    `SELECT s.guild_id, s.table_no, array_agg(s.user_id) AS users, c.channel_id FROM table_seats s
     JOIN cafes c ON c.guild_id = s.guild_id AND c.is_open AND c.channel_id IS NOT NULL
     WHERE s.sat_at > now() - interval '1 hour' GROUP BY s.guild_id, s.table_no, c.channel_id HAVING count(*) >= 2`);
  for (const t of r.rows) {
    if (Math.random() > 0.25) continue;
    const ch = await client.channels.fetch(t.channel_id).catch(() => null);
    const T = TABLES[t.table_no];
    await ch?.send({ content: `-# ${T.emoji} At the ${T.name.toLowerCase()}, ${t.users.map((u) => `<@${u}>`).join(' and ')} are ${T.vibe}`, allowedMentions: { parse: [] } }).catch(() => {});
  }
}

module.exports = {
  TABLES,
  seatTogether: async (guildId, users) => { // used by coffee dates
    const by = await seats(guildId);
    const free = by.findIndex((l) => l.length === 0);
    const n = free >= 0 ? free : 2;
    for (const u of users) {
      await query(`INSERT INTO table_seats (guild_id, user_id, table_no) VALUES ($1, $2, $3)
        ON CONFLICT (guild_id, user_id) DO UPDATE SET table_no = $3, sat_at = now()`, [guildId, u, n]);
    }
    return TABLES[n];
  },
  data: new SlashCommandBuilder()
    .setName('table')
    .setDescription('Sit at a table in the café; sitting together gives bonus XP 🪑')
    .setDMPermission(false),

  async execute(interaction) {
    const cafe = await getCafe(interaction.guildId);
    if (!cafe.is_open) return interaction.reply({ content: closedText, flags: MessageFlags.Ephemeral });
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await interaction.editReply(await view(interaction.guildId, interaction.user.id));
  },

  components: {
    table: async (interaction, [action]) => {
      await interaction.deferUpdate();
      const gid = interaction.guildId;
      const uid = interaction.user.id;
      if (action === 'leave') {
        await query('DELETE FROM table_seats WHERE guild_id = $1 AND user_id = $2', [gid, uid]);
        return interaction.editReply(await view(gid, uid, 'You got up and stretched 🚶'));
      }
      const n = Number(interaction.values[0]);
      if (!TABLES[n]) return;
      await query(`INSERT INTO table_seats (guild_id, user_id, table_no) VALUES ($1, $2, $3)
        ON CONFLICT (guild_id, user_id) DO UPDATE SET table_no = $3, sat_at = now()`, [gid, uid, n]);
      const cafe = await getCafe(gid);
      const others = (await seats(gid))[n].filter((u) => u !== uid);
      if (others.length && cafe.channel_id) {
        const ch = await interaction.client.channels.fetch(cafe.channel_id).catch(() => null);
        await ch?.send({ content: `-# ${TABLES[n].emoji} <@${uid}> joined ${others.map((u) => `<@${u}>`).join(' and ')} at the ${TABLES[n].name.toLowerCase()}`, allowedMentions: { parse: [] } }).catch(() => {});
      }
      return interaction.editReply(await view(gid, uid, `You sat down at the **${TABLES[n].name}**.`));
    },
  },

  setup(client) {
    client.once(Events.ClientReady, () => setInterval(() => ambient(client).catch((e) => console.error('[tables]', e.message)), 40 * 60e3));
  },
};
