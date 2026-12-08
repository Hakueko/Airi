// Makes sure only ONE copy of Airi is online. During a deploy Render starts the new copy
// before stopping the old one; if both answered, buttons would be handled twice
// ("Someone else is already on it!"). The new copy waits here until the old one has left.
const crypto = require('node:crypto');
const { query } = require('../db');

const me = `${process.env.RENDER_INSTANCE_ID ?? 'local'}-${crypto.randomUUID().slice(0, 8)}`;
const LEASE_S = 30;
let beat = null;

async function tryTake() {
  const r = await query(
    `UPDATE bot_leader SET holder = $1, expires_at = now() + make_interval(secs => $2)
     WHERE id = 1 AND (holder = $1 OR holder IS NULL OR expires_at < now()) RETURNING 1`,
    [me, LEASE_S],
  );
  return r.rowCount > 0;
}

async function waitForTurn() {
  let told = false;
  while (!(await tryTake())) {
    if (!told) console.log('[leader] another copy of Airi is still online, waiting for it to stop…');
    told = true;
    await new Promise((res) => setTimeout(res, 3000));
  }
  console.log(`[leader] this copy is now the one online (${me})`);
  // Keep the lease fresh; if we ever lose it, stop so the other copy takes over cleanly
  beat = setInterval(async () => {
    try {
      if (!(await tryTake())) {
        console.error('[leader] lost the lead to another copy, shutting down');
        process.exit(0);
      }
    } catch (err) {
      console.error('[leader] heartbeat failed:', err.message);
    }
  }, 10_000);
}

async function release() {
  clearInterval(beat);
  await query('UPDATE bot_leader SET holder = NULL, expires_at = now() WHERE id = 1 AND holder = $1', [me]).catch(() => {});
}

module.exports = { waitForTurn, release };
