// Timed jobs stored in the database, so they survive restarts and deploys.
const { query } = require('../db');

const handlers = new Map();
let timer = null;

function on(kind, fn) {
  handlers.set(kind, fn);
}

async function schedule(kind, runAt, payload = {}) {
  const r = await query(
    'INSERT INTO jobs (kind, run_at, payload) VALUES ($1, $2, $3::jsonb) RETURNING id',
    [kind, new Date(runAt), JSON.stringify(payload)],
  );
  return r.rows[0].id;
}

async function tick(client) {
  // Claim due jobs first, so two copies of the bot never run the same job.
  const due = await query(
    `UPDATE jobs SET done = true
     WHERE id IN (
       SELECT id FROM jobs WHERE NOT done AND run_at <= now()
       ORDER BY run_at LIMIT 25 FOR UPDATE SKIP LOCKED)
     RETURNING *`,
  );
  for (const job of due.rows) {
    const fn = handlers.get(job.kind);
    if (!fn) {
      console.warn(`[jobs] no handler for ${job.kind}`);
      continue;
    }
    try {
      await fn(client, job.payload);
    } catch (err) {
      console.error(`[jobs] ${job.kind} #${job.id} failed:`, err.message);
      if (job.attempts < 4) {
        await query(
          `UPDATE jobs SET done = false, attempts = attempts + 1,
             run_at = now() + interval '1 minute' WHERE id = $1`,
          [job.id],
        );
      }
    }
  }
}

function start(client, everyMs = 10_000) {
  if (timer) return;
  const run = () => tick(client).catch((err) => console.error('[jobs] tick', err.message));
  run();
  timer = setInterval(run, everyMs);
}

module.exports = { on, schedule, start, _handlers: handlers };
