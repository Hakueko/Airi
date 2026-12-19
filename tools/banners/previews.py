"""Preview images to show Airi to people (top.gg, website, socials): a headline, a short line, and a real picture
Airi makes, shown in a simple chat window (Airi's own warm style, not a copy of any app) or an app frame.
python3 previews.py → /tmp/previews/airi_preview_<n>.png (1600×900)"""
import os
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1600, 900
A = '/tmp/vid/a'
ICON = os.path.join(os.path.dirname(__file__), '..', '..', 'bot', 'assets', 'airi')
OUT = '/tmp/previews'
CREAM = (255, 244, 226); INK = (58, 36, 26)


def font(size, bold=False):
    return ImageFont.truetype(f'/usr/share/fonts/opentype/inter/Inter-{"Bold" if bold else "Medium"}.otf', size)


def comic(size): return ImageFont.truetype(os.path.join(os.path.dirname(__file__), '..', '..', 'bot', 'assets', 'fonts', 'ComicRelief-Bold.ttf'), size)


def background(c1, c2):
    g = Image.new('RGB', (W, H), c1); d = ImageDraw.Draw(g)
    for y in range(H): d.line([(0, y), (W, y)], fill=tuple(round(c1[i] + (c2[i] - c1[i]) * y / H) for i in range(3)))
    # soft bokeh lights
    glow = Image.new('L', (W, H), 0); gd = ImageDraw.Draw(glow)
    for x, y, r in [(180, 120, 90), (1450, 160, 120), (1320, 780, 140), (90, 760, 80), (760, 60, 60)]: gd.ellipse([x - r, y - r, x + r, y + r], fill=60)
    glow = glow.filter(ImageFilter.GaussianBlur(50))
    return Image.composite(Image.new('RGB', (W, H), (255, 220, 160)), g, glow).convert('RGBA')


def shadowed(base, box, radius, fill, blur=24, off=(0, 14), alpha=120):
    sh = Image.new('L', (W, H), 0); ImageDraw.Draw(sh).rounded_rectangle([box[0] + off[0], box[1] + off[1], box[2] + off[0], box[3] + off[1]], radius, fill=alpha)
    base.paste((20, 10, 6, 255), (0, 0), sh.filter(ImageFilter.GaussianBlur(blur)))
    ImageDraw.Draw(base).rounded_rectangle(box, radius, fill=fill)


def rounded(im, r):
    m = Image.new('L', im.size, 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, im.width - 1, im.height - 1], r, fill=255)
    out = im.convert('RGBA'); out.putalpha(m); return out


def headline(img, title, sub, x=80, y=64, color=CREAM, subc=(246, 222, 190)):
    d = ImageDraw.Draw(img)
    d.text((x + 3, y + 4), title, font=comic(64), fill=(30, 16, 10))
    d.text((x, y), title, font=comic(64), fill=color)
    d.text((x + 2, y + 92), sub, font=font(28), fill=subc)


def chat(img, box, lines, pic, pic_w, buttons=None, avatar='barista'):
    """A chat window: Airi's avatar and name, her message lines, the picture, and optional buttons."""
    x0, y0, x1, y1 = box
    shadowed(img, box, 26, (43, 31, 27, 255))
    d = ImageDraw.Draw(img)
    # top bar
    d.rounded_rectangle([x0, y0, x1, y0 + 58], 26, fill=(54, 40, 34)); d.rectangle([x0, y0 + 30, x1, y0 + 58], fill=(54, 40, 34))
    d.text((x0 + 26, y0 + 15), '#  café-lounge', font=font(24, True), fill=(220, 200, 180))
    for k, c in enumerate([(240, 110, 100), (240, 196, 90), (120, 200, 120)]): d.ellipse([x1 - 110 + k * 30, y0 + 20, x1 - 92 + k * 30, y0 + 38], fill=c)
    # avatar + name
    ic = Image.open(f'{ICON}/{avatar}.png').convert('RGBA').resize((64, 64), Image.NEAREST)
    img.alpha_composite(ic, (x0 + 26, y0 + 84))
    d.text((x0 + 106, y0 + 84), 'Airi', font=font(28, True), fill=(250, 214, 160))
    tw = d.textlength('Airi', font=font(28, True))
    d.rounded_rectangle([x0 + 116 + tw, y0 + 90, x0 + 116 + tw + 54, y0 + 114], 6, fill=(214, 128, 84))
    d.text((x0 + 124 + tw, y0 + 91), 'APP', font=font(17, True), fill=(255, 255, 255))
    d.text((x0 + 186 + tw, y0 + 92), 'Today at 18:04', font=font(19), fill=(170, 150, 134))
    y = y0 + 126
    for k, (t, small) in enumerate(lines):
        f = font(20) if small else font(25, True)
        d.text((x0 + 106, y), t, font=f, fill=(176, 160, 146) if small else (244, 234, 222))
        y += 30 if small else 36
    p = pic.convert('RGBA'); p = p.resize((pic_w, round(pic_w * p.height / p.width)), Image.LANCZOS if p.width > pic_w * 2 else Image.NEAREST)
    img.alpha_composite(rounded(p, 12), (x0 + 106, y + 8))
    y += p.height + 22
    if buttons:
        bx = x0 + 106
        for label, style in buttons:
            bw = int(d.textlength(label, font=font(21, True))) + 34
            col = {'primary': (214, 128, 84), 'danger': (200, 76, 76), 'grey': (84, 68, 60)}[style]
            d.rounded_rectangle([bx, y, bx + bw, y + 44], 10, fill=col)
            d.text((bx + 17, y + 10), label, font=font(21, True), fill=(255, 250, 244))
            bx += bw + 12
    return img


def app_frame(img, box, shot, title='Airi\'s café · Activity'):
    x0, y0, x1, y1 = box
    shadowed(img, box, 22, (30, 22, 18, 255))
    d = ImageDraw.Draw(img)
    d.text((x0 + 24, y0 + 14), title, font=font(22, True), fill=(230, 210, 186))
    for k, c in enumerate([(240, 110, 100), (240, 196, 90), (120, 200, 120)]): d.ellipse([x1 - 100 + k * 28, y0 + 18, x1 - 84 + k * 28, y0 + 34], fill=c)
    s = shot.convert('RGBA').resize((x1 - x0 - 24, round((x1 - x0 - 24) * shot.height / shot.width)), Image.LANCZOS)
    s = s.crop((0, 0, s.width, min(s.height, y1 - y0 - 66)))
    img.alpha_composite(rounded(s, 12), (x0 + 12, y0 + 54))


def save(img, n):
    os.makedirs(OUT, exist_ok=True); img.convert('RGB').save(f'{OUT}/airi_preview_{n}.png')


def main():
    # 1 · the café Activity
    img = background((70, 42, 30), (34, 22, 18))
    headline(img, 'A cozy café, right in Discord', 'Sit at the tables with friends, order, chat and hang out in the café Activity')
    app_frame(img, (110, 210, 1490, 880), Image.open(f'{A}/act_main.png'))
    save(img, 1)

    # 2 · order and brew
    img = background((214, 128, 84), (120, 64, 40))
    headline(img, 'Order a drink. Brew it yourself.', '50+ drinks and treats, made step by step, with latte art and pixel-perfect cups')
    chat(img, (200, 210, 1400, 880), [('Your Cinnamon Latte is ready!', False), ('brewed by Mochi (Barista #0042) · perfect · +12 XP · tip 3 credits', True)],
         Image.open(f'{A}/drink.png').crop((0, 0, 2000, 800)), 860, [('Heart', 'primary'), ('Tip', 'grey'), ('Order again', 'grey')])
    save(img, 2)

    # 3 · the Barista Academy
    img = background((60, 90, 70), (28, 44, 36))
    headline(img, 'Become a real barista', 'Train with Airi at the Barista Academy and earn your own numbered licence')
    lic = Image.open(f'{A}/licence.png')
    chat(img, (200, 210, 1400, 880), [('You graduated from the Barista Academy!', False), ('licence #0042 · valid in every café · the global order board is open for you', True)],
         lic, 860, [('Show my licence', 'primary'), ('Order board', 'grey')], avatar='spring')
    save(img, 3)

    # 4 · the world map
    img = background((92, 146, 222), (40, 70, 120))
    headline(img, 'One world, every server', 'Brew orders for cafés everywhere, visit other servers and climb the World Road together')
    chat(img, (200, 210, 1400, 880), [('The Airi world map', False), ('the Grand Café, the HQs and every open café · your passport stamps in gold', True)],
         Image.open(f'{A}/map.png'), 860, avatar='winter')
    save(img, 4)

    # 5 · collect
    img = background((236, 120, 162), (130, 60, 90))
    headline(img, 'Collect 180 cute things', 'Cups, pins, art cards and seasonal treasures: fill your collection book, trade and gift')
    chat(img, (200, 210, 1400, 880), [('Your collection book · Cups', False), ('36 of 36 · set complete! +1 Star Crate', True)],
         Image.open(f'{A}/cups.png'), 760, [('Previous', 'grey'), ('Next', 'grey'), ('Open a crate', 'primary')], avatar='valentine')
    save(img, 5)

    # 6 · home café
    img = background((242, 176, 60), (150, 92, 36))
    headline(img, 'A little home of your own', 'Decorate your room with what you collect, and visit your friends\' homes')
    chat(img, (200, 210, 1400, 880), [('Mochi\'s home café', False), ('12 visits · 30 hearts · decorated with the winter set', True)],
         Image.open(f'{A}/home.png'), 800, [('Heart it', 'primary'), ('Decorate', 'grey'), ('Visit a friend', 'grey')], avatar='summer')
    save(img, 6)

    # 7 · the radio
    img = background((128, 96, 186), (52, 40, 86))
    headline(img, 'Lo-fi radio for your voice chat', '50 original lo-fi tracks plus rain, fireplace and café sounds, with a control panel')
    radio = Image.open('/tmp/vid/radio_a.png')
    chat(img, (200, 210, 1400, 880), [('Café radio · Lo-fi music', False), ('Oat Milk Morning · an Airi original · volume medium', True)],
         radio, 700, [('Quieter', 'grey'), ('Louder', 'grey'), ('Pause', 'primary'), ('Next', 'grey'), ('Stop', 'danger')], avatar='halloween')
    save(img, 7)

    # 8 · brew together in the Activity
    img = background((70, 42, 30), (34, 22, 18))
    headline(img, 'Work behind the counter together', 'Claim orders from cafés everywhere and brew them live, with your friends watching')
    shot = Image.open('/tmp/lc/act.png').crop((0, 0, 900, 600))
    app_frame(img, (290, 210, 1310, 880), shot)
    save(img, 8)


def more():
    # 9 · pets
    img = background((150, 110, 70), (70, 48, 30))
    headline(img, 'A pet to keep you company', '34 cozy pets to adopt, dress up, play with and send on little trips')
    chat(img, (200, 210, 1400, 880), [('Biscuit is so happy to see you!', False), ('level 7 · learned a new trick: high five · loves warm milk', True)],
         Image.open(f'{A}/pet.png'), 860, [('Feed', 'primary'), ('Play', 'grey'), ('Send on a trip', 'grey')], avatar='autumn')
    save(img, 9)

    # 10 · friends
    img = background((236, 140, 150), (140, 70, 84))
    headline(img, 'Hugs, cheers and best friends', 'Picture cards with both of you in frames, counted between friends, with a button to answer')
    chat(img, (200, 210, 1400, 880), [('Mochi hugged Pip', False), ('hug #12 between you · so warm!', True)],
         Image.open(f'{A}/hug.png'), 860, [('Hug back', 'primary'), ('Send a gift', 'grey'), ('Postcard', 'grey')], avatar='valentine')
    save(img, 10)

    # 11 · Airi remembers you
    img = background((214, 128, 84), (110, 60, 44))
    headline(img, 'Airi remembers you', 'Your favourite drink, your birthday, her stories, and seasonal outfits you vote for')
    bond = Image.open('/tmp/vid/bond.png').convert('RGBA'); bond = bond.resize((640, round(640 * bond.height / bond.width)), Image.LANCZOS)
    shadowed(img, (110, 230, 790, 270 + bond.height + 70), 26, (43, 31, 27, 255)); img.alpha_composite(rounded(bond, 14), (130, 250))
    d = ImageDraw.Draw(img); d.text((134, 262 + bond.height + 14), 'Good morning, Mochi! Your Cinnamon Latte, as always?', font=font(23, True), fill=(250, 226, 190))
    # the outfit vote: 8 big icons in 2 rows
    shadowed(img, (840, 230, 1500, 820), 26, (43, 31, 27, 255))
    d.text((870, 252), 'Vote for Airi\'s next outfit', font=font(28, True), fill=(250, 226, 190))
    looks = [('barista', 'Barista', 3), ('winter', 'Winter', 12), ('christmas', 'Christmas', 31), ('valentine', 'Valentine', 7), ('spring', 'Spring', 9), ('summer', 'Summer', 5), ('autumn', 'Autumn', 4), ('halloween', 'Halloween', 6)]
    for k, (o, name, votes) in enumerate(looks):
        ic = Image.open(f'{ICON}/{o}.png').convert('RGBA').resize((120, 120), Image.NEAREST)
        x = 880 + (k % 4) * 150; y = 320 + (k // 4) * 245
        img.alpha_composite(ic, (x, y))
        d.text((x + 60 - d.textlength(name, font=font(21, True)) / 2, y + 128), name, font=font(21, True), fill=(240, 226, 210))
        t = f'{votes} votes'; d.text((x + 60 - d.textlength(t, font=font(18)) / 2, y + 156), t, font=font(18), fill=(180, 160, 146))
    save(img, 11)

    # 12 · study
    img = background((92, 120, 150), (40, 52, 72))
    headline(img, 'Study & chill together', '25-minute focus tables with friends, rewards for finishing, and the café radio in voice chat')
    chat(img, (200, 210, 1400, 880), [('Focus table · 25:00', False), ('Mochi, Pip and 3 more are studying · phones down, Airi keeps the coffee warm', True)],
         Image.open(f'{A}/../../../home/claude/airi/bot/assets/study_focus.png' if False else '/home/claude/airi/bot/assets/study_focus.png').crop((0, 0, 2000, 800)), 860, [('Join the table', 'primary'), ('Radio', 'grey'), ('Stop', 'grey')], avatar='winter')
    save(img, 12)

    # 13 · Airi Wrapped
    img = background((226, 120, 90), (120, 56, 40))
    headline(img, 'Your year, wrapped', 'Airi Wrapped: your drinks, best day, rarest find and café friends, ready to share')
    wr = Image.open(f'{A}/wrapped.png').convert('RGBA'); wr = wr.resize((440, round(440 * wr.height / wr.width)), Image.NEAREST)
    shadowed(img, (580, 200, 1020, 200 + wr.height), 22, (43, 31, 27, 255)); img.alpha_composite(rounded(wr, 14), (580, 200))
    save(img, 13)

    # 14 · seasons and events
    img = background((60, 80, 110), (28, 34, 52))
    headline(img, 'Seasons & events all year', 'Holiday events, seasonal menus and collectibles, a free season pass and world goals')
    names = ['christmas', 'spring', 'summer', 'halloween']
    for k, n in enumerate(names):
        b = Image.open(f'/home/claude/airi/media/banners/airi_banner_{n}.png').convert('RGBA').resize((680, 240), Image.NEAREST)
        x, y = 100 + (k % 2) * 720, 230 + (k // 2) * 300
        shadowed(img, (x, y, x + 680, y + 240), 18, (43, 31, 27, 255)); img.alpha_composite(rounded(b, 18), (x, y))
        d = ImageDraw.Draw(img); d.text((x + 6, y + 248), ['Christmas', 'Spring', 'Summer', 'Halloween'][k], font=font(24, True), fill=(240, 226, 210))
    save(img, 14)


if __name__ == '__main__':
    import sys
    (more if 'more' in sys.argv else main)(); print('ok')
