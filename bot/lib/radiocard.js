// v1.3.1: the radio panel picture: a little wooden café radio, the station on its glowing display, a volume meter,
// and Airi's round icon next to it. Pixel art drawn with pixgrid (140×56 cells).
const path = require('node:path');
const { render } = require('./pixgrid');

const COLORS = { cozy: 'rgb(214, 128, 84)', lofi: 'rgb(128, 96, 186)', rain: 'rgb(92, 146, 222)', cafe: 'rgb(190, 110, 60)', fire: 'rgb(232, 120, 60)', night: 'rgb(70, 80, 150)', music: 'rgb(226, 150, 170)' };
let icon = null;
async function airi() {
  if (icon === null) icon = await require('@napi-rs/canvas').loadImage(path.join(__dirname, '..', 'assets', 'airi', 'barista.png')).catch(() => false);
  return icon || null;
}

async function radioCard({ station, name, level, paused, channel, layer }) {
  const ic = await airi();
  return render(140, 56, async (p) => {
    // the table and the wall
    p.rect(0, 0, 140, 56, 'rgb(74, 50, 38)'); p.rect(0, 44, 140, 12, 'rgb(104, 70, 50)'); p.rect(0, 44, 140, 1, 'rgb(132, 92, 64)');
    for (let x = 0; x < 140; x += 9) p.rect(x, 0, 1, 44, 'rgb(66, 44, 34)');
    // the radio body
    p.rect(8, 10, 84, 38, 'rgb(150, 96, 62)'); p.rect(8, 10, 84, 2, 'rgb(186, 128, 86)'); p.rect(8, 46, 84, 2, 'rgb(110, 70, 46)');
    p.rect(10, 12, 2, 34, 'rgb(170, 112, 74)');
    p.rect(30, 4, 2, 6, 'rgb(60, 60, 64)'); p.rect(31, 1, 1, 3, 'rgb(90, 90, 96)'); // antenna
    // the speaker grille
    p.rect(13, 15, 22, 28, 'rgb(98, 62, 42)');
    for (let y = 17; y < 42; y += 3) for (let x = 15; x < 34; x += 3) p.rect(x, y, 2, 2, paused ? 'rgb(76, 48, 34)' : 'rgb(130, 86, 58)');
    // the display
    const glow = paused ? 'rgb(120, 110, 90)' : 'rgb(255, 226, 150)';
    p.rect(38, 15, 50, 16, 'rgb(40, 30, 26)'); p.rect(39, 16, 48, 14, paused ? 'rgb(70, 62, 52)' : 'rgb(96, 70, 40)');
    p.stroke = null;
    p.text(41, 22, paused ? 'paused' : 'on air', 4, glow, 44);
    const short = name.length > 20 ? `${name.slice(0, 19).trimEnd()}…` : name; // long track titles end with … instead of spilling out
    p.text(41, 28, short, 4, glow, 46);
    p.rect(40, 17, 2, 2, paused ? 'rgb(150, 70, 70)' : 'rgb(255, 110, 110)'); // the little "on" light
    // volume meter: 5 steps
    p.text(39, 37, 'vol', 4, 'rgb(250, 230, 200)', 12);
    for (let i = 0; i < 5; i += 1) p.rect(51 + i * 4, 41 - i, 3, 2 + i, i < level ? 'rgb(250, 206, 90)' : 'rgb(110, 76, 54)');
    // two knobs
    for (const x of [78, 86]) { p.rect(x - 3, 35, 6, 6, 'rgb(60, 40, 30)'); p.rect(x - 2, 36, 4, 4, 'rgb(220, 190, 150)'); p.px(x, 36, 'rgb(60, 40, 30)'); }
    // the station colour strip
    p.rect(8, 47, 84, 1, COLORS[station] ?? 'rgb(214, 128, 84)');
    // the little sound playing underneath, on the table in front of the radio
    if (layer === 'rain') { for (const [x, y] of [[66, 49], [70, 52], [74, 49], [78, 53], [62, 53]]) p.rect(x, y, 1, 2, 'rgb(140, 190, 240)'); }
    if (layer === 'fire') { p.rect(64, 53, 8, 2, 'rgb(90, 56, 36)'); p.rect(66, 49, 4, 4, 'rgb(240, 130, 60)'); p.rect(67, 47, 2, 2, 'rgb(255, 210, 110)'); }
    if (layer === 'cafe') { p.rect(64, 50, 6, 5, 'rgb(240, 232, 220)'); p.rect(70, 51, 2, 2, 'rgb(240, 232, 220)'); p.rect(65, 50, 4, 1, 'rgb(120, 76, 50)'); p.rect(66, 47, 1, 2, 'rgb(220, 210, 200)'); }
    if (layer === 'night') { p.rect(66, 48, 3, 3, 'rgb(250, 236, 170)'); p.rect(67, 48, 2, 2, 'rgb(74, 50, 38)'); p.px(72, 50, 'rgb(250, 236, 170)'); p.px(62, 52, 'rgb(250, 236, 170)'); }
    // music notes floating out (only while playing)
    if (!paused) { p.rect(36, 6, 1, 4, 'rgb(250, 236, 214)'); p.rect(34, 9, 2, 2, 'rgb(250, 236, 214)'); p.rect(42, 3, 1, 4, 'rgb(250, 236, 214)'); p.rect(40, 6, 2, 2, 'rgb(250, 236, 214)'); }
    // Airi listening, and the words
    if (ic) await p.image(ic, 96, 4, 40, 40);
    p.center(116, 48, channel ? `#${channel}` : '', 4, 'rgb(250, 236, 214)', 42);
  }, 'airi_radio.png');
}

module.exports = { radioCard };
