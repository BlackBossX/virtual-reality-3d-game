"""Original rectified facade artwork interpreted from the six supplied campus photos.

One 2048x1024 opaque atlas: eight 512px bays, no screenshot UI/trees/perspective.
"""
from PIL import Image,ImageDraw,ImageFilter
from pathlib import Path
import random
random.seed(270)
ROOT=Path(__file__).resolve().parent/'textures'
PALE=(223,220,203); WHITE=(226,227,217); CREAM=(226,214,168); BLUE=(42,82,136); DARK=(46,51,48); OCHRE=(181,142,67)
def base(color):
    im=Image.new('RGB',(512,512)); im.putdata([tuple(max(0,min(255,int(v+random.gauss(0,1.6)))) for v in color) for i in range(512*512)]);return im
def window(d,rect,frame=(114,115,96),wood=False):
    x0,y0,x1,y1=rect
    d.rectangle((x0-5,y0-5,x1+5,y1+6),fill=(155,153,133));d.rectangle(rect,fill=frame)
    d.rectangle((x0+5,y0+5,x1-5,y1-5),fill=(47,60,57) if not wood else (61,55,39))
    for xx in range(x0+7,x1-5,28):
        d.rectangle((xx,y0+6,min(xx+24,x1-6),y1-6),fill=random.choice([(64,77,66),(75,86,73),(49,65,61)]) if not wood else random.choice([(108,78,43),(125,90,46),(84,70,44)]))
        d.line((xx,y0+5,xx,y1-5),fill=frame,width=4)
    for yy in range(y0+37,y1-5,42):d.line((x0+5,yy,x1-5,yy),fill=frame,width=4)
    d.line((x0-7,y1+7,x1+7,y1+7),fill=(239,233,209),width=5)
def pipe(d,x,color):
    d.rectangle((x+3,5,x+10,510),fill=(137,128,107));d.rectangle((x,0,x+6,511),fill=color)
atlas=Image.new('RGB',(2048,1024))
tiles=[]
# 0: tall auditorium plaster panel; few service vents, not repeated office glazing.
im=base((214,211,181));d=ImageDraw.Draw(im)
d.rectangle((0,0,511,31),fill=(189,185,156));d.rectangle((0,33,511,52),fill=(228,224,195))
d.rectangle((0,344,511,511),fill=(222,226,216));d.rectangle((0,335,511,351),fill=(153,159,148))
# Service openings are two shallow 3D boxes above the actual entrance, avoiding
# a false repeated window band on the otherwise plain auditorium walls.
tiles.append(im)
# 1: auditorium entrance, grey canopy, cream/ochre posts and dark double doors.
im=base((224,226,215));d=ImageDraw.Draw(im)
d.rectangle((0,0,511,93),fill=(163,175,167));d.rectangle((0,83,511,104),fill=(122,139,131))
for x in [17,471]:d.rectangle((x,99,x+22,511),fill=(216,184,105))
d.rectangle((158,224,354,511),fill=(55,57,46));d.line((257,225,257,511),fill=(117,110,79),width=5)
d.rectangle((54,272,90,363),fill=(68,79,66));d.rectangle((0,494,511,511),fill=(122,126,111));tiles.append(im)
# 2: B1 ground floor behind a columned corridor.
im=base(CREAM);d=ImageDraw.Draw(im)
d.rectangle((0,0,511,59),fill=(145,139,109));d.rectangle((0,60,511,75),fill=(215,205,167))
window(d,(54,127,201,254),frame=(76,96,72));d.rectangle((291,168,430,491),fill=(113,76,45));d.rectangle((302,179,419,315),fill=(73,68,44))
d.rectangle((0,477,511,511),fill=(183,178,153));d.rectangle((0,488,511,511),fill=(208,204,183))
for x in [0,484]:d.rectangle((x,0,x+28,511),fill=WHITE)
pipe(d,460,(140,49,40));tiles.append(im)
# 3: B1 upper gallery with pale-yellow posts, white parapet and maroon rainwater pipe.
im=base(CREAM);d=ImageDraw.Draw(im)
d.rectangle((18,51,493,335),fill=(127,122,96));d.rectangle((28,80,483,330),fill=(191,178,133))
window(d,(146,137,371,285),frame=(65,78,61));d.rectangle((0,323,511,493),fill=WHITE)
d.rectangle((0,317,511,328),fill=(146,144,121));d.rectangle((0,494,511,511),fill=(171,169,145))
for x in [0,483]:d.rectangle((x,0,x+29,324),fill=(225,213,165))
d.rectangle((0,0,511,38),fill=(192,188,166));pipe(d,458,(137,43,40));tiles.append(im)
# 4: Dharmaloka lower front: timber glazed doors, white columns and deep canopy shade.
im=base(WHITE);d=ImageDraw.Draw(im)
d.rectangle((0,0,511,115),fill=(227,229,219));d.rectangle((0,116,511,143),fill=(102,108,91))
window(d,(45,155,467,477),frame=(145,103,54),wood=True)
for x in [0,485]:d.rectangle((x,113,x+27,511),fill=(231,229,212))
d.rectangle((0,489,511,511),fill=(167,166,142));tiles.append(im)
# 5: Dharmaloka upper fascia: ochre band, narrow shaded ventilation and white parapet.
im=base((229,226,206));d=ImageDraw.Draw(im)
d.rectangle((0,0,511,143),fill=OCHRE);d.rectangle((0,145,511,166),fill=(132,112,67))
d.rectangle((0,167,511,260),fill=(111,104,78))
for x in [0,247,491]:d.rectangle((x,163,x+19,274),fill=(219,211,178))
for y in range(177,256,13):d.line((0,y,511,y),fill=(141,130,95),width=3)
d.rectangle((0,270,511,493),fill=(226,228,217));d.rectangle((0,494,511,511),fill=(158,161,140));tiles.append(im)
# 6: new building: white floor decks, bold blue structure, dark open gallery and rear doors.
im=base(WHITE);d=ImageDraw.Draw(im)
d.rectangle((0,0,511,49),fill=(223,227,222));d.rectangle((0,50,511,100),fill=(54,64,71))
d.rectangle((28,101,484,395),fill=(188,195,191));window(d,(92,162,201,327),frame=(67,83,88));window(d,(311,162,420,327),frame=(67,83,88))
d.rectangle((0,399,511,473),fill=(225,229,222));d.rectangle((0,474,511,490),fill=(129,141,139));d.rectangle((0,491,511,511),fill=(236,236,225))
for x in [0,479]:d.rectangle((x,0,x+33,511),fill=(32,82,140))
for y in [345,371,395]:d.line((31,y,480,y),fill=(106,118,116),width=3)
for x in range(40,482,78):d.line((x,343,x,398),fill=(101,113,111),width=3)
tiles.append(im)
# 7: A7: deeper blue beams/columns, off-white gallery wall and white horizontal louvers.
im=base((222,223,207));d=ImageDraw.Draw(im)
d.rectangle((0,0,511,69),fill=BLUE);d.rectangle((28,70,484,124),fill=(80,84,77));d.rectangle((30,125,482,371),fill=(203,203,182))
window(d,(135,173,376,325),frame=(166,168,151))
d.rectangle((25,373,486,456),fill=(78,86,81))
for y in [376,400,424,448]:d.rectangle((29,y,483,y+10),fill=(225,225,210))
d.rectangle((0,469,511,493),fill=BLUE);d.rectangle((0,494,511,511),fill=(231,231,214))
for x in [0,478]:d.rectangle((x,0,x+34,511),fill=BLUE)
tiles.append(im)
for i,im in enumerate(tiles):atlas.paste(im,((i%4)*512,(i//4)*512))
atlas.save(ROOT/'reference_building_facades.jpg',quality=94)
print('Created one 2048x1024 reference-matched facade atlas')
