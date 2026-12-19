// /academy (v1.3, replaces /barista): the Barista Academy, run by Airi in every Airi HQ.
// Five steps: lessons → 3 practice brews → a 5-question quiz → the exam (2 brews: one perfect, one at least good)
// → the Barista Code. Pass and Airi gives you a numbered barista licence that works in every café.
// Fail a step and you can try it again in an hour (the steps you passed stay passed).
const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const { query } = require('../../db');
const { ITEMS, stepsFor } = require('../../lib/cafe');
const L = require('../../lib/licence');
const hq = require('../../lib/hq');
const { anywhere } = require('../../lib/install');

const STEPS = ['lessons', 'practice', 'quiz', 'exam', 'code', 'done'];
const STEP_NAME = { lessons: '📖 Lessons', practice: '🫖 Practice', quiz: '📝 Quiz', exam: '🎓 Exam', code: '🤝 Barista Code', done: '🪪 Licence' };
const RETRY_MS = 3600e3;
const BREW_SECS = 45; // per brew in the Academy
const PERFECT_SECS = 20; // the same for everyone here (skills don't help in the exam)
const PRACTICE = 3;
const QUIZ_N = 5; const QUIZ_PASS = 4;

const LESSONS = [
  ['☕ **Lesson 1 · The counter**', 'The counter', [
    'guests order with **/order** · a ticket shows up in the café, and on the global order board when the café has no barista free',
    'press **Claim & brew**, then the recipe steps in order · quick and clean (no mistakes) makes a ⭐ perfect brew',
    'you have about a minute and a half · leave an order half-made and Airi finishes it, with a strike for you']],
  ['🎨 **Lesson 2 · Latte art**', 'Latte art', [
    'drinks with milk end with **Latte art** · pick the pattern the guest asked for (it\'s on the ticket)',
    'the right pattern is part of a perfect brew · no pattern asked? any one is fine',
    'new patterns come from the Café Road and the World Road · the guest\'s favourite earns a bigger tip']],
  ['🌍 **Lesson 3 · The global board**', 'The global board', [
    'your licence works in every café of the Airi world · orders from cafés everywhere appear in each HQ\'s order board',
    '**/counter shift** puts you on duty for two hours · you get a ping when a new order goes up · **/counter board** lists them',
    'guests can tip you and give you hearts (4★ or 5★) · the guests who love your coffee most see you as their favourite']],
  ['🤝 **Lesson 4 · Being a good barista**', 'The Barista Code', [
    'be kind to every guest, from every server · no spam, no begging for tips, no brewing for your own alt accounts',
    '3 strikes suspend your licence for 7 days · strikes fade after 30 days of good brewing',
    'serious trouble and the HQ staff can take a licence away for good']],
  ['⭐ **Lesson 5 · Growing**', 'Growing', [
    '⭐ **Senior Barista** comes by itself: 100 global brews, 10 hours on shift and no strikes',
    '🧑‍🏫 **Mentor** and 👑 **Head Barista** are chosen by the HQ staff · mentors help new baristas through the Academy',
    'your licence card shows it all: **/academy licence** · and it travels with your profile']],
];
// [question, answers, right]
const QUIZ = [
  ['What makes a ⭐ perfect brew?', ['No mistakes, quick, the right pattern', 'Pressing the steps fast in any order', 'A big tip'], 0],
  ['A guest\'s café has no barista free. Where does the order go?', ['It gets cancelled', 'The global order board', 'Only to Airi'], 1],
  ['You claimed an order and then left. What happens?', ['Nothing', 'Airi finishes it and you get a strike', 'The guest pays twice'], 1],
  ['How many strikes suspend a licence for a week?', ['1', '3', '10'], 1],
  ['How do you go on duty for the order board?', ['/counter shift', '/daily', 'Ask the guest'], 0],
  ['Which of these is against the Barista Code?', ['Brewing for guests from other servers', 'Brewing for your own alt account', 'Saying thank you for a tip'], 1],
  ['How does someone become a Senior Barista?', ['By paying credits', 'Automatically: 100 brews, 10 h on shift, no strikes', 'By asking in chat'], 1],
  ['Where does your licence work?', ['Only in the HQ where you trained', 'In every café of the Airi world', 'Only on weekends'], 1],
  ['A guest is rude to you. What do you do?', ['Be rude back', 'Stay kind and tell the HQ staff if it keeps going', 'Spill their drink'], 1],
  ['Your licence says "paused". Why?', ['You\'re not in any Airi HQ right now', 'You brewed too much', 'It\'s Monday'], 0],
  ['The ticket says "🦢 swan please". Which pattern?', ['Heart', 'Swan', 'Any one'], 1],
  ['The ticket asks for no pattern. What\'s fine?', ['Any pattern', 'Only the heart', 'Skip the drink'], 0],
  ['Where do new latte art patterns come from?', ['The Café Road and World Road', 'Buying them from strangers', 'They never change'], 0],
  ['How long is a shift on the global board?', ['10 minutes', 'Two hours', 'A whole week'], 1],
  ['What does a 4★ or 5★ rating from a guest give you?', ['A heart', 'A strike', 'Nothing'], 0],
  ['A guest with many hearts for you orders. What happens?', ['You get a "💗 a guest of yours" ping if you\'re on shift', 'Their order is free', 'It skips the board'], 0],
  ['Who chooses Mentors and Head Baristas?', ['Anyone who asks', 'The HQ staff', 'A random draw'], 1],
  ['When do strikes fade?', ['Never', 'After 30 days of good brewing', 'When you pay credits'], 1],
  ['Someone asks you to brew for their alt to farm credits. You…', ['Say no, kindly', 'Do it once', 'Do it if they tip'], 0],
  ['Where can you see the open orders?', ['/counter board, or an HQ\'s order board', 'Only in DMs', 'Nowhere'], 0],
  ['What happens if nobody claims a board order in time?', ['It\'s lost', 'Airi brews it', 'The café closes'], 1],
  ['What shows your licence number, tier and hours?', ['/academy licence', '/menu', '/8ball'], 0],
  ['You claimed by mistake. What\'s the kind thing to do?', ['Finish it anyway, calmly', 'Walk away', 'Claim three more'], 0],
  ['A guest from another server leaves a nice note. Where did it come from?', ['The global board brought their order to you', 'A bug', 'Airi wrote it'], 0],
  ['What\'s a good first step after graduating?', ['/counter shift and brew a few orders', 'Ask everyone for tips', 'Leave the HQ'], 0],
  ['Can you claim an order from an HQ\'s board while in another server?', ['Yes, with your licence', 'Never', 'Only in DMs'], 0],
  ['How much does graduating give you?', ['150 credits and your licence', '1 credit', 'A strike'], 0],
  ['What makes a brew "a bit rushed"?', ['Two or more mistakes', 'A perfect pattern', 'Being on shift'], 0],
  ['Does skill in your café\'s skill tree make Academy exams easier?', ['No, the exam is the same for everyone', 'Yes, much easier', 'Only on Fridays'], 0],
  ['An HQ goes quiet for weeks. What happens?', ['A warning, then it pauses', 'Nothing ever', 'It gets deleted at once'], 0],
  ['Your café has its own baristas. When does an order reach the global board?', ['After about a minute with nobody taking it', 'Never', 'Before your baristas see it'], 0],
  ['What\'s the Barista Code about?', ['Kindness, honesty and finishing what you claim', 'Speed only', 'Collecting tips'], 0],
];
const CODE = [
  'I brew for every guest kindly, wherever they\'re from.',
  'I don\'t brew for my own alt accounts and I don\'t beg for tips.',
  'I finish what I claim, or let it go before the timer runs out.',
  'I keep the board and the HQ friendly and safe.',
];

// The lesson's picture: Airi's chalkboard with the lesson written up, like a real class
function lessonCard(page, short) {
  const { boardCard, seasonal } = require('../../lib/boardcard');
  return boardCard(seasonal('cards', 'help.png'), (b) => {
    const { LEFT: L, C } = b;
    b.text(L, 31, 'Barista Academy', 10, C.warm, 150);
    b.text(L, 47, `Lesson ${page + 1}`, 15, C.chalk, 150);
    b.text(L, 61, short, 11, C.gold, 156);
    b.dots(L, 68, 156);
    LESSONS.forEach(([, s2], i) => {
      const y = 76 + i * 7;
      b.icon(L, y - 3, i < page ? 'star' : i === page ? 'cup' : 'heart', i < page ? C.gold : i === page ? C.chalk : 'rgb(90,100,95)');
      b.text(L + 11, y + 1, s2, 7, i === page ? C.chalk : C.dim, 140);
    });
  }, `lesson${page + 1}.png`);
}
const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
const drinks = () => ITEMS.filter((i) => i.type === 'drink' && !i.recipe);
const stamp = (ms) => `<t:${Math.floor(ms / 1000)}:R>`;

async function run(uid) {
  return (await query('SELECT * FROM academy_runs WHERE user_id = $1', [uid])).rows[0] ?? null;
}
async function save(uid, fields) {
  const keys = Object.keys(fields);
  const sets = keys.map((k, i) => `${k} = $${i + 2}`).join(', ');
  return (await query(`UPDATE academy_runs SET ${sets} WHERE user_id = $1 RETURNING *`, [uid, ...keys.map((k) => (k === 'data' ? JSON.stringify(fields[k]) : fields[k]))])).rows[0];
}
const progress = (step) => STEPS.slice(0, 5).map((s) => (STEPS.indexOf(s) < STEPS.indexOf(step) ? `~~${STEP_NAME[s]}~~` : s === step ? `**${STEP_NAME[s]}**` : STEP_NAME[s])).join(' → ');
const btn = (id, label, emoji, style = ButtonStyle.Secondary, disabled = false) => new ButtonBuilder().setCustomId(id).setLabel(label).setEmoji(emoji).setStyle(style).setDisabled(disabled);
const row = (...b) => new ActionRowBuilder().addComponents(...b);

// ---------- views ----------
async function lessonView(page) {
  const [title, short, lines] = LESSONS[page];
  const last = page === LESSONS.length - 1;
  const pic = await lessonCard(page, short).catch(() => null);
  return {
    files: pic ? [pic] : [],
    content: [title, ...lines.map((l) => `-# ${l}`), `-# lesson ${page + 1} of ${LESSONS.length} · ${progress('lessons')}`].join('\n'),
    components: [row(btn(`academy:lesson:${page + 1}`, last ? 'Start practice' : 'Next lesson', last ? '🫖' : '➡️', ButtonStyle.Primary))],
  };
}
function brewView(kind, d, note = '') {
  const it = drinks().find((i) => i.id === d.item) ?? drinks()[0];
  const steps = stepsFor(it);
  const done = steps.slice(0, d.idx).map((s) => `~~${s.label}~~`);
  const next = steps[d.idx];
  const n = kind === 'practice' ? `practice ${d.n + 1} of ${PRACTICE}` : `exam brew ${d.n + 1} of 2`;
  const art = next?.id === 'art';
  const rows = [row(...shuffle(steps).map((s) => btn(`academy:step:${s.id}`, s.label, s.emoji, ButtonStyle.Secondary, steps.indexOf(s) < d.idx || (art && s.id === 'art'))))];
  if (art) rows.push(row(...Object.entries(PATTERNS).map(([k, e]) => btn(`academy:art:${k}`, k, e, ButtonStyle.Primary))));
  const ask = steps.some((s) => s.id === 'art') ? (d.want ? `🎫 the guest asks for a **${PATTERNS[d.want]} ${d.want}**` : '🎫 no pattern asked, any one is fine') : '';
  return {
    content: [
      `🫖 **${kind === 'exam' ? '🎓 Exam' : 'Practice'} · ${it.emoji} ${it.name}**`,
      `-# ${n} · in order, no mistakes, under ${PERFECT_SECS}s for a ⭐ · time's up ${stamp(d.started + BREW_SECS * 1000)}`,
      ask ? `-# ${ask}` : '',
      `${done.length ? `${done.join(' → ')} → ` : ''}${next ? `**${next.emoji} ${next.label}**${art ? ' (pick the pattern below)' : ''}` : ''}`,
      `-# mistakes: ${d.mistakes}${note ? ` · ${note}` : ''}`,
    ].filter(Boolean).join('\n'),
    components: rows,
  };
}
function quizView(d) {
  const [q, all] = QUIZ[d.qs[d.i]];
  const order = d.ord?.[d.i] ?? [0, 1, 2];
  const answers = order.map((k) => all[k]);
  return {
    content: [`📝 **Quiz · question ${d.i + 1} of ${QUIZ_N}**`, q, `-# ${d.right} right so far · ${QUIZ_PASS} of ${QUIZ_N} to pass`].join('\n'),
    components: [row(...answers.map((a, k) => btn(`academy:answer:${order[k]}`, a.slice(0, 80), ['🅰️', '🅱️', '🆎'][k] ?? '▫️')))],
  };
}
function codeView() {
  return {
    content: ['🤝 **The Barista Code**', ...CODE.map((c) => `-# ${c}`), `-# ${progress('code')}`].join('\n'),
    components: [row(btn('academy:code:yes', 'I promise', '🤝', ButtonStyle.Success))],
  };
}
const PATTERNS = { heart: '🤍', leaf: '🌿', swan: '🦢', tulip: '🌷', bear: '🐻' };
function newBrew(n) {
  const keys = Object.keys(PATTERNS);
  return { item: shuffle(drinks())[0].id, idx: 0, mistakes: 0, started: Date.now(), n, results: [], want: Math.random() < 0.75 ? keys[Math.floor(Math.random() * keys.length)] : null };
}

async function viewFor(r) {
  if (r.retry_at && new Date(r.retry_at) > new Date()) {
    return { content: `⏳ **Have a little rest**\n-# you can try the ${STEP_NAME[r.step]} again ${stamp(new Date(r.retry_at).getTime())}\n-# ${progress(r.step)}`, components: [] };
  }
  const d = r.data ?? {};
  if (r.step === 'lessons') return lessonView(d.page ?? 0);
  if (r.step === 'practice' || r.step === 'exam') {
    if (!d.item) { const b = { ...newBrew(d.n ?? 0), results: d.results ?? [] }; await save(r.user_id, { data: b }); return brewView(r.step, b); }
    return brewView(r.step, d);
  }
  if (r.step === 'quiz') {
    if (!d.qs) { const q = { qs: shuffle(QUIZ.map((_, i) => i)).slice(0, QUIZ_N), ord: Array.from({ length: QUIZ_N }, () => shuffle([0, 1, 2])), i: 0, right: 0 }; await save(r.user_id, { data: q }); return quizView(q); }
    return quizView(d);
  }
  if (r.step === 'code') return codeView();
  return { content: '🪪 You already graduated!', components: [] };
}

// ---------- the licence page ----------
async function licencePage(client, uid) {
  const st = await L.state(client, uid);
  const l = st.licence;
  const state = st.ok ? '🟢 valid in every café' : st.why === 'paused' ? '⏸️ paused (join an Airi HQ to use it)' : st.why === 'suspended' ? `⛔ suspended until ${stamp(new Date(l.suspended_until).getTime())}` : '✖️ revoked';
  const next = l.tier === 'barista' ? ` · ⭐ Senior at ${L.SENIOR.brews} brews and ${L.SENIOR.shiftMin / 60} h on shift` : '';
  const card = await require('../../lib/licencecard').forUser(client, uid).catch(() => null);
  return {
    files: card ? [card] : [],
    content: [
      `🪪 **${L.label(l)}**`,
      `-# ${state} · since ${stamp(new Date(l.issued_at).getTime())}`,
      `-# ${l.brews} global brew${l.brews === 1 ? '' : 's'} · ${Math.round(l.shift_min / 60)} h on shift · ${l.strikes} strike${l.strikes === 1 ? '' : 's'}${next}`,
    ].join('\n'),
  };
}

async function graduate(client, interaction, r) {
  const l = await L.issue(client, r.user_id, r.hq_guild);
  await save(r.user_id, { step: 'done', passed_at: new Date(), data: {} });
  await require('../../lib/achieve').award(r.user_id, 'graduate').catch(() => {});
  if (r.mentor) { // their mentor's reward (#10)
    await query(`INSERT INTO wallets (guild_id, user_id, credits) VALUES ('0', $1, 60) ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + 60`, [r.mentor]);
    await require('../../lib/achieve').award(r.mentor, 'guided').catch(() => {});
    await require('../../lib/notes').add(r.mentor, `🧑‍🏫 Your trainee graduated from the Academy! +60 credits for mentoring`);
  }
  const gu = await client.users.fetch(r.user_id).catch(() => null);
  require('../../lib/plaza').add('graduate', `${gu?.globalName ?? gu?.username ?? 'A new barista'} graduated from the Barista Academy · ${L.label(l)}`, { userId: r.user_id, guildId: r.hq_guild }).catch(() => {});
  await query(`INSERT INTO wallets (guild_id, user_id, credits) VALUES ('0', $1, 150)
    ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + 150`, [r.user_id]);
  const h = await hq.get(r.hq_guild);
  const ch = h?.channels?.events ? await client.channels.fetch(h.channels.events).catch(() => null) : null;
  const pic = await require('../../lib/licencecard').forUser(client, r.user_id, { graduated: true }).catch(() => null);
  await ch?.send({ content: `🎓 **<@${r.user_id}> graduated from the Barista Academy!**\n-# ${L.label(l)} · welcome to the order board ☕`, files: pic ? [pic] : [], allowedMentions: { users: [r.user_id] } }).catch(() => {});
  const card = await require('../../lib/licencecard').forUser(client, r.user_id, { graduated: true }).catch(() => null);
  return {
    files: card ? [card] : [],
    content: [`🎓 **You graduated! Welcome, ${L.label(l)}**`,
      '-# your licence works in every café in the Airi world · +150 credits for graduating',
      '-# **/counter shift** to go on duty · **/counter board** to see the open orders'].join('\n'),
    components: [],
  };
}

async function fail(uid, step, why) {
  await save(uid, { step, retry_at: new Date(Date.now() + RETRY_MS), data: {} });
  return { content: `🌧️ **Not this time** · ${why}\n-# you can try the ${STEP_NAME[step]} again ${stamp(Date.now() + RETRY_MS)} · the steps you passed stay passed`, components: [] };
}

// v1.3 #82: Academy practice as a mini-game in the Activity. The same brew, checked here step by step; if you're on
// the practice step of the Academy it counts as one of your 3 practice brews (and the Discord message moves on too).
const practiceNow = new Map(); // uid -> { item, idx, mistakes, started }
async function apiPractice(uid) {
  const it = shuffle(drinks())[0]; const steps = stepsFor(it);
  practiceNow.set(uid, { item: it.id, idx: 0, mistakes: 0, started: Date.now() });
  const r = await run(uid);
  return { item: it.id, name: it.name, emoji: it.emoji, steps: shuffle(steps).map((s) => ({ id: s.id, label: s.label, emoji: s.emoji })), need: steps.length,
    limit: BREW_SECS * 1000, perfect: PERFECT_SECS, counts: r?.step === 'practice' && !(r.retry_at && new Date(r.retry_at) > new Date()), done: (r?.data?.results ?? []).length, of: PRACTICE };
}
async function apiPracticeStep(uid, step) {
  const p = practiceNow.get(uid); if (!p) return { error: 'Start a practice brew first.' };
  const it = drinks().find((i) => i.id === p.item); const steps = stepsFor(it);
  const secs = (Date.now() - p.started) / 1000;
  if (secs > BREW_SECS) { practiceNow.delete(uid); return { over: true, quality: null, text: '⌛ Too slow! Try another one.' }; }
  if (steps[p.idx]?.id !== step) { p.mistakes += 1; return { wrong: true, next: steps[p.idx].label, mistakes: p.mistakes }; }
  p.idx += 1;
  if (p.idx < steps.length) return { ok: true, idx: p.idx };
  practiceNow.delete(uid);
  const q = p.mistakes === 0 && secs <= PERFECT_SECS ? 'perfect' : p.mistakes <= 1 ? 'good' : 'okay';
  const mark = { perfect: '⭐ perfect', good: '👍 good', okay: '🙂 a bit rushed' }[q];
  let counted = null;
  const r = await run(uid);
  if (r?.step === 'practice' && !(r.retry_at && new Date(r.retry_at) > new Date())) {
    const results = [...(r.data?.results ?? []), q];
    if (results.length >= PRACTICE) { await save(uid, { step: 'quiz', data: {} }); counted = 'Practice done! The quiz is next in /academy.'; }
    else { await save(uid, { data: { ...newBrew(results.length), results } }); counted = `Academy practice ${results.length} of ${PRACTICE}.`; }
  }
  require('../../lib/achieve').bump(uid, 'practice', 1).catch(() => {});
  return { done: true, quality: q, secs: Number(secs.toFixed(1)), text: `${mark} in ${secs.toFixed(1)}s${counted ? ` · ${counted}` : ''}` };
}

module.exports = {
  apiPractice, apiPracticeStep,
  data: anywhere(new SlashCommandBuilder()
    .setName('academy')
    .setDescription('The Barista Academy: train with Airi for your barista licence 🎓')
    .addSubcommand((s) => s.setName('start').setDescription('Start (or continue) your training (in an Airi HQ)'))
    .addSubcommand((s) => s.setName('licence').setDescription('Your barista licence').addUserOption((o) => o.setName('user').setDescription('Someone else\'s licence')))
    .addSubcommand((s) => s.setName('mentor').setDescription('Mentors: take a trainee under your wing (they get hints, you get a reward when they graduate)')
      .addUserOption((o) => o.setName('trainee').setDescription('Who you\'ll mentor').setRequired(true)))
    .addSubcommand((s) => s.setName('skills').setDescription('Your barista rank and skills').addUserOption((o) => o.setName('user').setDescription('Someone else (optional)')))),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand(false) ?? 'start';
    if (sub === 'skills') return require('../profile/barista').execute(interaction); // v1.3: was /barista
    if (sub === 'mentor') { // #10: Mentors and Head Baristas guide trainees
      const t = interaction.options.getUser('trainee');
      if (!L.perksOf(await L.tierOf(interaction.user.id)).mentor) return interaction.reply({ content: '🧑‍🏫 Mentoring is for 🧑‍🏫 Mentors and 👑 Head Baristas (given by the main HQ staff).', flags: MessageFlags.Ephemeral });
      const r = await query("UPDATE academy_runs SET mentor = $2 WHERE user_id = $1 AND step <> 'done' AND (mentor IS NULL OR mentor = $2) RETURNING step", [t.id, interaction.user.id]);
      if (!r.rowCount) return interaction.reply({ content: `🧑‍🏫 <@${t.id}> isn't in training right now (or already has a mentor).`, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
      await require('../../lib/notes').add(t.id, `🧑‍🏫 ${interaction.user.globalName ?? interaction.user.username} is your Academy mentor now! Ask them anything · good luck ☕`);
      return interaction.reply({ content: `🧑‍🏫 **You're <@${t.id}>'s mentor!**\n-# they're on the ${r.rows[0].step} step · when they graduate you get 60 credits`, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
    }
    const uid = interaction.user.id;
    const eph = MessageFlags.Ephemeral;
    if (sub === 'licence') {
      const who = interaction.options.getUser('user') ?? interaction.user;
      const l = await L.get(who.id);
      if (!l) {
        return interaction.reply({ content: who.id === uid
          ? '🪪 **No licence yet**\n-# train in the Barista Academy of an Airi HQ: **/academy start** there · find an HQ with **/hq**'
          : `🪪 <@${who.id}> has no barista licence yet.`, flags: eph, allowedMentions: { parse: [] } });
      }
      return interaction.reply({ ...(await licencePage(interaction.client, who.id)), flags: eph, allowedMentions: { parse: [] } });
    }
    if (await L.get(uid)) return interaction.reply({ ...(await licencePage(interaction.client, uid)), flags: eph });
    const r0 = await run(uid);
    if (!r0) {
      const h = interaction.guildId ? await hq.get(interaction.guildId) : null;
      if (!hq.isLive(h)) {
        const live = (await hq.list({ live: true })).map((x) => x.name).filter(Boolean);
        return interaction.reply({ content: `🎓 **The Academy is in the Airi HQs**\n-# come to ${live.length ? live.slice(0, 3).join(', ') : 'the main HQ'} and type **/academy start** there · the invite is in **/hq**`, flags: eph });
      }
      await query("INSERT INTO academy_runs (user_id, hq_guild) VALUES ($1, $2) ON CONFLICT DO NOTHING", [uid, interaction.guildId]);
      return interaction.reply({ ...(await lessonView(0)), flags: eph });
    }
    return interaction.reply({ ...(await viewFor(r0)), flags: eph });
  },

  components: {
    academy: async (interaction, [action0, arg0]) => {
      let action = action0; let arg = arg0;
      const uid = interaction.user.id;
      const r = await run(uid);
      if (!r || r.step === 'done') return interaction.update({ content: '🎓 Type **/academy start** to continue.', components: [] });
      if (r.retry_at && new Date(r.retry_at) > new Date()) return interaction.update(await viewFor(r));
      const d = r.data ?? {};

      if (action === 'lesson' && r.step === 'lessons') {
        const page = Number(arg);
        if (page < LESSONS.length) { await save(uid, { data: { page } }); return interaction.update(await lessonView(page)); }
        const b = newBrew(0);
        await save(uid, { step: 'practice', data: b });
        return interaction.update(brewView('practice', b));
      }

      if (action === 'art' && (r.step === 'practice' || r.step === 'exam')) {
        const it = drinks().find((i) => i.id === d.item);
        const steps = it ? stepsFor(it) : [];
        if (steps[d.idx]?.id === 'art' && d.want && arg !== d.want) {
          d.mistakes += 1; await save(uid, { data: d });
          return interaction.update(brewView(r.step, d, `❌ the guest asked for a ${PATTERNS[d.want]} ${d.want}`));
        }
        action = 'step'; arg = 'art';
      }
      if (action === 'step' && (r.step === 'practice' || r.step === 'exam')) {
        const it = drinks().find((i) => i.id === d.item);
        if (!it) return interaction.update(await viewFor({ ...r, data: { ...d, item: null } }));
        const steps = stepsFor(it);
        const secs = (Date.now() - d.started) / 1000;
        if (secs > BREW_SECS) {
          if (r.step === 'exam') return interaction.update(await fail(uid, 'exam', 'an exam brew ran out of time'));
          const b = { ...newBrew(d.n), results: d.results };
          await save(uid, { data: b });
          return interaction.update(brewView('practice', b, '⌛ too slow, here\'s another one'));
        }
        if (steps[d.idx]?.id !== arg) {
          d.mistakes += 1; await save(uid, { data: d });
          return interaction.update(brewView(r.step, d, `❌ not that one! next is ${steps[d.idx].label}`));
        }
        d.idx += 1;
        if (d.idx < steps.length) { await save(uid, { data: d }); return interaction.update(brewView(r.step, d)); }
        const q = d.mistakes === 0 && secs <= PERFECT_SECS ? 'perfect' : d.mistakes <= 1 ? 'good' : 'okay';
        const results = [...(d.results ?? []), q];
        const mark = { perfect: '⭐ perfect', good: '👍 good', okay: '🙂 a bit rushed' }[q];
        if (r.step === 'practice') {
          if (results.length < PRACTICE) {
            const b = { ...newBrew(results.length), results }; await save(uid, { data: b });
            return interaction.update(brewView('practice', b, `last one: ${mark} in ${secs.toFixed(1)}s`));
          }
          await save(uid, { step: 'quiz', data: {} });
          const v = await viewFor({ ...r, step: 'quiz', data: {} });
          return interaction.update({ ...v, content: `🫖 Practice done (${results.map((x) => ({ perfect: '⭐', good: '👍', okay: '🙂' }[x])).join(' ')})\n${v.content}` });
        }
        // the exam: two brews, at least one perfect and none rushed
        if (q === 'okay') return interaction.update(await fail(uid, 'exam', `an exam brew was a bit rushed (${d.mistakes} mistakes)`));
        if (results.length < 2) {
          const b = { ...newBrew(1), results }; await save(uid, { data: b });
          return interaction.update(brewView('exam', b, `first one: ${mark}`));
        }
        if (!results.includes('perfect')) return interaction.update(await fail(uid, 'exam', 'you need one ⭐ perfect brew in the exam'));
        await save(uid, { step: 'code', data: {} });
        return interaction.update(codeView());
      }

      if (action === 'answer' && r.step === 'quiz' && d.qs) {
        const right = QUIZ[d.qs[d.i]][2] === Number(arg);
        d.right += right ? 1 : 0; d.i += 1;
        if (d.i < QUIZ_N) { await save(uid, { data: d }); return interaction.update({ ...quizView(d), content: `${right ? '✅ right!' : '✖️ not quite'}\n${quizView(d).content}` }); }
        if (d.right < QUIZ_PASS) return interaction.update(await fail(uid, 'quiz', `${d.right} of ${QUIZ_N} right (${QUIZ_PASS} needed)`));
        const b = newBrew(0); await save(uid, { step: 'exam', data: b });
        return interaction.update(brewView('exam', b, `quiz passed with ${d.right}/${QUIZ_N} · now the exam`));
      }

      if (action === 'code' && r.step === 'code') {
        await interaction.deferUpdate();
        return interaction.editReply(await graduate(interaction.client, interaction, r));
      }
      return interaction.update(await viewFor(r));
    },
  },

  _test: { LESSONS, QUIZ, STEPS, PRACTICE },
};
