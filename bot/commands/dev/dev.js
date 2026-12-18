// Test tools. Only loaded on Airi Dev (DEV_GUILD_ID set) and only for the bot's owner.
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { WORLD } = require('../../lib/world'); // v1.3: players, pets, badges… are global
const { query } = require('../../db');

if (!process.env.DEV_GUILD_ID) {
  module.exports = {};
} else {
  module.exports = {
    data: new SlashCommandBuilder()
      .setName('dev')
      .setDescription('🛠️ Test tools (Airi Dev only)')
      .addSubcommand((s) => s.setName('reset-rating').setDescription('Forget your /rate stars and note so you can test again'))
      .addSubcommand((s) => s.setName('birthdays-now').setDescription('Post today\'s birthday cards right now (normally at midnight)'))
      .addSubcommand((s) => s.setName('credits').setDescription('Give yourself café credits in this server')
        .addIntegerOption((o) => o.setName('amount').setDescription('How many (can be negative)').setRequired(true)))
      .addSubcommand((s) => s.setName('cafe-xp').setDescription('Give this café XP (and fill the till) to test levels')
        .addIntegerOption((o) => o.setName('xp').setDescription('How much XP').setRequired(true))
        .addIntegerOption((o) => o.setName('till').setDescription('Credits to add to the till')))
      .addSubcommand((s) => s.setName('drink-remove').setDescription('Take a house drink off a menu (any server), e.g. after a report')
        .addIntegerOption((o) => o.setName('id').setDescription('House drink number (c12 → 12)').setRequired(true)))
      .addSubcommand((s) => s.setName('guest').setDescription('A visiting guest walks into the café right now'))
      .addSubcommand((s) => s.setName('critic').setDescription('Your next order has the food critic watching'))
      .addSubcommand((s) => s.setName('stamps').setDescription('Set your loyalty stamps (to test a full card)')
        .addIntegerOption((o) => o.setName('count').setDescription('0 to 9').setRequired(true).setMinValue(0).setMaxValue(9)))
      .addSubcommand((s) => s.setName('regular').setDescription('Pretend you have 25 served orders here (to unlock your mug)'))
      .addSubcommand((s) => s.setName('xp').setDescription('Give yourself XP to test levels and level-ups')
        .addIntegerOption((o) => o.setName('amount').setDescription('How much XP').setRequired(true).setMinValue(1).setMaxValue(100000)))
      .addSubcommand((s) => s.setName('pet-show').setDescription('A pet with tricks shows one off right now'))
      .addSubcommand((s) => s.setName('pet-lesson').setDescription('Skip the hour between pet lessons (and play time) for you'))
      .addSubcommand((s) => s.setName('festival').setDescription('Put the festival goal one drink away from done'))
      .addSubcommand((s) => s.setName('seats').setDescription('Fill the café Activity with test guests, or clear every seat')
        .addStringOption((o) => o.setName('do').setDescription('Fill or clear').setRequired(true).addChoices({ name: 'fill', value: 'fill' }, { name: 'clear', value: 'clear' }))
        .addIntegerOption((o) => o.setName('count').setDescription('How many guests (default 8)').setMinValue(1).setMaxValue(23)))
      .addSubcommand((s) => s.setName('reset-daily').setDescription('Make /daily ready again (keeps your streak)'))
      .addSubcommand((s) => s.setName('mischief').setDescription('A pet visits your newest tray item right now'))
      .addSubcommand((s) => s.setName('welcome-dm').setDescription('Send yourself the welcome DM a server owner gets when Airi joins'))
      .addSubcommand((s) => s.setName('sync').setDescription('Send the commands again to every server Airi Dev is in'))
      .addSubcommand((s) => s.setName('reset-birthday-tests').setDescription('Allow the birthday DM and the owner nudge to happen again')),
    async execute(interaction) {
      const app = await interaction.client.application.fetch();
      const ownerId = app.owner?.ownerId ?? app.owner?.id;
      const { devUsers = [] } = require('../../config');
      if (interaction.user.id !== ownerId && !devUsers.includes(interaction.user.id)) {
        return interaction.reply({ content: '🛠️ Only the bot owner and testers can use test tools.', flags: MessageFlags.Ephemeral });
      }
      if (interaction.options.getSubcommand() === 'reset-rating') {
        await query('UPDATE users SET rating = NULL, rating_note = NULL WHERE user_id = $1', [interaction.user.id]);
        return interaction.reply({ content: '🧹 Your rating and note are reset. Try **/rate** again!', flags: MessageFlags.Ephemeral });
      }
      if (interaction.options.getSubcommand() === 'cafe-xp') {
        const levels = require('../../lib/cafelevel');
        const { getCafe } = require('../../lib/cafe');
        await query('UPDATE cafes SET till = till + $2, served = served - 1 WHERE guild_id = $1', [interaction.guildId, interaction.options.getInteger('till') ?? 0]);
        const grew = await levels.gain(interaction.guildId, Math.max(0, interaction.options.getInteger('xp')));
        await levels.announce(interaction.client, await getCafe(interaction.guildId), grew.up);
        return interaction.reply({ content: `🛠️ Café is level **${grew.level}**${grew.up.length ? ` (grew ${grew.up.length})` : ''}.`, flags: MessageFlags.Ephemeral });
      }
      if (interaction.options.getSubcommand() === 'drink-remove') {
        const r = await query('UPDATE custom_drinks SET deleted_at = now(), deleted_by = $2 WHERE id = $1 AND deleted_at IS NULL RETURNING *',
          [interaction.options.getInteger('id'), interaction.user.id]);
        if (r.rowCount) require('../../lib/housedrinks').remember(r.rows[0]);
        return interaction.reply({ content: r.rowCount ? `🗑️ Removed **${r.rows[0].name}** (server ${r.rows[0].guild_id}, made by ${r.rows[0].created_by}).` : 'No house drink with that number.', flags: MessageFlags.Ephemeral });
      }
      if (interaction.options.getSubcommand() === 'guest') {
        const { getCafe } = require('../../lib/cafe');
        await require('../cafe/guests').visit(interaction.client, await getCafe(interaction.guildId));
        return interaction.reply({ content: '🧳 A guest just walked into the café channel.', flags: MessageFlags.Ephemeral });
      }
      if (interaction.options.getSubcommand() === 'critic') {
        await query("UPDATE orders SET critic = true WHERE guild_id = $1 AND user_id = $2 AND status IN ('waiting', 'brewing')", [interaction.guildId, interaction.user.id]);
        require('../../lib/devflags').critic.add(`${interaction.guildId}:${interaction.user.id}`);
        return interaction.reply({ content: '🧐 The critic will watch your next order (or the one you have open now).', flags: MessageFlags.Ephemeral });
      }
      if (interaction.options.getSubcommand() === 'stamps') {
        await query('UPDATE wallets SET stamps = $3 WHERE guild_id = $1 AND user_id = $2', [WORLD, interaction.user.id, interaction.options.getInteger('count')]);
        return interaction.reply({ content: `🎟️ Your card has **${interaction.options.getInteger('count')}** stamps now.`, flags: MessageFlags.Ephemeral });
      }
      if (interaction.options.getSubcommand() === 'regular') {
        await query(
          `INSERT INTO orders (guild_id, user_id, item, price, status, served_at, quality)
           SELECT $1, $2, 'ChaiTeaLatte', 0, 'served', now(), 'airi' FROM generate_series(1, 25)`, [interaction.guildId, interaction.user.id]);
        return interaction.reply({ content: '🪑 Added 25 served orders for you. Try **/collection mug**!', flags: MessageFlags.Ephemeral });
      }
      if (interaction.options.getSubcommand() === 'credits') {
        const n = interaction.options.getInteger('amount');
        const r = await query(
          `INSERT INTO wallets (guild_id, user_id, credits) VALUES ($1, $2, GREATEST(0, $3))
           ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = GREATEST(0, wallets.credits + $3) RETURNING credits`,
          [WORLD, interaction.user.id, n],
        );
        return interaction.reply({ content: `🪙 Done! You now have **${r.rows[0].credits}** credits here.`, flags: MessageFlags.Ephemeral });
      }
      if (interaction.options.getSubcommand() === 'xp') {
        const n = interaction.options.getInteger('amount');
        await require('../../lib/economy').touchWallet(interaction.guildId, interaction.user.id);
        await require('../../lib/levels').check(interaction.client, interaction.guildId, interaction.user.id); // sets the start level quietly the first time
        await query('UPDATE wallets SET xp = xp + $3 WHERE guild_id = $1 AND user_id = $2', [WORLD, interaction.user.id, n]);
        const r = await require('../../lib/levels').check(interaction.client, interaction.guildId, interaction.user.id);
        return interaction.reply({ content: `+${n} XP ✨${r ? ` Level **${r.level}** (+${r.credits} credits${r.roles.length ? `, role ${r.roles.join(', ')}` : ''})` : ' No new level yet.'}`, flags: MessageFlags.Ephemeral });
      }
      if (interaction.options.getSubcommand() === 'pet-show') {
        const line = await require('../../lib/petshop').maybeShow(interaction.client, interaction.guildId, { force: true });
        return interaction.reply({ content: line ? `Done ✨\n${line}` : 'No pet here knows a trick yet. Teach one with **/pet train** (and use `/dev pet-lesson` to skip the wait) 🎓', flags: MessageFlags.Ephemeral });
      }
      if (interaction.options.getSubcommand() === 'pet-lesson') {
        await query('UPDATE pets SET trained_at = NULL, played_at = NULL WHERE guild_id = $1 AND user_id = $2', [WORLD, interaction.user.id]);
        return interaction.reply({ content: 'Your pet is ready for a lesson and playtime again 🎓', flags: MessageFlags.Ephemeral });
      }
      if (interaction.options.getSubcommand() === 'festival') {
        const f = require('../../lib/festival').current();
        if (!f) return interaction.reply({ content: 'No festival is on right now 🗓️', flags: MessageFlags.Ephemeral });
        await query(`INSERT INTO festival_cafes (guild_id, festival, served) VALUES ($1, $2, $3)
          ON CONFLICT (guild_id, festival) DO UPDATE SET served = $3, done = false`, [interaction.guildId, f.key, f.goal - 1]);
        return interaction.reply({ content: `${f.emoji} The ${f.name} goal is at **${f.goal - 1}/${f.goal}**. Order one festival drink to finish it!`, flags: MessageFlags.Ephemeral });
      }
      if (interaction.options.getSubcommand() === 'seats') {
        const seats = require('../../lib/seats');
        if (interaction.options.getString('do') === 'clear') {
          await query('DELETE FROM table_seats WHERE guild_id = $1', [interaction.guildId]);
          return interaction.reply({ content: 'Every seat is free again 🧹', flags: MessageFlags.Ephemeral });
        }
        // real people from the server first (bots too), then made-up guests
        const n = interaction.options.getInteger('count') ?? 8;
        const real = [...interaction.guild.members.cache.values()].filter((m) => m.id !== interaction.user.id).map((m) => m.id);
        const ids = [...real, ...Array.from({ length: 30 }, (_, i) => `90000000000000000${String(i).padStart(2, '0')}`)].slice(0, n);
        const busy = new Set((await seats.taken(interaction.guildId)).map((r) => r.seat));
        const free = Object.keys(seats.AREA_OF).filter((s) => !busy.has(s)).sort(() => Math.random() - 0.5);
        let done = 0;
        for (const id of ids) {
          const seat = free.pop(); if (!seat) break;
          const r = await seats.sit(interaction.guildId, id, { seat });
          if (r.ok) done++;
        }
        return interaction.reply({ content: `${done} test guests sat down. Open the café to see them ☕\n-# \`/dev seats clear\` frees every seat.`, flags: MessageFlags.Ephemeral });
      }
      if (interaction.options.getSubcommand() === 'reset-daily') {
        await query("UPDATE wallets SET daily_last = now() - interval '25 hours' WHERE guild_id = $1 AND user_id = $2", [WORLD, interaction.user.id]);
        return interaction.reply({ content: '💰 /daily is ready again, and your streak continues.', flags: MessageFlags.Ephemeral });
      }
      if (interaction.options.getSubcommand() === 'mischief') {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        const t = (await query('SELECT id FROM tray WHERE guild_id = $1 AND user_id = $2 AND expires_at > now() ORDER BY created_at DESC LIMIT 1', [interaction.guildId, interaction.user.id])).rows[0];
        if (!t) return interaction.editReply('🍽️ Your tray is empty. Order something first!');
        await query('UPDATE wallets SET last_mishap = NULL WHERE guild_id = $1 AND user_id = $2', [WORLD, interaction.user.id]);
        const why = await require('../cafe/mischief').strike(interaction.client, { trayId: t.id, test: true });
        if (why) return interaction.editReply(`🐾 Nothing happened: ${why}`);
        return interaction.editReply('🐾 Done! Check the café channel (and DMs, if it was someone else\'s pet).');
      }
      if (interaction.options.getSubcommand() === 'welcome-dm') {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        const where = await require('../utility/help').welcomeOwner(interaction.guild, interaction.member);
        return interaction.editReply(where === 'dm' ? '📬 Sent! Check your DMs.' : where === 'channel' ? '📭 Your DMs are closed, so it went to a channel here.' : '⚠️ Couldn\'t send it anywhere.');
      }
      if (interaction.options.getSubcommand() === 'sync') {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        const { registerCommands } = require('../../lib/register');
        const res = await registerCommands(interaction.client, [...interaction.client.commands.values()]);
        const lines = res.map((r) => `${r.ok ? '✅' : '❌'} **${r.name}** (${r.id})${r.ok ? '' : ` · ${r.error}`}`);
        return interaction.editReply(`🔄 Commands sent:\n${lines.join('\n') || 'No servers found.'}`);
      }
      if (interaction.options.getSubcommand() === 'reset-birthday-tests') {
        await query('UPDATE users SET bday_dm_year = NULL WHERE user_id = $1', [interaction.user.id]);
        if (interaction.inGuild()) await require('../../db').setSettings(interaction.guildId, { bdayNudged: false });
        return interaction.reply({ content: '🧹 Birthday DM and owner nudge can happen again.', flags: MessageFlags.Ephemeral });
      }
      if (interaction.options.getSubcommand() === 'birthdays-now') {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        await require('../utility/birthday').celebrate(interaction.client);
        return interaction.editReply('🎂 Done! Anyone with a birthday today got their card in the birthday channel.');
      }
    },
  };
}
