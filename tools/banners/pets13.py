"""v1.3: eleven more café pets, the same chibi family as pets.py (shared body, head and face).
python3 pets13.py → sheet in /tmp/pets13 · import pets13 adds them to pets.PETS for gen_cards / gen_mini."""
import math
import pets
from pets import layer, blob, tri, ring, body, face, scarf, outline, shade, HEAD, BODY


def fox():
    fur, white, dark = (232, 120, 50), (252, 244, 232), (70, 44, 36)
    im, d = layer(); sp = {'fur': fur, 'feet': dark}
    for i, a in enumerate(range(110, -60, -14)):                          # big fluffy tail with a white tip
        x, y = 800 + math.cos(math.radians(a)) * 180, 880 + math.sin(math.radians(a)) * 180
        d.ellipse([x - 80, y - 80, x + 80, y + 80], fill=(white if i > 9 else fur) + (255,))
    body(d, sp, chest=white)
    tri(d, [(300, 430), (330, 110), (530, 290)], fur, dark, 0.55)
    tri(d, [(900, 430), (870, 110), (670, 290)], fur, dark, 0.55)
    blob(d, HEAD, fur)
    d.polygon([(330, 560), (600, 520), (870, 560), (760, 770), (440, 770)], fill=white + (255,))
    face(d, sp, nose=(44, 32, 34))
    scarf(d, (90, 130, 190))
    return outline(im)


def panda():
    white, black = (250, 248, 244), (52, 48, 56)
    im, d = layer(); sp = {'fur': white, 'feet': black}
    blob(d, BODY, black)
    d.ellipse([460, 660, 740, 1000], fill=white + (255,))
    for x in (480, 720): d.ellipse([x - 70, 990, x + 70, 1075], fill=black + (255,))
    for x in (350, 850): d.ellipse([x - 90, 230, x + 90, 400], fill=black + (255,))
    blob(d, HEAD, white)
    for x in (478, 722): d.ellipse([x - 80, 440, x + 80, 600], fill=black + (255,))   # eye patches (eyes drawn on top)
    face(d, sp, nose=(44, 32, 34))
    d.line([(560, 1000), (520, 800)], fill=(110, 170, 80, 255), width=26)                # bamboo
    for y in (850, 930): d.line([(530, y), (560, y)], fill=(80, 130, 60, 255), width=10)
    scarf(d, (200, 70, 90))
    return outline(im)


def penguin():
    black, white, beak = (52, 60, 78), (250, 248, 244), (246, 170, 60)
    im, d = layer(); sp = {'fur': black, 'feet': beak}
    blob(d, (330, 260, 870, 1060), black)
    d.ellipse([430, 480, 770, 1040], fill=white + (255,))
    for s in (-1, 1): d.ellipse([600 + s * 260 - 60, 640, 600 + s * 260 + 60, 900], fill=shade(black, 0.9) + (255,))
    for x in (500, 700): d.ellipse([x - 70, 1010, x + 70, 1075], fill=beak + (255,))
    d.ellipse([410, 330, 790, 640], fill=white + (255,))
    face(d, sp, eye_y=470, mouth=False)
    d.polygon([(560, 540), (640, 540), (600, 600)], fill=beak + (255,))
    scarf(d, (210, 60, 70), 700)
    return outline(im)


def koala():
    fur, light = (168, 168, 180), (232, 228, 236)
    im, d = layer(); sp = {'fur': fur, 'feet': light}
    body(d, sp, chest=light)
    for x in (320, 880):
        d.ellipse([x - 140, 220, x + 140, 480], fill=fur + (255,)); d.ellipse([x - 90, 260, x + 90, 440], fill=light + (255,))
    blob(d, HEAD, fur)
    face(d, sp, mouth=False)
    d.ellipse([540, 540, 660, 660], fill=(52, 48, 56, 255)); d.ellipse([556, 552, 590, 586], fill=(110, 106, 120, 255))   # big nose
    d.ellipse([650, 820, 790, 900], fill=(110, 170, 90, 255))                              # a eucalyptus leaf
    scarf(d, (230, 170, 70))
    return outline(im)


def frog():
    green, belly = (120, 186, 90), (226, 240, 190)
    im, d = layer(); sp = {'fur': green, 'feet': shade(green, 0.9)}
    body(d, sp, chest=belly)
    blob(d, (270, 330, 930, 790), green)
    for x in (430, 770):                                                                 # eyes on top of the head
        d.ellipse([x - 110, 230, x + 110, 440], fill=green + (255,))
        d.ellipse([x - 70, 270, x + 70, 410], fill=(255, 255, 255, 255)); d.ellipse([x - 40, 300, x + 40, 390], fill=(34, 24, 26, 255))
        d.ellipse([x - 26, 306, x - 4, 330], fill=(255, 255, 255, 255))
    for x in (390, 810): d.ellipse([x - 50, 560, x + 50, 600], fill=(246, 150, 150, 200))
    d.arc([480, 520, 720, 660], 20, 160, fill=(60, 36, 32, 255), width=12)
    d.ellipse([520, 210, 680, 290], fill=(230, 120, 150, 255))                            # a little flower hat
    d.ellipse([570, 230, 630, 270], fill=(250, 220, 90, 255))
    scarf(d, (90, 150, 200))
    return outline(im)


def owl():
    fur, light, beak = (150, 110, 80), (236, 214, 180), (240, 176, 60)
    im, d = layer(); sp = {'fur': fur, 'feet': beak}
    blob(d, (330, 280, 870, 1060), fur)
    d.ellipse([440, 620, 760, 1030], fill=light + (255,))
    for y in (720, 800, 880):
        for x in (520, 600, 680): d.arc([x - 30, y - 20, x + 30, y + 20], 20, 160, fill=shade(fur, 0.8) + (255,), width=8)
    for s in (-1, 1): d.ellipse([600 + s * 250 - 70, 620, 600 + s * 250 + 70, 920], fill=shade(fur, 0.88) + (255,))
    for x in (500, 700): d.ellipse([x - 60, 1015, x + 60, 1075], fill=beak + (255,))
    tri(d, [(340, 330), (360, 150), (500, 290)], fur); tri(d, [(860, 330), (840, 150), (700, 290)], fur)
    for x in (478, 722): d.ellipse([x - 100, 420, x + 100, 620], fill=light + (255,))
    face(d, {**sp, 'eyes': 'cat', 'iris': (240, 190, 60)}, mouth=False)
    d.polygon([(570, 560), (630, 560), (600, 630)], fill=beak + (255,))
    scarf(d, (120, 90, 170), 720)
    return outline(im)


def capybara():
    fur, dark = (176, 130, 90), (120, 84, 56)
    im, d = layer(); sp = {'fur': fur, 'feet': dark}
    body(d, sp)
    for x in (380, 820): d.ellipse([x - 50, 250, x + 50, 330], fill=dark + (255,))
    d.rounded_rectangle([300, 260, 900, 780], radius=230, fill=fur + (255,))
    d.rounded_rectangle([330, 280, 870, 640], radius=200, fill=shade(fur, 1.06) + (255,))
    d.rounded_rectangle([420, 560, 780, 780], radius=110, fill=shade(fur, 0.92) + (255,))   # long snout
    for x in (478, 722): d.line([(x - 40, 500), (x + 40, 500)], fill=(40, 28, 26, 255), width=16)   # sleepy eyes
    for x in (560, 640): d.ellipse([x - 14, 620, x + 14, 650], fill=(60, 40, 32, 255))
    d.ellipse([540, 120, 660, 230], fill=(250, 170, 60, 255)); d.ellipse([560, 130, 600, 170], fill=(255, 210, 120, 255))   # a yuzu on its head
    d.ellipse([588, 100, 620, 130], fill=(90, 150, 70, 255))
    scarf(d, (200, 90, 80))
    return outline(im)


def otter():
    fur, cream = (150, 104, 70), (236, 214, 184)
    im, d = layer(); sp = {'fur': fur, 'feet': shade(fur, 0.85)}
    ring(d, 470, 960, 140, 40, 90, 200, fur, 40)
    body(d, sp, chest=cream)
    for x in (360, 840): d.ellipse([x - 50, 330, x + 50, 420], fill=shade(fur, 0.85) + (255,))
    blob(d, HEAD, fur)
    d.ellipse([400, 520, 800, 770], fill=cream + (255,))
    face(d, sp, nose=(44, 32, 34))
    for s in (-1, 1):
        for k in (0, 30): d.line([(600 + s * 140, 640 + k), (600 + s * 240, 620 + k * 1.4)], fill=(250, 240, 230, 255), width=6)
    d.ellipse([540, 820, 660, 900], fill=(200, 220, 236, 255)); d.ellipse([560, 830, 620, 860], fill=(236, 244, 250, 255))   # holds a shell
    scarf(d, (80, 150, 170))
    return outline(im)


def axolotl():
    pink, gill = (246, 186, 200), (232, 110, 150)
    im, d = layer(); sp = {'fur': pink, 'feet': shade(pink, 0.9)}
    ring(d, 800, 940, 120, 40, 120, -10, pink, 40)
    body(d, sp, chest=shade(pink, 1.06))
    for s in (-1, 1):                                                                   # feathery gills
        for k, a in enumerate((-40, -10, 20)):
            r = math.radians(a); x0 = 600 + s * 300; y0 = 430
            x1 = x0 + s * math.cos(r) * 170; y1 = y0 + math.sin(r) * 170
            d.line([(x0, y0), (x1, y1)], fill=gill + (255,), width=40)
            d.ellipse([x1 - 30, y1 - 30, x1 + 30, y1 + 30], fill=gill + (255,))
    blob(d, (280, 270, 920, 760), pink)
    face(d, sp, eye_y=500, mouth=False)
    d.arc([500, 560, 700, 680], 20, 160, fill=(60, 36, 32, 255), width=12)
    scarf(d, (120, 190, 200))
    return outline(im)


def lamb():
    wool, face_c = (250, 246, 238), (226, 204, 186)
    im, d = layer(); sp = {'fur': wool, 'feet': (90, 74, 70)}
    for (x, y, r) in [(420, 700, 120), (600, 660, 140), (780, 700, 120), (470, 880, 130), (730, 880, 130), (600, 940, 140)]:
        d.ellipse([x - r, y - r, x + r, y + r], fill=wool + (255,))
    for x in (480, 720): d.ellipse([x - 64, 1000, x + 64, 1075], fill=(90, 74, 70, 255))
    for x in (330, 870): d.ellipse([x - 110, 400, x + 110, 480], fill=face_c + (255,))
    for (x, y, r) in [(430, 300, 120), (600, 250, 140), (770, 300, 120)]:
        d.ellipse([x - r, y - r, x + r, y + r], fill=wool + (255,))
    blob(d, (330, 330, 870, 780), face_c)
    face(d, sp, nose=(200, 120, 130))
    d.ellipse([530, 130, 670, 210], fill=wool + (255,))
    scarf(d, (230, 150, 170), 760)
    return outline(im)


def raccoon():
    fur, dark, light = (150, 150, 160), (60, 58, 66), (236, 234, 238)
    im, d = layer(); sp = {'fur': fur, 'feet': dark}
    for i, a in enumerate(range(100, -60, -14)):
        x, y = 820 + math.cos(math.radians(a)) * 170, 880 + math.sin(math.radians(a)) * 170
        d.ellipse([x - 66, y - 66, x + 66, y + 66], fill=(fur if (i // 2) % 2 == 0 else dark) + (255,))
    body(d, sp, chest=light)
    tri(d, [(320, 410), (340, 180), (510, 290)], fur, light); tri(d, [(880, 410), (860, 180), (690, 290)], fur, light)
    blob(d, HEAD, fur)
    d.ellipse([400, 560, 800, 770], fill=light + (255,))
    d.rounded_rectangle([360, 450, 840, 590], radius=70, fill=(96, 92, 104, 255))         # the mask
    face(d, sp, nose=(44, 32, 34))
    scarf(d, (230, 120, 70))
    return outline(im)


NEW = {'fox': fox, 'panda': panda, 'penguin': penguin, 'koala': koala, 'frog': frog, 'owl': owl,
       'capybara': capybara, 'otter': otter, 'axolotl': axolotl, 'lamb': lamb, 'raccoon': raccoon}
pets.PETS.update(NEW)

if __name__ == '__main__':
    import os, sys
    from PIL import Image
    out = sys.argv[1] if len(sys.argv) > 1 else '/tmp/pets13'
    os.makedirs(out, exist_ok=True)
    sheet = Image.new('RGBA', (4 * 300, 3 * 300), (90, 62, 46, 255))
    for i, (k, fn) in enumerate(NEW.items()):
        e = pets.emoji_png(fn()); e.save(f'{out}/{k}.png')
        sheet.alpha_composite(e.resize((256, 256), Image.NEAREST), ((i % 4) * 300 + 22, (i // 4) * 300 + 22))
    sheet.save(f'{out}/sheet.png')
