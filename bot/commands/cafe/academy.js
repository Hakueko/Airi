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
  ['☕ **Lesson 1 · The counter**', [
    'guests order with **/order** · the ticket shows up in the café, and on the global order board when the café has no barista free',
    'press **Claim & brew**, then the recipe steps in order · quick and clean (no mistakes) makes a ⭐ perfect brew',
    'you have about a minute and a half · if you leave an order, Airi finishes it and it counts as a strike']],
  ['🌍 **Lesson 2 · The global board**', [
    'your licence works in every café in the Airi world · orders from cafés everywhere appear in the HQ order boards',
    '**/counter shift** puts you on duty for two hours · you get a ping when a new order goes up',
    'guests can tip and give you hearts · the guests who love your coffee most see you as their favourite barista']],
  ['🤝 **Lesson 3 · Being a good barista**', [
    'be kind to every guest, from every server · no spam, no begging for tips, no brewing for your own alt accounts',
    '3 strikes suspend your licence for 7 days · serious trouble and the HQ staff can take it away',
    'Senior Barista comes by itself: 100 global brews, 10 hours on shift and no strikes']],
];
const QUIZ = [
  ['What makes a ⭐ perfect brew?', ['No mistakes, and quick', 'Pressing the steps fast in any order', 'A big tip'], 0],
  ['A guest\'s café has no barista free. Where does the order go?', ['It gets cancelled', 'The global order board', 'Only to Airi'], 1],
  ['You claimed an order and then left. What happens?', ['Nothing', 'Airi finishes it and you get a strike', 'The guest pays twice'], 1],
  ['How many strikes suspend a licence for a week?', ['1', '3', '10'], 1],
  ['How do you go on duty for the order board?', ['/counter shift', '/daily', 'Ask the guest'], 0],
  ['Which of these is against the Barista Code?', ['Brewing for guests from other servers', 'Brewing for your own alt account', 'Saying thank you for a tip'], 1],
  ['How does someone become a Senior Barista?', ['By paying credits', 'Automatically: 100 brews, 10 h on shift, no strikes', 'By asking in chat'], 1],
  ['Where does your licence work?', ['Only in the HQ where you trained', 'In every café in the Airi world', 'Only on weekends'], 1],
  ['A guest is rude to you. What do you do?', ['Be rude back', 'Stay kind and tell the HQ staff if it keeps going', 'Spill their drink'], 1],
  ['Your licence says "paused". Why?', ['You\'re not in any Airi HQ right now', 'You brewed too much', 'It\'s Monday'], 0],
];
const CODE = [
  'I brew for every guest kindly, wherever they\'re from.',
  'I don\'t brew for my own alt accounts and I don\'t beg for tips.',
  'I finish what I claim, or let it go before the timer runs out.',
  'I keep the board and the HQ friendly and safe.',
];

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
function lessonView(page) {
  const [title, lines] = LESSONS[page];
  const last = page === LESSONS.length - 1;
  return {
    content: [title, ...lines.map((l) => `-# ${l}`), `-# ${progress('lessons')}`].join('\n'),
    components: [row(btn(`academy:lesson:${page + 1}`, last ? 'Start practice' : 'Next lesson', last ? '🫖' : '➡️', ButtonStyle.Primary))],
  };
}
function brewView(kind, d, note = '') {
  const it = drinks().find((i) => i.id === d.item) ?? drinks()[0];
  const steps = stepsFor(it);
  const done = steps.slice(0, d.idx).map((s) => `~~${s.label}~~`);
  const next = steps[d.idx];
  const n = kind === 'practice' ? `practice ${d.n + 1} of ${PRACTICE}` : `exam brew ${d.n + 1} of 2`;
  return {
    content: [
      `🫖 **${kind === 'exam' ? '🎓 Exam' : 'Practice'} · ${it.emoji} ${it.name}**`,
      `-# ${n} · in order, no mistakes, under ${PERFECT_SECS}s for a ⭐ · time's up ${stamp(d.started + BREW_SECS * 1000)}`,
      `${done.length ? `${done.join(' → ')} → ` : ''}${next ? `**${next.emoji} ${next.label}**` : ''}`,
      `-# mistakes: ${d.mistakes}${note ? ` · ${note}` : ''}`,
    ].join('\n'),
    components: [row(...shuffle(steps).map((s) => btn(`academy:step:${s.id}`, s.label, s.emoji, ButtonStyle.Secondary, steps.indexOf(s) < d.idx)))],
  };
}
function quizView(d) {
  const [q, answers] = QUIZ[d.qs[d.i]];
  return {
    content: [`📝 **Quiz · question ${d.i + 1} of ${QUIZ_N}**`, q, `-# ${d.right} right so far · ${QUIZ_PASS} of ${QUIZ_N} to pass`].join('\n'),
    components: [row(...answers.map((a, k) => btn(`academy:answer:${k}`, a.slice(0, 80), ['🅰️', '🅱️', '🆎'][k] ?? '▫️')))],
  };
}
function codeView() {
  return {
    content: ['🤝 **The Barista Code**', ...CODE.map((c) => `-# ${c}`), `-# ${progress('code')}`].join('\n'),
    components: [row(btn('academy:code:yes', 'I promise', '🤝', ButtonStyle.Success))],
  };
}
function newBrew(n) { return { item: shuffle(drinks())[0].id, idx: 0, mistakes: 0, started: Date.now(), n, results: [] }; }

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
    if (!d.qs) { const q = { qs: shuffle(QUIZ.map((_, i) => i)).slice(0, QUIZ_N), i: 0, right: 0 }; await save(r.user_id, { data: q }); return quizView(q); }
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
  return {
    content: [
      `🪪 **${L.label(l)}**`,
      `-# ${state} · since ${stamp(new Date(l.issued_at).getTime())}`,
      `-# ${l.brews} global brews · ${Math.round(l.shift_min / 60)} h on shift · ${l.strikes} strike${l.strikes === 1 ? '' : 's'}${next}`,
    ].join('\n'),
  };
}

async function graduate(client, interaction, r) {
  const l = await L.issue(client, r.user_id, r.hq_guild);
  await save(r.user_id, { step: 'done', passed_at: new Date(), data: {} });
  await query(`INSERT INTO wallets (guild_id, user_id, credits) VALUES ('0', $1, 150)
    ON CONFLICT (guild_id, user_id) DO UPDATE SET credits = wallets.credits + 150`, [r.user_id]);
  const h = await hq.get(r.hq_guild);
  const ch = h?.channels?.events ? await client.channels.fetch(h.channels.events).catch(() => null) : null;
  await ch?.send({ content: `🎓 **<@${r.user_id}> graduated from the Barista Academy!**\n-# ${L.label(l)} · welcome to the order board ☕`, allowedMentions: { users: [r.user_id] } }).catch(() => {});
  return {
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

module.exports = {
  data: anywhere(new SlashCommandBuilder()
    .setName('academy')
    .setDescription('The Barista Academy: train with Airi for your barista licence 🎓')
    .addSubcommand((s) => s.setName('start').setDescription('Start (or continue) your training (in an Airi HQ)'))
    .addSubcommand((s) => s.setName('licence').setDescription('Your barista licence').addUserOption((o) => o.setName('user').setDescription('Someone else\'s licence')))),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand(false) ?? 'start';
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
      return interaction.reply({ ...lessonView(0), flags: eph });
    }
    return interaction.reply({ ...(await viewFor(r0)), flags: eph });
  },

  components: {
    academy: async (interaction, [action, arg]) => {
      const uid = interaction.user.id;
      const r = await run(uid);
      if (!r || r.step === 'done') return interaction.update({ content: '🎓 Type **/academy start** to continue.', components: [] });
      if (r.retry_at && new Date(r.retry_at) > new Date()) return interaction.update(await viewFor(r));
      const d = r.data ?? {};

      if (action === 'lesson' && r.step === 'lessons') {
        const page = Number(arg);
        if (page < LESSONS.length) { await save(uid, { data: { page } }); return interaction.update(lessonView(page)); }
        const b = newBrew(0);
        await save(uid, { step: 'practice', data: b });
        return interaction.update(brewView('practice', b));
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
