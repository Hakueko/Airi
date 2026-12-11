// /table: sit at one of the café's tables. Sharing a table with someone gives +10% XP while you chat.
const { SlashCommandBuilder, MessageFlags, ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle, Events } = require('discord.js');
const { query } = require('../../db');
const { Routes } = require('discord.js');
const { getCafe, closedText } = require('../../lib/cafe');

// Opens the café Activity (Discord asks to pick or join a voice channel if needed)
async function launchActivity(interaction) {
  try {
    await interaction.client.rest.post(Routes.interactionCallback(interaction.id, interaction.token), { body: { type: 12 } });
  } catch (err) {
    console.warn('[table] launch activity:', err.message);
    await interaction.reply({ content: "🏠 The café can't open here yet. Activities may not be turned on for this app.", flags: MessageFlags.Ephemeral }).catch(() => {});
  }
}

const seats = require('../../lib/seats');

async function byArea(guildId) {
  const by = seats.AREAS.map(() => []);
  for (const r of await seats.taken(guildId)) by[seats.AREA_OF[r.seat]]?.push(r.user_id);
  return by;
}

async function view(guildId, userId, note = '') {
  const by = await byArea(guildId);
  const mine = by.findIndex((list) => list.includes(userId));
  const busy = seats.AREAS.map((a, i) => ({ a, i, n: by[i].length })).filter((x) => x.n);
  const lines = busy.length
    ? busy.map(({ a, i }) => `${a.emoji} **${a.name}** · ${by[i].map((u) => `<@${u}>`).join(' ')}`)
    : ['*Every seat is free. Be the first to sit down!*'];
  return {
    content: [
      '## 🪑 Tables',
      ...lines,
      '',
      mine >= 0 ? `-# You're at **${seats.AREAS[mine].name}**${by[mine].length > 1 ? ' · +10% XP while you chat together ✨' : '. Invite someone to join you for +10% XP!'}` : '-# Sit with someone for **+10% XP** while you chat. Seats last 2 hours.',
      '-# Press **Open the café** to see everyone in the café and pick your exact seat.',
      note ? `-# ${note}` : '',
    ].filter(Boolean).join('\n'),
    components: [
      new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('table:sit').setPlaceholder('Sit at…')
        .addOptions(seats.AREAS.map((a, i) => ({ label: a.name, value: String(i), emoji: a.emoji, description: `${by[i].length}/${seats.SEATS_IN[i].length} seats taken`, default: i === mine })))),
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('table:open').setLabel('Open the café').setEmoji('🏠').setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId('table:leave').setLabel('Get up').setEmoji('🚶').setStyle(ButtonStyle.Secondary).setDisabled(mine < 0),
      ),
    ],
    allowedMentions: { parse: [] },
  };
}

// Says hi in the café channel when you join someone
async function joined(client, guildId, userId, res) {
  if (!res.ok || !res.others.length) return;
  const cafe = await getCafe(guildId);
  const ch = cafe.channel_id ? await client.channels.fetch(cafe.channel_id).catch(() => null) : null;
  await ch?.send({ content: `-# ${res.area.emoji} <@${userId}> joined ${res.others.map((u) => `<@${u}>`).join(' and ')} at ${res.area.name.toLowerCase()}`, allowedMentions: { parse: [] } }).catch(() => {});
}

// Now and then Airi mentions a busy table (no pings)
async function ambient(client) {
  const r = await query(
    `SELECT s.guild_id, s.table_no, array_agg(s.user_id) AS users, c.channel_id FROM table_seats s
     JOIN cafes c ON c.guild_id = s.guild_id AND c.is_open AND c.channel_id IS NOT NULL
     WHERE s.seat IS NOT NULL AND s.sat_at > now() - interval '1 hour' GROUP BY s.guild_id, s.table_no, c.channel_id HAVING count(*) >= 2`);
  for (const t of r.rows) {
    if (Math.random() > 0.25) continue;
    const ch = await client.channels.fetch(t.channel_id).catch(() => null);
    const T = seats.AREAS[t.table_no];
    if (!T) continue;
    await ch?.send({ content: `-# ${T.emoji} At ${T.name.toLowerCase()}, ${t.users.map((u) => `<@${u}>`).join(' and ')} are ${T.vibe}`, allowedMentions: { parse: [] } }).catch(() => {});
  }
}

module.exports = {
  view, joined,
  seatTogether: seats.seatTogether, // used by coffee dates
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
      if (action === 'open') return launchActivity(interaction);
      await interaction.deferUpdate();
      const gid = interaction.guildId;
      const uid = interaction.user.id;
      if (action === 'leave') {
        await seats.leave(gid, uid);
        return interaction.editReply(await view(gid, uid, 'You got up and stretched 🚶'));
      }
      const res = await seats.sit(gid, uid, { area: Number(interaction.values[0]) });
      if (!res.ok) return interaction.editReply(await view(gid, uid, res.why));
      await joined(interaction.client, gid, uid, res);
      return interaction.editReply(await view(gid, uid, `You sat down at **${res.area.name}**.`));
    },
  },

  setup(client) {
    client.once(Events.ClientReady, () => setInterval(() => ambient(client).catch((e) => console.error('[tables]', e.message)), 40 * 60e3));
  },
};
