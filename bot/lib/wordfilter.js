// A small filter for names people choose (house drinks). It won't catch everything, but it stops the worst
// without blocking normal café words. Names are checked word by word after undoing l33t speak.
const BAD = [
  'fuck', 'shit', 'cunt', 'bitch', 'whore', 'slut', 'dick', 'cock', 'pussy', 'penis', 'vagina', 'porn', 'nude',
  'rape', 'rapist', 'nazi', 'hitler', 'nigger', 'nigga', 'faggot', 'retard', 'tranny', 'chink', 'kike', 'horny', 'jizz',
  'boobs', 'tits', 'suicide', 'cocaine', 'heroin', 'fck', 'fuk', 'fuq',
];
// Too short to search inside other words: only blocked as a whole word (plus -s / -y)
const WHOLE = ['fag', 'sex', 'cum', 'kkk', 'spic', 'coon', 'anal', 'meth', 'boob', 'tit', 'nig'];
// Real words that happen to contain a bad one
const OK = ['cocktail', 'peacock', 'hancock', 'dickens', 'shiitake', 'shitake', 'grape', 'grapes', 'grapefruit', 'drape',
  'scrape', 'canal', 'spice', 'spices', 'spicy', 'analog', 'cocoa', 'titanic', 'heroine', 'scunthorpe', 'penistone', 'cockle', 'cockles'];
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i', '|': 'l' };

const squash = (s) => s.replace(/(.)\1{2,}/g, '$1$1'); // "fuuuuck" -> "fuuck" (keeps real double letters)
const once = (s) => s.replace(/(.)\1+/g, '$1'); // "fuuck" -> "fuck"

function words(s) {
  return String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[0134578@$!|]/g, (c) => LEET[c]).replace(/[*_.\-']/g, '')
    .split(/[^a-z]+/).filter(Boolean).map(squash);
}

function hit(w) {
  if (OK.includes(w)) return false;
  if (WHOLE.some((b) => [b, `${b}s`, `${b}y`].includes(w) || once(w) === b)) return true;
  return BAD.some((b) => w.includes(b) || once(w).includes(once(b)));
}

function isBad(s) {
  if (/\bk{3,}\b/i.test(String(s))) return true;
  const ws = words(s);
  if (ws.some(hit)) return true;
  // spaced out letters, like "f u c k"
  const letters = ws.filter((w) => w.length === 1).join('');
  return letters.length >= 3 && hit(letters);
}

module.exports = { isBad };
