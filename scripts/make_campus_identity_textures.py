"""Prepare compact logo and high-contrast signs with correctly shaped local scripts."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont,ImageChops
ROOT=Path(__file__).resolve().parents[1];out=ROOT/'Assets/textures'
source=out/'university-logo-source.png'
if not source.exists():
 import shutil
 shutil.copyfile('/tmp/codex-clipboard-2aa15b1b-03ef-429d-b758-6ac1ef5a3b59.png',source)
im=Image.open(source).convert('RGB');mask=ImageChops.difference(im,Image.new('RGB',im.size,'white')).convert('L');im=im.crop(mask.point(lambda x:255 if x>40 else 0).getbbox());im.resize((512,512),Image.Resampling.LANCZOS).save(out/'university-logo-512.jpg',quality=94,subsampling=0)
fonts={'en':'/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf','si':'/usr/share/fonts/truetype/noto/NotoSansSinhala-Bold.ttf','ta':'/usr/share/fonts/truetype/noto/NotoSansTamil-Bold.ttf'}
def label(d,text,y,maxwidth,size=110,lang='en',color='#fff8df'):
 while True:
  f=ImageFont.truetype(fonts[lang],size)
  if d.textlength(text,font=f)<maxwidth:break
  size-=1
 d.text((1024,y),text,font=f,anchor='mm',fill=color)
# One texture for the three separate green panels.
im=Image.new('RGB',(2048,768),'#174d3e');d=ImageDraw.Draw(im)
for i,text in enumerate(['UNIVERSITY OF KELANIYA','FACULTY OF SCIENCE','SRI LANKA']):label(d,text,128+i*256,1880,112)
im.save(out/'faculty-three-panels.jpg',quality=96,subsampling=0)
im=Image.new('RGB',(2048,1024),'#111a1e');d=ImageDraw.Draw(im)
label(d,'කැලණිය විශ්වවිද්‍යාලය, ශ්‍රී ලංකාව',350,1870,114,'si')
label(d,'களனிப் பல்கலைக்கழகம், இலங்கை',580,1870,114,'ta')
label(d,'UNIVERSITY OF KELANIYA, SRI LANKA',825,1880,94)
im.save(out/'university-trilingual.jpg',quality=96,subsampling=0)
print('Logo 512px; trilingual text shaped with RAQM; three-panel sign generated')
