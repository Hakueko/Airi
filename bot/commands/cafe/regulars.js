// /regulars (v1.1): the café's regulars, how well you know each one, their story, talk and gifts.
// setup(): regulars walk in now and then (only in cafés where people were around lately).
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, MessageFlags, Events } = require('discord.js');
const { WORLD } = require('../../lib/world'); // v1.3: players, pets, badges… are global
const { query } = require('../../db');
const { ITEM, getCafe, closedText } = require('../../lib/cafe');
const npcs = require('../../lib/npcs');
const scheduler = require('../../lib/scheduler');
const { NPC, MAX_HEARTS, STORY_AT } = npcs;

const PARTS = { morning: 'mornings', afternoon: 'afternoons', evening: 'evenings', night: 'late at night' };
const ART = { heart: '🤍', leaf: '🌿', swan: '🦢', tulip: '🌷', bear: '🐻' };
const when = (n) => (n.weather ? 'only when it rains or snows' : n.parts.map((p) => PARTS[p]).join(' and '));

async function list(gid, uid, cafe) {
  const known = await npcs.known(gid, uid);
  const lines = [
    `🪑 **The regulars** · ${cafe.name}`,
    '-# they walk in on their own and order · serve them, chat with them and bring gifts to get to know them',
  ];
  for (const k of known) {
    const n = NPC[k.npc];
    lines.push(`${n.emoji} **${n.name}** · ${n.title} · ❤️ ${k.hearts}/${MAX_HEARTS}`);
  }
  if (!known.length) lines.push('-# nobody has visited yet · they come in when the café is lively, so order something and they\'ll follow');
  const missing = npcs.KEYS.filter((k) => require('../../lib/town').EFFECTS.npcOk(gid, k)).length - known.length;
  if (known.length && missing > 0) lines.push(`-# ${missing} more regular${missing === 1 ? ' hasn\'t' : 's haven\'t'} visited yet`);
  const rows = known.length ? [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('regulars:open').setPlaceholder('Visit a regular…')
    .addOptions(known.map((k) => ({ label: NPC[k.npc].name, value: k.npc, emoji: NPC[k.npc].emoji, description: `${NPC[k.npc].title} · ❤️ ${k.hearts}/${MAX_HEARTS}` }))))] : [];
  return { content: lines.join('\n'), components: rows, allowedMentions: { parse: [] } };
}

async function profile(gid, uid, key, note = '') {
  const n = NPC[key];
  const h = await npcs.hearts(gid, uid, key);
  const story = n.story.map((t, i) => (h.hearts >= STORY_AT[i] ? `> ${t}` : `-# 🔒 chapter ${i + 1} at ❤️ ${STORY_AT[i]}`));
  const lines = [
    note,
    `${n.emoji} **${n.name}** · ${n.title}`,
    `-# ${n.about}`,
    `-# loves ${n.favs.map((id) => ITEM[id]?.name).filter(Boolean).join(' and ')} · favourite latte art: ${ART[n.pattern]} ${n.pattern} · comes ${when(n)}`,
    `${npcs.heartsBar(h.hearts)} ${h.hearts}/${MAX_HEARTS}${h.served ? ` · you served them ${h.served}×` : ''}`,
    '**Their story**', ...story,
    ...require('../../lib/club').chaptersOf(key).map((t) => `> ${t}\n-# ✍️ written by the story club`),
  ].filter(Boolean);
  const tray = (await query('SELECT id, item FROM tray WHERE guild_id = $1 AND user_id = $2 AND expires_at > now() ORDER BY expires_at LIMIT 10', [gid, uid])).rows;
  const rows = [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`regulars:talk:${key}`).setLabel('Chat').setEmoji('💬').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('regulars:back').setLabel('All regulars').setEmoji('🪑').setStyle(ButtonStyle.Secondary))];
  if (tray.length) {
    rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`regulars:gift:${key}`).setPlaceholder('🎁 Give them something from your tray…')
      .addOptions(tray.map((t) => ({ label: ITEM[t.item]?.name ?? t.item, value: String(t.id), emoji: ITEM[t.item]?.emoji, description: n.favs.includes(t.item) ? 'their favourite! ❤️ +2' : '❤️ +1' })))));
  }
  return { content: lines.join('\n').slice(0, 1990), components: rows, allowedMentions: { parse: [] } };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('regulars')
    .setDescription('The café\'s regulars: their stories, how well you know them, chat and gifts 🪑')
    .setDMPermission(false),

  async execute(interaction) {
    const cafe = await getCafe(interaction.guildId);
    if (!cafe.is_open) return interaction.reply({ content: closedText, flags: MessageFlags.Ephemeral });
    return interaction.reply({ ...await list(interaction.guildId, interaction.user.id, cafe), flags: MessageFlags.Ephemeral });
  },

  components: {
    regulars: async (interaction, [action, key]) => {
      const gid = interaction.guildId; const uid = interaction.user.id;
      if (action === 'back') return interaction.update(await list(gid, uid, await getCafe(gid)));
      if (action === 'open') return interaction.update(await profile(gid, uid, interaction.values[0]));
      if (!NPC[key]) return interaction.update({ content: 'Hmm, they left.', components: [] });
      const seen = await query('SELECT 1 FROM npc_state WHERE guild_id = $1 AND npc = $2', [gid, key]);
      if (!seen.rowCount) return interaction.update({ content: `${NPC[key].emoji} ${NPC[key].name} hasn't visited this café yet.`, components: [] });
      if (action === 'talk') {
        const r = await npcs.talk(gid, uid, key);
        require('../../lib/goals').bump(gid, uid, 'talk').catch(() => {});
        return interaction.update(await profile(gid, uid, key, `${r.text}${r.unlocked?.length ? '\n-# 📖 a new chapter of their story is unlocked!' : ''}`));
      }
      if (action === 'gift') {
        const r = await npcs.gift(gid, uid, key, Number(interaction.values[0]));
        return interaction.update(await profile(gid, uid, key, `${r.text}${r.unlocked?.length ? '\n-# 📖 a new chapter of their story is unlocked!' : ''}`));
      }
      return interaction.deferUpdate();
    },
  },

  async setup(client) {
    // People being around keeps the regulars coming (a quiet server doesn't get visitors talking to nobody)
    client.on(Events.MessageCreate, (m) => { if (m.inGuild() && !m.author.bot) npcs.touch(m.guildId); });
    client.on(Events.InteractionCreate, (i) => { if (i.inGuild()) npcs.touch(i.guildId); });
    const next = () => new Date(Date.now() + npcs.RULES.tickMin * 60e3);
    scheduler.on('regulars.tick', async (c) => {
      try { await npcs.tick(c); } finally { await scheduler.schedule('regulars.tick', next()); }
    });
    const has = await query("SELECT 1 FROM jobs WHERE kind = 'regulars.tick' AND NOT done LIMIT 1").catch(() => null);
    if (has && !has.rowCount) await scheduler.schedule('regulars.tick', next());
  },
};
