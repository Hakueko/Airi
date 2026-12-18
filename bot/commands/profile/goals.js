// /goals (v1.1): three small goals a day, and your collections in this café
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { WORLD } = require('../../lib/world'); // v1.3: players, pets, badges… are global
const { query } = require('../../db');
const goals = require('../../lib/goals');
const { ITEMS } = require('../../lib/cafe');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('goals')
    .setDescription('Today\'s cozy goals and your collections 🎯')
    .setDMPermission(false),

  async execute(interaction) {
    const gid = interaction.guildId; const uid = interaction.user.id;
    const g = await goals.get(gid, uid);
    const done = g.goals.filter((x) => x.have >= x.need).length;
    const midnight = new Date(); midnight.setUTCHours(24, 0, 0, 0);
    const [tried, met, pets, lab] = await Promise.all([
      query("SELECT count(DISTINCT item)::int AS n FROM orders WHERE guild_id = $1 AND (user_id = $2 OR for_user = $2) AND status = 'served'", [gid, uid]),
      query('SELECT count(*) FILTER (WHERE hearts > 0)::int AS met, count(*) FILTER (WHERE hearts >= 10)::int AS best FROM npc_hearts WHERE guild_id = $1 AND user_id = $2', [WORLD, uid]),
      query('SELECT COALESCE(array_length(souvenirs, 1), 0) AS n, trips FROM pets WHERE guild_id = $1 AND user_id = $2', [WORLD, uid]),
      query('SELECT count(*)::int AS n FROM discovered WHERE guild_id = $1', [gid]),
    ]);
    const menuSize = ITEMS.length + require('../../lib/lab').SECRETS.length;
    const lines = [
      `🎯 **Today's goals** · ${done}/3 done`,
      `-# +${goals.REWARD.credits} credits and ${goals.REWARD.xp} XP each · +${goals.REWARD.bonus} bonus for all three · new goals <t:${Math.floor(midnight / 1000)}:R>`,
      ...g.goals.map((x) => `${x.have >= x.need ? '✅' : '⬜'} ${goals.GOALS[x.key].emoji} ${goals.GOALS[x.key].text} · ${x.have}/${x.need}`),
      '📚 **Your collections**',
      `-# ☕ drinks tried ${tried.rows[0].n}/${menuSize} · 🪑 regulars befriended ${met.rows[0].met}/10 · 💞 best friends ${met.rows[0].best} · 🧪 secret drinks in this café ${lab.rows[0].n}/13 · 🧭 pet souvenirs ${pets.rows[0]?.n ?? 0}`,
    ];
    return interaction.reply({ content: lines.join('\n'), flags: MessageFlags.Ephemeral });
  },
};
