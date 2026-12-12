"""Original facade artwork for the pavilion, canteen, A4 and A8 references."""
from pathlib import Path
from PIL import Image,ImageDraw
import random
random.seed(722)
root=Path(__file__).resolve().parent/'textures'
def base(color):
    im=Image.new('RGB',(512,512));im.putdata([tuple(max(0,min(255,int(c+random.gauss(0,1.8)))) for c in color) for i in range(512*512)]);return im
def window(d,rect,frame,glass=(62,76,70),cols=2,rows=3):
    x,y,xx,yy=rect;d.rectangle((x-5,y-5,xx+5,yy+5),fill=(156,153,135));d.rectangle(rect,fill=glass)
    for i in range(cols+1):
        u=x+(xx-x)*i/cols;d.line((u,y,u,yy),fill=frame,width=5)
    for i in range(rows+1):
        v=y+(yy-y)*i/rows;d.line((x,v,xx,v),fill=frame,width=4)
atlas=Image.new('RGB',(2048,1024));tiles=[]
# 0: canteen ground floor: dusty rose plaster, white-framed glazed serving doors.
im=base((204,170,147));d=ImageDraw.Draw(im)
d.rectangle((0,0,511,67),fill=(122,90,72));d.rectangle((0,68,511,105),fill=(176,127,102))
window(d,(55,132,457,498),(223,218,196),glass=(86,85,66),cols=4,rows=3)
d.rectangle((0,498,511,511),fill=(159,145,122));tiles.append(im)
# 1: canteen upper rose wall and narrow vertical windows.
im=base((188,126,105));d=ImageDraw.Draw(im)
d.rectangle((0,0,511,43),fill=(161,99,81));d.rectangle((0,44,511,61),fill=(209,157,128))
for x in [79,223,367]:window(d,(x,114,x+65,357),(197,174,148),glass=(64,70,60),cols=1,rows=2)
d.rectangle((0,466,511,511),fill=(159,107,87));tiles.append(im)
# 2: A4 cream plaster, muted green window frames and pale cornices.
im=base((225,219,180));d=ImageDraw.Draw(im)
d.rectangle((0,0,511,23),fill=(163,172,146));d.rectangle((0,24,511,40),fill=(224,225,199))
window(d,(69,110,207,362),(104,127,104),cols=2,rows=3);window(d,(305,110,443,362),(104,127,104),cols=2,rows=3)
d.rectangle((0,475,511,492),fill=(164,176,148));d.rectangle((0,493,511,511),fill=(233,229,202));tiles.append(im)
# 3: A4 rounded stair/entrance bay, long green-framed glazing.
im=base((214,216,184));d=ImageDraw.Draw(im)
window(d,(35,24,477,480),(117,137,113),glass=(53,72,63),cols=4,rows=4)
for x in [0,493]:d.rectangle((x,0,x+19,511),fill=(212,218,189))
tiles.append(im)
# 4: A8 upper red fins and grey infill with narrow silver-framed windows.
im=base((174,88,91));d=ImageDraw.Draw(im)
d.rectangle((132,0,380,511),fill=(161,165,155));d.rectangle((132,0,140,511),fill=(136,139,129))
window(d,(153,61,359,420),(207,211,202),glass=(108,129,135),cols=3,rows=3)
for x in [164,199,234,269,304,339]:d.line((x,69,x+8,411),fill=(164,177,175),width=4)
d.rectangle((132,448,380,511),fill=(174,176,162));tiles.append(im)
# 5: A8 two glazed base storeys / projecting beige-framed glass tower.
im=base((203,187,152));d=ImageDraw.Draw(im)
window(d,(42,23,470,487),(194,184,154),glass=(54,78,84),cols=3,rows=2)
for x in [62,200,338]:d.polygon([(x,31),(x+34,31),(x+99,478),(x+65,478)],fill=(80,102,105))
d.rectangle((0,0,511,22),fill=(209,195,161));d.rectangle((0,489,511,511),fill=(192,179,145));tiles.append(im)
# 6: pavilion central entrance and upper viewing gallery.
im=base((218,216,193));d=ImageDraw.Draw(im)
d.rectangle((73,275,439,511),fill=(43,56,52));d.line((256,276,256,511),fill=(175,179,158),width=7)
window(d,(74,43,438,188),(194,198,176),glass=(58,76,66),cols=5,rows=1)
d.rectangle((0,211,511,252),fill=(233,230,201));d.rectangle((0,249,511,268),fill=(130,140,121))
for x in [0,484]:d.rectangle((x,0,x+28,511),fill=(220,220,198))
tiles.append(im)
# 7: muted rust corrugated metal roof (rectified, repeating seams).
im=base((133,77,57));d=ImageDraw.Draw(im)
for x in range(0,512,8):
    d.line((x,0,x,511),fill=(174,108,76),width=2);d.line((x+5,0,x+5,511),fill=(95,57,45),width=2)
for y in [126,254,382]:d.line((0,y,511,y),fill=(94,60,46),width=2)
tiles.append(im)
for i,im in enumerate(tiles):atlas.paste(im,((i%4)*512,(i//4)*512))
atlas.save(root/'additional_building_facades.jpg',quality=94)
print('Created pavilion/canteen/A4/A8 facade atlas (2048x1024)')
