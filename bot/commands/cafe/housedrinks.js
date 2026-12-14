// /house-drinks: staff design the café's own drinks, layer by layer, with a live picture.
const {
  SlashCommandBuilder, MessageFlags, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder,
  ModalBuilder, TextInputBuilder, TextInputStyle, PermissionFlagsBits,
} = require('discord.js');
const { query } = require('../../db');
const { getCafe, closedText } = require('../../lib/cafe');
const levels = require('../../lib/cafelevel');
const { OPTIONS, STARTER, clean, describe, drinkCard } = require('../../lib/drinkart');
const house = require('../../lib/housedrinks');
const { isBad } = require('../../lib/wordfilter');

const PRICE = { min: 5, max: 30, start: 15 };
const NAME_MAX = 24;
const EMOJI_RE = /^\p{Extended_Pictographic}(️|‍\p{Extended_Pictographic}|\p{Emoji_Modifier})*$/u;
const PICK_EMOJI = { glass: '🥛', base: '🫗', layer: '🌈', foam: '☁️', topping: '✨' };

const isStaff = (i) => i.memberPermissions?.has(PermissionFlagsBits.ManageGuild);

// ---- the list of house drinks ----
async function listView(guildId, note = '') {
  const cafe = await getCafe(guildId);
  const slots = levels.perks(cafe.level).customDrinks;
  const drinks = house.listFor(guildId);
  const next = Object.entries(levels.UNLOCKS).find(([lv, u]) => Number(lv) > cafe.level && u.customDrinks);
  const lines = [
    '## 🎨 House drinks',
    slots
      ? `Your café can serve **${slots}** house drink${slots === 1 ? '' : 's'} (${drinks.length} on the menu).`
      : `House drinks unlock at **café level 3**. Every order helps the café grow ☕`,
    '',
    ...drinks.map((d) => `${d.emoji} **${d.name}** · \`${d.price}\` credits\n-# ${describe(d.recipe).text}`),
    next && slots ? `\n-# 🔓 Level ${next[0]} unlocks one more slot` : '',
    note ? `\n${note}` : '',
  ].filter((l) => l !== null && l !== undefined);
  const rows = [];
  if (drinks.length) {
    rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('hd:pick')
      .setPlaceholder('Change or remove a drink…')
      .addOptions(drinks.map((d) => ({ label: d.name, value: String(d.dbId), emoji: d.emoji, description: `${d.price} credits` })))));
  }
  rows.push(new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('hd:new').setLabel('Design a new drink').setEmoji('🎨').setStyle(ButtonStyle.Primary)
      .setDisabled(drinks.length >= slots),
  ));
  return { content: lines.join('\n'), embeds: [], files: [], attachments: [], components: rows, allowedMentions: { parse: [] } };
}

// ---- the builder ----
async function getDraft(id, userId) {
  const d = (await query('SELECT * FROM drink_drafts WHERE id = $1', [Number(id)])).rows[0];
  return d && d.user_id === userId ? d : null;
}

function select(draftId, field, placeholder, current, withNone) {
  const opts = OPTIONS[field].map((o) => ({ label: o.name, value: o.id, default: o.id === current }));
  if (withNone) opts.unshift({ label: 'None', value: 'none', emoji: '➖', default: !current });
  return new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
    .setCustomId(`hd:set:${draftId}:${field}`).setPlaceholder(placeholder).addOptions(opts));
}

// Pantry ingredients a house drink can use (2 to 5). Empty = worked out from its parts.
const HD_ING = ['beans', 'milk', 'oatmilk', 'coconut', 'cream', 'caramel', 'vanilla', 'hazelnut', 'floral', 'berries', 'fruit', 'whitechoc', 'cocoa', 'chai', 'matcha', 'tea', 'spice', 'mint', 'ice', 'sugar', 'almonds', 'lemons', 'chocchips', 'apples', 'blueberries'];
function ingredientsOf(d) {
  const pantry = require('../../lib/pantry');
  return d.ingredients && Object.keys(d.ingredients).length ? d.ingredients : pantry.fromArt(clean(d.recipe));
}
function ingredientSelect(d) {
  const pantry = require('../../lib/pantry');
  // Only your own picks are pre-selected (always 2–5). Worked-out ingredients can be 1 or 6+, which Discord refuses as defaults.
  const own = d.ingredients ? Object.keys(d.ingredients).filter((k) => HD_ING.includes(k)) : [];
  const cur = own.length >= 2 && own.length <= 5 ? own : [];
  return new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`hd:ing:${d.id}`)
    .setPlaceholder('🧺 Ingredients from the pantry (2 to 5)').setMinValues(2).setMaxValues(5)
    .addOptions(HD_ING.map((k) => ({ label: pantry.ING[k].name, value: k, emoji: pantry.ING[k].emoji, default: cur.includes(k) }))));
}

async function builderView(d, note = '') {
  const r = clean(d.recipe);
  const name = d.name || 'Your drink';
  const pic = await drinkCard(r, name);
  const info = `${d.emoji || '☕'} **${name}** · \`${d.price ?? PRICE.start}\` credits${d.name ? '' : ' · *press **Name and price** to name it*'}`;
  const page = d.page === 2
    ? [select(d.id, 'foam', `${PICK_EMOJI.foam} Foam or cream on top`, r.foam, true), select(d.id, 'topping', `${PICK_EMOJI.topping} Topping`, r.topping, true), ingredientSelect(d)]
    : [select(d.id, 'glass', `${PICK_EMOJI.glass} Glass`, r.glass), select(d.id, 'base', `${PICK_EMOJI.base} Drink`, r.base), select(d.id, 'layer', `${PICK_EMOJI.layer} Second layer`, r.layer, true)];
  const buttons = new ActionRowBuilder().addComponents(
    d.page === 2
      ? new ButtonBuilder().setCustomId(`hd:page:${d.id}:1`).setLabel('Glass and drink').setEmoji('⬅️').setStyle(ButtonStyle.Secondary)
      : new ButtonBuilder().setCustomId(`hd:page:${d.id}:2`).setLabel('Foam and topping').setEmoji('➡️').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`hd:info:${d.id}`).setLabel('Name and price').setEmoji('✏️').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`hd:save:${d.id}`).setLabel(d.drink_id ? 'Save changes' : 'Add to the menu').setEmoji('💾').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`hd:cancel:${d.id}`).setLabel('Cancel').setStyle(ButtonStyle.Secondary),
  );
  const ings = require('../../lib/pantry').ingLine(ingredientsOf(d)).join(' · ');
  const step = d.page === 2 ? `-# Step 2 of 2 · foam, topping and ingredients · uses ${ings}${d.ingredients ? '' : ' (from its parts: pick your own below)'}` : '-# Step 1 of 2 · glass and drink';
  return {
    content: [info, step, note ? `-# ${note}` : ''].filter(Boolean).join('\n'),
    embeds: [], files: pic ? [pic] : [], attachments: [], components: [...page, buttons], allowedMentions: { parse: [] },
  };
}

async function newDraft(guildId, userId, drink) {
  await query("DELETE FROM drink_drafts WHERE user_id = $1 OR created_at < now() - interval '1 day'", [userId]);
  const r = await query(
    'INSERT INTO drink_drafts (guild_id, user_id, drink_id, recipe, name, emoji, price) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *',
    [guildId, userId, drink?.dbId ?? null, JSON.stringify(drink?.recipe ?? STARTER), drink?.name ?? null, drink?.emoji ?? null, drink?.price ?? PRICE.start],
  );
  if (drink?.ingredients) {
    const x = await query('UPDATE drink_drafts SET ingredients = $2 WHERE id = $1 RETURNING *', [r.rows[0].id, JSON.stringify(drink.ingredients)]);
    return x.rows[0];
  }
  return r.rows[0];
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('house-drinks')
    .setDescription("Design your café's own drinks, layer by layer 🎨")
    .setDMPermission(false)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(interaction) {
    const cafe = await getCafe(interaction.guildId);
    if (!cafe.is_open) return interaction.reply({ content: closedText, flags: MessageFlags.Ephemeral });
    if (!isStaff(interaction)) return interaction.reply({ content: '🎨 Only staff with **Manage Server** can design house drinks.', flags: MessageFlags.Ephemeral });
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await interaction.editReply(await listView(interaction.guildId));
  },

  components: {
    hd: async (interaction, [action, id, arg]) => {
      if (!isStaff(interaction)) return interaction.reply({ content: '🎨 Only staff with **Manage Server** can design house drinks.', flags: MessageFlags.Ephemeral });
      const gid = interaction.guildId;
      const uid = interaction.user.id;
      // Answer Discord right away (pictures and the database can take a moment); the name form must open first, so not for "info"
      if (action !== 'info') await interaction.deferUpdate();

      if (action === 'new') {
        const cafe = await getCafe(gid);
        if (house.listFor(gid).length >= levels.perks(cafe.level).customDrinks) {
          return interaction.editReply(await listView(gid, '🔒 All your house drink slots are used. Remove one, or grow the café to unlock more.'));
        }
        return interaction.editReply(await builderView(await newDraft(gid, uid)));
      }

      if (action === 'pick') {
        const drink = house.listFor(gid).find((d) => String(d.dbId) === interaction.values[0]);
        if (!drink) return interaction.editReply(await listView(gid));
        return interaction.editReply({
          content: `${drink.emoji} **${drink.name}** · \`${drink.price}\` credits\n-# ${describe(drink.recipe).text}`,
          embeds: [], files: [], attachments: [],
          components: [new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId(`hd:edit:${drink.dbId}`).setLabel('Change it').setEmoji('🎨').setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId(`hd:del:${drink.dbId}`).setLabel('Remove from the menu').setEmoji('🗑️').setStyle(ButtonStyle.Danger),
            new ButtonBuilder().setCustomId('hd:list').setLabel('Back').setStyle(ButtonStyle.Secondary),
          )],
          allowedMentions: { parse: [] },
        });
      }

      if (action === 'list') return interaction.editReply(await listView(gid));

      if (action === 'edit') {
        const drink = house.listFor(gid).find((d) => d.dbId === Number(id));
        if (!drink) return interaction.editReply(await listView(gid));
        return interaction.editReply(await builderView(await newDraft(gid, uid, drink)));
      }

      if (action === 'del') {
        return interaction.editReply({
          content: '🗑️ Remove this drink from the menu? Orders already on the way are still served.',
          components: [new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId(`hd:delok:${id}`).setLabel('Yes, remove it').setStyle(ButtonStyle.Danger),
            new ButtonBuilder().setCustomId('hd:list').setLabel('Keep it').setStyle(ButtonStyle.Secondary),
          )],
        });
      }

      if (action === 'delok') {
        const r = await query(
          'UPDATE custom_drinks SET deleted_at = now(), deleted_by = $3 WHERE id = $1 AND guild_id = $2 AND deleted_at IS NULL RETURNING *',
          [Number(id), gid, uid]);
        if (r.rowCount) house.remember(r.rows[0]);
        return interaction.editReply(await listView(gid, r.rowCount ? `🗑️ **${r.rows[0].name}** is off the menu.` : ''));
      }

      // everything below works on a draft
      const d = await getDraft(id, uid);
      if (!d && action === 'info') return interaction.reply({ content: '⌛ That draft is gone. Open **/house-drinks** again.', flags: MessageFlags.Ephemeral });
      if (!d) return interaction.editReply(await listView(gid, '⌛ That draft is gone. Start again with **Design a new drink**.'));

      if (action === 'set') {
        const v = interaction.values[0];
        const recipe = clean({ ...d.recipe, [arg]: v === 'none' ? null : v });
        const r = await query('UPDATE drink_drafts SET recipe = $2 WHERE id = $1 RETURNING *', [d.id, JSON.stringify(recipe)]);
        return interaction.editReply(await builderView(r.rows[0]));
      }

      if (action === 'ing') {
        const ings = Object.fromEntries(interaction.values.slice(0, 5).map((k) => [k, 1]));
        const r = await query('UPDATE drink_drafts SET ingredients = $2 WHERE id = $1 RETURNING *', [d.id, JSON.stringify(ings)]);
        return interaction.editReply(await builderView(r.rows[0], 'Ingredients saved: they\'re used from the pantry for every cup'));
      }

      if (action === 'page') {
        const r = await query('UPDATE drink_drafts SET page = $2 WHERE id = $1 RETURNING *', [d.id, Number(arg) === 2 ? 2 : 1]);
        return interaction.editReply(await builderView(r.rows[0]));
      }

      if (action === 'info') {
        return interaction.showModal(new ModalBuilder().setCustomId(`hd:infosave:${d.id}`).setTitle('Name and price').addComponents(
          new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('name').setLabel('Name').setStyle(TextInputStyle.Short)
            .setMaxLength(NAME_MAX).setRequired(true).setPlaceholder('Berry Cloud Latte').setValue(d.name ?? '')),
          new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('emoji').setLabel('Emoji (one, optional)').setStyle(TextInputStyle.Short)
            .setMaxLength(8).setRequired(false).setPlaceholder('🍓').setValue(d.emoji ?? '')),
          new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('price').setLabel(`Price (${PRICE.min} to ${PRICE.max} credits)`).setStyle(TextInputStyle.Short)
            .setMaxLength(2).setRequired(true).setValue(String(d.price ?? PRICE.start))),
        ));
      }

      if (action === 'infosave') {
        const name = interaction.fields.getTextInputValue('name').replace(/\s+/g, ' ').trim();
        const em = interaction.fields.getTextInputValue('emoji').trim();
        const price = Number(interaction.fields.getTextInputValue('price'));
        let note = '';
        const patch = { name: d.name, emoji: d.emoji, price: d.price };
        if (!name || isBad(name)) note = "⚠️ That name can't go on the menu. Try another one.";
        else if (house.listFor(gid).some((x) => x.name.toLowerCase() === name.toLowerCase() && x.dbId !== d.drink_id)) note = '⚠️ There is already a house drink with that name.';
        else patch.name = name;
        if (em && !EMOJI_RE.test(em)) note = note || '⚠️ The emoji has to be one normal emoji, like 🍓. I kept ☕.';
        else patch.emoji = em || null;
        if (Number.isInteger(price) && price >= PRICE.min && price <= PRICE.max) patch.price = price;
        else note = note || `⚠️ The price has to be a whole number from ${PRICE.min} to ${PRICE.max}.`;
        const r = await query('UPDATE drink_drafts SET name = $2, emoji = $3, price = $4 WHERE id = $1 RETURNING *', [d.id, patch.name, patch.emoji, patch.price]);
        return interaction.editReply(await builderView(r.rows[0], note));
      }

      if (action === 'cancel') {
        await query('DELETE FROM drink_drafts WHERE id = $1', [d.id]);
        return interaction.editReply(await listView(gid));
      }

      if (action === 'save') {
        if (!d.name) return interaction.editReply(await builderView(d, '✏️ Give it a name first with **Name and price**.'));
        const cafe = await getCafe(gid);
        const recipe = JSON.stringify(clean(d.recipe));
        let row;
        if (d.drink_id) {
          row = (await query(
            `UPDATE custom_drinks SET name = $3, emoji = $4, price = $5, recipe = $6, updated_by = $7, updated_at = now(), ingredients = $8
             WHERE id = $1 AND guild_id = $2 AND deleted_at IS NULL RETURNING *`,
            [d.drink_id, gid, d.name, d.emoji || '☕', d.price, recipe, uid, d.ingredients ? JSON.stringify(d.ingredients) : null])).rows[0];
        } else {
          if (house.listFor(gid).length >= levels.perks(cafe.level).customDrinks) {
            return interaction.editReply(await builderView(d, '🔒 All your house drink slots are used.'));
          }
          row = (await query(
            'INSERT INTO custom_drinks (guild_id, name, emoji, price, recipe, created_by, ingredients) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *',
            [gid, d.name, d.emoji || '☕', d.price, recipe, uid, d.ingredients ? JSON.stringify(d.ingredients) : null])).rows[0];
        }
        await query('DELETE FROM drink_drafts WHERE id = $1', [d.id]);
        if (!row) return interaction.editReply(await listView(gid, '⌛ That drink was removed in the meantime.'));
        const it = house.remember(row);
        console.log(`[housedrinks] ${d.drink_id ? 'changed' : 'new'} #${row.id} "${row.name}" in ${gid} by ${uid}`);
        if (!d.drink_id && cafe.channel_id) {
          const ch = await interaction.client.channels.fetch(cafe.channel_id).catch(() => null);
          const pic = await drinkCard(it.recipe, it.name, 'new_drink.png');
          await ch?.send({
            content: `-# 🎨 New on the menu: ${it.emoji} **${it.name}** · ${it.price} credits. Order it with **/order**!`,
            files: pic ? [pic] : [], allowedMentions: { parse: [] },
          }).catch(() => {});
        }
        return interaction.editReply(await listView(gid, `✅ ${it.emoji} **${it.name}** is on the menu${d.drink_id ? ' (updated)' : ''}!`));
      }
    },
  },

  async setup() {
    await house.loadAll();
    require('../../lib/festival').loadDrinks();
  },
};
