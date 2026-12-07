// Reads "10m", "2h 30m", "1d", "45 minutes", "1 hour" into milliseconds (null if it can't)
const UNITS = { s: 1e3, m: 60e3, h: 3600e3, d: 86400e3, w: 604800e3 };
const ALIASES = {
  s: 's', sec: 's', secs: 's', second: 's', seconds: 's',
  m: 'm', min: 'm', mins: 'm', minute: 'm', minutes: 'm',
  h: 'h', hr: 'h', hrs: 'h', hour: 'h', hours: 'h',
  d: 'd', day: 'd', days: 'd',
  w: 'w', week: 'w', weeks: 'w',
};

function parseDuration(text) {
  const re = /(\d+(?:\.\d+)?)\s*([a-z]+)/gi;
  let total = 0;
  let matched = '';
  for (const [all, n, unit] of String(text).matchAll(re)) {
    const u = ALIASES[unit.toLowerCase()];
    if (!u) return null;
    total += Number(n) * UNITS[u];
    matched += all;
  }
  if (!total || matched.replace(/\s/g, '').length !== String(text).replace(/[\s,]|and/gi, '').length) return null;
  return Math.round(total);
}

module.exports = { parseDuration };
