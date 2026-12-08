const {
  SlashCommandBuilder, MessageFlags, ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder,
} = require('discord.js');
const { file } = require('../../lib/assets');
const { namedBanner, BOARD_SLOT } = require('../../lib/namecard');
const { query, getSettings, setSettings } = require('../../db');
const { card } = require('../../lib/ui');
const { colors } = require('../../config');
const scheduler = require('../../lib/scheduler');

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS_IN = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const nice = (m, d) => `${MONTHS[m - 1]} ${d}`;

// Next 00:05 UTC
function nextRun(from = new Date()) {
  const t = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate(), 0, 5));
  if (t <= from) t.setUTCDate(t.getUTCDate() + 1);
  return t;
}

const LINES = [
  'Airi sets a little cake with three candles on the counter, just for you. The whole café is celebrating today! 🕯️',
  'The café smells like vanilla and frosting today, and it\'s all for you. Pull up a chair, the first slice is yours! 🍰',
  'Airi hangs the bunting, lights the candles and saves you the coziest seat by the window. Happy birthday! 🎈',
  'Today your coffee comes with sprinkles, a candle and a very off-key birthday song from Airi. 🎶',
  'Balloons, confetti and a cake taller than the espresso machine: the café is ready to party! 🎉',
];

function wishRow(userId, count = 0) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`bday:wish:${userId}`).setLabel(count ? `Wish happy birthday · ${count}` : 'Wish happy birthday')
      .setEmoji('🎉').setStyle(ButtonStyle.Primary),
  );
}

async function birthdayMessage(member) {
  // The chalkboard says HAPPY BIRTHDAY + their name (falls back to the plain banner)
  const named = await namedBanner('birthday_named.png', member.displayName, BOARD_SLOT, 'birthday.png');
  const embed = card(colors.gold)
    .setAuthor({ name: `${member.displayName}'s birthday`, iconURL: member.displayAvatarURL() })
    .setTitle(`🎂 Happy birthday, ${member.displayName}!`)
    .setDescription(`${LINES[Math.floor(Math.random() * LINES.length)]}\n\n-# Press the button to send your wishes!`)
    .setThumbnail(member.displayAvatarURL({ size: 256 }))
    .setImage('attachment://birthday.png')
    .setFooter({ text: 'Make a wish ✨' })
    .setTimestamp();
  return {
    content: `🎉 It's <@${member.id}>'s birthday today!`,
    embeds: [embed],
    files: [named ?? file('birthday.png')],
    components: [wishRow(member.id)],
    allowedMentions: { users: [member.id] },
  };
}

// Next birthday as a date (00:00 UTC), for countdowns
function nextBirthday(m, d, now = new Date()) {
  const y = now.getUTCFullYear();
  const today = Date.UTC(y, now.getUTCMonth(), now.getUTCDate());
  let t = Date.UTC(y, m - 1, d);
  if (t < today) t = Date.UTC(y + 1, m - 1, d);
  return new Date(t);
}

const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

async function celebrate(client) {
  const now = new Date();
  const m = now.getUTCMonth() + 1;
  const d = now.getUTCDate();
  // Feb 29 birthdays are celebrated on Feb 28 in other years
  const extra = m === 2 && d === 28 && !isLeap(now.getUTCFullYear());
  const r = await query(
    `SELECT m.guild_id, m.user_id FROM members m
     JOIN users u ON u.user_id = m.user_id
     JOIN guilds g ON g.guild_id = m.guild_id AND g.settings->>'birthdayCh' IS NOT NULL
     WHERE (u.birthday_month = $1 AND u.birthday_day = $2) OR ($3 AND u.birthday_month = 2 AND u.birthday_day = 29)`,
    [m, d, extra],
  );
  const celebrated = new Set();
  for (const row of r.rows) {
    try {
      const guild = client.guilds.cache.get(row.guild_id);
      if (!guild) continue;
      const member = await guild.members.fetch(row.user_id).catch(() => null);
      if (!member) continue; // they left the server
      const s = await getSettings(guild.id);
      const ch = await guild.channels.fetch(s.birthdayCh).catch(() => null);
      const sent = await ch?.send(await birthdayMessage(member)).catch(() => null);
      if (sent) celebrated.add(member.id);
    } catch (err) {
      console.error('[birthday]', row.guild_id, err.message);
    }
  }

  // Nobody posted a card for them? Airi sends a private one, once a year.
  const year = now.getUTCFullYear();
  const lonely = await query(
    `SELECT user_id FROM users
     WHERE ((birthday_month = $1 AND birthday_day = $2) OR ($3 AND birthday_month = 2 AND birthday_day = 29))
       AND (bday_dm_year IS NULL OR bday_dm_year <> $4)`,
    [m, d, extra, year],
  );
  for (const { user_id: id } of lonely.rows) {
    if (celebrated.has(id)) continue;
    await query('UPDATE users SET bday_dm_year = $2 WHERE user_id = $1', [id, year]);
    try {
      const user = await client.users.fetch(id);
      await user.send(await birthdayDM(user));
    } catch {
      // DMs closed: nothing we can do, and that's fine
    }
    await new Promise((res) => setTimeout(res, 1000)); // be gentle with Discord
  }
}

async function birthdayDM(user) {
  const named = await namedBanner('birthday_named.png', user.globalName ?? user.username, BOARD_SLOT, 'birthday.png');
  const embed = card(colors.gold)
    .setTitle(`🎂 Happy birthday, ${user.globalName ?? user.username}!`)
    .setDescription(`${LINES[Math.floor(Math.random() * LINES.length)]}\n\nI couldn't wait to tell you in person, so here's a little card just for you. Have the coziest day! 💛`)
    .setThumbnail(user.displayAvatarURL({ size: 256 }))
    .setImage('attachment://birthday.png')
    .setFooter({ text: 'With love, Airi ☕ · /birthday remove to stop these' });
  return { embeds: [embed], files: [named ?? file('birthday.png')] };
}

// Tells the server owner once that members are saving birthdays (DM, quietly skipped if closed)
async function nudgeOwner(guild) {
  const owner = await guild.fetchOwner();
  await owner.send({
    embeds: [card(colors.gold)
      .setAuthor({ name: guild.name, iconURL: guild.iconURL() ?? undefined })
      .setTitle('🎂 Your members are saving their birthdays!')
      .setDescription([
        `Someone in **${guild.name}** just told me their birthday, but the server doesn't have a birthday channel yet.`,
        '',
        'Pick one in **/settings → Birthdays** and I\'ll post a cozy card for everyone on their big day, with a button for the whole server to send wishes. 🎉',
        '',
        '-# I\'ll only tell you this once. Until then, members get a private card from me instead.',
      ].join('\n'))
      .setThumbnail('attachment://cake.png')],
    files: [file('cake.png')],
  });
}

async function daily(client) {
  try {
    await celebrate(client);
  } finally {
    await scheduler.schedule('birthday.daily', nextRun());
  }
}

module.exports = {
  celebrate,
  data: new SlashCommandBuilder()
    .setName('birthday')
    .setDescription('Tell Airi your birthday and get a cake on the day 🎂')
    .addSubcommand((s) => s.setName('set').setDescription('Save your birthday')
      .addIntegerOption((o) => o.setName('month').setDescription('Month').setRequired(true)
        .addChoices(...MONTHS.map((name, i) => ({ name, value: i + 1 }))))
      .addIntegerOption((o) => o.setName('day').setDescription('Day').setRequired(true).setMinValue(1).setMaxValue(31)))
    .addSubcommand((s) => s.setName('view').setDescription("See your birthday or someone else's")
      .addUserOption((o) => o.setName('user').setDescription('Whose birthday? (you if empty)')))
    .addSubcommand((s) => s.setName('upcoming').setDescription('The next birthdays in this server'))
    .addSubcommand((s) => s.setName('remove').setDescription('Forget your birthday')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const me = interaction.user.id;

    if (sub === 'set') {
      const m = interaction.options.getInteger('month');
      const d = interaction.options.getInteger('day');
      if (d > DAYS_IN[m - 1]) {
        return interaction.reply({ content: `🤔 ${MONTHS[m - 1]} only has **${DAYS_IN[m - 1]}** days. Try again!`, flags: MessageFlags.Ephemeral });
      }
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      await query(
        `INSERT INTO users (user_id, birthday_month, birthday_day) VALUES ($1, $2, $3)
         ON CONFLICT (user_id) DO UPDATE SET birthday_month = $2, birthday_day = $3`,
        [me, m, d],
      );
      let extra = '';
      if (interaction.inGuild()) {
        const s = await getSettings(interaction.guildId);
        if (!s.birthdayCh) {
          extra = '\n-# This server hasn\'t picked a birthday channel yet, so I\'ll send you a private card on the day instead.';
          if (!s.bdayNudged) {
            await setSettings(interaction.guildId, { bdayNudged: true });
            nudgeOwner(interaction.guild).catch(() => {});
          }
        }
      }
      return interaction.editReply(`🎂 Saved! Your birthday is **${nice(m, d)}**. I'll celebrate with you on the day.${extra}`);
    }

    if (sub === 'view') {
      const user = interaction.options.getUser('user') ?? interaction.user;
      const r = await query('SELECT birthday_month m, birthday_day d FROM users WHERE user_id = $1', [user.id]);
      const b = r.rows[0];
      const self = user.id === me;
      const text = b?.m
        ? `🎂 ${self ? 'Your' : `**${user.username}**'s`} birthday is **${nice(b.m, b.d)}**.`
        : self ? "🎂 You haven't told me your birthday yet! Use **/birthday set**." : `🎂 **${user.username}** hasn't shared their birthday yet.`;
      return interaction.reply({ content: text, flags: MessageFlags.Ephemeral });
    }

    if (sub === 'remove') {
      await query('UPDATE users SET birthday_month = NULL, birthday_day = NULL WHERE user_id = $1', [me]);
      return interaction.reply({ content: '🧹 Done, I forgot your birthday.', flags: MessageFlags.Ephemeral });
    }

    if (sub === 'upcoming') {
      if (!interaction.inGuild()) return interaction.reply({ content: 'Use this inside a server.', flags: MessageFlags.Ephemeral });
      await interaction.deferReply();
      const now = new Date();
      const today = (now.getUTCMonth() + 1) * 100 + now.getUTCDate();
      const r = await query(
        `SELECT u.user_id, u.birthday_month m, u.birthday_day d, count(*) OVER () AS total FROM members mb
         JOIN users u ON u.user_id = mb.user_id
         WHERE mb.guild_id = $1 AND u.birthday_month IS NOT NULL
         ORDER BY ((u.birthday_month * 100 + u.birthday_day) < $2), u.birthday_month, u.birthday_day
         LIMIT 10`,
        [interaction.guildId, today],
      );
      const embed = card(colors.gold).setTitle('🎂 Upcoming birthdays').setThumbnail('attachment://cake.png');
      if (!r.rowCount) {
        embed.setDescription('Nobody here has shared their birthday yet.\nBe the first with **/birthday set** and get a cake on the day! 🍰');
      } else {
        const lines = r.rows.map((x, i) => {
          const isToday = x.m * 100 + x.d === today;
          const when = isToday ? '**today!** 🎉' : `<t:${Math.floor(nextBirthday(x.m, x.d, now) / 1000)}:R>`;
          const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '🎈';
          return `${medal} **${nice(x.m, x.d)}** · <@${x.user_id}>\n-# ${when}`;
        });
        embed.setDescription(`The café is already planning the cakes!\n\n${lines.join('\n')}`)
          .setFooter({ text: `${r.rows[0].total} birthday${r.rows[0].total === '1' ? '' : 's'} saved here · add yours with /birthday set` });
      }
      return interaction.editReply({ embeds: [embed], files: [file('cake.png')], allowedMentions: { parse: [] } });
    }
  },

  components: {
    bday: async (interaction, [action, userId]) => {
      if (action !== 'wish') return;
      if (interaction.user.id === userId) {
        return interaction.reply({ content: "🥳 You can't wish yourself, but happy birthday from Airi! 🎂", flags: MessageFlags.Ephemeral });
      }
      await interaction.deferUpdate();
      const saved = await query(
        'INSERT INTO birthday_wishes (message_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING 1',
        [interaction.message.id, interaction.user.id],
      );
      if (!saved.rowCount) {
        return interaction.followUp({ content: '🎉 You already sent your wishes. So sweet!', flags: MessageFlags.Ephemeral });
      }
      const r = await query(
        'SELECT user_id FROM birthday_wishes WHERE message_id = $1 ORDER BY wished_at',
        [interaction.message.id],
      );
      const ids = r.rows.map((x) => x.user_id);
      const names = ids.slice(-3).map((id) => `<@${id}>`).join(', ');
      const more = ids.length > 3 ? ` and **${ids.length - 3}** more` : '';
      const embed = EmbedBuilder.from(interaction.message.embeds[0]).setFields({
        name: `💌 ${ids.length} ${ids.length === 1 ? 'wish' : 'wishes'}`,
        value: `${names}${more} wished you a happy birthday!`,
      });
      await interaction.editReply({ embeds: [embed], components: [wishRow(userId, ids.length)], allowedMentions: { parse: [] } });
      await interaction.followUp({ content: '🎉 Your wishes were added to the card!', flags: MessageFlags.Ephemeral });
    },
  },

  async setup() {
    scheduler.on('birthday.daily', (client) => daily(client));
    // Make sure exactly one daily birthday job is waiting
    const r = await query("SELECT 1 FROM jobs WHERE kind = 'birthday.daily' AND NOT done LIMIT 1").catch(() => null);
    if (r && !r.rowCount) await scheduler.schedule('birthday.daily', nextRun());
  },
};
