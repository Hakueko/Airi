from PIL import Image, ImageDraw, ImageFont, ImageFilter
import random, math
GF='/usr/share/fonts/truetype/google-fonts/'
TITLE=ImageFont.truetype(GF+'ArchivoBlack-Regular.ttf', 52)
HAND=ImageFont.truetype(GF+'ComicRelief-Regular.ttf', 26)
HANDB=ImageFont.truetype(GF+'ComicRelief-Bold.ttf', 24)

FRAME=(196,178,158); FRAME2=(168,146,124); PANEL=(124,96,76); PANEL2=(112,86,68)
TXT=(214,198,178); SHADOW=(58,42,32); DARK=(62,46,36)

W,H=1000,400

def pixelate(img, px=5, colors=40):
    """Turns a smooth drawing into chunky pixel art (keeps transparency)."""
    w,h=img.size
    small=img.resize((w//px,h//px),Image.LANCZOS)
    a=small.split()[-1].point(lambda v:255 if v>110 else 0)
    rgb=small.convert('RGB').quantize(colors=colors,method=Image.Quantize.MEDIANCUT).convert('RGB')
    rgb.putalpha(a)
    return rgb.resize((w//px*px,h//px*px),Image.NEAREST)

def outline(img, color=(70,50,38,255), size=3):
    """A soft dark outline around a sprite, like a sticker."""
    a=img.split()[-1]
    grown=a.filter(ImageFilter.MaxFilter(size*2+1))
    out=Image.new('RGBA',img.size,(0,0,0,0))
    shadow=Image.new('RGBA',img.size,color); out.paste(shadow,(0,0),grown)
    out.alpha_composite(img)
    return out

def noise(d, box, colors, n, r=(2,5), seed=1):
    rnd=random.Random(seed)
    x0,y0,x1,y1=box
    for _ in range(n):
        x=rnd.randint(x0,x1); y=rnd.randint(y0,y1); s=rnd.randint(*r)
        d.ellipse([x-s,y-s,x+s,y+s],fill=rnd.choice(colors))

def flower(size=90, seed=0):
    """Pale yellow blossom like in Haku's banners: soft petals, dark heart."""
    rnd=random.Random(seed)
    B=size*6; im=Image.new('RGBA',(B,B),(0,0,0,0)); d=ImageDraw.Draw(im); c=B/2; R=B*0.27
    for k in range(5):
        ang=k*2*math.pi/5+rnd.random()*0.25
        x=c+math.cos(ang)*R*0.75; y=c+math.sin(ang)*R*0.75
        d.ellipse([x-R*0.75,y-R*0.75,x+R*0.75,y+R*0.75],fill=(214,206,120,255))
        d.ellipse([x-R*0.66,y-R*0.66,x+R*0.62,y+R*0.62],fill=(236,232,160,255))
        d.ellipse([x-R*0.45,y-R*0.48,x+R*0.3,y+R*0.3],fill=(248,246,204,255))
    d.ellipse([c-R*0.42,c-R*0.42,c+R*0.42,c+R*0.42],fill=(150,130,50,255))
    d.ellipse([c-R*0.28,c-R*0.28,c+R*0.28,c+R*0.28],fill=(52,32,22,255))
    for _ in range(10):
        a=rnd.random()*6.28; r=R*0.35; d.ellipse([c+math.cos(a)*r-8,c+math.sin(a)*r-8,c+math.cos(a)*r+8,c+math.sin(a)*r+8],fill=(90,70,30,255))
    im=im.rotate(rnd.randint(0,72),resample=Image.BICUBIC)
    return pixelate(im.resize((size,size),Image.LANCZOS),px=4,colors=12)

def beans(size=80, seed=0):
    rnd=random.Random(seed)
    im=Image.new('RGBA',(size*4,size*4),(0,0,0,0)); d=ImageDraw.Draw(im)
    for i in range(3):
        x=rnd.randint(30,size*4-90); y=rnd.randint(30,size*4-90)
        d.ellipse([x,y,x+70,y+48],fill=(92,58,36)); d.ellipse([x+6,y+4,x+40,y+22],fill=(128,84,52))
        d.arc([x+10,y+6,x+60,y+42],200,340,fill=(50,30,20),width=6)
    return pixelate(im.resize((size,size),Image.LANCZOS),px=3,colors=8)

def text_shadow(d, xy, text, font, fill=TXT, shadow=SHADOW, off=4, anchor='mm'):
    d.text((xy[0]+off,xy[1]+off),text,font=font,fill=shadow,anchor=anchor)
    d.text(xy,text,font=font,fill=fill,anchor=anchor)

def fit_title(d, text, maxw):
    size=56
    while size>28:
        f=ImageFont.truetype(GF+'ArchivoBlack-Regular.ttf', size)
        if d.textlength(text,font=f)<=maxw: return f
        size-=2
    return f

def card(sprite, title, lines, seed=0, out='out.png'):
    rnd=random.Random(seed)
    im=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(im)
    d.rounded_rectangle([0,0,W-1,H-1],radius=46,fill=FRAME)
    d.rounded_rectangle([14,14,W-15,H-15],radius=38,fill=FRAME2)
    d.rounded_rectangle([26,26,W-27,H-27],radius=32,fill=PANEL)
    # soft warm glow behind the item
    glow=Image.new('RGBA',(W,H),(0,0,0,0)); gd=ImageDraw.Draw(glow)
    for r in range(170,0,-10):
        a=int(70*(1-r/170)); gd.ellipse([250-r,205-r,250+r,205+r],fill=(232,200,150,a))
    im.alpha_composite(glow.filter(ImageFilter.GaussianBlur(18)))
    # decorations
    for (x,y,s) in [(4,2,92),(W-100,6,88),(W-110,H-104,96),(452,H-96,70)]:
        im.alpha_composite(flower(s,seed=rnd.randint(0,99)),(x,y))
    im.alpha_composite(beans(84,seed=seed),(34,H-112))
    # the item
    sp=outline(sprite)
    sx=250-sp.width//2; sy=H//2-sp.height//2+6
    im.alpha_composite(sp,(sx,sy))
    # text on the right
    d=ImageDraw.Draw(im)
    cx=700
    f=fit_title(d,title.upper(),480)
    text_shadow(d,(cx,128),title.upper(),f)
    y=196
    for i,l in enumerate(lines):
        font=HAND
        d.text((cx,y),l,font=font,fill=(204,184,162) if i<len(lines)-1 else DARK,anchor='mm')
        y+=36
    im.save(out)
    return im
