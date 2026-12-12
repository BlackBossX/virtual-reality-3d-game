"""Arrange the final Blender render previews for a quick visual review."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
root=Path(__file__).resolve().parent
try:font=ImageFont.truetype('DejaVuSans.ttf',23)
except OSError:font=ImageFont.load_default()
sheet=Image.new('RGB',(1800,960),(237,237,230));draw=ImageDraw.Draw(sheet)
entries=[('AUDITORIUM','preview_auditorium.jpg'),('B1 BUILDING','preview_b1.jpg'),('DHARMALOKA HALL','preview_hall.jpg'),('NEW BUILDING','preview_new_building.jpg'),('A7 BUILDING','preview_a7.jpg'),('CAMPUS OVERVIEW','preview_aerial.jpg')]
for i,(title,file) in enumerate(entries):
    x=(i%3)*600;y=(i//3)*480
    draw.text((x+15,y+8),title,font=font,fill=(41,48,43))
    im=Image.open(root/file).convert('RGB').resize((600,440),Image.Resampling.LANCZOS);sheet.paste(im,(x,y+40))
sheet.save(root/'preview_reference_facades.jpg',quality=93)
print(root/'preview_reference_facades.jpg')
