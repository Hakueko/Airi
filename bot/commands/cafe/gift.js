// /gift (v1.3): send a friend credits or something from your collection, with a little note, anywhere in the
// Airi world. In the same server it's unwrapped right there; anywhere else it arrives as a note the next time
// they use Airi (and a DM if they have those open). Fair play: 5 gifts and 300 credits a day (50 for new players).
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { query, tx } = require('../../db');
const C = require('../../lib/collect');
const P = require('../../lib/players');
const { anywhere } = require('../../lib/install');

const eph = MessageFlags.Ephemeral;

async function giftPicture(item, from, to) {
  return require('../../lib/pixgrid').render(200, 70, (p) => {
    C.paper(p);
    p.rect(0, 56, 200, 14, 'rgb(150, 104, 70)'); p.rect(0, 56, 200, 1, 'rgb(110, 74, 48)');
    // an open gift box with the thing popping out
    p.rect(24, 36, 40, 20, 'rgb(200, 90, 100)'); p.rect(42, 36, 4, 20, 'rgb(250, 220, 120)');
    p.rect(20, 32, 48, 5, 'rgb(220, 110, 120)'); p.rect(42, 32, 4, 5, 'rgb(250, 220, 120)');
    p.rect(14, 22, 20, 4, 'rgb(220, 110, 120)'); // lid, tipped
    if (item) C.drawItem(p, C.ITEMS[item], 32, 8);
    else { p.disc(44, 22, 7, 'rgb(240, 196, 90)'); p.disc(44, 22, 5, 'rgb(250, 220, 120)'); p.rect(43, 19, 2, 6, 'rgb(200, 150, 50)'); }
    for (let k = 0; k < 10; k += 1) p.px(16 + ((k * 29) % 60), 4 + ((k * 17) % 26), ['rgb(240,140,150)', 'rgb(240,196,90)', 'rgb(140,190,230)'][k % 3]);
    p.text(84, 16, 'A gift!', 10, 'rgb(200, 90, 100)', 110);
    p.text(84, 30, `from ${from}`, 8, 'rgb(90, 60, 40)', 110);
    p.text(84, 42, `to ${to}`, 8, 'rgb(90, 60, 40)', 110);
  }, 'gift.png');
}

module.exports = {
  data: anywhere(new SlashCommandBuilder()
    .setName('gift')
    .setDescription('Send someone credits or something from your collection, anywhere 🎁')
    .addUserOption((o) => o.setName('user').setDescription('Who gets it').setRequired(true))
    .addStringOption((o) => o.setName('item').setDescription('Something from your collection').setAutocomplete(true))
    .addIntegerOption((o) => o.setName('credits').setDescription('Or some credits').setMinValue(1).setMaxValue(300))
    .addStringOption((o) => o.setName('crate').setDescription('Or buy them a gift crate (you pay, they open it)').addChoices(
      { name: '📦 Small Crate · 60 credits', value: 'small' }, { name: '🎁 Big Crate · 150 credits', value: 'big' }, { name: '🧺 Grand Crate · 400 credits', value: 'grand' }))
    .addStringOption((o) => o.setName('note').setDescription('A little note').setMaxLength(120))),

  async autocomplete(interaction) {
    const typed = interaction.options.getFocused().toLowerCase();
    const have = await C.owned(interaction.user.id);
    await interaction.respond([...have.entries()].map(([k, n]) => ({ it: C.ITEMS[k], n })).filter((x) => x.it?.name.toLowerCase().includes(typed))
      .slice(0, 25).map((x) => ({ name: `${x.it.name} (you have ${x.n})`.slice(0, 100), value: x.it.id }))).catch(() => {});
  },

  async execute(interaction) {
    const from = interaction.user; const to = interaction.options.getUser('user');
    const item = interaction.options.getString('item'); const credits = interaction.options.getInteger('credits') ?? 0;
    const crate = interaction.options.getString('crate'); const cratePrice = crate ? C.CRATES[crate].price : 0; // v1.3 #37
    const raw = interaction.options.getString('note')?.trim() ?? '';
    if (to.bot || to.id === from.id) return interaction.reply({ content: '🎁 Pick someone else to spoil!', flags: eph });
    if (!item && !credits && !crate) return interaction.reply({ content: '🎁 Choose something from your collection, some credits or a gift crate.', flags: eph });
    if (item && !C.ITEMS[item]) return interaction.reply({ content: '🎁 Pick something from the list that pops up.', flags: eph });
    if (raw && require('../../lib/wordfilter').isBad(raw)) return interaction.reply({ content: '🎁 Let\'s keep notes kind. Try different words?', flags: eph });
    if (await P.muted(from.id)) return interaction.reply({ content: '🎁 You can\'t send gifts right now.', flags: eph });
    const today = (await query("SELECT count(*)::int AS n, COALESCE(sum(credits), 0)::int AS c FROM gifts WHERE sender = $1 AND at > now() - interval '1 day'", [from.id])).rows[0];
    if (today.n >= P.LIMITS.giftsPerDay) return interaction.reply({ content: `🎁 That's ${P.LIMITS.giftsPerDay} gifts today · more tomorrow!`, flags: eph });
    const cap = (await P.isNew(from.id)) ? P.LIMITS.newGiftCreditsPerDay : P.LIMITS.giftCreditsPerDay;
    if (credits && today.c + credits > cap) return interaction.reply({ content: cap - today.c > 0 ? `🎁 You can send ${cap - today.c} more credits today (${cap} a day${cap < P.LIMITS.giftCreditsPerDay ? ' in your first week' : ''}).` : `🎁 You've sent all ${cap} credits you can today · more tomorrow!`, flags: eph });
    if (item && (await P.isNew(from.id)) && C.ORDER.indexOf(C.ITEMS[item].rarity) >= 2) return interaction.reply({ content: '🎁 Rare things can be gifted after your first week in the Airi world.', flags: eph });

    if (item && C.ITEMS[item]?.bound) return interaction.reply({ content: `🤍 **${C.ITEMS[item].name}** is a keepsake: it stays with you.`, flags: eph });
    const ok = await tx(async (q) => {
      if (item) {
        const r = await q('UPDATE collection SET qty = qty - 1 WHERE user_id = $1 AND item = $2 AND qty >= 1 RETURNING qty', [from.id, item]);
        if (!r.rowCount) return 'You don\'t have that anymore.';
        await q('DELETE FROM collection WHERE user_id = $1 AND item = $2 AND qty = 0', [from.id, item]);
      }
      if (crate) {
        const r = await q("UPDATE wallets SET credits = credits - $2 WHERE guild_id = '0' AND user_id = $1 AND credits >= $2 RETURNING 1", [from.id, cratePrice]);
        if (!r.rowCount) return `A ${C.CRATES[crate].name} costs ${cratePrice} credits.`;
        await q(`INSERT INTO crates (user_id, crate, qty) VALUES ($1, $2, 1) ON CONFLICT (user_id, crate) DO UPDATE SET qty = crates.qty + 1`, [to.id, crate]);
      }
      if (credits) {
        const r = await q("UPDATE wallets SET credits = credits - $2 WHERE guild_id = '0' AND user_id = $1 AND credits >= $2 RETURNING 1", [from.id, credits]);
        if (!r.rowCount) return `You need ${credits} credits for that.`;
        await q(`INSERT INTO wallets (guild_id, user_id, credits) VALUES ('0', $1, $2)
          ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + $2`, [to.id, credits]);
      }
      await q('INSERT INTO gifts (sender, receiver, item, credits, note, guild_id) VALUES ($1, $2, $3, $4, $5, $6)', [from.id, to.id, item, credits, raw || null, interaction.guildId]);
      return null;
    }).catch((e) => { console.error('[gift]', e.message); return 'Something slipped, nothing was sent. Try again?'; });
    if (ok) return interaction.reply({ content: `🎁 ${ok}`, flags: eph });

    const got = item ? await C.give(to.id, item, 1, 'gift') : null;
    await require('../../lib/audit').log('gift', { actor: from.id, target: to.id, guildId: interaction.guildId, data: { item, credits } });
    require('../../lib/achieve').bump(from.id, 'gifts', 1).catch(() => {});
    const what = [item ? `**${C.ITEMS[item].name}**` : '', credits ? `**${credits} credits**` : '', crate ? `a ${C.CRATES[crate].emoji} **${C.CRATES[crate].name}**` : ''].filter(Boolean).join(' and ');
    const name = (u) => u.globalName ?? u.username;
    const here = interaction.guild && await interaction.guild.members.fetch(to.id).catch(() => null);
    if (here) {
      const pic = await giftPicture(item, name(from), name(to));
      return interaction.reply({
        content: [`🎁 **<@${from.id}> sent <@${to.id}> ${what.replace(/\*\*/g, '')}!**`, raw ? `-# "${raw}"` : '', got?.new ? '-# ✨ new in their collection' : '', ...(got?.sets ?? []).map((s) => `-# 🧩 that completed their **${s.name}** set!`)].filter(Boolean).join('\n'),
        files: pic ? [pic] : [], allowedMentions: { users: [to.id] },
      });
    }
    // somewhere else: a note for next time, and a DM if they're open
    const msg = `🎁 ${name(from)} sent you ${what.replace(/\*\*/g, '')}${raw ? ` · "${raw}"` : ''}`;
    await require('../../lib/notes').add(to.id, msg);
    await to.send({ content: `💌 **A gift arrived from the Airi world!**\n-# ${msg.slice(2)}${crate ? ' · open it in /collection' : ''}`, components: [require('../../lib/invite').inviteRow(interaction.client, 'Add Airi')], allowedMentions: { parse: [] } }).catch(() => {}); // #86
    return interaction.reply({ content: `💌 **Sent!** · ${what} is on its way to ${name(to)}\n-# they'll find it the next time they visit Airi`, flags: eph });
  },
};
