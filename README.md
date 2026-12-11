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

## Café Activity (voice channel)
`activity/` is the page that opens inside a voice channel (Discord Activity): the Cozy Corner café with live seats.
`bot/web.js` serves it and its small API on the same Render web service as the bot.
- Build: `npm install && npm run build` (bundles `activity/src` into `activity/dist/app.js`)
- Needs `DISCORD_CLIENT_SECRET` in Render → Environment (OAuth2 secret of the app), never in the repo.
- Developer Portal → Activities: URL mapping `/` → the Render web service address, then enable Activities.
