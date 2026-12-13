"""Add photo-referenced A8, Thalweta, faculty office and A7 landscape details.

Existing building shells, terraces, roads and footprints remain unchanged. This
is a visual reconstruction from supplied views; hidden sides/dimensions estimated.
Run with Blender from any cwd; standalone mode updates the mobile scene and GLB.
"""
import bpy,bmesh,math,json,os,random,sys,hashlib
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
COLLECTION='10_Photo_landmarks_and_landscape'
UP=Vector((0,0,1));FACES=[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
BUDGET=19000

def signature(ob):
 return hashlib.sha256(repr(([(tuple(v.co)) for v in ob.data.vertices],[tuple(p.vertices) for p in ob.data.polygons],tuple(tuple(row) for row in ob.matrix_world))).encode()).hexdigest()
def triangle_count():return sum(sum(len(p.vertices)-2 for p in ob.data.polygons) for ob in bpy.context.scene.objects if ob.type=='MESH')
def apply_scene(root=ROOT,footprints=None):
 root=Path(root);scene=bpy.context.scene;rng=random.Random(287)
 old=bpy.data.collections.get(COLLECTION)
 if old:
  for ob in list(old.objects):bpy.data.objects.remove(ob,do_unlink=True)
  bpy.data.collections.remove(old)
 protected={ob.name:signature(ob) for ob in scene.objects if ob.type=='MESH'};before=triangle_count()
 col=bpy.data.collections.new(COLLECTION);scene.collection.children.link(col);buckets={};features={};positions=[]
 report=json.loads((root/'scene_report.json').read_text()) if (root/'scene_report.json').exists() else {};rings=footprints or report['current_footprints']
 def material(name,rgb,rough=.8,metal=0):
  m=bpy.data.materials.get(name) or bpy.data.materials.new(name);m.use_nodes=True
  c=tuple(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in [v/255 for v in rgb]);m.diffuse_color=(*c,1)
  bs=m.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=(*c,1);bs.inputs['Roughness'].default_value=rough;bs.inputs['Metallic'].default_value=metal
  return m
 white=bpy.data.materials['Reference • warm white concrete'];blue=bpy.data.materials['Reference • A7 structural blue'];metal=bpy.data.materials['Painted charcoal metal'];bark=bpy.data.materials['Palm trunks • tileable 512px']
 leaves=[bpy.data.materials['Foliage '+str(i)] for i in range(4)]
 gold=material('Reference 2 • A8 sandstone frames',(222,161,54));red=material('Reference 2 • A8 red fins',(162,73,76));silver=material('Photo • aluminium window frames',(191,201,199),.48,.25)
 glass=material('Photo • cool dark glazing',(48,74,77),.29,.22);officeglass=material('Photo • faculty blue glazing',(36,96,126),.30,.18);purple=material('Photo • faculty violet columns',(78,53,139))
 hedge=material('Photo • yellow green planting',(123,157,49));soil=material('Photo • planted bed soil',(75,66,47));petal=material('Photo • scattered lilac flowers',(173,153,190))
 asphalt=bpy.data.materials['Asphalt • tileable 512px'];curb=bpy.data.materials['Warm limestone / coping']
 def geom(region,mat,vs,fs,uv=None,lod=0):
  key=(region,mat.name,lod);b=buckets.setdefault(key,{'vs':[],'fs':[],'uv':[],'mat':mat});start=len(b['vs']);b['vs']+=list(vs)
  for i,f in enumerate(fs):b['fs'].append(tuple(start+j for j in f));b['uv'].append(uv[i] if uv else None)
 def box(region,mat,c,size,u=Vector((1,0,0)),n=Vector((0,1,0)),lod=0):
  c=Vector(c);u=Vector(u).normalized();n=Vector(n).normalized()
  if u.cross(n).dot(UP)<0:u=-u
  x,y,z=size;vs=[c+u*a*x/2+n*b*y/2+UP*d*z/2 for a,b,d in [(-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]];geom(region,mat,vs,FACES,lod=lod)
 def beam(region,mat,a,b,r0,r1=None,sides=6):
  a=Vector(a);b=Vector(b);axis=(b-a).normalized();v=axis.cross(Vector((0,1,0)))
  if v.length<.01:v=axis.cross(Vector((1,0,0)))
  v.normalize();w=axis.cross(v);r1=r0*.65 if r1 is None else r1
  vs=[p+(v*math.cos(i*math.tau/sides)+w*math.sin(i*math.tau/sides))*r for p,r in [(a,r0),(b,r1)] for i in range(sides)]
  fs=[tuple(reversed(range(sides))),tuple(range(sides,sides*2))]+[(i,(i+1)%sides,(i+1)%sides+sides,i+sides) for i in range(sides)]
  geom(region,mat,vs,fs)
 def inside(x,y,ring):
  hit=False
  for a,b in zip(ring,ring[1:]+ring[:1]):
   if (a[1]>y)!=(b[1]>y) and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]:hit=not hit
  return hit
 dg=bpy.context.evaluated_depsgraph_get();grounds=[(ob,BVHTree.FromObject(ob,dg)) for ob in scene.objects if ob.type=='MESH' and any(k in ob.name.lower() for k in ['ground','paths','promenade','stairs','side_banks'])]
 def floor(x,y):
  hits=[]
  for ob,bvh in grounds:
   p,_,_,_=bvh.ray_cast(ob.matrix_world.inverted()@Vector((x,y,2)),Vector((0,0,-1)),30)
   if p is not None:hits.append((ob.matrix_world@p).z)
  return max(hits) if hits else 0
 # Planting is excluded from actual asphalt and the planned canteen/A7 connection.
 from repair_campus_routes import CANTEEN_ROUTE,A7_ROUTE,JUNCTION_CENTER,ISLAND_RADIUS
 from road_geometry import ribbon,inside as in_polygon
 future_roads=ribbon(CANTEEN_ROUTE,4.2)+ribbon(A7_ROUTE,4.6)
 asphalt_surfaces=[(ob,bvh) for ob,bvh in grounds if ob.name=='Ground_and_paths__Asphalt']
 def road_at(x,y):
  if math.hypot(x-JUNCTION_CENTER[0],y-JUNCTION_CENTER[1])<ISLAND_RADIUS-.1:return False
  if any(in_polygon((x,y),poly) for poly in future_roads):return True
  for ob,bvh in asphalt_surfaces:
   point=bvh.ray_cast(ob.matrix_world.inverted()@Vector((x,y,3)),Vector((0,0,-1)),20)[0]
   if point is not None:return True
  return False
 def on_road(x,y,margin=0):
  return road_at(x,y) or any(road_at(x+math.cos(k*math.tau/8)*margin,y+math.sin(k*math.tau/8)*margin) for k in range(8))
 def clear(x,y,pad=.6):
  for ring in rings.values():
   if inside(x,y,ring):return False
   p=Vector((x,y))
   for a,b in zip(ring,ring[1:]+ring[:1]):
    a=Vector(a);b=Vector(b);v=b-a;t=max(0,min(1,(p-a).dot(v)/v.length_squared))
    if (p-a-v*t).length<pad:return False
  return True
 def edges(ring):
  cw=sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(ring,ring[1:]+ring[:1]))<0
  for aa,bb in zip(ring,ring[1:]+ring[:1]):
   a=Vector((*aa,0));b=Vector((*bb,0));d=(b-a).normalized();n=Vector((-d.y,d.x,0)) if cw else Vector((d.y,-d.x,0));yield a,b,d,n
 # A8 retains its seven-storey shell; new geometry gives the photographed depth.
 for a,b,d,n in edges(rings['Repo_A8']):
  bays=max(1,round((b-a).length/4.3));bay=(b-a).length/bays
  for k in range(bays+1):
   p=a.lerp(b,k/bays)+n*.20;top=22.15+(k%2)*.30
   box('A8_structure',red,p+UP*((6.38+top)/2),(1.05,.52,top-6.38),d,n)
   box('A8_structure',gold,p+UP*3.2,(.30,.40,6.1),d,n)
  for k in range(bays):
   p=a.lerp(b,(k+.5)/bays)
   for row in range(2,7):
    c=p+UP*(.18+row*3.1+1.64)+n*.145;w=bay*.402;h=2.17
    box('A8_windows',glass,c,(w,.035,h),d,n)
    box('A8_windows',silver,c+n*.055,(.028,.045,h),d,n)
 # Projecting corner tower, matching the earlier reference's outward-facing edge.
 a,b,d,n=max(edges(rings['Repo_A8']),key=lambda e:e[3].dot((Vector((25,-60,0))-(e[0]+e[1])/2).normalized()))
 c=a.lerp(b,.17);w=4.3
 for row in range(7):
  p=c+n*1.015+UP*(.18+row*3.1+1.55)
  box('A8_structure',glass,p,(w-.30,.045,2.87),d,n)
  box('A8_structure',silver,p+n*.04,(.04,.04,2.85),d,n)
 box('A8_structure',gold,c+n*1.05+UP*11.35,(.19,.38,22.34),d,n)
 existing_frames=bpy.data.objects.get('NearDetail__Repo_A8__Painted charcoal metal')
 if existing_frames:existing_frames.data.materials[0]=silver
 features['a8_floors']=7;features['a8_broad_fins']=True;features['a8_projecting_glazed_tower']=True
 # Red-marked east wing of the main block. An open portico overlays the existing shell.
 ring=rings['Repo_campus-block'];a=Vector((*ring[2],0));b=Vector((*ring[3],0));d=(b-a).normalized();n=Vector((-d.y,d.x,0));c=a.lerp(b,.48);width=18;z=floor(c.x+n.x*2,c.y+n.y*2)
 positions.append({'name':'Faculty office frontage','blender_position':list(c),'outward_normal':list(n)})
 box('Office_architecture',white,c+n*.26+UP*(z+3.35),(width,.13,6.35),d,n)
 box('Office_architecture',white,c+n*1.75+UP*(z+6.52),(width+1,3.8,.26),d,n)
 box('Office_architecture',blue,c+n*3.66+UP*(z+6.60),(width+1,.22,.42),d,n)
 for side in [-1,1]:box('Office_architecture',blue,c+d*side*(width/2+.42)+n*1.76+UP*(z+6.60),(.22,3.8,.42),d,n)
 for i in range(5):
  p=c+d*(-width/2+.6+i*(width-1.2)/4)+n*3.0
  beam('Office_architecture',purple,p+UP*(z+.35),p+UP*(z+6.38),.20,.20,8)
  box('Office_architecture',white,p+UP*(z+.26),(.64,.64,.50),d,n)
  box('Office_architecture',white,p+UP*(z+.52),(.49,.49,.12),d,n)
  box('Office_architecture',white,p+UP*(z+1.65),(.43,.43,.28),d,n)
  box('Office_architecture',white,p+UP*(z+6.15),(.48,.48,.36),d,n)
 for row in [0,1]:
  for i in range(4):
   p=c+d*(-6.1+i*4.1)+n*.36+UP*(z+1.62+row*3.10)
   box('Office_architecture',officeglass,p,(3.0,.045,1.9),d,n)
   for dx in [-1.5,-.75,0,.75,1.5]:box('Office_architecture',metal,p+d*dx+n*.045,(.055,.045,1.95),d,n)
   for dz in [-.96,.4,.96]:box('Office_architecture',metal,p+UP*dz+n*.045,(3.05,.045,.055),d,n)
 box('Ground_office_portico',asphalt,c+n*1.95+UP*(z+.035),(width+1.4,4.2,.06),d,n)
 box('Office_architecture',blue,c+n*3.80+UP*(z+6.95),(9,.15,1.05),d,n)
 signmat=material('Photo • Faculty of Science lettering',(255,255,255));texpath=root/'textures'/'faculty_office_sign.png'
 if texpath.exists():
  image=bpy.data.images.load(str(texpath),check_existing=True);image.pack();node=signmat.node_tree.nodes.get('Office sign artwork') or signmat.node_tree.nodes.new('ShaderNodeTexImage');node.name='Office sign artwork';node.image=image;signmat.node_tree.links.new(node.outputs['Color'],signmat.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
  p=c+n*3.89+UP*(z+6.95);vs=[p+d*4.35-UP*.44,p-d*4.35-UP*.44,p-d*4.35+UP*.44,p+d*4.35+UP*.44];geom('Office_lettering',signmat,vs,[(0,1,2,3)],uv=[[(0,0),(1,0),(1,1),(0,1)]])
 features['office_violet_columns']=5;features['office_blue_roofline']=True
 # Folded leaves, tapered branching and low-sided trunks avoid alpha-card overdraw.
 def leaf(region,p,axis,length,width,mat,lod=75):
  p=Vector(p);axis=Vector(axis).normalized();side=axis.cross(UP)
  if side.length<.1:side=Vector((1,0,0))
  side.normalize();vs=[p,p+axis*length*.47+side*width-UP*.04,p+axis*length+UP*.03,p+axis*length*.47-side*width-UP*.04]
  geom(region,mat,vs,[(0,1,2),(0,2,3)],lod=lod)
 def spray(region,p,angle,scale):
  d=Vector((math.cos(angle),math.sin(angle),.14));side=Vector((-d.y,d.x,0));p=Vector(p)
  for j in range(4):
   base=p+d*j*.17*scale
   for sign in [-1,1]:leaf(region,base,(side*sign+d*.30),(.48-j*.035)*scale,.105*scale,leaves[(j+sign)%4])
 def shade_tree(region,x,y,scale=1,spread=4.8):
  if not clear(x,y,1) or on_road(x,y,.45):return False
  z=floor(x,y);p=Vector((x,y,z));height=7.2*scale
  beam(region+'_trunks',bark,p,p+Vector((.25,-.16,height*.64)),.33*scale,.17*scale,8)
  for k in range(6):
   angle=k*math.tau/6+rng.uniform(-.2,.2);d=Vector((math.cos(angle),math.sin(angle),0));rootp=p+UP*(height*.48)
   end=p+d*spread*.72+UP*(height+rng.uniform(-.2,.5)*scale)
   beam(region+'_trunks',bark,rootp,end,.15*scale,.05*scale)
   if k%2==0:crown(region,rootp.lerp(end,.65)+UP*1.0,scale*1.1,k)
   for j in range(2):
    ang=angle+(j-.5)*.8;q=end+d*rng.uniform(.2,1.1)*scale+Vector((math.cos(ang),math.sin(ang),0))*spread*.30+UP*rng.uniform(-.6,.6)*scale
    beam(region+'_trunks',bark,end,q,.045*scale,.018*scale,5)
    crown(region,q,scale,j+k)
    for r in range(2):spray(region+'_leaves',q+Vector((rng.uniform(-.55,.55),rng.uniform(-.55,.55),rng.uniform(-.3,.3)))*scale,ang+r*1.9,1.9*scale)
  positions.append({'name':region+' tree','blender_position':[x,y,z],'trunk_clear_of_buildings':True});return True
 def crown(region,q,scale,k):
  # Irregular flattened icosahedra form overlapping crown volumes beneath real leaves.
  phi=(1+math.sqrt(5))/2
  vertices=[(-1,phi,0),(1,phi,0),(-1,-phi,0),(1,-phi,0),(0,-1,phi),(0,1,phi),(0,-1,-phi),(0,1,-phi),(phi,0,-1),(phi,0,1),(-phi,0,-1),(-phi,0,1)]
  fs=[(0,11,5),(0,5,1),(0,1,7),(0,7,10),(0,10,11),(1,5,9),(5,11,4),(11,10,2),(10,7,6),(7,1,8),(3,9,4),(3,4,2),(3,2,6),(3,6,8),(3,8,9),(4,9,5),(2,4,11),(6,2,10),(8,6,7),(9,8,1)]
  vs=[]
  for co in vertices:
   v=Vector(co).normalized();jitter=rng.uniform(.88,1.10);vs.append(q+Vector((v.x*2.05,v.y*1.9,v.z*.82))*scale*jitter)
  geom(region+'_canopy',leaves[1],vs,fs,lod=0)
 def shrub(region,x,y,scale=.55):
  if not clear(x,y,.2) or on_road(x,y,scale+.20):return False
  z=floor(x,y);p=Vector((x,y,z));crown(region,p+UP*(scale*.48),scale*.34,1)
  # The low rounded mound stays beneath the individual shoots.
  for k in range(6):
   angle=k*math.tau/6;leaf(region,p+UP*scale*.58,Vector((math.cos(angle),math.sin(angle),.65)),scale*.75,scale*.19,hedge,lod=65)
  return True
 def bed_curve(region,points):
  for aa,bb in zip(points,points[1:]):
   a=Vector(aa);b=Vector(bb);count=max(1,math.ceil((b-a).length/.16));start=None
   for i in range(count+1):
    t=i/count;point=a.lerp(b,t);safe=not on_road(point.x,point.y,.26)
    if safe and start is None:start=t
    if start is not None and (not safe or i==count):
     end=t if safe else max(start,(i-1)/count)
     if (end-start)*(b-a).length>.08:
      p=a.lerp(b,start);q=a.lerp(b,end);p=Vector((p.x,p.y,floor(p.x,p.y)+.09));q=Vector((q.x,q.y,floor(q.x,q.y)+.09));delta=q-p;n=Vector((-delta.y,delta.x,0)).normalized()
      box(region,curb,(p+q)/2,(delta.length,.13,.16),delta,n)
     start=None
 # Avenue paired planting respects the original palm alignment and carriageway.
 shrubs=0
 for side in [-1,1]:
  intercept=-11.5 if side<0 else 4.4
  for i in range(30):
   x=-30+i*3.0;y=.232*x+intercept
   shrubs+=int(shrub('Thalweta_underplanting',x,y,.58 if i%3 else .78))
  points=[(x,.232*x+intercept) for x in [-31,-14,4,22,40,58]];bed_curve('Thalweta_planting_edges',points)
 avenue_trees=0
 for x,y in [(-22,-17),(-7,-17),(14,-9.0),(38,-4.8),(20,9.4),(44,15.0)]:avenue_trees+=int(shade_tree('Thalweta',x,y,.94,4.7))
 def palm(region,x,y,index,scale=1):
  if not clear(x,y,1) or on_road(x,y,.45):return False
  z=floor(x,y);h=(8.2+(index%2)*.5)*scale;p=Vector((x,y,z));beam(region+'_trunks',bark,p,p+UP*h,.20*scale,.14*scale,9)
  for k in range(9):
   angle=k*math.tau/9;d=Vector((math.cos(angle),math.sin(angle),0));side=Vector((-d.y,d.x,0))
   for j in range(8):
    t=j/8;tn=(j+1)/8;c=p+UP*h+d*(t*3.9*scale)+UP*((math.sin(t*math.pi)*1.1-t*t*1.65)*scale);end=p+UP*h+d*(tn*3.9*scale)+UP*((math.sin(tn*math.pi)*1.1-tn*tn*1.65)*scale)
    geom(region+'_fronds',leaves[1],[c-side*.022*scale,c+side*.022*scale,end+side*.014*scale,end-side*.014*scale],[(0,1,2,3)],lod=0)
    for sign in [-1,1]:leaf(region+'_leaves',c,side*sign-d*.30-UP*.25,(.8*(1-t*.6))*scale,.055*scale,leaves[(j+k)%3])
  positions.append({'name':region+' palm','blender_position':[x,y,z]});return True
 newpalms=0
 for i,(x,y) in enumerate([(-13,-11.1),(-28,-14.7),(-12,1.6),(-27,-1.9)]):newpalms+=int(palm('Thalweta_palms',x,y,i))
 # Green-marked A7 junction: a spreading tree, curved island, low edging and flowers.
 a7tree=shade_tree('A7_rain_tree',*JUNCTION_CENTER,1.14,6.0)
 # The road pass builds the roundabout island curb.
 for i in range(14):
  a=i*math.tau/14;shrubs+=int(shrub('A7_planting',JUNCTION_CENTER[0]+math.cos(a)*.95,JUNCTION_CENTER[1]+math.sin(a)*.95,.35))
 leftbed=[(-36.9,-143),(-36.6,-140),(-36.5,-136),(-36.8,-130),(-36.8,-125)]
 bed_curve('A7_curved_planter',leftbed)
 for x,y in leftbed:shrubs+=int(shrub('A7_planting',x-.4,y,.54))
 # A shallow apron joins the existing road; plants stay out of the walking corridor.
 apron=[(-36,-144),(-24,-142),(-24,-138),(-29,-132),(-35,-132)]
 assert not any(inside(x,y,ring) for x,y in apron for ring in rings.values())
 if not scene.get('route_layout_state'):geom('Ground_A7_forecourt',asphalt,[Vector((x,y,.025)) for x,y in apron],[tuple(range(len(apron)))])
 approach=[(-35,-132),(-29,-132),(-30,-122),(-35,-123)]
 assert not any(inside(x,y,ring) for x,y in approach for ring in rings.values())
 if not scene.get('route_layout_state'):geom('Ground_A7_forecourt',asphalt,[Vector((x,y,.025)) for x,y in approach],[(0,1,2,3)])
 for i in range(90):
  x=rng.uniform(-35.5,-24.5);y=rng.uniform(-143,-132.5)
  if inside(x,y,apron) and math.hypot(x+40,y+115.5)>2.05:
   p=Vector((x,y,.029));size=rng.uniform(.035,.075);geom('A7_scattered_petals',petal,[p+Vector((-size,0,0)),p+Vector((0,size,0)),p+Vector((size,0,0)),p+Vector((0,-size,0))],[(0,1,2,3)],lod=25)
 # Small palms and a low planted edge at the faculty office corner.
 officepalms=0
 for i,along in enumerate([-7,7]):
  p=c+d*along+n*5.4;officepalms+=int(palm('Office_garden',p.x,p.y,i,.55))
 for along in [-6,-4,-2,0,2,4,6]:
  p=c+d*along+n*5.7;shrubs+=int(shrub('Office_garden_underplanting',p.x,p.y,.55))
 applied_shift=json.loads(scene.get('route_layout_state','{}')).get('a8_shift',[0,0,0])
 shade_tree('A8_foreground',-65.86+applied_shift[0],-104.46+applied_shift[1],.80,3.4)
 # Merge by region/material so individual leaves never become individual draw calls.
 for (region,_,lod),bucket in buckets.items():
  me=bpy.data.meshes.new(region);me.from_pydata(bucket['vs'],[],bucket['fs']);me.update();me.materials.append(bucket['mat'])
  bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(me);bm.free()
  uv=me.uv_layers.new(name='UVMap')
  for poly in me.polygons:
   custom=bucket['uv'][poly.index]
   for j,li in enumerate(poly.loop_indices):
    v=me.vertices[me.loops[li].vertex_index].co;uv.data[li].uv=custom[j] if custom else (v.x/3,v.y/3)
  ob=bpy.data.objects.new('Photo__'+region+'__'+bucket['mat'].name,me);col.objects.link(ob);ob['photo_reference_detail']=True;ob['reference_region']=region
  if lod:ob['mobile_detail']=True;ob['detail_distance_m']=float(lod);ob['detail_building']='landscape_'+region
 assert all(signature(bpy.data.objects[name])==digest for name,digest in protected.items()),'Existing mesh changed'
 after=triangle_count();assert after-before<=BUDGET,(after-before,BUDGET)
 features.update({'avenue_shade_trees':avenue_trees,'new_avenue_palms':newpalms,'office_palms':officepalms,'a7_spreading_tree':bool(a7tree),'shrubs':shrubs,'flags_added':0})
 info={'version':1,'baseline_triangles':before,'added_triangles':after-before,'total_triangles':after,'triangle_budget':BUDGET,'added_meshes':len(col.objects),'features':features,'positions':positions,'original_meshes_preserved':True,'phone_fps_tested':False,'fidelity':'Photo-informed geometry; dimensions and occluded sides estimated'}
 view=bpy.data.collections['05_Preview_cameras_and_lights']
 def camera(name,loc,target,lens):
  ob=bpy.data.objects.get(name)
  if not ob:ob=bpy.data.objects.new(name,bpy.data.cameras.new(name));view.objects.link(ob)
  ob.location=loc;ob.rotation_euler=(Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler();ob.data.lens=lens;ob.data.clip_end=1500
 camera('Preview_Photo_A8',(-40,-116,3.0),(-70,-87,12),25)
 camera('Preview_Photo_Thalweta',(65,8,1.75),(-24,-12,5),26)
 camera('Preview_Photo_Office',c+n*22+d*11+UP*2,c+n*1.5+UP*3.4,31)
 camera('Preview_Road_Planting',(-4,-2,7),(-16,-10,0),32)
 camera('Preview_Photo_A7',(-30,-125,1.75),(-34,-156,5.3),24)
 scene['photo_landmark_positions']=json.dumps(positions)
 return info

if __name__=='__main__':
 bpy.ops.wm.open_mainfile(filepath=str(ROOT/'kelaniya_science_mobile.blend'));info=apply_scene(ROOT);scene=bpy.context.scene
 bpy.context.preferences.filepaths.save_version=0
 bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'kelaniya_science_mobile.blend'))
 bpy.ops.object.select_all(action='DESELECT')
 for ob in scene.objects:ob.select_set(ob.type=='MESH')
 bpy.ops.export_scene.gltf(filepath=str(ROOT/'kelaniya_science_mobile.glb'),export_format='GLB',use_selection=True,export_cameras=False,export_lights=False,export_extras=True,export_yup=True,export_texcoords=True,export_normals=True)
 report=json.loads((ROOT/'scene_report.json').read_text());report['triangles']=info['total_triangles'];report['mesh_objects']=sum(ob.type=='MESH' for ob in scene.objects);report['material_slots']=sum(len(ob.data.materials) for ob in scene.objects if ob.type=='MESH');report['glb_bytes']=(ROOT/'kelaniya_science_mobile.glb').stat().st_size;report['photo_landmarks']=info;report['textures']=[{'name':i.name,'size':list(i.size)} for i in bpy.data.images if i.source=='FILE']
 if report.get('route_adjustments'):report['route_adjustments']['triangles']=info['total_triangles']
 (ROOT/'scene_report.json').write_text(json.dumps(report,indent=2)+'\n');(ROOT/'photo_landmarks_validation.json').write_text(json.dumps(info,indent=2)+'\n')
 print('PHOTO_LANDMARK_REPORT',json.dumps(info),flush=True)
 if '--skip-preview' in sys.argv:os._exit(0)
 scene.render.engine='CYCLES';scene.cycles.samples=12;scene.cycles.use_denoising=True;scene.render.resolution_x=1000;scene.render.resolution_y=850;scene.render.resolution_percentage=100;scene.render.image_settings.file_format='JPEG';scene.render.image_settings.quality=90
 for camera,filename in [('Preview_Photo_A8','preview_photo_a8.jpg'),('Preview_Photo_Thalweta','preview_photo_thalweta.jpg'),('Preview_Photo_Office','preview_photo_office.jpg'),('Preview_Photo_A7','preview_photo_a7.jpg')]:
  scene.camera=bpy.data.objects[camera];scene.render.filepath=str(ROOT/filename);bpy.ops.render.render(write_still=True)
 print('PHOTO_LANDMARK_COMPLETE',flush=True);os._exit(0)
