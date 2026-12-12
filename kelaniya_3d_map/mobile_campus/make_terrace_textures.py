"""Original small stone and weathered-concrete textures for the field terraces."""
from PIL import Image, ImageDraw, ImageFilter
from pathlib import Path
import random
random.seed(103)
root=Path(__file__).resolve().parent/'textures'
im=Image.new('RGB',(1024,512),(64,66,59)); d=ImageDraw.Draw(im)
y=-10
while y<512:
    height=random.randrange(35,57); x=random.randrange(-90,-10)
    while x<1024:
        w=random.randrange(42,97)
        pts=[(x+5,y+random.randrange(4,12)),(x+w//2,y+3),(x+w-5,y+8),(x+w-3,y+height-10),(x+w//2,y+height-4),(x+4,y+height-9)]
        c=random.choice([(112,115,103),(131,133,119),(93,100,93),(147,145,127),(107,111,104),(125,123,110)])
        d.polygon(pts,fill=c); d.line(pts[:3],fill=tuple(min(255,v+25) for v in c),width=2)
        d.line(pts[3:]+[pts[0]],fill=tuple(max(0,v-21) for v in c),width=2)
        x+=w
    y+=height
pix=im.load()
for y in range(512):
    for x in range(1024):
        n=random.gauss(0,6); pix[x,y]=tuple(max(0,min(255,int(c+n))) for c in pix[x,y])
im.save(root/'terrace_fieldstone.jpg',quality=91)
im=Image.new('RGB',(512,512)); pix=im.load()
cloud=Image.new('L',(32,32)); cloud.putdata([random.randrange(70,190) for i in range(1024)]); cloud=cloud.resize((512,512),Image.Resampling.BICUBIC).filter(ImageFilter.GaussianBlur(9))
for y in range(512):
    for x in range(512):
        n=random.gauss(0,4)+(cloud.getpixel((x,y))-128)*.25
        pix[x,y]=tuple(max(0,min(255,int(v+n))) for v in (159,157,141))
im.save(root/'terrace_concrete.jpg',quality=90)
print('Terrace textures generated')
