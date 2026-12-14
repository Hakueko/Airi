// Time of day and weather in each café (v1.1). The same for everyone in a server for three hours,
// different between servers, following the season. Regulars order to match it (hot drinks when it snows…).
const { season } = require('./cafe');

const KINDS = {
  clear: { name: 'Clear sky', emoji: '☀️', night: '🌙', cozy: 0 },
  cloudy: { name: 'Cloudy', emoji: '☁️', cozy: 0 },
  rain: { name: 'Rainy', emoji: '🌧️', cozy: 1, hot: true },
  storm: { name: 'Stormy', emoji: '⛈️', cozy: 1, hot: true },
  snow: { name: 'Snowing', emoji: '❄️', cozy: 2, hot: true },
  windy: { name: 'Windy', emoji: '🍃', cozy: 1, hot: true },
  hot: { name: 'Hot and sunny', emoji: '🌞', cold: true },
  blossom: { name: 'Blossoms in the wind', emoji: '🌸', cozy: 0 },
};
const ODDS = {
  winter: [['snow', 30], ['rain', 15], ['cloudy', 25], ['clear', 20], ['windy', 10]],
  spring: [['rain', 30], ['clear', 35], ['cloudy', 20], ['blossom', 15]],
  summer: [['clear', 50], ['hot', 25], ['storm', 10], ['cloudy', 15]],
  autumn: [['rain', 35], ['windy', 20], ['cloudy', 25], ['clear', 20]],
};
const PARTS = [
  { key: 'night', name: 'night', from: 0, to: 6 },
  { key: 'morning', name: 'morning', from: 6, to: 12 },
  { key: 'afternoon', name: 'afternoon', from: 12, to: 18 },
  { key: 'evening', name: 'evening', from: 18, to: 24 },
];

function hash(str) { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

function partOf(date = new Date()) { const h = date.getUTCHours(); return PARTS.find((p) => h >= p.from && h < p.to); }

function now(guildId, date = new Date()) {
  const block = Math.floor(date.getUTCHours() / 3);
  const seed = hash(`${guildId}:${date.toISOString().slice(0, 10)}:${block}`) % 100;
  const table = ODDS[season(date)];
  let acc = 0; let key = table[0][0];
  for (const [k, w] of table) { acc += w; if (seed < acc) { key = k; break; } }
  const k = KINDS[key];
  const part = partOf(date);
  const emoji = part.key === 'night' && key === 'clear' ? k.night : k.emoji;
  return { key, ...k, emoji, part: part.key, line: `${emoji} ${k.name.toLowerCase()} ${part.name}` };
}

module.exports = { KINDS, PARTS, now, partOf };
