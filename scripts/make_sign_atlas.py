"""Generate high-contrast green wall plaques in a shared 2048x512 atlas."""
from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
import json,math
ROOT=Path(__file__).resolve().parents[1]
report=json.loads((ROOT/'kelaniya_3d_map/mobile_campus/scene_report.json').read_text())
labels={'A10':'A10','A11':'A11','A4':'A4','A5':'A5','A7':'A7','A8':'A8','auditorium':'Auditorium','b1-building':'B1 Building','base-canteen':'Base Canteen','campus-block':'Main Campus Block','dharmaloka':'Dharmaloka Hall','ict-center':'IT Hall','new-building':'New Building','pavilion':'Pavilion','new-it-center':'New IT Centre'}
plate=Image.new('RGB',(512,128),'#174d3e')
atlas=Image.new('RGB',(2048,512),'#174d3e');placements=[]
fontfile=next((str(path) for path in [Path('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'),ROOT/'web/fonts/campus-display.ttf'] if path.is_file()))
footprints=report['current_footprints']
def inside(p,poly):
 x,y=p;c=False
 for a,b in zip(poly,poly[1:]+poly[:1]):
  if (a[1]>y)!=(b[1]>y) and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]:c=not c
 return c
for i,(name,poly) in enumerate(footprints.items()):
 sid=name.removeprefix('Repo_');title='FACULTY AUDITORIUM' if sid=='auditorium' else labels[sid].upper()
 tile=plate.copy();d=ImageDraw.Draw(tile);size=54
 while True:
  font=ImageFont.truetype(fontfile,size)
  if d.textlength(title,font=font)<460:break
  size-=1
 d.text((256,64),title,font=font,fill='#fff8df',anchor='mm')
 # Small footer remains high contrast, within the plate's border.
 atlas.paste(tile,((i%4)*512,(i//4)*128))
 # Pick a long outward facade facing the open campus centre, not a courtyard wall.
 target=(0,-65) if sid!='campus-block' else (0,-15)
 candidates=[]
 for a,b in zip(poly,poly[1:]+poly[:1]):
  dx,dy=b[0]-a[0],b[1]-a[1];length=math.hypot(dx,dy)
  if length<5:continue
  mid=((a[0]+b[0])/2,(a[1]+b[1])/2);nx,ny=-dy/length,dx/length
  if inside((mid[0]+nx*.1,mid[1]+ny*.1),poly):nx,ny=-nx,-ny
  offset=.58 if sid=='A8' else .22
  p=(mid[0]+nx*offset,mid[1]+ny*offset)
  if any(inside(p,other) for other in footprints.values()):continue
  facing=(target[0]-mid[0])*nx+(target[1]-mid[1])*ny
  score=math.dist(mid,target)-(20 if facing>0 else 0)-min(length,50)*.3
  candidates.append((score,p,nx,ny))
 if not candidates:raise RuntimeError('No clear sign position for '+name)
 _,p,nx,ny=min(candidates)
 placements.append({'building':name,'name':title,'x':round(p[0],3),'z':round(-p[1],3),'yaw':math.atan2(nx,-ny),'tile':i,'height':2.65 if sid=='base-canteen' else 4.05 if sid in ['dharmaloka','A7','A8','A11'] else 3.25 if sid=='auditorium' else 3.15,'wallMounted':True})
atlas.save(ROOT/'Assets/textures/building-signs.jpg',quality=94,subsampling=0)
(ROOT/'Assets/models/building-signs.json').write_text(json.dumps(placements,indent=2)+'\n')
print('Created',len(placements),'building signs')
