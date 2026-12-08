// The /wallet card: a tip jar and a coin purse, with the numbers on the chalkboard
const { boardCard, seasonal, clean } = require('./boardcard');

/**
 * @param {object} o { name, cafe, credits, streak, dailyReady, self, chat, voice, cap: {chat, voice}, badges, messages, voiceHours }
 */
function walletCard(o) {
  return boardCard(seasonal('cards', 'wallet.png'), (b) => {
    const { LEFT: L, C } = b;
    b.text(L, 31, `${clean(o.name)} at ${clean(o.cafe, 20)}`, 9, C.warm, 150);
    b.icon(L, 43, 'coin', 'rgb(240, 196, 90)');
    const end = b.text(L + 12, 47, String(o.credits), 19, C.chalk, 90);
    b.text(end + 3, 50, o.credits === 1 ? 'credit' : 'credits', 9, C.warm);
    b.icon(L, 58, 'flame', 'rgb(240, 150, 80)');
    b.text(L + 12, 62, `${o.streak}-day streak${o.dailyReady ? ' · daily tip ready!' : ''}`, 8, C.chalk, 140);
    if (o.self) {
      b.icon(L, 72, 'chat', C.blue);
      b.bar(L + 12, 72, 82, 8, o.chat / o.cap.chat, C.blue);
      b.text(L + 99, 76, `${o.chat}/${o.cap.chat} today`, 8, C.warm, 52);
      b.icon(L, 86, 'note', C.green);
      b.bar(L + 12, 86, 82, 8, o.voice / o.cap.voice, C.green);
      b.text(L + 99, 90, `${o.voice}/${o.cap.voice} today`, 8, C.warm, 52);
    } else {
      b.icon(L, 72, 'chat', C.blue);
      b.text(L + 12, 76, `${o.messages} messages`, 8, C.chalk, 140);
      b.icon(L, 86, 'note', C.green);
      b.text(L + 12, 90, `${o.voiceHours}h in voice`, 8, C.chalk, 140);
    }
    b.text(L, 104, `${o.badges} ${o.badges === 1 ? 'badge' : 'badges'}${o.self ? ` · ${o.messages} messages` : ''}`, 8, C.dim, 150);
  }, 'wallet.png');
}

module.exports = { walletCard };
