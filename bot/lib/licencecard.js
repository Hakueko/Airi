// v1.3: the barista licence card and the graduation picture.
// Your avatar in the photo frame, a medal of your tier on the cushion, and the licence written on the chalkboard:
// its number, tier, the HQ where you trained, your brews and hours, and how close Senior Barista is.
const { boardCard, seasonal, clean } = require('./boardcard');

const TIER = {
  barista: { name: 'Barista', ribbon: 'rgb(176, 122, 82)', medal: 'rgb(214, 160, 110)' },
  senior: { name: 'Senior Barista', ribbon: 'rgb(220, 140, 80)', medal: 'rgb(240, 196, 90)' },
  mentor: { name: 'Mentor', ribbon: 'rgb(150, 120, 210)', medal: 'rgb(210, 200, 240)' },
  head: { name: 'Head Barista', ribbon: 'rgb(200, 80, 90)', medal: 'rgb(250, 220, 120)' },
};

// a little pixel medal on a ribbon, standing on the cushion
function medal(b, cx, bottom, t) {
  const top = bottom - 26;
  b.rect(cx - 6, top, 4, 12, t.ribbon); b.rect(cx + 2, top, 4, 12, t.ribbon);
  b.rect(cx - 4, top + 2, 1, 9, 'rgba(255,255,255,0.25)');
  b.circle(cx, bottom - 8, 8, t.medal, 'rgb(90, 60, 30)');
  b.circle(cx, bottom - 8, 5, null, 'rgba(255,255,255,0.5)');
  b.icon(cx - 4, bottom - 11, 'cup', 'rgb(110, 70, 40)');
}

function confetti(b, seed = 7) {
  const cols = ['rgb(240,140,150)', 'rgb(240,196,90)', 'rgb(140,190,230)', 'rgb(150,210,150)', 'rgb(236,232,220)'];
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  for (let i = 0; i < 90; i += 1) {
    const x = Math.floor(rnd() * 400); const y = Math.floor(rnd() * 120);
    if (x > 208 && x < 392 && y > 18 && y < 118) continue; // keep the board readable
    b.rect(x, y, rnd() < 0.5 ? 2 : 1, rnd() < 0.5 ? 1 : 2, cols[i % cols.length]);
  }
}

/**
 * @param {object} o { name, avatar, number, tier, hq, issued (Date), brews, shiftMin, strikes, state ('valid'|'paused'|'suspended'|'revoked'),
 *                     senior: { brews, shiftMin }, graduated (bool) }
 */
// Everything the card needs, from the licence row
async function forUser(client, uid, { graduated = false } = {}) {
  const L = require('./licence');
  const st = await L.state(client, uid);
  const l = st.licence;
  if (!l) return null;
  const u = await client.users.fetch(uid).catch(() => null);
  const h = await require('./hq').get(l.hq_guild);
  return licenceCard({
    name: u?.globalName ?? u?.displayName ?? u?.username ?? 'a barista', avatar: u?.displayAvatarURL?.({ extension: 'png', size: 128 }),
    number: l.number, tier: l.tier, hq: h?.name, issued: new Date(l.issued_at), brews: l.brews, shiftMin: l.shift_min, strikes: l.strikes,
    state: st.ok ? 'valid' : st.why === 'none' ? 'valid' : st.why, senior: L.SENIOR, graduated,
    since: l.promoted_at ? new Date(l.promoted_at).toISOString().slice(0, 10) : null,
  });
}

function licenceCard(o) {
  const t = TIER[o.tier] ?? TIER.barista;
  return boardCard(seasonal('cards', 'profile.png'), async (b) => {
    const { LEFT: L, C } = b;
    if (o.graduated) confetti(b, Number(o.number) || 7);
    if (o.avatar) await b.avatar(o.avatar, 62, 48, 64);
    medal(b, 172, 113, t);
    b.text(L, 31, o.graduated ? 'Graduated!' : 'Barista licence', 10, o.graduated ? C.gold : C.warm, 100);
    b.right(L + 156, 31, `#${String(o.number).padStart(4, '0')}`, 12, C.gold);
    b.text(L, 46, clean(o.name, 22), 15, C.chalk, 156);
    b.text(L, 58, `${t.name} · trained at ${clean(o.hq || 'an Airi HQ', 18)}`, 8, C.warm, 156);
    b.dots(L, 64, 156);
    b.icon(L, 69, 'cup', C.chalk); b.text(L + 11, 73, `${o.brews} global brew${o.brews === 1 ? '' : 's'}`, 8, C.chalk, 66);
    b.icon(L + 80, 69, 'note', C.green); b.text(L + 91, 73, `${Math.round(o.shiftMin / 60)} h on shift`, 8, C.chalk, 64);
    if (o.tier === 'barista' && o.senior) {
      b.text(L, 85, 'to Senior', 7, C.dim, 40);
      b.bar(L + 40, 82, 52, 6, o.brews / o.senior.brews, C.gold);
      b.bar(L + 98, 82, 52, 6, o.shiftMin / o.senior.shiftMin, C.green);
    } else {
      b.icon(L, 81, 'star', C.gold); b.text(L + 11, 85, `${t.name} since ${o.since ?? 'launch'}`, 8, C.gold, 140);
    }
    const st = { valid: ['valid in every cafe', C.green], paused: ['paused · join an HQ', C.dim], suspended: ['suspended for now', C.pink], revoked: ['revoked', C.pink] }[o.state ?? 'valid'];
    b.icon(L, 93, 'heart', st[1]); b.text(L + 11, 97, st[0], 8, st[1], 90);
    b.right(L + 156, 97, `${o.strikes} strike${o.strikes === 1 ? '' : 's'}`, 7, o.strikes ? C.pink : C.dim);
    b.text(L, 108, `issued ${o.issued.toISOString().slice(0, 10)}`, 7, C.dim, 156);
  }, o.graduated ? 'graduation.png' : 'licence.png');
}

module.exports = { licenceCard, forUser, TIER };
