const fs = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is missing. Add it in Render → Environment.');
  process.exit(1);
}

// Neon links end in ?sslmode=require. We remove it and turn on full certificate
// checking ourselves, which is safer and stops pg's SSL warning in the logs.
const url = new URL(process.env.DATABASE_URL);
url.searchParams.delete('sslmode');

const pool = new Pool({
  connectionString: url.toString(),
  ssl: { rejectUnauthorized: true },
  max: 10,
});

pool.on('error', (err) => console.error('[db] idle client error', err.message));

const query = (text, params) => pool.query(text, params);

// Runs every .sql file in migrations/ once, in order.
async function migrate() {
  await query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name TEXT PRIMARY KEY, ran_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
  const dir = path.join(__dirname, 'migrations');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    const done = await query('SELECT 1 FROM schema_migrations WHERE name = $1', [file]);
    if (done.rowCount) continue;
    const sql = fs.readFileSync(path.join(dir, file), 'utf8');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
      await client.query('COMMIT');
      console.log(`[db] migrated ${file}`);
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
}

// Small helpers for server settings (stored as JSON per server).
async function getSettings(guildId) {
  const r = await query('SELECT settings FROM guilds WHERE guild_id = $1', [guildId]);
  return r.rows[0]?.settings ?? {};
}

async function setSettings(guildId, patch) {
  await query(
    `INSERT INTO guilds (guild_id, settings) VALUES ($1, $2::jsonb)
     ON CONFLICT (guild_id) DO UPDATE SET settings = guilds.settings || EXCLUDED.settings`,
    [guildId, JSON.stringify(patch)],
  );
}

// Runs fn(q) inside one transaction (all or nothing): for trades, market sales and gifts
async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const out = await fn((text, params) => client.query(text, params));
    await client.query('COMMIT');
    return out;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { pool, query, migrate, getSettings, setSettings, tx };
