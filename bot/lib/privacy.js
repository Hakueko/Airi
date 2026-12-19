// v1.3 (#93): the privacy note for the global features, and "delete my data".
// Deleting removes a player from every table (wallet, collection, pets, licence, home, friends, notes…). Orders they
// were part of stay for the cafés' history but lose their name. Bans and the trade/credit audit stay (anti-abuse).
const { MessageFlags, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { tx } = require('../db');

const BY_USER = ['users', 'members', 'poll_votes', 'birthday_wishes', 'reminders', 'study_members', 'wallets', 'inventory', 'tray', 'shares', 'pets',
  'badges', 'guestbook', 'drink_drafts', 'table_seats', 'shifts', 'passport', 'festival_people', 'game_stats', 'brewdle', 'wyr_votes', 'votes',
  'tourney', 'pantry_log', 'reviews', 'npc_hearts', 'daily_goals', 'milestone_claims', 'road_help', 'roles_xp', 'town_help', 'town_votes',
  'materials', 'errands', 'requests', 'branch_members', 'licences', 'academy_runs', 'board_shifts', 'collection', 'collection_log', 'sets_done',
  'crates', 'player_stats', 'player_notes', 'plaza_likes', 'homes', 'cafe_visits', 'world_help', 'season_pass', 'airi_bond',
  'moments', 'outfit_votes', 'mystery_serves', 'study_tables'];
const PAIRS = [['coffee_dates', 'a', 'b'], ['bonds', 'a', 'b'], ['friends', 'a', 'b'], ['trades', 'a', 'b'], ['duo_brews', 'a', 'b'],
  ['gifts', 'sender', 'receiver'], ['home_visits', 'host', 'guest'], ['postcards', 'sender', 'receiver']];

const NOTE = [
  '🔒 **What Airi keeps about you**',
  '-# your Discord user ID, and what you do with Airi: wallet, level, collection, pets, licence, home café, friends, orders, achievements and settings',
  '-# because your profile is global, other players can see your profile card, home café, market listings, and your name on boards, the Plaza and rankings',
  '-# notes and postcards are filtered and can be reported · Airi never reads your other messages (she only answers when someone talks to her)',
  '-# nothing is sold or shared with anyone · only the bot owner can see the database',
];

async function view(interaction) {
  return interaction.reply({
    content: [...NOTE, '', '🗑️ **Delete my data** removes all of it from every server, for good. Orders you were part of stay in the cafés\' history without your name; a ban, if there is one, stays.'].join('\n'),
    flags: MessageFlags.Ephemeral,
    components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('privacy:ask').setLabel('Delete my data').setEmoji('🗑️').setStyle(ButtonStyle.Danger))],
  });
}

async function wipe(uid) {
  // only tables that exist (one missing on an old database must not undo the rest)
  const have = new Set((await require('../db').query("SELECT tablename FROM pg_tables WHERE schemaname = current_schema()")).rows.map((r) => r.tablename));
  return tx(async (q) => {
    let n = 0;
    const safe = async (sql) => (have.has(sql.match(/(?:FROM|UPDATE) (\w+)/)[1]) ? (await q(sql, [uid])).rowCount : 0);
    for (const t of BY_USER) n += await safe(`DELETE FROM ${t} WHERE user_id = $1`);
    for (const [t, a, b] of PAIRS) n += await safe(`DELETE FROM ${t} WHERE ${a} = $1 OR ${b} = $1`);
    n += await safe("DELETE FROM market WHERE seller = $1 AND state = 'open'");
    n += await safe("UPDATE market SET seller = 'deleted' WHERE seller = $1");
    n += await safe("UPDATE market SET buyer = 'deleted' WHERE buyer = $1");
    n += (await q("UPDATE orders SET user_id = 'deleted', note = NULL WHERE user_id = $1", [uid])).rowCount;
    n += (await q("UPDATE orders SET barista_id = 'deleted' WHERE barista_id = $1", [uid])).rowCount;
    n += (await q("UPDATE orders SET for_user = NULL WHERE for_user = $1", [uid])).rowCount;
    n += await safe('UPDATE plaza SET user_id = NULL WHERE user_id = $1');
    return n;
  });
}

async function onButton(interaction, [action]) {
  if (action === 'ask') {
    return interaction.update({
      content: '🗑️ **Really delete everything?** Your wallet, collection, pets, licence, home café and friends are gone for good, in every server. This can\'t be undone.',
      components: [new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('privacy:yes').setLabel('Yes, delete it all').setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId('privacy:no').setLabel('Keep my data').setStyle(ButtonStyle.Secondary))],
    });
  }
  if (action === 'no') return interaction.update({ content: '☕ Nothing was deleted.', components: [] });
  if (action === 'yes') {
    await interaction.deferUpdate();
    const n = await wipe(interaction.user.id);
    await require('./audit').log('privacy', { actor: interaction.user.id, data: { rows: n } }).catch(() => {});
    await require('./licence').syncRoles(interaction.client, interaction.user.id).catch(() => {});
    return interaction.editReply({ content: '🗑️ **Done.** Everything Airi kept about you is deleted. If you play again, you start fresh. Take care ☕', components: [] });
  }
  return null;
}

module.exports = { NOTE, BY_USER, PAIRS, view, wipe, onButton };
