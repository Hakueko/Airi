// /festival: what's on now (drinks, the café goal, your progress), and the daily check that announces a new one
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { card, bar } = require('../../lib/ui');
const { colors } = require('../../config');
const { getCafe, closedText, priceFor } = require('../../lib/cafe');
const festival = require('../../lib/festival');
const scheduler = require('../../lib/scheduler');
const { query } = require('../../db');

const fmt = (d) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });

// The next festival on the calendar (for when none is on)
function upcoming(now = new Date()) {
  const list = Object.values(festival.FESTIVALS).map((f) => {
    let d = new Date(Date.UTC(now.getUTCFullYear(), f.from[0] - 1, f.from[1]));
    if (d < now) d = new Date(Date.UTC(now.getUTCFullYear() + 1, f.from[0] - 1, f.from[1]));
    return { f, d };
  });
  return list.sort((a, b) => a.d - b.d)[0];
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('festival')
    .setDescription('The seasonal festival: special drinks, a café goal and a badge 🎄')
    .setDMPermission(false),

  async execute(interaction) {
    const cafe = await getCafe(interaction.guildId);
    if (!cafe.is_open) return interaction.reply({ content: closedText, flags: MessageFlags.Ephemeral });
    const p = await festival.progress(interaction.guildId, interaction.user.id);
    if (!p) {
      const n = upcoming();
      return interaction.reply({ content: `🗓️ No festival right now. Next up: ${n.f.emoji} **${n.f.name}** on ${fmt(n.d)}!`, flags: MessageFlags.Ephemeral });
    }
    const f = p.festival;
    const gid = interaction.guildId;
    const e = card(colors.main).setTitle(`${f.emoji} ${f.name} festival`)
      .setDescription([
        f.intro,
        '',
        ...f.items.map((i) => `${i.emoji} **${i.name}** · \`${priceFor(i, gid)}\``),
        '',
        `**Café goal** ${bar(Math.min(p.served, f.goal), f.goal)} \`${Math.min(p.served, f.goal)}/${f.goal}\`${p.done ? ' 🎆 reached!' : ''}`,
        `**You** ${p.mine >= p.personal ? `✅ ${f.emoji} badge earned` : `${p.mine}/${p.personal} festival drinks for the badge`}`,
      ].join('\n'))
      .setFooter({ text: `Until ${fmt(f.end)} · order with /order · everyone who helps reach the goal gets ${festival.REWARD.credits} credits` });
    const pic = f.items[0] && require('../../lib/housedrinks').bannerFile(f.items[0].id);
    return interaction.reply({ embeds: [pic ? e.setImage(`attachment://${f.items[0].id}.png`) : e], files: pic ? [pic] : [], flags: MessageFlags.Ephemeral });
  },

  async setup() {
    const tomorrow = () => { const d = new Date(); d.setUTCHours(24, 5, 0, 0); return d; };
    scheduler.on('festival.daily', async (client) => {
      try { await festival.announceStart(client); } finally { await scheduler.schedule('festival.daily', tomorrow()); }
    });
    const has = await query("SELECT 1 FROM jobs WHERE kind = 'festival.daily' AND NOT done LIMIT 1").catch(() => null);
    if (has && !has.rowCount) await scheduler.schedule('festival.daily', new Date(Date.now() + 60e3)); // first run a minute after start
  },
};
