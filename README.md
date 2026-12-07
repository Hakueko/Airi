# ☕ Airi

A cozy café bot for Discord: run a coffee shop with your server, adopt a pet, play games and hang out together.

## Run on Render (Background Worker)

| Setting | Value |
|---|---|
| Build command | `npm install` |
| Start command | `npm start` |
| Region | Frankfurt (same as the Neon database) |

Environment variables (see `.env.example`): `DISCORD_TOKEN`, `CLIENT_ID`, `DEV_GUILD_ID` (test server only), `DATABASE_URL`, `MEMBERS_INTENT`.

The database tables are created automatically on the first start.

## Structure

```
bot/
  index.js        start-up, interaction router
  config.js       colours, emojis, version
  db.js           Postgres + migrations
  migrations/     numbered .sql files
  lib/            scheduler (timed jobs), ui helpers, time helpers
  commands/       one file per slash command, grouped by category
```
