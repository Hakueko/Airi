// /hearts (was /lovebalance): what someone got and gave (hugs, pats, pokes…) and how sweet or cheeky it all is
const { SlashCommandBuilder } = require('discord.js');
const { query } = require('../../db');
const { ACTIONS } = require('../../lib/interact');
const { boardCard, seasonal, clean } = require('../../lib/boardcard');
const bonds = require('../../lib/bonds');

const KINDS = Object.keys(ACTIONS).filter((k) => !ACTIONS[k].bond);
const LABEL = { hug: 'hugs', pat: 'pats', poke: 'pokes', bonk: 'bonks', kiss: 'kisses', cheers: 'cheers', latteart: 'latte art' };

function heartsCard(o) {
  return boardCard(seasonal('cards', 'profile.png'), async (b) => {
    const { LEFT: L, C } = b;
    await b.avatar(o.avatar, 62, 48, 64);
    await b.imageOn('interact/hug.png', 172, 113);
    b.text(L, 30, `${clean(o.name, 18)}'s hearts`, 12, C.warm, 154);
    b.right(L + 118, 41, 'got', 6, C.dim); b.right(L + 154, 41, 'gave', 6, C.dim);
    KINDS.forEach((k, i) => {
      const y = 48 + i * 7;
      b.text(L, y, LABEL[k], 6.5, ACTIONS[k].sweet ? C.chalk : C.warm, 80);
      b.right(L + 118, y, String(o.got[k] ?? 0), 6.5, C.chalk); b.right(L + 154, y, String(o.gave[k] ?? 0), 6.5, C.chalk);
    });
    b.icon(L, 98, 'heart', 'rgb(240, 130, 150)');
    b.bar(L + 11, 98, 110, 6, o.sweet + o.cheeky ? o.sweet / (o.sweet + o.cheeky) : 0.5, C.pink);
    b.text(L + 125, 101, o.sweet + o.cheeky ? `${Math.round(o.sweet / (o.sweet + o.cheeky) * 100)}% sweet` : 'no hearts yet', 7, C.dim, 34);
    if (o.partner) b.text(L, 109, `💍 married to ${clean(o.partner, 16)}`.replace('💍 ', ''), 7, C.warm, 154);
  }, 'hearts.png');
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('hearts')
    .setDescription('The hugs, pats and bonks someone got and gave 💗')
    .setDMPermission(false)
    .addUserOption((o) => o.setName('user').setDescription('Whose? (yours if empty)')),

  async execute(interaction) {
    const u = interaction.options.getUser('user') ?? interaction.user;
    await interaction.deferReply();
    const gid = interaction.guildId;
    const rows = (await query(
      `SELECT kind, SUM(n) FILTER (WHERE receiver = $2)::int AS got, SUM(n) FILTER (WHERE giver = $2)::int AS gave
       FROM interactions WHERE guild_id = $1 AND (receiver = $2 OR giver = $2) GROUP BY kind`, [gid, u.id])).rows;
    const got = {}; const gave = {}; let sweet = 0; let cheeky = 0;
    for (const r of rows) {
      got[r.kind] = r.got ?? 0; gave[r.kind] = r.gave ?? 0;
      if (ACTIONS[r.kind]?.sweet) sweet += got[r.kind]; else cheeky += got[r.kind];
    }
    const m = await interaction.guild.members.fetch(u.id).catch(() => null);
    const p = await bonds.partnerOf(gid, u.id);
    const partner = p ? (await interaction.guild.members.fetch(p.id).catch(() => null))?.displayName : null;
    const name = m?.displayName ?? u.username;
    const pic = await heartsCard({ name, avatar: (m ?? u).displayAvatarURL({ extension: 'png', size: 128 }), got, gave, sweet, cheeky, partner });
    const total = sweet + cheeky;
    const line = total ? `-# 💗 ${Math.round(sweet / total * 100)}% sweet · ${total} received in total` : '-# 💗 Nothing yet. Try **/hug**!';
    return interaction.editReply(pic ? { content: line, files: [pic] } : {
      content: [`💗 **${name}'s hearts**`, ...KINDS.map((k) => `${ACTIONS[k].emoji} ${LABEL[k]}: got ${got[k] ?? 0} · gave ${gave[k] ?? 0}`), line].join('\n'),
    });
  },
};
