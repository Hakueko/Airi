// "45 min", "2h 15m", "3d 4h"
function duration(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s < 60) return 'less than a minute';
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
  return `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h`;
}

// Discord timestamp tag: <t:123:R> shows "in 5 minutes" and counts by itself
const stamp = (date, style = 'R') => `<t:${Math.floor(new Date(date).getTime() / 1000)}:${style}>`;

module.exports = { duration, stamp };
