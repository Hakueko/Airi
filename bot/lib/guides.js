// Guides (v1.1): step-by-step setup and a deep dive into every part of the café.
// Used by the welcome DM to server owners ("Deep dive" menu) and by /help (guide pages).
// m(name, sub) makes a clickable command mention.
const VERSION = '1.3';

const GUIDES = {
  setup: {
    name: 'Set up your café', emoji: '🛠️', about: 'Every step, from zero to open',
    text: (m) => [
      '🛠️ **Set up your café, step by step**',
      `**1. Open the café** · ${m('cafe', 'open')}`,
      '-# press **Set up for me**: Airi creates a ☕ café channel, a 📰 café news channel, a private 📋 barista news channel and a Barista role (she needs Manage Channels and Manage Roles for that, and tells you if they\'re missing)',
      '-# or pick your own channels and role in the menus · then **Café details** for the name and tagline · then **Open the café** 🎉 (members get a welcome gift)',
      '**2. Baristas** · give the Barista role to the people who should brew',
      `-# orders appear in the café channel with **Claim & brew** · baristas brew a short step game · ${m('counter', 'shift')} clocks them in so only on-duty baristas get pinged · no role? orders go to licensed baristas on the global board, then Airi`,
      `**3. Your server's extras** · ${m('settings')}`,
      '-# welcome cards, birthday wishes, suggestions, the favourites wall, and 🧺 **pantry, regulars & barista news**',
      `**4. Airi's chat** · ${m('airi', 'mode')} and ${m('airi', 'channel')}`,
      '-# she starts shy (answers when mentioned) · make her chattier, or keep her out of channels · she already stays quiet in news, rules and staff channels',
      `**5. Levels and events** · ${m('levels', 'role-add')} and ${m('cafe', 'events status')} · see everything at a glance in ${m('cafe', 'dashboard')}`,
      '-# give roles at levels · turn on a counting channel, rush-hour bean drops and the weekly game tournament',
      '-# that\'s it! Everything else runs by itself: regulars walk in, the pantry restocks, the Gazette comes out on Sundays.',
    ],
  },
  pantry: {
    name: 'Menu, pantry & orders', emoji: '🧺', about: 'The menu book, ingredients that expire, sold out',
    text: (m) => [
      '🧺 **Menu, pantry & orders**',
      `**The menu book** · ${m('menu')}`,
      '-# turn the pages: every drink and sweet with its photo, price, ingredients (🟢 in stock · 🟡 low · 🔴 out), tags, reviews and a quote from a guest · seasonal picks wear a ribbon · order straight from the page',
      `**Ordering** · ${m('order')}`,
      '-# a ticket appears in the café channel · a barista (or Airi) brews it · it lands on your tray · rate it ⭐ afterwards, the best reviews show in the book',
      `**The pantry** · ${m('pantry')}`,
      '-# every drink uses real ingredients (about a third of its price) · everything is bought in batches that really expire (milk in 4 days, beans in 30…) and the oldest is used first · "Every batch" shows them all',
      '-# sweets are baked in batches of 6 with a short baking game: clean and quick bakes one extra, a messy one burns a couple',
      '-# festivals bring their own ingredients (gingerbread syrup, rose syrup, pumpkin spice…) that the supplier only sells while they last',
      '-# the café gets a daily supplier budget (100 + 20 per café level), then the till pays · staff can lock the till',
      '**Two modes** (in /settings or /pantry)',
      '-# 🤖 **Airi restocks** (default): she buys the basics every morning, nothing ever runs out',
      '-# 🧑‍🍳 **Baristas manage**: you buy, bake and plan · sold-out orders and a morning report (what expires, what\'s low, what went off) go to the private barista news',
      '-# today\'s special is picked from what\'s about to expire',
      `-# house drinks (${m('house-drinks')}) use the ingredients you pick for them in the designer`,
    ],
  },
  regulars: {
    name: 'Regulars, solo shifts & the lab', emoji: '🪑', about: 'The café cast, playing alone, secret drinks',
    text: (m) => [
      '🪑 **Regulars, solo shifts & the lab**',
      `**The regulars** · ${m('regulars')}`,
      '-# ten hand-written characters walk into your café on their own schedule (and the weather) and order like everyone else · anyone can brew their order if there\'s no barista role',
      '-# serving them earns tips and ❤️ hearts · chat with them and bring gifts from your tray · hearts unlock their story, four chapters each',
      '-# they sign the guest book, react to their drink, and keep the café\'s ⭐ stars up when they leave happy',
      `**Solo shift** · ${m('counter', 'solo')}`,
      '-# five regulars in a row, just for you · clean, quick brews build a 🔥 combo · pick their favourite latte art for a bigger tip · 3 a day',
      `**The recipe lab** · ${m('lab')}`,
      '-# mix 2–4 pantry ingredients · 13 secret drinks to discover · the first discoverer\'s name goes on the drink and it joins the menu · rumours and a mysterious customer drop hints',
      `**Barista ranks** · ${m('academy', 'skills')}`,
      '-# Trainee → Barista → Senior → Head barista → Master roaster · every rank gives a skill point: ⚡ speed, 🎨 latte art, 💬 charm, 🐾 pet care',
    ],
  },
  pets: {
    name: 'Pets', emoji: '🐾', about: 'Adopt, feed, explore, jobs',
    text: (m) => [
      '🐾 **Pets**',
      `**Adopt** · ${m('pet', 'adopt')} · twenty café pets: nine free, eleven more for credits`,
      `**Care** · ${m('pet', 'feed')} · ${m('pet', 'play')} · ${m('pet', 'train')} · ${m('pet', 'shop')}`,
      '-# they eat sweets from your tray (their favourite counts double), get hungry over time, learn tricks and wear cute things · they grow 🌱 little → 🌿 young → 🌳 grown',
      `**Expeditions** · ${m('pet', 'explore')}`,
      '-# 2, 4 or 8 hours out in town, or 12 hours to another café in the Airi world (they bring back a postcard for your collection) · credits, ingredients, snacks, souvenirs and a little story',
      `**Café jobs** · ${m('pet', 'job')}`,
      '-# 👋 greeter (+2 on regulars\' tips) · 🐭 pantry guard (one batch keeps a day longer each morning) · 🎶 singer (regulars visit more often)',
      `**Playdates** · ${m('pet', 'playdate')} · both pets get happier and learn something`,
      '-# careful: hungry pets sometimes cause mischief at the tables 🐾',
    ],
  },
  games: {
    name: 'Games & events', emoji: '🎲', about: 'Mini-games, tournaments, mysteries, the league',
    text: (m) => [
      '🎲 **Games & events**',
      `**Mini-games** · ${m('hangman')} ${m('memory')} ${m('brewdle')} ${m('trivia')} ${m('guessflag')} ${m('tictactoe')} ${m('nhie')} ${m('paranoia')} ${m('wyr')} ${m('tord')}`,
      '-# wins give credits and XP (up to a daily cap) and points for the weekly tournament',
      `**Weekly tournament** · ${m('tournament')} · the top three every Sunday win prizes and a 🏆 badge`,
      `**Weekly mystery** · ${m('story', 'mystery')} · a new one every Monday, clues on Tue/Thu/Sat, solve it first with ${m('story', 'solve')}`,
      `**Leagues** · ${m('world', 'league')} · cafés in divisions by cups served, and the week\'s best baristas everywhere`,
      '**The café lives**',
      '-# rush hours, bean drops, a counting channel, surprises (a power cut, a busker, a free crate), a travelling merchant, the 📰 Café Gazette every Sunday and Airi\'s own story as the café grows',
      `-# ${m('story', 'airi')} · ${m('daily')} → Today\'s goals for three small goals a day`,
    ],
  },
  you: {
    name: 'You: levels, goals & friends', emoji: '⭐', about: 'Progress, collections, friends and family',
    text: (m) => [
      '⭐ **You: levels, goals & friends**',
      `**Your card** · ${m('profile', 'view')} · ${m('profile', 'wallet')} · ${m('profile', 'achievements')} · ${m('daily')}`,
      '-# credits come from chatting, voice time, your daily tip, games, brewing and goals · XP raises your level (servers can give roles)',
      `**Daily goals** · ${m('daily')} → Today\'s goals · three small goals a day · a streak freeze every 7 days · ${m('daily')} remind:True for a DM when it\'s ready`,
      `**Stamps & loyalty** · ${m('profile', 'loyalty')} · ${m('profile', 'passport')} · ten orders fill a card for a free drink · every café you visit gets a passport stamp`,
      `**Collecting** · ${m('collection', 'book')} · ${m('market', 'browse')} · ${m('trade')} · ${m('gift')} · 166 things to find, 23 sets, crates`,
      `**Friends & home** · ${m('friends', 'list')} · ${m('home', 'view')} · ${m('friends', 'postcard')} · right-click someone → Apps for their profile, a gift or a trade`,
      `**Friends** · ${m('hug')} ${m('pat')} ${m('cheers')} · ${m('bestie')} · ${m('marry')} · ${m('family', 'view')}`,
      `**Airi** · just say her name · she chats, remembers the regulars and can really place an order for you ("airi, get Mochi a latte, it's on me")`,
    ],
  },
  new: {
    name: `What's new in v${VERSION}`, emoji: '🌍', about: 'Airi World: one world, every server',
    text: (m) => [
      `🌍 **What's new in v${VERSION} · Airi World**`,
      `-# 🆕 **v1.3.2** · 📻 ${m('radio', 'play')}: a cozy panel, 38 lo-fi tracks, real rain, fire, night and café sounds, a sound underneath and a sleep timer · ☕ every drink and sweet has its own pixel emoji`,
      '-# one profile everywhere: your credits, pets, collection and achievements follow you to every server · a fresh start for everyone',
      `-# 🎓 ${m('academy', 'start')} in the Airi HQs: train with Airi, get a numbered barista licence, brew for cafés everywhere from the global board · ${m('counter', 'board')} · ${m('hq', 'list')}`,
      `-# 📖 ${m('collection', 'book')}: 180 pixel-art collectibles, 23 sets, crates · 🧺 ${m('market', 'browse')} · 🤝 ${m('trade')} · 🎁 ${m('gift')} · 🏆 ~100 achievements`,
      `-# 🏡 ${m('home', 'view')}: your own café room · 🫂 ${m('friends', 'list')} and postcards · 🧳 ${m('visit', 'cafe')} other cafés and sister cafés`,
      `-# 🌍 ${m('world', 'plaza')}: the Plaza, the World Road with bosses, seasons with a free 30-tier pass, leagues, the café of the week and a monthly barista championship`,
      '-# ☕ 21 new drinks and 9 new sweets · 🐾 11 new pets · 🪑 7 new regulars (some travel between cafés) · 🎨 10 new latte art patterns · 🧺 7 new errands',
      `-# 🤍 ${m('airi', 'bond')} and ${m('airi', 'diary')} · 🏪 every server has a pop-up café from day one · 📊 ${m('cafe', 'dashboard')} for staff · and in the Activity: the World panel`,
    ],
  },
  world: {
    name: 'The Airi world', emoji: '🌍', about: 'Academy, global board, collecting, homes, seasons',
    text: (m) => [
      '🌍 **The Airi world**',
      `**One you, everywhere** · ${m('profile', 'view')} · credits, level, pets, collection and achievements are the same in every server · each server is a café you can play in`,
      `**Barista licence** · ${m('academy', 'start')} in an HQ (${m('hq', 'list')}) · lessons, practice, a quiz, an exam and the Barista Code · your licence works in every café`,
      `-# ${m('counter', 'shift')} puts you on the global board for two hours · orders from cafés without a free barista show up there · 4★/5★ ratings are hearts · 3 strikes pause a licence for a week`,
      `**Collecting & trading** · ${m('collection', 'crates')} · ${m('market', 'sell')} (5% fee) · ${m('trade')} (Airi holds both sides) · ${m('gift')} · new players can trade after a week and level 5`,
      `**Homes, friends, visits** · ${m('home', 'decorate')} · ${m('home', 'visit')} · ${m('friends', 'add')} · ${m('visit', 'cafe')} for a stamp and a welcome drink · admins link sister cafés with ${m('visit', 'sister')}`,
      `**The world together** · ${m('world', 'road')} (everyone\\'s play moves it) · ${m('world', 'season')} (a free pass, up to 300 points a day) · ${m('world', 'league')} · ${m('world', 'event')} · 🗾 ${m('world', 'map')}`,
      '-# staff can switch the Plaza and visitors off, and choose how orders use the global board, in /settings',
    ],
  },
  new11: {
    name: 'What\'s new in v1.1', emoji: '✨', about: 'The Living Café update',
    text: (m) => [
      '✨ **What\'s new in v1.1 · The Living Café**',
      `-# 📜 ${m('menu')} is a book now: photos, ingredients, reviews, sold-out stamps, order from the page`,
      `-# 🧺 ${m('pantry')}: real ingredients that expire, a daily budget, a baking game, festival ingredients, sold-out orders and a morning report for baristas`,
      `-# 🎨 ${m('house-drinks')}: pick the ingredients of your own drinks`,
      `-# 🪑 ${m('regulars')}: ten characters with stories walk in, order, tip and sign the guest book`,
      `-# 🧑‍🍳 solo shifts in ${m('counter', 'solo')} · 🧪 ${m('lab')} with 13 secret drinks · 🎨 latte art · ⭐ ratings and café stars`,
      `-# 🐾 pet expeditions, jobs, growth and playdates · 🫖 ${m('academy', 'skills')} ranks and skills · 🎯 ${m('daily')}`,
      `-# 🌦️ weather and time of day · surprises, a travelling merchant · 📰 the Sunday Gazette · 🏆 ${m('world', 'league')} · 📖 ${m('story', 'airi')} and a weekly mystery`,
      '-# and a cleaner look everywhere: no more big boxes, just short lines and pictures',
    ],
  },
};

// v1.2 · The Café Road: these guides show (and the version reads 1.2) where v1.2 is on (the test servers, then everywhere once released)
const NEXT = '1.2';
const GUIDES_12 = {
  new12: {
    name: `What's new in v${NEXT}`, emoji: '🗺️', about: 'The Café Road update',
    text: (m) => [
      `🗺️ **What's new in v${NEXT} · The Café Road**`,
      `-# 🗺️ ${m('road')}: your server's own road, 300 levels in 30 chapters and 10 places, climbed together and never reset`,
      '-# every level is a goal for the whole server, made of different kinds of play · ⭐ stars for finishing fast · boss levels every 10th · story stops with the regulars',
      `-# 🏘️ ${m('town')}: plots open on the road, the town votes what to build, everyone brings materials and helps · Garden, Bakery, Terrace and Roastery, 5 levels each`,
      `-# 🧺 ${m('errand')}: one-minute errands for materials and ingredients, new ones in every place · 📋 a request board for the baristas`,
      '-# 🧭 roles you earn by playing: barista, supplier, critic, host and builder, each with its own titles · new regulars move into town',
      '-# ☕ in the café Activity: baristas brew behind the counter, and the door leads outside into the town',
      `-# and v1.1: ${m('menu')} book, ${m('pantry')}, ${m('regulars')}, ${m('lab')}, solo shifts and more · see "What's new in v1.1"`,
    ],
  },
  road: {
    name: 'The Café Road & the town', emoji: '🏘️', about: 'Levels, stars, buildings, errands, roles',
    text: (m) => [
      '🏘️ **The Café Road & the town**',
      `**The road** · ${m('road')}`,
      '-# one road per server, 300 levels · each level is a goal (like 10 drinks served + 3 chats with regulars) and everybody\'s play counts toward it',
      '-# goals grow with how many people play here · 1 to 3 ⭐ by how quickly it\'s done · every 10th level is a boss (Rush Hour, the Storm, the Food Critic)',
      '-# rewards: credits for everyone who helped (more for the top helper), latte art patterns, new drinks, town decorations, new errands, chapter badges, café titles',
      `**The town** · ${m('town')}`,
      '-# plots open at road levels 5, 9, 14 and 20 · the town votes what to build (admins can pick right away)',
      '-# 🌱 Garden: free ingredients every morning · 🥐 Bakery: bigger, cheaper, fresher batches · ☂️ Terrace: more regulars, better tips, a new regular · 🫘 Roastery: cheaper beans, a house blend, new drinks',
      '-# bring materials (🪵 planks, 🧱 bricks, 🪨 stone, 🧵 fabric, 🪟 glass) and help build once a day · a barista or admin starts each next level',
      `**Errands** · ${m('errand')}`,
      '-# 3 a day, one minute each · materials for the town, ingredients for your basket (give them to the pantry or to a request on the board)',
      '**Roles** · 🫖 barista · 🧺 supplier · 📝 critic · 💬 host · 🔨 builder',
      `-# nobody picks a role: you earn titles by doing things · see yours in ${m('road')} → My road`,
    ],
  },
};
// v1.3: everything is on everywhere
const guidesFor = () => ({ new: GUIDES.new, world: GUIDES.world, ...GUIDES, ...GUIDES_12 });
const versionFor = () => VERSION;

module.exports = { VERSION, NEXT, GUIDES, GUIDES_12, guidesFor, versionFor };
