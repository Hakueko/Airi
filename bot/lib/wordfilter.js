// A small filter for names people choose (house drinks). It won't catch everything, but it stops the worst.
// Letters are normalised first (l33t speak, accents, repeated letters, spaces between letters).
const BAD = [
  'fuck', 'shit', 'cunt', 'bitch', 'whore', 'slut', 'dick', 'cock', 'pussy', 'penis', 'vagina', 'porn', 'sex', 'nude',
  'rape', 'nazi', 'hitler', 'kkk', 'nigg', 'nigga', 'fag', 'retard', 'tranny', 'chink', 'spic', 'kike', 'coon',
  'cum', 'jizz', 'anal', 'boob', 'tits', 'horny', 'suicide', 'heroin', 'cocaine', 'meth',
];
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i' };

function normalise(s) {
  return String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[0134578@$!]/g, (c) => LEET[c]).replace(/[^a-z]/g, '').replace(/(.)\1+/g, '$1');
}

// Words that contain a bad word by accident ("Scunthorpe" problem) and are fine in a café
const OK = ['cocktail', 'peacock', 'scrumptious', 'cucumber', 'skill', 'analog', 'sussex', 'hancock', 'dickens', 'shitake', 'shiitake', 'cumin', 'document', 'spice', 'spicy', 'buttercup', 'title', 'kilo'];

function isBad(s) {
  let n = normalise(s);
  for (const w of OK) n = n.split(normalise(w)).join('');
  return BAD.some((w) => n.includes(normalise(w)));
}

module.exports = { isBad };
