// /family: adopt someone into your café family, see the family photo, or leave a family.
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { query } = require('../../db');
const family = require('../../lib/family');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('family')
    .setDescription('Your café family: adopt, see the family photo, or leave 👪')
    .setDMPermission(false)
    .addSubcommand((s) => s.setName('adopt').setDescription(`Adopt someone (up to ${family.RULES.maxKids} kids; your partner is a parent too)`)
      .addUserOption((o) => o.setName('user').setDescription('Who?').setRequired(true)))
    .addSubcommand((s) => s.setName('view').setDescription('The family photo')
      .addUserOption((o) => o.setName('user').setDescription('Whose family? (yours if empty)')))
    .addSubcommand((s) => s.setName('leave').setDescription('Let one of your kids go, or leave your parents')
      .addUserOption((o) => o.setName('user').setDescription('Your kid or your parent').setRequired(true))),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand(); const gid = interaction.guildId; const me = interaction.user.id;
    if (sub === 'adopt') return family.ask(interaction, interaction.options.getUser('user'));
    if (sub === 'view') {
      const u = interaction.options.getUser('user') ?? interaction.user;
      await interaction.deferReply();
      const f = await family.card(interaction.guild, u.id);
      const lonely = !f.partner && !f.parents.length && !f.kids.length && !f.sibs.length;
      const text = lonely ? `-# 👪 Just ${u.id === me ? 'you' : 'them'} for now. Grow the family with /family adopt or /marry propose.`
        : `-# 👪 ${[f.partner && 'married', f.parents.length && `${f.parents.length} parent${f.parents.length === 1 ? '' : 's'}`, f.kids.length && `${f.kids.length} kid${f.kids.length === 1 ? '' : 's'}`, f.sibs.length && `${f.sibs.length} sibling${f.sibs.length === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}`;
      if (f.pic) return interaction.editReply({ content: text, files: [f.pic], components: [require('../../lib/invite').inviteRow(interaction.client)] });
      const name = (id) => f.people.get(id)?.name ?? 'someone';
      return interaction.editReply({ content: [`## 👪 ${name(u.id)}'s family`, f.partner ? `💍 Partner: **${name(f.partner.id)}**` : null, f.parents.length ? `🏡 Parents: ${f.parents.map((x) => `**${name(x)}**`).join(', ')}` : null, f.kids.length ? `🧸 Kids: ${f.kids.map((x) => `**${name(x)}**`).join(', ')}` : null, f.sibNames.length ? `🫂 Siblings: ${f.sibNames.join(', ')}` : null, text].filter(Boolean).join('\n') });
    }
    const other = interaction.options.getUser('user').id;
    const partner = await require('../../lib/bonds').partnerOf(gid, me);
    // my kid (or my partner's)?
    const kid = await query("DELETE FROM bonds WHERE guild_id = $1 AND kind = 'child' AND b = $2 AND a = ANY($3::text[]) RETURNING 1", [gid, other, `{${[me, partner?.id].filter(Boolean).join(',')}}`]);
    if (kid.rowCount) return interaction.reply({ content: `👪 <@${other}> moved out of the family home. They can be adopted again.`, allowedMentions: { parse: [] } });
    // my parent?
    if ((await family.parentIds(gid, me)).includes(other)) {
      await query("DELETE FROM bonds WHERE guild_id = $1 AND kind = 'child' AND b = $2", [gid, me]);
      return interaction.reply({ content: '🎒 You packed your bags and left home. You can be adopted again.', allowedMentions: { parse: [] } });
    }
    return interaction.reply({ content: '👪 They aren\'t your kid or your parent here.', flags: MessageFlags.Ephemeral });
  },

  components: { fam: family.onButton },
};
