// /levels: an admin gives roles at levels (the rest of levels works by itself)
const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');
const { query } = require('../../db');
const levels = require('../../lib/levels');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('levels')
    .setDescription('Level rewards: give a role when people reach a level')
    .setDMPermission(false)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addSubcommand((s) => s.setName('list').setDescription('See the levels, ranks and role rewards'))
    .addSubcommand((s) => s.setName('role-add').setDescription('Give a role at a level')
      .addIntegerOption((o) => o.setName('level').setDescription('The level').setRequired(true).setMinValue(2).setMaxValue(200))
      .addRoleOption((o) => o.setName('role').setDescription('The role to give').setRequired(true)))
    .addSubcommand((s) => s.setName('role-remove').setDescription('Stop giving a role at a level')
      .addIntegerOption((o) => o.setName('level').setDescription('The level').setRequired(true).setMinValue(2).setMaxValue(200))),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const gid = interaction.guildId;
    if (sub === 'role-add') {
      const level = interaction.options.getInteger('level'); const role = interaction.options.getRole('role');
      const me = interaction.guild.members.me;
      if (role.managed || role.id === gid) return interaction.reply({ content: '🎭 That role can\'t be given by a bot. Pick a normal role.', flags: MessageFlags.Ephemeral });
      if (!me.permissions.has(PermissionFlagsBits.ManageRoles) || role.position >= me.roles.highest.position) {
        return interaction.reply({ content: `🎭 I can't give **${role.name}** yet: I need the Manage Roles permission, and my role must be above it in Server Settings → Roles.`, flags: MessageFlags.Ephemeral });
      }
      await query(`INSERT INTO level_roles (guild_id, level, role_id) VALUES ($1, $2, $3)
                   ON CONFLICT (guild_id, level) DO UPDATE SET role_id = $3`, [gid, level, role.id]);
      return interaction.reply({ content: `🎭 People who reach **level ${level}** get **${role.name}**. (Anyone already past it gets it on their next level-up.)`, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
    }
    if (sub === 'role-remove') {
      const level = interaction.options.getInteger('level');
      const r = await query('DELETE FROM level_roles WHERE guild_id = $1 AND level = $2 RETURNING 1', [gid, level]);
      return interaction.reply({ content: r.rowCount ? `🎭 No more role at level ${level}. (Nobody loses a role they already have.)` : `There's no role at level ${level}.`, flags: MessageFlags.Ephemeral });
    }
    const roles = (await query('SELECT level, role_id FROM level_roles WHERE guild_id = $1 ORDER BY level', [gid])).rows;
    let total = 0; const steps = [];
    for (let l = 1; l <= 30; l++) { if (levels.RANKS.some((r) => r.level === l)) steps.push([l, total]); total += levels.need(l); }
    return interaction.reply({
      content: [
        '📈 **Levels** · XP from chatting, voice and treats from your tray. Each level gives level × 5 credits.',
        ...steps.map(([l, xp]) => { const r = levels.RANKS.find((x) => x.level === l); return `${r.emoji} **${r.name}** · level ${l}${l > 1 ? ` (${xp} XP)` : ''}`; }),
        '',
        roles.length ? `🎭 **Role rewards**\n${roles.map((r) => `level ${r.level} → <@&${r.role_id}>`).join('\n')}` : '🎭 No role rewards yet. Add one with **/levels role-add**.',
      ].join('\n'),
      flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] },
    });
  },
};
