# Airi

Cozy café Discord bot. Node.js + discord.js v14 + Postgres (Neon). Hosted on Render (Background Worker).

## Rules
- CommonJS, no build step. Keep dependencies minimal (discord.js, pg).
- One file per slash command in `bot/commands/<category>/`. A command file exports
  `data`, `execute`, optional `components` (customId prefix → handler, ids look like `prefix:action:arg`)
  and optional `setup(client)` for listeners and scheduler jobs.
- Database changes only through new numbered files in `bot/migrations/` (never edit old ones).
- Timed things go through `lib/scheduler.js` (stored in the `jobs` table), never long `setTimeout`s.
- Style: colours and emojis from `bot/config.js`. Warm, short, friendly texts with one emoji.
- Never commit secrets. Tokens and the database URL live only in Render → Environment.
- Before pushing: `npm run check`.
