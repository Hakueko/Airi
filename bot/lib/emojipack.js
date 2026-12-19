// v1.3 (#108): the Airi emoji pack. Server staff add Airi's pixel emoji to their server with /cafe emojis:
// Airi's face in four moods, two lattes, and the café pets. Airi needs the "Manage Expressions" permission.
const fs = require('node:fs');
const path = require('node:path');
const { PermissionFlagsBits } = require('discord.js');

const DIR = path.join(__dirname, '..', 'assets');
const PACKS = {
  airi: { name: 'Airi & lattes', emoji: '☕', files: () => fs.readdirSync(path.join(DIR, 'emoji')).filter((f) => f.endsWith('.png')).map((f) => ({ name: f.slice(0, -4), file: path.join(DIR, 'emoji', f) })) },
  pets: { name: 'Café pets', emoji: '🐾', files: () => fs.readdirSync(path.join(DIR, 'pets', 'emoji')).filter((f) => f.endsWith('.png')).map((f) => ({ name: `airi_${f.slice(0, -4)}`, file: path.join(DIR, 'pets', 'emoji', f) })) },
};

async function add(guild, pack) {
  const me = guild.members.me;
  if (!me?.permissions.has(PermissionFlagsBits.ManageGuildExpressions)) return { error: 'Airi needs the **Manage Expressions** permission to add emoji. Give it to her role, then try again.' };
  const have = await guild.emojis.fetch();
  const names = new Set(have.map((e) => e.name));
  const max = { 0: 50, 1: 100, 2: 150, 3: 250 }[guild.premiumTier] ?? 50;
  let free = max - have.filter((e) => !e.animated).size;
  const added = []; let skipped = 0;
  for (const f of PACKS[pack].files()) {
    if (names.has(f.name)) { skipped += 1; continue; }
    if (free <= 0) break;
    const e = await guild.emojis.create({ attachment: f.file, name: f.name, reason: 'Airi emoji pack (/cafe emojis)' }).catch(() => null);
    if (e) { added.push(`<:${e.name}:${e.id}>`); free -= 1; }
  }
  return { added, skipped, full: free <= 0, total: PACKS[pack].files().length };
}

module.exports = { PACKS, add };
