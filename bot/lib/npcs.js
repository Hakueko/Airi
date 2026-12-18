// Regulars, the café's NPC cast (v1.1): a hand-written cast who walk into every café on their own schedule and order.
// Their orders go on the board like everyone's. Serving them earns tips and hearts (friendship, per person),
// hearts unlock their story. They react, sign the guest book, and come back.
const { query } = require('../db');
const { WORLD } = require('./world'); // v1.3: players, pets, badges… are global

const NPC = {
  juniper: {
    name: 'Mrs. Juniper', emoji: '🧓', title: 'retired librarian', pattern: 'leaf', parts: ['morning', 'afternoon'],
    about: 'Reads one chapter per cup, never more. Knows every book on your shelf.',
    favs: ['CinnamonRolls', 'ChaiTeaLatte'], also: ['Scones', 'SpicedHotChocolate'],
    talk: ['"Have you read anything good lately, dear? No? Then let me lend you something."', '"This chair by the window is the best seat in town. Don\'t tell anyone."', '"My late husband took his chai with two sugars. I take mine with none, to annoy him."', '"Libraries and cafés are the same thing, really. Quiet people being kind to each other."'],
    sips: ['Just like my grandmother\'s kitchen.', 'Mm. That\'s a chapter-and-a-half cup.', 'Lovely. You\'ve got good hands, dear.'],
    notes: ['A warm cup and a good book. What more could one want?', 'The cinnamon rolls are dangerous. I had two.', 'Thank you for always saving my seat.'],
    story: ['She worked forty years at the old library on the corner. When it closed, she started coming here instead.', 'She still has the library\'s last borrowed book. Nobody ever came back for it, so she reads it once a year.', 'Every Sunday she writes a letter to her husband. She leaves it in the book, and walks home lighter.', 'She asked if the café would keep a little shelf of her books, "for whoever needs one". The shelf by the window is hers now.'],
  },
  theo: {
    name: 'Theo', emoji: '🎧', title: 'night-owl coder', pattern: 'bear', parts: ['night', 'evening'],
    about: 'Headphones on, laptop open, three tabs of bugs. Lives on cold brew.',
    favs: ['ColdBrewCoffee'], also: ['ChocolateChipCookies', 'HazelnutMocha', 'ChocolateBrownie'],
    talk: ['"It works on my machine. That\'s the whole story of my life."', '"I came for the wifi. I stayed for the cookies."', '"Do you ever just stare at the ceiling and think about semicolons?"', '"If I finish this by midnight, I\'m ordering a brownie. If I don\'t, also a brownie."'],
    sips: ['Strong enough to fix any bug.', 'Okay. Okay. I can do this now.', 'This is the good stuff.'],
    notes: ['Shipped my app at 3am in this booth. Thank you, cold brew.', 'Best wifi password in town.', 'The bear latte art made my whole week.'],
    story: ['Theo builds tiny games nobody plays yet. He tests them on the café wifi because "it brings luck".', 'One of his games got a single review: "cozy". He printed it and keeps it in his wallet.', 'He\'s making a game about a café. The barista looks suspiciously like you.', 'His game hit a thousand players last night. He bought a round of cold brew for the whole café.'],
  },
  mira: {
    name: 'Mira', emoji: '🎨', title: 'painter', pattern: 'tulip', parts: ['afternoon'],
    about: 'Paint on her sleeves, sketchbook under her arm. Draws the people at the next table.',
    favs: ['MatchaLatte'], also: ['LemonPoppyseedLoaf', 'RaspberryWhiteMocha', 'BlueberryMuffins'],
    talk: ['"Hold still, your face is doing something interesting."', '"Green is the hardest colour. Matcha gets it right every time."', '"I sold a painting today! Well, I traded it for a muffin. Same thing."', '"The light in here at four o\'clock is the reason I come."'],
    sips: ['That green is perfect. I need to paint it.', 'Oh, it\'s a little piece of art.', 'Delicious and pretty. Rare combination.'],
    notes: ['Drew this café in my sketchbook. It\'s my favourite page.', 'The tulip latte art inspired a whole painting.', 'Four o\'clock light, matcha, quiet. Perfect.'],
    story: ['Mira paints the café\'s regulars without telling them. She has a whole sketchbook of strangers who aren\'t strangers anymore.', 'She failed art school twice. The third time she stopped applying and just painted.', 'A gallery wants to show her café sketches. She\'s terrified, and very happy.', 'The opening night poster is a painting of this café, at four o\'clock, with your counter in the corner.'],
  },
  bram: {
    name: 'Bram', emoji: '🚲', title: 'bike courier', pattern: 'heart', parts: ['morning'],
    about: 'Always in a rush, always out of breath, always back tomorrow.',
    favs: ['CaramelMacchiato'], also: ['Scones', 'ColdBrewCoffee', 'AppleTurnovers'],
    talk: ['"Forty deliveries today. Forty! One coffee break. This one."', '"Hills are just the city testing you."', '"Do you know the fastest way across town? It\'s through the park, but don\'t tell the ducks."', '"If I stand still too long, my legs think it\'s Sunday."'],
    sips: ['Rocket fuel. Thank you!', 'Caramel and speed. My two loves.', 'Okay, now I can climb that hill.'],
    notes: ['Best pit stop in the city.', 'Ran in, ran out, came back for a scone.', 'Delivered 40 parcels on this macchiato.'],
    story: ['Bram knows every shortcut in the city, and gives them names. The one past this café is "the Caramel Run".', 'He\'s saving up for a bike shop of his own. Every tip he gets goes in a jar.', 'The jar is almost full. He showed you a photo of a tiny shop with a blue door.', 'The shop opens next month. He says your café will always get free tune-ups.'],
  },
  sora: {
    name: 'Sora', emoji: '📚', title: 'student cramming for exams', pattern: 'bear', parts: ['afternoon', 'evening', 'night'],
    about: 'Flashcards everywhere. Has been "almost done studying" for three weeks.',
    favs: ['VanillaBeanFrappuccino', 'ChocolateChipCookies'], also: ['MatchaLatte', 'ChocolateBrownie'],
    talk: ['"Quick question: what year did… never mind, I\'ll look it up."', '"My exam is in two days. I am extremely calm. Look how calm."', '"I study better with background noise. And snacks. Mostly snacks."', '"If I pass, I\'m treating everyone. If I fail, I\'m still treating myself."'],
    sips: ['Brain: activated.', 'Sugar and hope, my favourite.', 'This is helping. I think.'],
    notes: ['Passed my exam! Studied right here.', 'Thank you for not kicking me out at closing time.', 'Flashcards + frappuccino = a passing grade.'],
    story: ['Sora is the first in their family to go to university. Everyone at home asks about grades every single call.', 'They secretly want to study music instead. Their notes are covered in tiny melodies.', 'They played one of those melodies on the café piano when nobody was around. You heard it anyway.', 'They switched to music. First exam next month. This time they\'re excited.'],
  },
  elena: {
    name: 'Elena', emoji: '🎻', title: 'violinist', pattern: 'swan', parts: ['evening'],
    about: 'Comes in after rehearsal, violin case on the chair next to her like an old friend.',
    favs: ['HazelnutMocha', 'AlmondCroissant'], also: ['CaramelMacchiato', 'CheeseDanish'],
    talk: ['"Rehearsal ran late. The conductor wanted it \'more like autumn\'. What does that mean?"', '"Hazelnut is the cello of flavours. Warm, low, kind."', '"My violin is older than this building. Be nice to her."', '"I hum when the coffee is good. Sorry in advance."'],
    sips: ['Mm. Played in tune.', 'Warm and low, like a cello.', 'Exactly what the evening needed.'],
    notes: ['Played a quiet song by the window. Thank you for listening.', 'The swan latte art was too pretty to drink. I drank it anyway.', 'My favourite after-rehearsal ritual.'],
    story: ['Elena\'s violin belonged to her teacher, who gave it to her on her last lesson without a word.', 'She\'s been offered a seat in an orchestra far away. She hasn\'t said yes yet.', 'She said the hardest part of leaving would be her evenings here.', 'She stayed. She plays one song by the window every Friday now, and the café goes quiet to listen.'],
  },
  pip: {
    name: 'Pip', emoji: '🧒', title: 'kid from next door', pattern: 'heart', parts: ['afternoon'],
    about: 'Always "just looking". Always leaves with hot chocolate and a muffin.',
    favs: ['SpicedHotChocolate', 'BlueberryMuffins'], also: ['ChocolateChipCookies', 'VanillaBeanFrappuccino'],
    talk: ['"Is it true coffee makes you grow? Mum says no. I say maybe."', '"I found a cool rock. Do you want to see it? Too late, here it is."', '"When I grow up I\'m going to be a barista. Or a dragon."', '"Can I have extra marshmallows? I\'ll pay you in rocks."'],
    sips: ['WOW. Best one ever!', 'I have a chocolate moustache now.', 'Can I have another? Just kidding. Unless…'],
    notes: ['I like the cat!!!', 'Best hot chocolate in the WORLD', 'I drew a heart on the window, sorry'],
    story: ['Pip\'s mum works late, so Pip waits here after school with homework that never gets done.', 'Pip wants to learn to make latte art. You showed them a heart, it came out as a potato.', 'The potato became a heart. Pip told the whole school.', 'Pip\'s mum came in to say thank you. Now they both come on Saturdays.'],
  },
  walter: {
    name: 'Captain Walter', emoji: '⚓', title: 'retired sailor', pattern: 'leaf', parts: ['morning', 'afternoon'],
    about: 'Has a story for every drink. Half of them might even be true.',
    favs: ['CoconutMilkLatte', 'CheeseDanish'], also: ['ColdBrewCoffee', 'ChaiTeaLatte'],
    talk: ['"Coconut milk reminds me of an island I\'m not allowed back on. Long story."', '"Sailed through a storm once with only a tin of biscuits and a parrot named Gerald."', '"The sea is just a very big cup of tea, if you think about it. Don\'t think about it."', '"In my day, we made coffee in a sock. You\'re lucky, kid."'],
    sips: ['Smooth sailing.', 'Aye, that\'s a proper brew.', 'Tastes like a calm sea.'],
    notes: ['Calm harbour, good coffee. Fair winds to all.', 'Told my parrot story twice. Nobody left. Good crowd.', 'Best brew this side of the ocean.'],
    story: ['Walter sailed for forty years. He came home to find the harbour had become apartments.', 'He keeps a small compass on the table. It always points to the café door, he says. It doesn\'t.', 'Gerald the parrot was real. There\'s a photo. Gerald looks unimpressed.', 'He\'s writing his stories down, finally. Chapter one starts with "There was this café…"'],
  },
  lumi: {
    name: 'Lumi', emoji: '🌙', title: 'the girl who comes with the rain', pattern: 'swan', parts: ['evening', 'night', 'afternoon'], weather: ['rain', 'storm', 'snow'],
    about: 'Only appears when the weather turns. Nobody knows where she goes after.',
    favs: ['RaspberryWhiteMocha'], also: ['SpicedHotChocolate', 'MatchaLatte'],
    talk: ['"The rain brought me here. It usually knows where I should be."', '"Did you notice? The window fogs up in the shape of a heart when I sit here."', '"I collect sounds. Rain on this roof is my favourite one."', '"I\'ll be gone when it stops. Don\'t be sad, I always come back."'],
    sips: ['Sweet, like the end of a storm.', 'Warm hands, rainy window. Perfect.', '…thank you. Really.'],
    notes: ['It was raining. I was here. That was enough.', 'The rain sounds softer from in here.', 'See you next storm.'],
    story: ['Lumi keeps a tiny jar of rainwater from every place she\'s been. The newest one is from outside this window.', 'She used to be scared of storms. Then she found a café that felt safe in one.', 'She left you something on the counter: a jar of rain, labelled with your café\'s name.', 'She says she isn\'t leaving with the rain anymore. She rented the flat upstairs.'],
  },
  hugo: {
    name: 'Hugo', emoji: '🐕', title: 'dog walker', pattern: 'heart', parts: ['morning', 'afternoon'],
    about: 'Comes in with three dogs on three leads, leaves with three dog biscuits and one apple turnover.',
    favs: ['AppleTurnovers', 'LemonPoppyseedLoaf'], also: ['CaramelMacchiato', 'Scones'],
    talk: ['"This is Biscuit, Noodle and Sir Fluffington. Sir Fluffington is the small one."', '"Noodle ate a sock today. Again. We\'re working on it."', '"Dogs are the best people. No offence to people."', '"Can the dogs sit by your café cat? They promise to be good. Noodle is lying."'],
    sips: ['Delicious. Noodle, no.', 'Perfect walking fuel.', 'The dogs approve. I can tell.'],
    notes: ['Three dogs, one turnover, zero regrets.', 'Thank you for the water bowl by the door!', 'Sir Fluffington says woof.'],
    story: ['Hugo walks twelve dogs a day. He knows all their birthdays.', 'Noodle was a rescue. Nobody wanted him because he eats socks. Hugo kept him.', 'He\'s thinking of opening a dog-friendly corner here. He measured the space twice.', 'There\'s a little water bowl by the door with "Noodle\'s" written on it. Every dog in town drinks from it now.'],
  },
  // ---- v1.2: they move into town on the Café Road (gate: what has to be unlocked first) ----
  finn: {
    name: 'Old Finn', emoji: '🎣', title: 'the miller by the river', pattern: 'swan', parts: ['morning'], gate: 'npc:finn',
    about: 'Runs the old water mill. Smells of river and flour, tells the same three jokes, always laughs at all of them.',
    favs: ['ColdBrewCoffee', 'Scones'], also: ['CaramelMacchiato', 'AppleTurnovers'],
    talk: ['"The river\'s high today. Good for the wheel, bad for my boots."', '"Why did the fish blush? It saw the river\'s bed. Ha! Every time."', '"I\'ve ground flour for forty years. Coffee\'s just flour that stayed up late."', '"The swans know me. They don\'t like me, but they know me."'],
    sips: ['Strong as the current. Good.', 'Now that\'s a proper cup.', 'Better than river water, and I\'d know.'],
    notes: ['Best coffee this side of the mill.', 'Came for a coffee, stayed for the warm chair.', 'The scones taste like my mother\'s. Don\'t tell her I said "almost".'],
    story: ['Finn\'s mill has turned every day for a hundred years. He\'s the fourth Finn to run it.', 'His daughter moved to the city. She calls on Sundays and asks if he\'s eating.', 'He showed you a jar of the first flour he ever ground, labelled in a child\'s writing.', 'His daughter came back for the summer. She\'s learning the wheel. He hasn\'t stopped smiling.'],
  },
  hana: {
    name: 'Hana', emoji: '🌸', title: 'the tea master', pattern: 'tulip', parts: ['afternoon'], gate: 'npc:hana',
    about: 'Keeps the tea house by the koi pond. Very calm, very precise, secretly loves whipped cream.',
    favs: ['MatchaLatte', 'ChaiTeaLatte'], also: ['VanillaBeanFrappuccino', 'LemonPoppyseedLoaf'],
    talk: ['"Tea is patience you can drink."', '"The koi know when it\'s going to rain. So do I. My knees, mostly."', '"You hold the cup like it matters. Good. It does."', '"Don\'t tell my students I ordered whipped cream."'],
    sips: ['Balanced. Quiet. Lovely.', 'You took your time with this. I can taste it.', 'Mm. Like the garden after rain.'],
    notes: ['A calm cup in a busy world.', 'The matcha is whisked with care. Rare, these days.', 'I will be back. With my students, maybe.'],
    story: ['Hana learned tea from her grandmother, who learned it from hers. The whisk she uses is older than the café.', 'She hasn\'t taken a new student in years. "Nobody wants to be slow anymore."', 'A shy kid from town asked her to teach them. She said no twice, then yes.', 'Her new student made their first bowl today. Hana cried a little and blamed the steam.'],
  },
  marisol: {
    name: 'Marisol', emoji: '⚓', title: 'the lighthouse keeper', pattern: 'heart', parts: ['evening'], gate: 'npc:marisol',
    about: 'Keeps the light on at the end of the pier. Knows every boat by its engine, and every star by name.',
    favs: ['SpicedHotChocolate', 'HazelnutMocha'], also: ['CoconutMilkLatte', 'ChocolateChipCookies'],
    talk: ['"Storm\'s coming in. You can smell it, can\'t you?"', '"The light\'s automatic now. I keep it company anyway."', '"Sailors used to say a warm cup is a harbour you can hold."', '"Three boats came in late last night. All of them home."'],
    sips: ['Warm all the way down to the boots.', 'This could keep a lighthouse going.', 'A harbour in a mug.'],
    notes: ['The light on the pier and the light in this café: both keep people safe.', 'Saved me a seat by the window again. Thank you.', 'Best cocoa on the coast.'],
    story: ['Marisol\'s father kept the light before her. She grew up counting the beam: one, two, three, dark.', 'Nobody needs a keeper anymore, they said. She stayed anyway.', 'Last winter a fishing boat lost its radio. They found the pier by her lantern.', 'The town gave her a little plaque. She hung it inside, where only the gulls can see it.'],
  },
  pip: {
    name: 'Pip', emoji: '📮', title: 'the postman', pattern: 'bear', parts: ['morning', 'afternoon'], gate: 'terrace:3',
    about: 'Delivers the town\'s post on a squeaky bicycle. Has a sweet tooth and a terrible sense of direction.',
    favs: ['CinnamonRolls', 'CaramelMacchiato'], also: ['BlueberryMuffins', 'ColdBrewCoffee'],
    talk: ['"I\'ve got a letter here for someone named… oh. That\'s my own grocery list."', '"Every dog in town knows my bike. Not all of them like it."', '"The terrace is the best stop on my route. Don\'t tell the bakery."', '"I once delivered a parcel to the right house on the first try. People still talk about it."'],
    sips: ['Fuel for the hills!', 'That\'ll get me through the north side.', 'Sweet as a birthday card.'],
    notes: ['Best stop on the whole route.', 'I got lost on the way here. Worth it.', 'The cinnamon rolls should be delivered by law.'],
    story: ['Pip has delivered the post for six years and still gets lost twice a week.', 'He keeps the letters nobody comes for in a box at home. He can\'t bring himself to send them back.', 'One of those letters was for a lady who moved away. He found her new address and rode two hours to deliver it.', 'She wrote back. To him. It\'s the first letter Pip ever got.'],
  },
};
const KEYS = Object.keys(NPC);
const MAX_HEARTS = 10;
const STORY_AT = [2, 4, 7, 10];
const RULES = { tickMin: 20, chance: 0.35, gapMin: 50, perDay: 8, waitMin: 8, activeHours: 6 };

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const heartsBar = (n) => '❤️'.repeat(Math.min(n, MAX_HEARTS)) + '🤍'.repeat(Math.max(0, MAX_HEARTS - n));
const shortHearts = (n) => `❤️ ${n}/${MAX_HEARTS}`;

// Who'd walk in right now? (time of day + weather). gid: leaves out regulars who haven't moved into this town yet (v1.2)
function candidates(w, gid = null) {
  const fx = gid ? require('./town').EFFECTS : null;
  return KEYS.filter((k) => {
    const n = NPC[k];
    if (n.gate && !(fx && fx.npcOk(gid, k))) return false;
    if (fx && fx.anyHour(gid) && !n.weather) return true; // the terrace at level 5: evenings out, any hour
    if (n.weather) return n.weather.includes(w.key);
    return n.parts.includes(w.part);
  });
}

// What they'd order: favourites mostly; hot or cold to match the weather when it can
function choose(npc, w, menuIds) {
  const pool = Math.random() < 0.65 ? npc.favs : npc.also;
  const { ITEM } = require('./cafe');
  const ok = pool.filter((id) => menuIds.includes(id) && ITEM[id]);
  const weatherly = ok.filter((id) => (w.hot ? ITEM[id].tags?.includes('hot') || ITEM[id].type === 'sweet' : w.cold ? ITEM[id].tags?.includes('cold') || ITEM[id].type === 'sweet' : true));
  return pick(weatherly.length ? weatherly : ok.length ? ok : npc.favs);
}

// Friendship
async function hearts(gid, uid, npc) {
  return (await query('SELECT hearts, served, talked_at FROM npc_hearts WHERE guild_id = $1 AND user_id = $2 AND npc = $3', [WORLD, uid, npc])).rows[0] ?? { hearts: 0, served: 0 };
}
async function addHearts(gid, uid, npc, n, { served = false, talked = false } = {}) {
  const r = await query(`INSERT INTO npc_hearts (guild_id, user_id, npc, hearts, served, talked_at, last_at) VALUES ($1, $2, $3, LEAST($4::int, ${MAX_HEARTS}), $5::int, CASE WHEN $6::boolean THEN now() END, now())
    ON CONFLICT (guild_id, user_id, npc) DO UPDATE SET hearts = LEAST(npc_hearts.hearts + $4::int, ${MAX_HEARTS}), served = npc_hearts.served + $5::int,
      talked_at = CASE WHEN $6::boolean THEN now() ELSE npc_hearts.talked_at END, last_at = now()
    RETURNING hearts, (hearts - LEAST($4::int, hearts)) AS before`, [WORLD, uid, npc, n, served ? 1 : 0, talked]);
  const after = r.rows[0].hearts; const before = r.rows[0].before;
  const unlocked = STORY_AT.filter((h) => before < h && after >= h);
  if (before < MAX_HEARTS && after >= MAX_HEARTS) require('./badges').award(gid, uid, 'bestfriend').catch(() => {});
  return { hearts: after, unlocked };
}

// Tip from a regular: price-based, more for perfect brews, their favourite pattern, and the Charm skill
function tipFor(o, quality, skills = {}) {
  const n = NPC[o.npc];
  let t = 2 + Math.round(o.price * 0.15) + (quality === 'perfect' ? 4 : quality === 'good' ? 2 : 0);
  if (n && o.art === n.pattern) t += 5 + 2 * (skills.art ?? 0);
  return Math.round(t * (1 + 0.1 * (skills.charm ?? 0)) * require('./town').EFFECTS.tipX(o.guild_id));
}

// --- Visits ---
const lastHuman = new Map(); // guild -> time a person did something
function touch(gid) { lastHuman.set(gid, Date.now()); }
const lastVisit = new Map();
const visitsToday = new Map(); // `${gid}:${day}` -> n

async function activeCafes() {
  return (await query(`SELECT c.guild_id, c.channel_id FROM cafes c WHERE c.is_open AND c.regulars_on AND c.channel_id IS NOT NULL
    AND EXISTS (SELECT 1 FROM orders o WHERE o.guild_id = c.guild_id AND o.npc IS NULL AND o.created_at > now() - interval '3 days')`)).rows;
}

// One regular walks in (if it fits). force: skip the chance and the gaps (owner tools, tests)
async function visit(client, gid, { force = false, npcKey = null } = {}) {
  const day = new Date().toISOString().slice(0, 10);
  if (!force) {
    if (Date.now() - (lastHuman.get(gid) ?? 0) > RULES.activeHours * 3600e3) return null;
    const singer = await require('./petlife').hasJob(gid, 'singer').catch(() => false); // a pet sings by the window: more visits
    const fx = require('./town').EFFECTS;
    if (Date.now() - (lastVisit.get(gid) ?? 0) < RULES.gapMin * 60e3 * (singer ? 0.7 : 1) * fx.visitGap(gid)) return null;
    if ((visitsToday.get(`${gid}:${day}`) ?? 0) >= RULES.perDay + fx.extraVisits(gid)) return null;
  }
  // the terrace (v1.2) has room for two regulars at once
  const open = await query("SELECT npc FROM orders WHERE guild_id = $1 AND npc IS NOT NULL AND status IN ('waiting', 'brewing')", [gid]);
  if (open.rowCount >= require('./town').EFFECTS.regularsAtOnce(gid) && !force) return null;
  const w = require('./weather').now(gid);
  const inside = new Set(open.rows.map((x) => x.npc));
  const can = candidates(w, gid).filter((k) => !inside.has(k));
  const all = KEYS.filter((k) => !NPC[k].gate && !inside.has(k));
  const who = npcKey ?? pick(can.length ? can : all.length ? all : KEYS);
  const npc = NPC[who];
  const { ITEMS, ITEM, getCafe } = require('./cafe');
  const cafe = await getCafe(gid);
  const guild = client.guilds.cache.get(gid);
  const ch = guild && cafe.channel_id ? await guild.channels.fetch(cafe.channel_id).catch(() => null) : null;
  if (!ch) return null;
  lastVisit.set(gid, Date.now());
  visitsToday.set(`${gid}:${day}`, (visitsToday.get(`${gid}:${day}`) ?? 0) + 1);
  const menuIds = [...ITEMS.map((i) => i.id)];
  const itemId = choose(npc, w, menuIds);
  const it = ITEM[itemId];
  await query(`INSERT INTO npc_state (guild_id, npc, visits, last_visit) VALUES ($1, $2, 1, now())
    ON CONFLICT (guild_id, npc) DO UPDATE SET visits = npc_state.visits + 1, last_visit = now()`, [gid, who]);
  const pantry = require('./pantry');
  const got = await pantry.take(gid, it);
  if (!got.ok) {
    await query('UPDATE npc_state SET unhappy = unhappy + 1 WHERE guild_id = $1 AND npc = $2', [gid, who]);
    pantry.missed(client, gid, it, got.missing ?? [], `npc:${who}`).catch(() => {});
    await ch.send({ content: `-# 🚪 ${npc.emoji} **${npc.name}** wanted a ${it.name}, but it's sold out. They left a little sad.`, allowedMentions: { parse: [] } }).catch(() => {});
    require('./stars').recompute(gid).catch(() => {});
    return { npc: who, soldOut: true };
  }
  return require('../commands/cafe/order').placeRegular(client, guild, ch, cafe, who, it, w);
}

async function tick(client) {
  const cafes = await activeCafes().catch(() => []);
  for (const c of cafes) {
    if (!client.guilds.cache.has(c.guild_id)) continue;
    if (Date.now() - (lastHuman.get(c.guild_id) ?? 0) < RULES.activeHours * 3600e3) await require('./living').maybe(client, c.guild_id).catch((e) => console.warn('[living]', e.message));
    if (Math.random() > RULES.chance) continue;
    const v = await visit(client, c.guild_id).catch((e) => { console.warn('[regulars] visit', c.guild_id, e.message); return null; });
    // the terrace at level 4 (v1.2): sometimes a regular brings a friend
    if (v?.order && require('./town').EFFECTS.groupVisit(c.guild_id) && Math.random() < 0.3) await visit(client, c.guild_id, { force: true }).catch(() => {});
  }
}

// After a regular got their drink (from a barista or a solo shift): hearts, a sip line, maybe the guest book
async function afterServe(client, ch, o, quality, baristaId) {
  const npc = NPC[o.npc];
  await query('UPDATE npc_state SET happy = happy + 1 WHERE guild_id = $1 AND npc = $2', [o.guild_id, o.npc]);
  let h = null;
  if (baristaId) {
    const n = 1 + (npc.favs.includes(o.item) ? 1 : 0) + (quality === 'perfect' ? 1 : 0);
    h = await addHearts(o.guild_id, baristaId, o.npc, n, { served: true });
    require('./goals').bump(o.guild_id, baristaId, 'regular').catch(() => {});
  }
  const lines = [`-# ${npc.emoji} ${npc.name} takes a sip: *"${pick(npc.sips)}"*`];
  if (h?.unlocked.length) lines.push(`-# 📖 <@${baristaId}> unlocked a new chapter of ${npc.name}'s story · **/regulars**`);
  if (Math.random() < 0.25) {
    const note = pick(npc.notes);
    const dup = await query("SELECT 1 FROM guestbook WHERE guild_id = $1 AND user_id = $2 AND text = $3 AND signed_at > now() - interval '14 days'", [o.guild_id, `npc:${o.npc}`, note]);
    if (!dup.rowCount) {
      await query('INSERT INTO guestbook (guild_id, user_id, text) VALUES ($1, $2, $3)', [o.guild_id, `npc:${o.npc}`, note]);
      lines.push(`-# 📖 ${npc.name} signed the guest book`);
    }
  }
  await ch?.send({ content: lines.join('\n'), allowedMentions: { parse: [] } }).catch(() => {});
  require('./stars').recompute(o.guild_id).catch(() => {});
  return h;
}

// The regulars someone knows in this café: [{ key, hearts, served }]
async function known(gid, uid) {
  const r = await query(`SELECT s.npc, s.visits, COALESCE(h.hearts, 0) AS hearts, COALESCE(h.served, 0) AS served, h.talked_at
    FROM npc_state s LEFT JOIN npc_hearts h ON h.guild_id = $3 AND h.npc = s.npc AND h.user_id = $2 WHERE s.guild_id = $1 ORDER BY hearts DESC, s.visits DESC`, [gid, uid, WORLD]);
  return r.rows.filter((x) => NPC[x.npc]);
}

// Talk once every 6 hours per regular: a line, and a heart the first 3 times
async function talk(gid, uid, key) {
  const npc = NPC[key];
  const h = await hearts(gid, uid, key);
  if (h.talked_at && Date.now() - new Date(h.talked_at) < 6 * 3600e3) return { text: `${npc.emoji} **${npc.name}** smiles and waves.\n-# you talked a little while ago · come back later`, hearts: h.hearts };
  const gain = h.hearts < 3 ? 1 : 0;
  const r = await addHearts(gid, uid, key, gain, { talked: true });
  return { text: `${npc.emoji} **${npc.name}** ${pick(npc.talk)}${gain ? `\n-# ❤️ +1 · ${r.hearts}/${MAX_HEARTS}` : ''}`, hearts: r.hearts, unlocked: r.unlocked };
}

// Give them something from your tray: their favourite = 2 hearts, anything else = 1
async function gift(gid, uid, key, trayId) {
  const npc = NPC[key];
  const { ITEM } = require('./cafe');
  const t = (await query('DELETE FROM tray WHERE id = $1 AND guild_id = $2 AND user_id = $3 AND expires_at > now() RETURNING item', [trayId, gid, uid])).rows[0];
  if (!t) return { text: 'That\'s not on your tray anymore.' };
  const fav = npc.favs.includes(t.item);
  const r = await addHearts(gid, uid, key, fav ? 2 : 1);
  return { text: `${npc.emoji} **${npc.name}** ${fav ? 'lights up: *"My favourite! How did you know?"*' : 'says thank you, very sweetly.'}\n-# 🎁 ${ITEM[t.item]?.name} · ❤️ +${fav ? 2 : 1} · ${r.hearts}/${MAX_HEARTS}`, unlocked: r.unlocked };
}

module.exports = { NPC, KEYS, MAX_HEARTS, STORY_AT, RULES, heartsBar, shortHearts, candidates, choose, hearts, addHearts, tipFor, touch, visit, tick, afterServe, known, talk, gift };
