"""Photo-referenced pavilion, base canteen, A4 and A8. Run once on the base scene.

Footprint positions retained. Canteen and A8 heights are reference-based estimates;
the pavilion is rebuilt as an open roofed spectator stand rather than a window box.
"""
import bpy,bmesh,math,json,os
from pathlib import Path
from mathutils import Vector
NAMES=['Repo_pavilion','Repo_base-canteen','Repo_A4','Repo_A8']

def apply_scene(root,footprints=None):
    root=Path(root);scene=bpy.context.scene
    if bpy.data.collections.get('08_Pavilion_canteen_A4_A8'):raise RuntimeError('Additional reference buildings already applied')
    col=bpy.data.collections.new('08_Pavilion_canteen_A4_A8');scene.collection.children.link(col)
    if footprints is None:footprints=json.loads((root/'scene_report.json').read_text())['original_footprints']
    rings={name:[Vector(p) for p in footprints[name]] for name in NAMES}
    def mat(name,rgb):
        m=bpy.data.materials.new(name);m.use_nodes=True
        def lin(x):
            x=x/255;return x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4
        c=tuple(lin(x) for x in rgb);m.diffuse_color=(*c,1);p=m.node_tree.nodes['Principled BSDF'];p.inputs['Base Color'].default_value=(*c,1);p.inputs['Roughness'].default_value=.87;return m
    atlas=mat('Reference 2 • pavilion canteen A4 A8 atlas',(221,220,203));t=atlas.node_tree.nodes.new('ShaderNodeTexImage');t.image=bpy.data.images.load(str(root/'textures'/'additional_building_facades.jpg'),check_existing=True);t.image.pack();atlas.node_tree.links.new(t.outputs['Color'],atlas.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    ivory=mat('Reference 2 • pavilion ivory concrete',(222,221,198));grey=mat('Reference 2 • pavilion structure',(123,133,122));shadow=mat('Reference 2 • seating risers',(158,163,146))
    cream=mat('Reference 2 • A4 cream',(225,219,180));green=mat('Reference 2 • A4 green trim',(113,135,111));greenroof=mat('Reference 2 • A4 muted green roof',(101,118,105))
    red=mat('Reference 2 • A8 red fins',(174,88,91));beige=mat('Reference 2 • A8 sandstone frames',(203,187,152));pink=mat('Reference 2 • canteen salmon plaster',(188,126,105))
    railing=bpy.data.materials.get('Painted charcoal metal')
    def tileuv(i):
        x=i%4*.25;y=.5 if i<4 else 0
        return [(x+.002,y+.004),(x+.248,y+.004),(x+.248,y+.496),(x+.002,y+.496)]
    class Build:
        def __init__(self,name):self.name=name;self.v=[];self.f=[];self.uv=[];self.mats=[];self.ids=[]
        def face(self,coords,mat,tile=None,uv=None):
            if mat not in self.mats:self.mats.append(mat)
            start=len(self.v);self.v.extend(coords);self.f.append(tuple(range(start,len(self.v))));self.ids.append(self.mats.index(mat))
            self.uv.append(uv if uv is not None else (tileuv(tile) if tile is not None else [(p[0]/4,p[1]/4) for p in coords]))
        def finish(self,existing=None):
            me=bpy.data.meshes.new(self.name);me.from_pydata(self.v,[],self.f);me.update()
            for m in self.mats:me.materials.append(m)
            uv=me.uv_layers.new(name='UVMap')
            for p in me.polygons:
                p.material_index=self.ids[p.index]
                for j,li in enumerate(p.loop_indices):uv.data[li].uv=self.uv[p.index][j]
            if existing is None:ob=bpy.data.objects.new(self.name,me);col.objects.link(ob)
            else:ob=existing;ob.data=me
            return ob
    def edges(ring):
        cw=sum(a.x*b.y-b.x*a.y for a,b in zip(ring,ring[1:]+ring[:1]))<0
        for a,b in zip(ring,ring[1:]+ring[:1]):
            d=(b-a).normalized();n=Vector((-d.y,d.x)) if cw else Vector((d.y,-d.x))
            yield a,b,d,n,cw
    def wall(build,a,b,z0,z1,index,cw):
        coords=[(a.x,a.y,z0),(b.x,b.y,z0),(b.x,b.y,z1),(a.x,a.y,z1)];uv=tileuv(index)
        if cw:coords.reverse();uv.reverse()
        build.face(coords,atlas,uv=uv)
    def prism(build,ring,z0,z1,side,top=None,tile=None):
        top=top or side;clockwise=sum(a.x*b.y-b.x*a.y for a,b in zip(ring,ring[1:]+ring[:1]))<0
        topcoords=[(p.x,p.y,z1) for p in ring]
        if clockwise:topcoords.reverse()
        build.face(topcoords,top);build.face(list(reversed([(p[0],p[1],z0) for p in topcoords])),side)
        for a,b,d,n,cw in edges(ring):
            coords=[(a.x,a.y,z0),(b.x,b.y,z0),(b.x,b.y,z1),(a.x,a.y,z1)]
            if cw:coords.reverse()
            build.face(coords,side,tile=tile)
    def box(build,center,size,mat,angle=0):
        x,y,z=size;cx,cy,cz=center;c=math.cos(angle);s=math.sin(angle)
        points=[Vector((cx+c*u*x/2-s*v*y/2,cy+s*u*x/2+c*v*y/2)) for u,v in [(-1,-1),(1,-1),(1,1),(-1,1)]]
        prism(build,points,cz-z/2,cz+z/2,mat)
    def strip(build,a,b,z,width,depth,mat,offset=Vector((0,0))):
        mid=(a+b)/2+offset;d=b-a;box(build,(mid.x,mid.y,z),(d.length,width,depth),mat,math.atan2(d.y,d.x))
    def body(build,ring,z0,z1,index,baywidth=3.3):
        for a,b,d,n,cw in edges(ring):
            bays=max(1,round((b-a).length/baywidth))
            for k in range(bays):wall(build,a.lerp(b,k/bays),a.lerp(b,(k+1)/bays),z0,z1,index,cw)
        cap=[(p.x,p.y,z1) for p in ring]
        if sum(a.x*b.y-b.x*a.y for a,b in zip(ring,ring[1:]+ring[:1]))<0:cap.reverse()
        build.face(cap,ivory)
    def roof(build,ring,z,rise,mat,index=None):
        # Low-polygon hipped roof with the exact eave polygon.
        center=sum(ring,Vector((0,0)))/len(ring);peak=Vector((center.x,center.y,z+rise))
        for a,b,d,n,cw in edges(ring):
            coords=[(a.x,a.y,z),(b.x,b.y,z),peak]
            if cw:coords.reverse()
            if index is None:build.face(coords,mat)
            else:
                uv=tileuv(index);build.face(coords,mat,uv=[uv[0],uv[1],((uv[0][0]+uv[1][0])/2,uv[2][1])])
    def inside(p,ring):
        hit=False
        for a,b in zip(ring,ring[1:]+ring[:1]):
            if (a.y>p.y)!=(b.y>p.y) and p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x:hit=not hit
        return hit
    def near(p,ring):
        return min((p-a-(b-a)*max(0,min(1,(p-a).dot(b-a)/(b-a).length_squared))).length for a,b in zip(ring,ring[1:]+ring[:1]))
    # Remove generic trim and canteen roof components only for these four buildings.
    for ob in list(bpy.data.collections['01_Architecture'].objects):
        if ob.type!='MESH' or ob.name.startswith('Repo_'):continue
        me=ob.data;adj=[[] for v in me.vertices]
        for e in me.edges:
            a,b=e.vertices;adj[a].append(b);adj[b].append(a)
        unseen=set(range(len(me.vertices)));remove=set()
        while unseen:
            a=unseen.pop();part={a};stack=[a]
            while stack:
                for b in adj[stack.pop()]:
                    if b in unseen:unseen.remove(b);part.add(b);stack.append(b)
            c=sum((ob.matrix_world@me.vertices[i].co for i in part),Vector())/len(part);p=Vector((c.x,c.y))
            if any(inside(p,r) or near(p,r)<.7 for r in rings.values()):remove.update(part)
        if remove:
            bm=bmesh.new();bm.from_mesh(me);bm.verts.ensure_lookup_table();bmesh.ops.delete(bm,geom=[bm.verts[i] for i in remove],context='VERTS');bm.to_mesh(me);bm.free()

    # Pavilion: curved original footprint becomes two seating banks, not glazing.
    ring=rings['Repo_pavilion'];front=ring[:4];back=list(reversed(ring[4:]));centers=[(a+b)/2 for a,b in zip(front,back)]
    lengths=[(centers[i+1]-centers[i]).length for i in range(3)];ends=[0]
    for length in lengths:ends.append(ends[-1]+length)
    total=ends[-1];mid=total/2;gap=5.2
    def sample(u,t):
        k=next((i for i in range(3) if u<=ends[i+1]+1e-6),2);v=max(0,min(1,(u-ends[k])/lengths[k]));return front[k].lerp(front[k+1],v).lerp(back[k].lerp(back[k+1],v),t)
    stand=Build('Repo_pavilion');details=Build('Pavilion • canopy and support frame');rails=Build('Pavilion • guard rails')
    prism(stand,ring,.07,.18,grey,ivory)
    splits=sorted(set(ends+[mid-gap/2,mid+gap/2]))
    for row in range(8):
        for u0,u1 in zip(splits,splits[1:]):
            if mid-gap/2<=(u0+u1)/2<=mid+gap/2:continue
            points=[sample(u0,row/8),sample(u1,row/8),sample(u1,(row+1)/8),sample(u0,(row+1)/8)]
            prism(stand,points,.18,.18+(row+1)*.42,shadow,ivory)
    entry=[sample(mid-gap/2,0),sample(mid+gap/2,0),sample(mid+gap/2,.72),sample(mid-gap/2,.72)]
    body(stand,entry,.18,4.45,6,baywidth=30)
    prism(details,ring,6.10,6.34,grey,ivory)
    for u in [0,total*.2,total*.4,total*.6,total*.8,total]:
        p=sample(u,.97);box(details,(p.x,p.y,3.20),(.22,.22,6.05),grey)
    for u in [0,mid-gap/2,mid+gap/2,total]:
        p=sample(u,.03);box(details,(p.x,p.y,3.20),(.22,.22,6.05),grey)
    for u in [0,total]:
        a=sample(u,.02);b=sample(u,.98)
        for t in [.12,.38,.64,.9]:
            p=a.lerp(b,t);box(rails,(p.x,p.y,.18+3.36*t+.50),(.055,.055,1.0),railing)
        for dz in [.55,.90]:
            # Sloping end rail built as a narrow rectangular beam.
            aa=Vector((a.x,a.y,.18+dz));bb=Vector((b.x,b.y,3.54+dz));direction=bb-aa;q=direction.to_track_quat('Z','Y');verts=[]
            for z in [0,direction.length]:verts.extend([aa+q@Vector((x*.035,y*.035,z)) for x,y in [(-1,-1),(1,-1),(1,1),(-1,1)]])
            for ids in [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]:rails.face([verts[i] for i in ids],railing)
    stand.finish(bpy.data.objects['Repo_pavilion']);details.finish();rails.finish()

    # Base canteen: full lower shopfront and a salmon upper volume set behind the lean-to roof.
    ring=rings['Repo_base-canteen'];chosen=max(edges(ring),key=lambda e:e[3].dot((Vector((25,-60))-(e[0]+e[1])/2).normalized()));a,b,d,n,cw=chosen
    frontids=[min(range(len(ring)),key=lambda i:(ring[i]-p).length) for p in [a,b]]
    upper=[p-n*4.0 if i in frontids else p.copy() for i,p in enumerate(ring)]
    canteen=Build('Repo_base-canteen');canroof=Build('Base canteen • stepped rust roofs')
    body(canteen,ring,.18,3.28,0);body(canteen,upper,3.28,6.38,1)
    roof(canroof,upper,6.48,.85,atlas,7)
    aa=a+n*.65;bb=b+n*.65;cc=b-n*4.03;dd=a-n*4.03
    coords=[(aa.x,aa.y,3.04),(bb.x,bb.y,3.04),(cc.x,cc.y,3.97),(dd.x,dd.y,3.97)]
    canroof.face(coords,atlas,tile=7)
    for k in range(5):
        p=a.lerp(b,k/4)+n*.40;box(canroof,(p.x,p.y,1.56),(.13,.13,2.9),pink)
    canteen.finish(bpy.data.objects['Repo_base-canteen']);canroof.finish()

    # A4: a low cream teaching wing and taller corner with hipped green-grey roofs.
    ring=rings['Repo_A4']
    def clip(poly,keep_left):
        out=[]
        for a,b in zip(poly,poly[1:]+poly[:1]):
            ia=a.x<=43 if keep_left else a.x>=43;ib=b.x<=43 if keep_left else b.x>=43
            if ia:out.append(a.copy())
            if ia!=ib:out.append(a.lerp(b,(43-a.x)/(b.x-a.x)))
        return out
    wing=clip(ring,True);tower=clip(ring,False);a4=Build('Repo_A4');a4roof=Build('A4 • hipped roofs and cornices');a4bay=Build('A4 • rounded green glazed entrance bay')
    for outline,h in [(wing,6.2),(tower,9.3)]:
        floors=round(h/3.1)
        for row in range(floors):body(a4,outline,.18+row*3.1,.18+(row+1)*3.1,2)
        roof(a4roof,outline,h+.32,1.05,greenroof)
        for aa,bb,dd,nn,clock in edges(outline):
            strip(a4roof,aa,bb,h+.22,.42,.17,green)
            for row in range(1,floors):strip(a4roof,aa,bb,.18+row*3.1,.26,.15,green)
    a,b,d,n,cw=max(edges(tower),key=lambda e:e[3].dot((Vector((40,-60))-(e[0]+e[1])/2).normalized()))
    center=(a+b)/2;breadth=min(4.7,(b-a).length*.65)
    arc=[center+d*(-breadth/2+breadth*i/6)+n*(.85*math.sin(math.pi*i/6)) for i in range(7)]
    for row in range(3):
        for aa,bb in zip(arc,arc[1:]):wall(a4bay,aa,bb,.18+row*3.1,.18+(row+1)*3.1,3,cw)
    for p in arc:box(a4bay,(p.x,p.y,4.83),(.12,.12,9.3),cream)
    for row in range(4):
        for aa,bb in zip(arc,arc[1:]):strip(a4bay,aa,bb,.18+row*3.1,.20,.14,cream)
    a4.finish(bpy.data.objects['Repo_A4']);a4roof.finish();a4bay.finish()

    # A8: two glazed base storeys, five red/grey upper storeys and a glazed corner tower.
    ring=rings['Repo_A8'];a8=Build('Repo_A8');a8trim=Build('A8 • red fins and beige glazed tower');h=21.7
    for row in range(7):body(a8,ring,.18+row*3.1,.18+(row+1)*3.1,5 if row<2 else 4,baywidth=4.3)
    for a,b,d,n,cw in edges(ring):
        bays=max(1,round((b-a).length/4.3))
        for k in range(bays+1):
            p=a.lerp(b,k/bays)+n*.12;box(a8trim,(p.x,p.y,(6.38+21.88)/2),(.60,.34,15.5),red,math.atan2(d.y,d.x))
        for z in [.22,3.28,6.38,21.98]:strip(a8trim,a,b,z,.42,.25,beige)
    a,b,d,n,cw=max(edges(ring),key=lambda e:e[3].dot((Vector((25,-60))-(e[0]+e[1])/2).normalized()))
    c=a.lerp(b,.17);w=4.3;p0=c-d*w/2+n*.92;p1=c+d*w/2+n*.92
    for row in range(7):wall(a8trim,p0,p1,.18+row*3.1,.18+(row+1)*3.1+.05,5,cw)
    for p in [p0,p1]:box(a8trim,(p.x,p.y,11.35),(.30,.35,22.34),beige,math.atan2(d.y,d.x))
    for z in [.18+i*3.1 for i in range(8)]:strip(a8trim,p0,p1,z,.38,.16,beige)
    strip(a8trim,p0,p1,22.59,1.4,.26,beige,-n*.35)
    a8.finish(bpy.data.objects['Repo_A8']);a8trim.finish()

    foundations=Build('Reference 2 • continuous ground plinths')
    for name,color in [('Repo_pavilion',ivory),('Repo_base-canteen',pink),('Repo_A4',cream),('Repo_A8',beige)]:
        prism(foundations,rings[name],-.04,.075 if name=='Repo_pavilion' else .22,color)
    foundations.finish()

    # New open geometry must have outward normals and named, inspectable source links.
    for ob in list(col.objects)+[bpy.data.objects[name] for name in NAMES]:
        if ob.type!='MESH':continue
        bm=bmesh.new();bm.from_mesh(ob.data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(ob.data);bm.free()
    styles={'Repo_pavilion':'Open ivory-concrete spectator stand, eight seat rows, central entrance and broad canopy','Repo_base-canteen':'Salmon upper plaster, pale serving doors, stepped rust corrugated roofs','Repo_A4':'Cream stepped wings, green window trim, rounded glazed bay and hipped roofs','Repo_A8':'Red vertical fins, grey window infill, two glazed base floors and beige glazed tower'}
    for name,style in styles.items():
        ob=bpy.data.objects[name];ob['facade_reference']=style;ob['reference_dimensions']='Approximate from supplied photo';ob['collision']='Generate simplified runtime collider'
    def camera(name,loc,target,lens):
        ob=bpy.data.objects.get(name)
        if ob is None:ob=bpy.data.objects.new(name,bpy.data.cameras.new(name));bpy.data.collections['05_Preview_cameras_and_lights'].objects.link(ob)
        ob.location=loc;ob.rotation_euler=(Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler();ob.data.lens=lens;ob.data.clip_end=1500
    camera('Preview_Pavilion',(52,-56,0),(15,-89,2.8),40)
    camera('Preview_Base_Canteen',(-66,-52,4.7),(-91,-33,3.2),34)
    camera('Preview_A4',(70,-83,4),(46,-119,4),38)
    camera('Preview_A8',(-36,-120,10),(-71,-88,11),32)
    scene['additional_reference_note']='Four additional photo references: open pavilion, salmon base canteen, cream/green A4 and red/glass A8. Heights and hidden sides estimated.'
    return {'styles':styles,'atlas':'additional_building_facades.jpg','atlas_dimensions':[2048,1024],'estimated_body_heights_m':{'pavilion':6.2,'base_canteen':6.2,'A4_low_wing':6.2,'A4_tall_wing':9.3,'A8':21.7},'pavilion_seating_rows':8,'A8_storeys':7,'footprint_positions_preserved':True,'dimensions_are_estimates':True}

if __name__=='__main__':
    root=Path(__file__).resolve().parent;bpy.ops.wm.open_mainfile(filepath=str(root/'kelaniya_science_mobile.blend'))
    info=apply_scene(root);s=bpy.context.scene;s.camera=bpy.data.objects['Preview_Aerial'];bpy.context.preferences.filepaths.save_version=0;bpy.ops.object.select_all(action='DESELECT')
    bpy.ops.wm.save_as_mainfile(filepath=str(root/'kelaniya_science_mobile.blend'))
    for o in s.objects:o.select_set(o.type=='MESH')
    bpy.ops.export_scene.gltf(filepath=str(root/'kelaniya_science_mobile.glb'),export_format='GLB',use_selection=True,export_cameras=False,export_lights=False,export_extras=True,export_yup=True)
    report=json.loads((root/'scene_report.json').read_text());report['additional_reference_facades']=info;report['mesh_objects']=sum(o.type=='MESH' for o in s.objects);report['triangles']=sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in s.objects if o.type=='MESH');report['glb_bytes']=(root/'kelaniya_science_mobile.glb').stat().st_size;report['textures']=[{'name':i.name,'size':list(i.size)} for i in bpy.data.images if i.source=='FILE'];(root/'scene_report.json').write_text(json.dumps(report,indent=2))
    print('ADDITIONAL_REFERENCES_EXPORTED',json.dumps(info),flush=True)
    s.cycles.samples=16;s.render.resolution_percentage=80;s.render.image_settings.file_format='JPEG';s.render.image_settings.quality=92
    for name,file in [('Preview_Pavilion','preview_pavilion.jpg'),('Preview_Base_Canteen','preview_base_canteen.jpg'),('Preview_A4','preview_a4.jpg'),('Preview_A8','preview_a8.jpg'),('Preview_Aerial','preview_aerial.jpg'),('Preview_Field_Terraces','preview_field_terraces.jpg'),('Preview_Palm_walk','preview_palm_walk.jpg'),('Preview_Hall','preview_hall.jpg')]:
        s.camera=bpy.data.objects[name];s.render.filepath=str(root/file);bpy.ops.render.render(write_still=True)
    print('ADDITIONAL_REFERENCES_COMPLETE',flush=True);os._exit(0)
