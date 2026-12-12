"""Label the corrected aerial render for review; labels are not part of the GLB."""
from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
import json
root=Path(__file__).resolve().parent
image=Image.open(root/'preview_aerial.jpg').convert('RGB');w,h=image.size;draw=ImageDraw.Draw(image)
try:font=ImageFont.truetype('DejaVuSans.ttf',18)
except OSError:font=ImageFont.load_default()
settings={
    'Canteen - moved':((.075,.26),(154,91,39)),
    'Small hall - swapped':((.21,.19),(154,91,39)),
    'New IT Centre':((.48,.14),(40,102,81)),
    'IT Hall':((.065,.47),(40,102,81)),
    'B1 main block':((.81,.31),(44,81,126)),
}
for entry in json.loads((root/'layout_label_positions.json').read_text()):
    title=entry['title'];pos,color=settings[title];x=int(pos[0]*w);y=int(pos[1]*h);tx=int(entry['x']*w);ty=int(entry['y']*h)
    bb=draw.textbbox((0,0),title,font=font);bw=bb[2]+22;bh=32
    anchor=(max(x,min(tx,x+bw)),max(y,min(ty,y+bh)))
    draw.line([anchor,(tx,ty)],fill=(243,245,237),width=5);draw.line([anchor,(tx,ty)],fill=color,width=2)
    draw.ellipse((tx-4,ty-4,tx+4,ty+4),fill=color,outline=(247,247,237),width=1)
    draw.rounded_rectangle((x,y,x+bw,y+bh),radius=4,fill=(246,246,238),outline=color,width=2)
    draw.text((x+11,y+5),title,font=font,fill=color)
image.save(root/'preview_layout_corrections.jpg',quality=94)
print(root/'preview_layout_corrections.jpg')
