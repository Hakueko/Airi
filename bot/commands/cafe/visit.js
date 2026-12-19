// /visit (v1.3): visit another server's café in the Airi world, without leaving yours. You get a passport stamp,
// a welcome drink and a little thank-you; the café you visit sees a cozy line in its café news (if it allows
// visitors). Sister cafés give a double welcome. Admins link sister cafés with /visit sister.
const { SlashCommandBuilder, ActionRowBuilder, StringSelectMenuBuilder, MessageFlags, PermissionFlagsBits } = require('discord.js');
const { query } = require('../../db');
const { getCafe, ITEM, dailySpecial } = require('../../lib/cafe');
const sisters = require('../../lib/sisters');
const { anywhere } = require('../../lib/install');

const eph = MessageFlags.Ephemeral;
const GIFT = { credits: 5, xp: 10 };

// Cafés worth visiting: sisters first, then café of the week, then the busiest open cafés this week
async function suggestions(client, here) {
  const out = [];
  const seen = new Set([here]);
  const push = (gid, why) => { if (!gid || seen.has(gid) || !client.guilds.cache.has(gid)) return; seen.add(gid); out.push({ gid, why }); };
  if (here) for (const s of await sisters.of(here)) push(s.other, '💞 sister café');
  const cotw = (await query("SELECT value->>'gid' AS gid FROM bot_state WHERE key = 'cotw'")).rows[0]?.gid;
  if (cotw) push(cotw, '🌟 café of the week');
  const busy = (await query(`SELECT o.guild_id, count(*)::int AS n FROM orders o JOIN cafes c ON c.guild_id = o.guild_id
    WHERE o.status = 'served' AND o.served_at > now() - interval '7 days' AND NOT c.popup AND c.visitors_on
    GROUP BY o.guild_id ORDER BY n DESC LIMIT 15`)).rows;
  for (const b of busy) push(b.guild_id, `☕ ${b.n} cups this week`);
  return out.slice(0, 20);
}

async function visit(client, user, gid, fromGid) {
  const g = client.guilds.cache.get(gid);
  const cafe = g ? await getCafe(gid) : null;
  if (!g || !cafe || cafe.popup || cafe.visitors_on === false) return { error: 'That café isn\'t taking visitors right now.' };
  const first = (await query('INSERT INTO cafe_visits (user_id, guild_id) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING 1', [user.id, gid])).rowCount > 0;
  const sis = fromGid ? await sisters.are(fromGid, gid) : false;
  const special = ITEM[dailySpecial(gid)];
  const drinks = require('../../lib/cafe').ITEMS.filter((i) => i.type === 'drink');
  const drinkId = cafe.welcome_drink && ITEM[cafe.welcome_drink] ? cafe.welcome_drink
    : special?.type === 'drink' ? special.id : drinks[[...gid].reduce((n, ch) => n + ch.charCodeAt(0), new Date().getUTCDate()) % drinks.length].id;
  const drink = ITEM[drinkId];
  let st = null;
  if (first) {
    const k = sis ? 2 : 1;
    await query(`INSERT INTO wallets (guild_id, user_id, credits, xp) VALUES ('0', $1, $2, $3)
      ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $2, xp = wallets.xp + $3`, [user.id, GIFT.credits * k, GIFT.xp * k]);
    st = await require('../../lib/passport').stamp(gid, user.id, cafe.name);
    if (st.fresh) require('../../lib/achieve').bump(user.id, 'stamps', 1).catch(() => {});
    const from = fromGid ? client.guilds.cache.get(fromGid)?.name : null;
    await require('../../lib/cafelog').log(client, gid, { content: `-# 🧳 **${user.globalName ?? user.username}**${from ? ` from ${from}` : ''} visited${sis ? ' (your sister café!)' : ''} and had a ${drink?.emoji ?? '☕'} ${drink?.name ?? 'coffee'}`, allowedMentions: { parse: [] } }).catch(() => {});
  }
  return { cafe, g, drink, first, sis, st };
}

function picker(list) {
  return new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('visit:go').setPlaceholder('Where to?')
    .addOptions(list.map((s, i) => ({ label: (s.name ?? `Café ${i + 1}`).slice(0, 100), value: s.gid, description: s.why.slice(0, 100) }))));
}

module.exports = {
  data: anywhere(new SlashCommandBuilder()
    .setName('visit')
    .setDescription('Visit another café in the Airi world: a passport stamp and a welcome drink 🧳')
    .addSubcommand((s) => s.setName('cafe').setDescription('Pick a café to visit'))
    .addSubcommand((s) => s.setName('sister').setDescription('Link this café with a sister café (admins)')
      .addStringOption((o) => o.setName('code').setDescription('Their code (leave empty to get yours)')))
    .addSubcommand((s) => s.setName('sisters').setDescription('This café\'s sister cafés'))),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand(false) ?? 'cafe';
    const gid = require('../../lib/install').here(interaction) ? interaction.guildId : null;
    if (sub === 'sisters') {
      if (!gid) return interaction.reply({ content: '💞 Use this in a server with Airi.', flags: eph });
      const list = await sisters.of(gid);
      const names = list.map((s) => `-# 💞 **${interaction.client.guilds.cache.get(s.other)?.name ?? 'a café'}** · since <t:${Math.floor(new Date(s.since).getTime() / 1000)}:D>`);
      return interaction.reply({ content: [`💞 **Sister cafés** · ${list.length} of ${sisters.MAX}`, ...(names.length ? names : ['-# none yet · an admin can link one with **/visit sister**']), '-# sisters show on each other\'s café page, share travelling regulars, and give a double welcome to visitors'].join('\n'), flags: eph });
    }
    if (sub === 'sister') {
      if (!gid) return interaction.reply({ content: '💞 Use this in your server.', flags: eph });
      if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) return interaction.reply({ content: '💞 Only admins (Manage Server) can link sister cafés.', flags: eph });
      const cafe = await getCafe(gid);
      if (cafe.popup) return interaction.reply({ content: '💞 Open your café first (**/cafe** → Open this café), then link a sister.', flags: eph });
      const code = interaction.options.getString('code');
      if (!code) {
        const c = await sisters.makeCode(gid, interaction.user.id);
        return interaction.reply({ content: `💞 **Your sister café code:** \`${c}\`\n-# give it to an admin of the other café · they type **/visit sister code:${c}** · it works for a day`, flags: eph });
      }
      const r = await sisters.join(gid, code);
      if (r.error) return interaction.reply({ content: `💞 ${r.error}`, flags: eph });
      const other = interaction.client.guilds.cache.get(r.other);
      const line = (a, b) => `-# 💞 **${a}** and **${b}** are sister cafés now! Visitors from each get a double welcome.`;
      await require('../../lib/cafelog').log(interaction.client, gid, { content: line(interaction.guild.name, other?.name ?? 'a café') }).catch(() => {});
      await require('../../lib/cafelog').log(interaction.client, r.other, { content: line(other?.name ?? 'your café', interaction.guild.name) }).catch(() => {});
      require('../../lib/plaza').add('event', `💞 ${interaction.guild.name} and ${other?.name ?? 'a café'} became sister cafés`, { guildId: gid }).catch(() => {});
      return interaction.reply({ content: `💞 **${interaction.guild.name} and ${other?.name ?? 'their café'} are sister cafés!**`, flags: eph });
    }
    await interaction.deferReply({ flags: eph });
    const list = (await suggestions(interaction.client, gid)).map((s) => ({ ...s, name: interaction.client.guilds.cache.get(s.gid)?.name }));
    if (!list.length) return interaction.editReply('🧳 No other cafés are open for visitors right now. Come back soon!');
    return interaction.editReply({ content: '🧳 **Where would you like to go?**\n-# a passport stamp, a welcome drink and a little thank-you for every café (once a day each)', components: [picker(list)] });
  },

  components: {
    visit: async (interaction, [action]) => {
      if (action !== 'go') return interaction.deferUpdate();
      await interaction.deferUpdate();
      const from = require('../../lib/install').here(interaction) ? interaction.guildId : null;
      const r = await visit(interaction.client, interaction.user, interaction.values[0], from);
      if (r.error) return interaction.editReply({ content: `🧳 ${r.error}`, components: [] });
      const pic = await require('../../lib/decor').itemPicture(r.g.id, r.drink.id, interaction.user.id).catch(() => null);
      const sis = await sisters.of(r.g.id);
      return interaction.editReply({
        content: [`🧳 **You visited ${r.cafe.name}** in ${r.g.name}`,
          `-# ${r.cafe.tagline ? `"${r.cafe.tagline}" · ` : ''}level ${r.cafe.level} · ${require('../../lib/stars').show(r.cafe.stars)}${sis.length ? ` · ${sis.length} sister café${sis.length === 1 ? '' : 's'}` : ''}`,
          `-# they poured you a ${r.drink.emoji} **${r.drink.name}**${r.first ? ` · +${GIFT.credits * (r.sis ? 2 : 1)} credits, +${GIFT.xp * (r.sis ? 2 : 1)} XP${r.sis ? ' (sister café!)' : ''}` : ' · you already visited today'}`,
          await require('../../lib/branch').line(r.g.id).then((l) => (l ? `-# ${l}` : '')).catch(() => ''),
          r.st?.fresh ? `-# 🛂 new passport stamp · ${r.st.count} café${r.st.count === 1 ? '' : 's'} so far${r.st.reward ? ` · +${r.st.reward.credits} bonus credits` : ''}` : ''].filter(Boolean).join('\n'),
        files: pic ? [pic] : [], components: [],
      });
    },
  },
  _test: { visit, suggestions },
};
