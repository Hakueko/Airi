const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { card } = require('../../lib/ui');
const { emoji } = require('../../config');
const { getJSON } = require('../../lib/http');

const cut = (s, n) => (s && s.length > n ? `${s.slice(0, n - 1)}…` : s || '—');

async function anime(q) {
  const url = `https://kitsu.io/api/edge/anime?page%5Blimit%5D=5&filter%5Btext%5D=${encodeURIComponent(q)}`;
  // Kitsu speaks JSON:API and refuses requests that don't ask for it
  const data = await getJSON(url, { headers: { Accept: 'application/vnd.api+json' } });
  const hit = (data.data ?? []).find((a) => a.attributes?.ageRating !== 'R18' && !a.attributes?.nsfw);
  if (!hit) return null;
  const a = hit.attributes;
  const title = a.titles?.en || a.canonicalTitle;
  const embed = card()
    .setTitle(`🌸 ${title}`)
    .setURL(`https://kitsu.io/anime/${a.slug}`)
    .setDescription(cut(a.synopsis, 700))
    .addFields(
      { name: 'Rating', value: a.averageRating ? `⭐ ${(a.averageRating / 10).toFixed(1)}/10` : '—', inline: true },
      { name: 'Episodes', value: String(a.episodeCount ?? '—'), inline: true },
      { name: 'Status', value: a.status ? a.status[0].toUpperCase() + a.status.slice(1) : '—', inline: true },
      { name: 'Aired', value: a.startDate ? `${a.startDate}${a.endDate ? ` → ${a.endDate}` : ''}` : '—', inline: true },
      { name: 'Age rating', value: a.ageRatingGuide || a.ageRating || '—', inline: true },
    )
    .setFooter({ text: 'Info from Kitsu' });
  if (a.posterImage?.medium) embed.setThumbnail(a.posterImage.medium);
  if (a.coverImage?.large) embed.setImage(a.coverImage.large);
  return { embed, link: `https://kitsu.io/anime/${a.slug}` };
}

async function movie(q) {
  // popcat changed its address once already, so try the new one first, then the old one
  let m = null;
  for (const url of [`https://api.popcat.xyz/v2/imdb?q=${encodeURIComponent(q)}`, `https://api.popcat.xyz/imdb?q=${encodeURIComponent(q)}`]) {
    try {
      const d = await getJSON(url);
      m = d?.message && typeof d.message === 'object' ? d.message : d;
      if (m?.title) break;
      m = null;
    } catch (err) {
      console.warn('[search] imdb', err.message);
    }
  }
  if (!m) return null;
  const embed = card()
    .setTitle(`🎬 ${m.title}${m.year ? ` (${m.year})` : ''}`)
    .setURL(m.imdburl || null)
    .setDescription(cut(m.plot, 700))
    .addFields(
      { name: 'Rating', value: m.rating ? `⭐ ${m.rating}/10` : '—', inline: true },
      { name: 'Runtime', value: m.runtime || '—', inline: true },
      { name: 'Type', value: m.type ? m.type[0].toUpperCase() + m.type.slice(1) : '—', inline: true },
      { name: 'Genres', value: m.genres || '—', inline: true },
      { name: 'Director', value: cut(m.director, 100), inline: true },
      { name: 'Actors', value: cut(m.actors, 200), inline: false },
    )
    .setFooter({ text: 'Info from IMDb' });
  if (m.poster && m.poster.startsWith('http')) embed.setThumbnail(m.poster);
  return { embed, link: m.imdburl };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('search')
    .setDescription('Look up a movie, TV show or anime 🍿')
    .addStringOption((o) => o.setName('type').setDescription('What are you looking for?').setRequired(true).addChoices(
      { name: 'Movie / TV', value: 'movie' },
      { name: 'Anime', value: 'anime' },
    ))
    .addStringOption((o) => o.setName('query').setDescription('The title').setRequired(true).setMaxLength(100)),
  async execute(interaction) {
    await interaction.deferReply();
    const type = interaction.options.getString('type');
    const q = interaction.options.getString('query');
    const found = await (type === 'anime' ? anime(q) : movie(q)).catch((err) => {
      console.warn(`[search] ${type} "${q}":`, err.message);
      return null;
    });
    if (!found) {
      return interaction.editReply(`${emoji.coffee} I couldn't find **${q}**. Check the spelling or try another title!`);
    }
    const components = found.link ? [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setLabel('More info').setStyle(ButtonStyle.Link).setURL(found.link),
    )] : [];
    await interaction.editReply({ embeds: [found.embed], components });
  },
};
