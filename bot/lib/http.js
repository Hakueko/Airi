// Fetch JSON with a timeout, so a slow website never freezes a command.
async function getJSON(url, { ms = 6000, headers = {} } = {}) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(ms),
    headers: { 'User-Agent': 'AiriBot (Discord bot)', Accept: '*/*', ...headers },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}`);
  return res.json();
}

module.exports = { getJSON };
