"""Generate original, reusable raster materials; no external image dependencies."""
from PIL import Image, ImageDraw, ImageFilter
import random, os, math
random.seed(48)
ROOT=os.path.join(os.path.dirname(__file__),'textures')
os.makedirs(ROOT,exist_ok=True)
def noise(size,base,amount):
    im=Image.new('RGB',(size,size)); pixels=[]
    for y in range(size):
        for x in range(size):
            n=random.gauss(0,amount)
            pixels.append(tuple(max(0,min(255,int(c+n))) for c in base))
    im.putdata(pixels); return im
atlas=Image.new('RGB',(1024,1024))
for index in range(4):
    im=noise(512,(217,211,192),2.0); d=ImageDraw.Draw(im)
    # Cast shadows and restrained concrete bands, all baked into base color.
    d.rectangle((0,0,511,22),fill=(182,179,163)); d.rectangle((0,23,511,31),fill=(231,227,212))
    d.rectangle((0,485,511,511),fill=(182,180,164))
    if index in (0,1,3):
        door=index==3
        x0,x1=66,446; y0,y1=(82,510) if door else (113,378)
        d.rectangle((x0-12,y0-12,x1+12,y1+14),fill=(162,159,144))
        d.rectangle((x0-5,y0-5,x1+5,y1+5),fill=(236,230,210))
        d.rectangle((x0,y0,x1,y1),fill=(42,55,53))
        for y in range(y0+7,y1-6):
            t=(y-y0)/(y1-y0)
            col=tuple(int(a*(1-t)+b*t) for a,b in zip((91,123,131),(45,66,64)))
            d.line((x0+7,y,x1-7,y),fill=col)
        for k in range(3):
            xx=x0+12+k*122
            d.polygon([(xx,y0+8),(xx+45,y0+8),(xx+95,y1-8),(xx+65,y1-8)],fill=(102,129,130))
        for xx in (x0,x0+126,x0+253,x1): d.rectangle((xx-3,y0,xx+3,y1),fill=(48,60,57))
        if not door:
            d.rectangle((x0,y0+116,x1,y0+123),fill=(48,60,57))
            d.rectangle((x0-15,y1+7,x1+15,y1+18),fill=(237,233,216))
            d.rectangle((x0-12,y1+19,x1+12,y1+31),fill=(174,171,156))
            if index==1:
                for yy in range(y0+15,y0+95,12): d.line((x0+6,yy,x1-6,yy),fill=(136,146,134),width=3)
        else:
            d.rectangle((x0+180,y0,x0+187,y1),fill=(204,207,191))
            d.rectangle((x0+168,y0+220,x0+173,y0+264),fill=(215,214,195))
            d.rectangle((x0+195,y0+220,x0+200,y0+264),fill=(215,214,195))
    atlas.paste(im,((index%2)*512,(index//2)*512))
atlas.save(os.path.join(ROOT,'campus_facade_atlas.jpg'),quality=93)
for name,base,amount in [('grass',(90,111,65),10),('asphalt',(68,72,72),5),('concrete',(178,174,159),4),('roof_concrete',(158,163,155),4),('bark',(107,91,68),9)]:
    im=noise(512,base,amount); d=ImageDraw.Draw(im)
    if name=='grass':
        for i in range(26000):
            x=random.randrange(512); y=random.randrange(512); c=random.choice([(100,120,70),(74,98,53),(116,128,78)])
            d.line((x,y,x+random.choice([-1,1]),y+random.randrange(1,5)),fill=c)
    if name=='concrete':
        for x in range(0,512,128): d.line((x,0,x,512),fill=(143,143,132),width=2)
        for y in range(0,512,64): d.line((0,y,512,y),fill=(143,143,132),width=2)
    if name=='bark':
        for x in range(0,512,12): d.line((x,0,x+3,512),fill=(78,73,58),width=2)
    im.save(os.path.join(ROOT,name+'.jpg'),quality=88)
im=noise(512,(150,83,58),8); d=ImageDraw.Draw(im)
for y in range(0,512,64):
    d.rectangle((0,y,512,y+4),fill=(97,61,47))
    for x in range(-32,544,32):
        d.line((x,y+5,x,y+62),fill=(190,112,76),width=4)
        d.line((x+25,y+5,x+25,y+62),fill=(111,65,47),width=3)
im.save(os.path.join(ROOT,'clay_roof.jpg'),quality=91)
print('Generated seven small shared texture maps plus facade atlas.')
