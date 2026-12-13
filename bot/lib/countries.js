// Countries for /guessflag: ISO code (for the flag picture), name, well-known (easy mode) and other names people type.
const LIST = `
ad Andorra|ae United Arab Emirates|UAE,Emirates|af Afghanistan|ag Antigua and Barbuda|al Albania|am Armenia|ao Angola|ar *Argentina|at *Austria|
au *Australia|az Azerbaijan|ba Bosnia and Herzegovina|Bosnia|bb Barbados|bd Bangladesh|be *Belgium|bf Burkina Faso|bg Bulgaria|bh Bahrain|bi Burundi|
bj Benin|bn Brunei|bo Bolivia|br *Brazil|bs Bahamas|bt Bhutan|bw Botswana|by Belarus|bz Belize|ca *Canada|cd DR Congo|Democratic Republic of the Congo,Congo-Kinshasa|
cf Central African Republic|cg Congo|Republic of the Congo,Congo-Brazzaville|ch *Switzerland|ci Ivory Coast|Cote d'Ivoire|cl *Chile|cm Cameroon|cn *China|
co *Colombia|cr Costa Rica|cu *Cuba|cv Cape Verde|Cabo Verde|cy Cyprus|cz *Czechia|Czech Republic|de *Germany|dj Djibouti|dk *Denmark|dm Dominica|
do Dominican Republic|dz Algeria|ec Ecuador|ee Estonia|eg *Egypt|er Eritrea|es *Spain|et Ethiopia|fi *Finland|fj Fiji|fm Micronesia|fr *France|ga Gabon|
gb *United Kingdom|UK,Britain,Great Britain|gd Grenada|ge Georgia|gh Ghana|gm Gambia|gn Guinea|gq Equatorial Guinea|gr *Greece|gt Guatemala|gw Guinea-Bissau|
gy Guyana|hn Honduras|hr *Croatia|ht Haiti|hu *Hungary|id *Indonesia|ie *Ireland|il Israel|in *India|iq Iraq|ir Iran|is *Iceland|it *Italy|jm *Jamaica|
jo Jordan|jp *Japan|ke *Kenya|kg Kyrgyzstan|kh Cambodia|ki Kiribati|km Comoros|kn Saint Kitts and Nevis|kp North Korea|kr *South Korea|Korea|kw Kuwait|
kz Kazakhstan|la Laos|lb Lebanon|lc Saint Lucia|li Liechtenstein|lk Sri Lanka|lr Liberia|ls Lesotho|lt Lithuania|lu Luxembourg|lv Latvia|ly Libya|
ma *Morocco|mc Monaco|md Moldova|me Montenegro|mg Madagascar|mh Marshall Islands|mk North Macedonia|Macedonia|ml Mali|mm Myanmar|Burma|mn Mongolia|
mr Mauritania|mt Malta|mu Mauritius|mv Maldives|mw Malawi|mx *Mexico|my Malaysia|mz Mozambique|na Namibia|ne Niger|ng *Nigeria|ni Nicaragua|
nl *Netherlands|Holland|no *Norway|np Nepal|nr Nauru|nz *New Zealand|om Oman|pa Panama|pe *Peru|pg Papua New Guinea|ph *Philippines|pk Pakistan|
pl *Poland|ps Palestine|pt *Portugal|pw Palau|py Paraguay|qa Qatar|ro *Romania|rs Serbia|ru *Russia|rw Rwanda|sa *Saudi Arabia|sb Solomon Islands|
sc Seychelles|sd Sudan|se *Sweden|sg Singapore|si Slovenia|sk Slovakia|sl Sierra Leone|sm San Marino|sn Senegal|so Somalia|sr Suriname|ss South Sudan|
st Sao Tome and Principe|sv El Salvador|sy Syria|sz Eswatini|Swaziland|td Chad|tg Togo|th *Thailand|tj Tajikistan|tl Timor-Leste|East Timor|tm Turkmenistan|
tn Tunisia|to Tonga|tr *Turkey|Turkiye|tt Trinidad and Tobago|tv Tuvalu|tw Taiwan|tz Tanzania|ua *Ukraine|ug Uganda|us *United States|USA,US,America|
uy Uruguay|uz Uzbekistan|va Vatican City|Vatican|vc Saint Vincent and the Grenadines|ve Venezuela|vn *Vietnam|vu Vanuatu|ws Samoa|ye Yemen|
za *South Africa|zm Zambia|zw Zimbabwe`;

// Parse "code [*]Name|aliases|next code..." (a token starting with 2 lowercase letters and a space is a new country)
const COUNTRIES = [];
for (const part of LIST.replace(/\n/g, '').split('|').map((s) => s.trim()).filter(Boolean)) {
  const m = /^([a-z]{2}) (\*?)(.+)$/.exec(part);
  if (m) COUNTRIES.push({ code: m[1], easy: m[2] === '*', name: m[3], aliases: [] });
  else COUNTRIES[COUNTRIES.length - 1].aliases.push(...part.split(','));
}

const norm = (s) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '').replace(/^the/, '');
function matches(c, guess) {
  const g = norm(guess);
  return [c.name, ...c.aliases].some((n) => norm(n) === g);
}
const flagUrl = (code) => `https://flagcdn.com/w320/${code}.png`;

module.exports = { COUNTRIES, matches, flagUrl };
