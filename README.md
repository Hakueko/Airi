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
`activity/` is the page that opens inside a voice channel (Discord Activity): the Christmas café (art from `tools/banners/xmas_cafe.py`).
Click a glowing chair to sit (your avatar shows there, your pet sits next to you), click the counter to order, click the wall board for café stats.
Works on phones (portrait: swipe to look around; tap a chair, then tap again to sit).
`bot/web.js` serves it and its small API on the same Render web service as the bot.
- Build: `npm install && npm run build` (bundles `activity/src` into `activity/dist/app.js`)
- Needs `DISCORD_CLIENT_SECRET` in Render → Environment (OAuth2 secret of the app), never in the repo.
- Developer Portal → Activities: URL mapping `/` → the Render web service address, then enable Activities.
- Developer Portal → Activities → Settings → Supported Platforms: tick iOS and Android for phones.
- Pictures are cached for a day: a changed picture needs a new file name (e.g. `seats-xmas-2.png`).

## Café features (batch 4 and 5)
- `/pet shop` (snacks, toys, things to wear that show on the card), `/pet play`, `/pet train` (tricks; pets show them off in the café for tips), `/pet wear`.
- `/passport`: a stamp for every server café you order at; rewards at 3, 5, 10 and 20 cafés.
- `/festival`: Christmas, Valentine's, Blossom, Summer and Halloween, each with its own drinks, a badge (3 drinks) and a café goal. Defined in `bot/lib/festival.js`.
- Test helpers: `/dev pet-show`, `/dev pet-lesson`, `/dev festival`, `/dev seats`.

## Profile & levels
- Levels ("Regulars"): XP from chatting, voice and treats; level n → n+1 needs 100 + 75 × (n − 1) XP. Ranks: New face, Familiar face (3), Regular (5), Café friend (10), Local favourite (15), Part of the furniture (20), Café legend (30). Each level gives level × 5 credits; levels set before this existed are recorded quietly. `bot/lib/levels.js`.
- `/profile view` (pixel card: avatar in a frame, pet on a cushion, level, credits, orders, badges, place, bio, coffee buddy) and `/profile bio`.
- `/leaderboard` (levels, credits, baristas, pets) and `/levels` (admins: role rewards at levels).
- Test: `/dev xp`.

## Interaction
- `/hug`, `/pat`, `/poke`, `/bonk` (with a baguette), `/kiss` (asks first), `/cheers`, `/latteart`: a picture card with both avatars in photo frames on the counter, a pixel prop, and the counts on the board; a button to answer back. To yourself: Airi does it to you. All in `bot/lib/interact.js` (props and background: `tools/banners/interact.py`).
- `/hearts` (was /lovebalance): got and gave per action, and how sweet or cheeky it all is.
- `/marry` (propose with a 100-credit ring, status, divorce) and `/bestie` (up to 3; ask, list, remove). A partner shows on `/profile` instead of the coffee buddy. `bot/lib/bonds.js`.

## Fun
- `/tord` solo or versus (lobby, turns, 2 skips each, Answer form, host ends; PG / PG-13). Questions from api.truthordarebot.xyz with our own backups (`bot/lib/games.js`).
- `/wyr` and `/nhie`: live vote buttons. `/trivia` (Open Trivia DB, 30 s, streaks). `/guessflag play|top` (easy, normal, hard = type it). `/brewdle guess|board`: a daily café word per server; the channel only sees squares.
- `/tictactoe` vs a friend (accept first) or Airi, optional bet (taken when the game starts; against Airi the café till matches it). `/8ball` (coffee cup fortune), `/ship` (love percentage card).
- Wins give credits and XP from a separate daily game cap (`RULES.game` in economy.js).

## Airi chat
- Airi answers as the café's barista using Claude (Anthropic API, `claude-haiku-5-5`, thinking off, low effort). `bot/lib/airichat.js`.
- `/airi mode`: off · shy (answers mentions and replies) · normal (also her name, emoji reactions to greetings/coffee/birthdays, café news comments) · chatty (also joins conversations with a line). `/airi channel #x keep-out|chat|auto`, `/airi status`.
- She chats in every channel, sorted by `bot/lib/chatchannels.js`: **closed** (announcement channels, read-only staff boards, names/topics like rules, info, news, roles, welcome, logs, level-ups) = never; **quiet** (art, counting, vent, bot commands, memes, staff…) = only when mentioned; everything else **open**. `/airi channel` overrides (table `chat_channels`).
- She can place real orders: "airi get IceWolf a coffee, I'll pay" → Claude tool `place_order` → `order.place()` (paid by the asker, a treat goes to the friend; no drink named = the friend's usual; unclear drink = she asks). Tools are only sent when the message sounds like an order. Receipt line under her reply.
- Her character sheet and backstory are `PERSONA` in `bot/lib/airichat.js`; what she knows about each regular comes from `bot/lib/regulars.js`.
- She stays quiet in busy channels (8+ messages or 4+ people a minute) and for 30 min after a serious message; at most one join-in per channel every 15 min and per server every 4 min.
- Café news (level-ups, festival, pet tricks, weddings) gets a short comment from her: `cafelog.log(..., { airi: 'what happened' })`.
- Limits: 100 replies per server per day, 4 s per person, 8 s per channel, a join-in at most every 20 min.
- Render → Environment: `ANTHROPIC_API_KEY` (never anywhere else). Optional: `AIRI_CHAT_MODEL`, `MESSAGE_CONTENT_INTENT=true` (needs the Message Content intent turned on in the Developer Portal; without it Airi only sees mentions).

## Help
- `/help` (ephemeral): a café guide card (guidebook and chalkboard, `cards/help.png` from `boards.py help_bg`) with a page menu: Café, Games, Friends, Profile, Talk to Airi, Tools. Pages are built from the loaded commands (folder = page, `PAGES` in `bot/commands/utility/help.js`), with clickable command mentions; admin-only commands (any command with default permissions) are gathered on the **Setup** page, with the first steps (/start, /settings, /airi mode) on top. New commands appear by themselves.
- When Airi joins a server, the owner gets a welcome DM (guide card + the 3 first steps); if their DMs are closed it goes to the system channel. Test it with `/dev welcome-dm`.

## Showroom (test & support server)
- The bot owner types `airi build showroom` in a fresh server (Airi needs Administrator): roles (Airi Team, Barista, level roles 5/10/15/30, Testing Airi, News ping), 5 categories with channels and read-only permissions, Airi's café set up there (open, chatty, settings channels) and the welcome, rules and news posts. Safe to run again. Then Server Settings → Server Template. Code: `bot/commands/dev/showroom.js`.
- Owner lines (any server, bot owner only, no slash command): `airi give xp @user 500`, `airi give credits @user 500`, `airi take credits @user 200`, `airi cafe max` or `airi cafe level 12` (20 = every unlock), `airi usage` / `airi usage 7` / `airi usage 30` (Airi chat tokens and cost across all servers that used her). Code: `bot/commands/dev/owner.js`.

## Keeping an eye on things
- Error reports: set `ERROR_CHANNEL_ID` in Render (the showroom's #airi-errors). Command/button errors, unhandled errors and connection errors are posted there; the same error once per 15 min with a repeat count. `bot/lib/report.js`.
- Update tip: the first time an admin of a server without a café uses a command, Airi adds one private note pointing to /start (once per server, settings key `updateTip`). `bot/lib/updatetip.js`.

## Votes
- top.gg webhook: `POST /topgg` on the Render URL. Signed webhooks (current dashboard): `TOPGG_WEBHOOK_SECRET` = the `whs_…` secret top.gg shows after saving the URL. Legacy webhooks: Authorization = `TOPGG_WEBHOOK_AUTH`. Retries of the same vote are ignored (`votes.ext_id`).
- top.gg page data: set `TOPGG_TOKEN` (top.gg → Integrations & API → Token, Write permission). Airi posts the server count (v1 `PATCH /api/v1/projects/@me/metrics`, legacy fallback) at start, every 30 min and a minute after joining/leaving, and the command list (`PUT …/commands`) once per start. Each vote waits 7 days; `/vote` claims it in that server: 30 credits + 20 XP per vote (double on weekends), Supporter badge at 10 votes, thank-you DM. `bot/lib/topgg.js`, table `votes` (migration 030).
- Other bot lists: set any of `DISCORDBOTLIST_TOKEN` (discordbotlist.com), `DBOTSGG_TOKEN` (discord.bots.gg), `DISCORDS_TOKEN` (discords.com), `DISCORDPLACE_TOKEN` (discord.place) and Airi posts her server count there on the same schedule. Lists without a token are skipped. `bot/lib/botlists.js`.
- Growth: a small grey vote line under `/daily` and your own `/wallet` (at most once every 20 hours, never if you voted in the last 12), `bot/lib/votenudge.js`. "Add Airi" buttons on `/about`, `/help`, `/profile view` and `/family view`, `bot/lib/invite.js`.
- `/start` → **Set up for me**: creates whatever is missing (a ☕ Café category with `☕・café` and a read-only `📰・café-news`, a mentionable `Barista` role, or reuses an existing "Barista(s)" role), saves them and names the café after the server if it has no name. Needs Manage Channels + Manage Roles; without them it says which are missing and changes nothing. The invite link now asks for Manage Channels too (`INVITE_PERMISSIONS` 275146722384).

## Server events
- Rush drops: when a rush hour or café party starts, a bean drop is scheduled at a random moment in it (`drop.fall`); first three to press Grab get 15/10/5 credits (open 90 s).
- Counting: `/events counting #channel`; wrong number or counting twice in a row resets, every 100 gives 25 credits, best is saved. Needs MESSAGE_CONTENT_INTENT.
- Weekly tournament: every game win = 1 point (`games.played`), ends Sunday 19:00 UTC (`tourney.end` job), top 3 get 150/90/50 credits and the winner the 🏆 Weekly champion badge, posted in café news. `/tournament` shows the standings card.
- `/events` (admins): counting channel, drops on/off, tournament on/off, status. Code: `bot/lib/events.js`.

## More games
- `/hangman` ("Last sip"): café words in 4 groups, a mug that empties with every wrong letter (6 sips), letter menus A–M / N–Z, guess-the-word button. Picture card on the vote background (`votecard.mug`).
- `/memory`: 4×4 face-down café treats, flip two at a time; fewer moves = bigger reward (≤12 moves ×1.6).
- `/paranoia @player`: Airi whispers a question (only the target can read it), they answer with a name, a coin flip reveals the question or not, then they pick who goes next.
- All three count for the weekly tournament (`games.played`).

## Family
- `/family adopt @user` (they accept; your partner is a parent too; one family per kid; up to 6 kids; no adopting your partner or anyone above you in the tree), `/family view [@user]` (family photo card: framed photo on the sill, parents / you + partner / kids on the chalkboard, siblings), `/family leave @user` (let a kid go or leave your parents). Stored as bonds kind `child` (a = parent, b = kid). `bot/lib/family.js`.

## Activity extras
- Quick emotes: 👋 ☕ 💕 😂 😴 buttons in the bar when seated (`POST /api/emote`, one per 2 s); a bubble shows above the seat for everyone for ~7 s (kept in memory).
- Drinks on the table: the newest unexpired item on each person's tray shows next to their seat (`state()` → `p.drink`).

## v1.1 · The Living Café

- **Style**: no embeds anywhere (`bot/lib/plain.js` converts any embed into a bold headline, the text and `-#` grey lines; `/embed` keeps real embeds with `keepEmbeds: true`).
- **Menu book** `/menu` (`bot/lib/menubook.js`): two items per page, photos cropped from the banners, ingredients with stock dots, reviews, sold-out stamps; chapters Coffee, Tea & more, Sweets, Festival, House drinks, Discovered. Order from the page.
- **Reviews**: "Rate it" under served tickets (1–5 stars + a short note). Café stars (`bot/lib/stars.js`) from reviews, the food critic and how happy the regulars are.
- **Pantry** `/pantry` (`bot/lib/pantry.js`): 29 ingredients plus 7 festival-only ones (sold only during their festival), real shelf lives, ingredients ≈ 27–38% of an item's price, a short baking game (clean = one extra, messy = two burnt), an "Every batch" view, every purchase is its own batch (oldest used first), sweets baked in batches of 6, a daily budget of 100 + 20 × café level (then the till, which staff can lock). Modes: `auto` (Airi restocks every morning, default) and `managed`. Sold out → a friendly reply and one grouped note per day in the private barista news (`cafes.staff_channel_id`) with restock buttons; a morning report at 06:00 UTC. Today's special prefers something about to expire.
- **Regulars** `/regulars` (`bot/lib/npcs.js`): ten hand-written characters visit active cafés (people around in the last 6 hours), order on the board (anyone can brew them if there's no barista role), tip, give hearts, unlock four story chapters each, sign the guest book. Rare visitors: the travelling merchant, the mystery customer (lab hints). Owner line `airi visit [name]`.
- **Solo shift** in `/shift` (`bot/lib/solo.js`): five regulars in a row, combos, latte art, 3 a day. **Latte art**: the art step asks for a pattern; regulars tip more for their favourite.
- **Recipe lab** `/lab` (`bot/lib/lab.js`): 13 secret drinks (one is Airi's Honey Oat Latte) (exact ingredient sets), 5 tries a day, the first discoverer is named, discovered drinks join the menu (`l_<key>` items).
- **Pets** (`bot/lib/petlife.js`): `/pet explore` (2/4/8h, finds + a story), `/pet job` (greeter, pantry guard, singer), growth stages, `/pet playdate`.
- **Barista** `/barista` (`bot/lib/skills.js`): ranks up to Master roaster, one skill point per rank (speed, art, charm, care).
- **Goals** `/goals` (`bot/lib/goals.js`): three daily goals and collections.
- **Living café** (`bot/lib/living.js`, `bot/lib/weather.js`): weather and time of day per server, surprises (power cut, busker, free crate), the Sunday Café Gazette, the café league `/league` between servers, `/story airi` chapters by café level and a weekly mystery (`/story solve`).
- **Help & welcome** (`bot/lib/guides.js`): guide pages in `/help`, and the owner's welcome DM explains setup first, then a "Deep dive" menu.
- **Update Log**: owner lines `airi preview update log` (here) and `airi send update log` (every café's news, once).
- **House drinks** pick 2–5 pantry ingredients in the designer (`custom_drinks.ingredients`, migration 034); without a pick they're worked out from the drink's parts. The menu book shows seasonal ribbons, tags and who wrote each quote.
- Migrations `033_v1_1_living_cafe.sql` and `034_house_drink_ingredients.sql`. Version 1.1.0.
