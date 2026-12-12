"""Arrange the four final reference-building renders into a labeled review image."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
root=Path(__file__).resolve().parent
try:font=ImageFont.truetype('DejaVuSans.ttf',26)
except OSError:font=ImageFont.load_default()
sheet=Image.new('RGB',(1600,1252),(237,237,230));d=ImageDraw.Draw(sheet)
for i,(title,file) in enumerate([('PAVILION','preview_pavilion.jpg'),('BASE CANTEEN','preview_base_canteen.jpg'),('A4 BUILDING','preview_a4.jpg'),('A8 BUILDING','preview_a8.jpg')]):
    x=(i%2)*800;y=(i//2)*626;d.text((x+15,y+8),title,font=font,fill=(41,48,43))
    sheet.paste(Image.open(root/file).convert('RGB').resize((800,586),Image.Resampling.LANCZOS),(x,y+40))
sheet.save(root/'preview_pavilion_canteen_a4_a8.jpg',quality=93)
print(root/'preview_pavilion_canteen_a4_a8.jpg')
