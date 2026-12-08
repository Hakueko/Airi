from PIL import Image, ImageDraw, ImageFilter
import random, math
from card import pixelate, noise

S=1200  # draw big, then shrink: smooth shading turns into chunky pixels

def shade(c, k):  # k<1 darker, k>1 lighter
    return tuple(max(0,min(255,int(v*k))) for v in c[:3])+((c[3],) if len(c)>3 else ())

def finish(im, size=300, px=6, colors=48):
    im=im.filter(ImageFilter.GaussianBlur(1.2))
    bbox=im.getbbox(); im=im.crop(bbox)
    r=size/max(im.size); im=im.resize((int(im.width*r),int(im.height*r)),Image.LANCZOS)
    return pixelate(im,px=px,colors=colors)

def vgrad(d, box, top, bottom, mask=None):
    x0,y0,x1,y1=box
    for y in range(int(y0),int(y1)):
        t=(y-y0)/max(1,(y1-y0)); c=tuple(int(top[i]+(bottom[i]-top[i])*t) for i in range(3))
        d.line([(x0,y),(x1,y)],fill=c+(255,))

# ---------- drinks ----------
def glass_mug(layers, foam, toppings=None, side=None, tint=(235,240,240)):
    """Clear glass mug: layers from bottom to top as (color, share)."""
    im=Image.new('RGBA',(S,S),(0,0,0,0)); d=ImageDraw.Draw(im)
    x0,x1,y0,y1=330,830,330,1010
    # handle (glass)
    d.rounded_rectangle([x1-30,470,x1+170,860],radius=110,outline=tint+(255,),width=46)
    d.rounded_rectangle([x1-10,500,x1+140,830],radius=95,outline=shade(tint,1.08)+(255,),width=14)
    # liquid
    liq=Image.new('RGBA',(S,S),(0,0,0,0)); ld=ImageDraw.Draw(liq)
    y=y1-40; total=sum(s for _,s in layers); avail=(y1-40)-(y0+120)
    for c,s in layers:
        h=avail*s/total
        vgrad(ld,(x0+30,y-h,x1-30,y),shade(c,1.08),shade(c,0.9)); y-=h
    # foam dome
    ld.rounded_rectangle([x0+28,y0+40,x1-28,y+30],radius=60,fill=foam+(255,))
    ld.ellipse([x0+10,y0-40,x1-10,y0+150],fill=foam+(255,))
    ld.ellipse([x0+70,y0-20,x1-150,y0+80],fill=shade(foam,1.06)+(255,))
    mask=Image.new('L',(S,S),0); md=ImageDraw.Draw(mask)
    md.rounded_rectangle([x0+28,y0-60,x1-28,y1-28],radius=50,fill=255)
    md.ellipse([x0+10,y0-40,x1-10,y0+150],fill=255)
    im.paste(liq,(0,0),mask)
    # glass walls + shine
    d.rounded_rectangle([x0,y0,x1,y1],radius=60,outline=tint+(230,),width=26)
    d.rounded_rectangle([x0+44,y0+120,x0+86,y1-120],radius=20,fill=(255,255,255,110))
    d.rounded_rectangle([x1-110,y0+160,x1-84,y1-200],radius=12,fill=(255,255,255,70))
    d.ellipse([x0-20,y1-50,x1+20,y1+30],fill=shade(tint,0.92)+(255,))
    if toppings: toppings(d,(x0,x1,y0,y1))
    if side: side(d,(x0,x1,y0,y1))
    return im

def ceramic_mug(body, drink, art=None, side=None):
    im=Image.new('RGBA',(S,S),(0,0,0,0)); d=ImageDraw.Draw(im)
    x0,x1,y0,y1=300,860,420,980
    d.ellipse([180,y1-60,980,y1+90],fill=(236,232,224,255)); d.ellipse([240,y1-40,920,y1+60],fill=(220,214,204,255))
    d.rounded_rectangle([x1-40,520,x1+190,860],radius=110,outline=body+(255,),width=56)
    vgrad(d,(x0,y0,x1,y1),shade(body,1.1),shade(body,0.82))
    m=Image.new('L',(S,S),0); ImageDraw.Draw(m).rounded_rectangle([x0,y0-60,x1,y1],radius=70,fill=255)
    body_im=im.copy(); im=Image.new('RGBA',(S,S),(0,0,0,0)); im.paste(body_im,(0,0),m); d=ImageDraw.Draw(im)
    d.rounded_rectangle([x1-40,520,x1+190,860],radius=110,outline=body+(255,),width=56)
    d.ellipse([x0,y0-70,x1,y0+70],fill=shade(body,0.95)+(255,))
    d.ellipse([x0+26,y0-50,x1-26,y0+52],fill=drink+(255,))
    d.rounded_rectangle([x0+50,y0+90,x0+100,y1-90],radius=24,fill=(255,255,255,70))
    if art: art(d,(x0,x1,y0,y1))
    if side: side(d,(x0,x1,y0,y1))
    return im

def iced_cup(layers, top, ice=True, cream=False, straw=(60,50,60), lid=False, toppings=None, side=None):
    im=Image.new('RGBA',(S,S),(0,0,0,0)); d=ImageDraw.Draw(im)
    tx0,tx1,bx0,bx1,y0,y1=330,870,390,810,300,1080
    liq=Image.new('RGBA',(S,S),(0,0,0,0)); ld=ImageDraw.Draw(liq)
    y=y1-20; total=sum(s for _,s in layers); avail=(y1-20)-(y0+60)
    for c,s in layers:
        h=avail*s/total; vgrad(ld,(tx0,y-h,tx1,y),shade(c,1.06),shade(c,0.9)); y-=h
    ld.rectangle([tx0,y0+40,tx1,y0+90],fill=top+(255,))
    m=Image.new('L',(S,S),0); ImageDraw.Draw(m).polygon([(tx0+20,y0+40),(tx1-20,y0+40),(bx1-10,y1-10),(bx0+10,y1-10)],fill=255)
    im.paste(liq,(0,0),m)
    if ice:
        rnd=random.Random(3)
        for _ in range(7):
            x=rnd.randint(tx0+70,tx1-170); yy=rnd.randint(y0+90,y0+460)
            d.rounded_rectangle([x,yy,x+120,yy+110],radius=18,fill=(150,120,100,255)); d.rounded_rectangle([x+8,yy+8,x+112,yy+102],radius=16,fill=(196,176,160,255))
            d.line([(x+18,yy+20),(x+70,yy+20)],fill=(250,246,240,255),width=12)
    d.polygon([(tx0,y0),(tx1,y0),(bx1,y1),(bx0,y1)],outline=(235,242,245,235),width=22)
    d.line([(tx0+60,y0+80),(bx0+60,y1-60)],fill=(255,255,255,120),width=30)
    if cream:
        for k,(w) in enumerate((300,250,190,120)):
            d.ellipse([600-w,y0-40-k*95,600+w,y0+90-k*95],fill=shade((250,246,236),1-0.02*k)+(255,))
    if lid:
        d.ellipse([tx0-30,y0-120,tx1+30,y0+60],fill=(240,244,246,200)); d.rectangle([tx0-30,y0-30,tx1+30,y0+30],fill=(232,238,242,230))
    if straw: d.line([(680,y0-260),(720,y0+500)],fill=straw+(255,),width=34); d.line([(670,y0-260),(710,y0+500)],fill=shade(straw,1.5)+(255,),width=10)
    if toppings: toppings(d,(tx0,tx1,y0,y1))
    if side: side(d,(tx0,tx1,y0,y1))
    return im

# ---------- garnishes ----------
def cinnamon_stick(d, x, y, ang=-55, L=520):
    a=math.radians(ang); dx,dy=math.cos(a)*L,math.sin(a)*L
    d.line([(x,y),(x+dx,y+dy)],fill=(150,82,40,255),width=60); d.line([(x+8,y-8),(x+dx+8,y+dy-8)],fill=(196,120,66,255),width=22)
def star_anise(d, x, y, r=150):
    for k in range(8):
        a=k*math.pi/4; px,py=x+math.cos(a)*r,y+math.sin(a)*r
        d.polygon([(x,y),(px+math.cos(a+1.3)*34,py+math.sin(a+1.3)*34),(px,py),(px+math.cos(a-1.3)*34,py+math.sin(a-1.3)*34)],fill=(130,66,36,255))
        d.ellipse([x+math.cos(a)*r*0.6-16,y+math.sin(a)*r*0.6-16,x+math.cos(a)*r*0.6+16,y+math.sin(a)*r*0.6+16],fill=(170,110,60,255))
def sprinkle(d, box, colors, n=70, r=(8,16), seed=2):
    noise(d, box, [c+(255,) for c in colors], n, r, seed)
def raspberry(d,x,y,r=60):
    for i in range(7):
        a=i*math.pi*2/7; d.ellipse([x+math.cos(a)*r*0.5-r*0.45,y+math.sin(a)*r*0.5-r*0.45,x+math.cos(a)*r*0.5+r*0.45,y+math.sin(a)*r*0.5+r*0.45],fill=(196,34,72,255))
    d.ellipse([x-r*0.4,y-r*0.4,x+r*0.4,y+r*0.4],fill=(220,60,96,255)); d.ellipse([x-r*0.2,y-r*0.5,x,y-r*0.3],fill=(255,170,190,255))
def hazelnut(d,x,y,r=60):
    d.ellipse([x-r,y-r*0.85,x+r,y+r*0.95],fill=(150,90,44,255)); d.ellipse([x-r*0.6,y-r*0.7,x+r*0.2,y-r*0.1],fill=(196,130,70,255))
    d.pieslice([x-r*0.7,y-r*1.1,x+r*0.7,y-r*0.2],180,360,fill=(110,66,34,255))
def marshmallow(d,x,y,s=70):
    d.rounded_rectangle([x,y,x+s,y+s*0.8],radius=16,fill=(252,248,244,255)); d.rectangle([x+8,y+8,x+s*0.5,y+16],fill=(255,255,255,255))
def leaf(d,x,y,c=(110,150,80),r=70,ang=0):
    a=math.radians(ang)
    pts=[(x+math.cos(a)*r*1.4,y+math.sin(a)*r*1.4),(x+math.cos(a+1.6)*r*0.5,y+math.sin(a+1.6)*r*0.5),(x-math.cos(a)*r*0.3,y-math.sin(a)*r*0.3),(x+math.cos(a-1.6)*r*0.5,y+math.sin(a-1.6)*r*0.5)]
    d.polygon(pts,fill=c+(255,))
def coconut(d,x,y,r=120):
    d.pieslice([x-r,y-r,x+r,y+r],180,360,fill=(110,70,44,255)); d.pieslice([x-r+24,y-r+24,x+r-24,y+r-24],180,360,fill=(250,248,242,255))
    noise(d,(x-r,y-r,x+r,y-20),[(90,56,34,255)],30,(4,9),5)
def caramel_drizzle(d,box):
    x0,x1,y0,y1=box
    for k in range(5):
        xs=x0+80+k*80; d.line([(xs,y0-10),(xs+40,y0+40),(xs+10,y0+90)],fill=(196,118,40,255),width=18,joint='curve')
def heart_art(d,box,c=(250,244,232)):
    x0,x1,y0,y1=box; cx=(x0+x1)//2; cy=y0
    d.ellipse([cx-90,cy-40,cx,cy+30],fill=c+(255,)); d.ellipse([cx,cy-40,cx+90,cy+30],fill=c+(255,)); d.polygon([(cx-86,cy+4),(cx+86,cy+4),(cx,cy+60)],fill=c+(255,))

# ---------- sweets ----------
def plate(d, cx=600, y=1000, w=470):
    d.ellipse([cx-w,y-70,cx+w,y+70],fill=(238,234,228,255)); d.ellipse([cx-w+60,y-50,cx+w-60,y+40],fill=(222,216,206,255))

def muffin():
    im=Image.new('RGBA',(S,S),(0,0,0,0)); d=ImageDraw.Draw(im); plate(d)
    d.polygon([(380,620),(820,620),(770,990),(430,990)],fill=(228,204,156,255))
    for x in range(400,820,46): d.line([(x,630),(x+(600-x)*0.12,985)],fill=(196,166,116,255),width=12)
    d.ellipse([300,300,900,720],fill=(186,122,64,255)); d.ellipse([340,320,820,620],fill=(210,150,86,255)); d.ellipse([400,340,700,480],fill=(228,176,110,255))
    noise(d,(340,330,860,680),[(150,96,48,255)],60,(6,12),4)
    for (x,y) in [(440,430),(560,380),(680,470),(520,540),(760,560),(620,600),(390,560)]:
        d.ellipse([x-30,y-30,x+30,y+30],fill=(58,52,120,255)); d.ellipse([x-14,y-18,x+4,y-4],fill=(130,120,200,255))
    return im
def croissant():
    im=Image.new('RGBA',(S,S),(0,0,0,0)); d=ImageDraw.Draw(im); plate(d)
    segs=[(250,900,110),(380,850,150),(560,820,175),(740,850,150),(880,900,110)]
    for i,(x,y,r) in enumerate(segs):
        d.ellipse([x-r,y-r*0.8,x+r,y+r*0.8],fill=(176,104,44,255))
        d.ellipse([x-r*0.8,y-r*0.7,x+r*0.7,y+r*0.4],fill=(212,146,72,255)); d.ellipse([x-r*0.5,y-r*0.6,x+r*0.2,y-r*0.1],fill=(238,186,110,255))
    noise(d,(300,700,900,900),[(250,240,220,255),(236,220,190,255)],40,(8,16),7)  # almond flakes & sugar
    return im
def brownie():
    im=Image.new('RGBA',(S,S),(0,0,0,0)); d=ImageDraw.Draw(im); plate(d)
    for (x,y) in [(300,560),(600,620)]:
        d.polygon([(x,y),(x+300,y-40),(x+340,y+260),(x+30,y+300)],fill=(76,44,30,255))
        d.polygon([(x,y),(x+300,y-40),(x+320,y+30),(x+14,y+70)],fill=(104,64,42,255))
        noise(d,(x+20,y+80,x+320,y+280),[(54,30,20,255),(120,80,56,255)],30,(6,14),x)
    return im
def scones():
    im=Image.new('RGBA',(S,S),(0,0,0,0)); d=ImageDraw.Draw(im); plate(d)
    for (x,y) in [(420,700),(760,720)]:
        d.rounded_rectangle([x-170,y-150,x+170,y+200],radius=70,fill=(214,166,102,255))
        d.rounded_rectangle([x-150,y-150,x+150,y+20],radius=60,fill=(236,198,140,255))
        noise(d,(x-150,y-120,x+150,y+180),[(150,40,50,255),(196,140,80,255)],18,(10,16),x)
    d.ellipse([540,880,700,960],fill=(250,246,236,255))  # clotted cream
    return im
def cookies():
    im=Image.new('RGBA',(S,S),(0,0,0,0)); d=ImageDraw.Draw(im); plate(d)
    for (x,y,r) in [(420,800,200),(780,820,190),(600,600,210)]:
        d.ellipse([x-r,y-r*0.9,x+r,y+r*0.9],fill=(196,136,70,255)); d.ellipse([x-r*0.85,y-r*0.8,x+r*0.7,y+r*0.6],fill=(220,166,96,255))
        noise(d,(x-r+30,y-r+40,x+r-30,y+r-40),[(70,40,26,255)],14,(14,24),x)
    return im
def danish():
    im=Image.new('RGBA',(S,S),(0,0,0,0)); d=ImageDraw.Draw(im); plate(d)
    d.ellipse([250,520,950,960],fill=(190,116,52,255)); d.ellipse([290,540,910,900],fill=(222,154,80,255))
    for k in range(8):
        a=k*math.pi/4; d.line([(600,730),(600+math.cos(a)*330,730+math.sin(a)*190)],fill=(176,104,44,255),width=14)
    d.ellipse([440,630,760,830],fill=(250,232,150,255)); d.ellipse([480,650,640,740],fill=(255,246,200,255))
    return im
def cinnamon_roll():
    im=Image.new('RGBA',(S,S),(0,0,0,0)); d=ImageDraw.Draw(im); plate(d)
    d.ellipse([240,440,960,960],fill=(170,96,44,255)); d.ellipse([270,450,930,900],fill=(214,146,78,255))
    for r in range(320,30,-60): d.arc([600-r,680-r*0.7,600+r,680+r*0.7],20,330,fill=(140,74,34,255),width=22)
    for k in range(9): x=330+k*65; d.line([(x,520),(x+40,700),(x+10,820)],fill=(252,248,240,255),width=20,joint='curve')
    return im
def turnover():
    im=Image.new('RGBA',(S,S),(0,0,0,0)); d=ImageDraw.Draw(im); plate(d)
    d.polygon([(220,950),(980,950),(600,400)],fill=(192,120,52,255)); d.polygon([(290,920),(910,920),(600,470)],fill=(226,160,84,255))
    for k in range(3): d.line([(520+k*80,700),(560+k*80,790)],fill=(150,80,34,255),width=18)
    noise(d,(380,600,820,900),[(250,248,240,255)],40,(5,10),9)
    d.ellipse([520,870,640,930],fill=(200,70,50,255))  # apple filling peeking out
    return im
def loaf():
    im=Image.new('RGBA',(S,S),(0,0,0,0)); d=ImageDraw.Draw(im); plate(d)
    for (x,y) in [(290,560),(610,600)]:
        d.rectangle([x,y,x+300,y+360],fill=(244,214,120,255)); d.rectangle([x,y,x+300,y+60],fill=(252,250,240,255))
        d.rectangle([x,y+60,x+16,y+360],fill=(206,150,70,255)); d.rectangle([x+284,y+60,x+300,y+360],fill=(206,150,70,255))
        noise(d,(x+20,y+80,x+280,y+340),[(40,40,40,255)],50,(4,7),x)
    d.ellipse([880,900,1000,980],fill=(250,214,40,255)); d.ellipse([900,910,950,940],fill=(255,240,140,255))
    return im
